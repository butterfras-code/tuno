import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { runHostedModes, chromium, firefox } from './test-browsers.mjs';
import { prepareOfflineContext } from './test-host.mjs';

const engine = ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'];
await mkdir('dist/validation/animations', { recursive: true });
await runHostedModes(async (host, url, mode) => {
  // Concurrent pointer drags in Firefox can interfere across contexts.
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    if (mode === 'hosted-offline') { await prepareOfflineContext(context, url); host.setAvailable(false); }
    const defaults = await context.newPage();
    await defaults.emulateMedia({ reducedMotion: 'reduce' });
    await defaults.goto(url);
    assert.equal(await defaults.locator('.pet-tempo').getAttribute('data-tail-motion'), 'edges', 'reduced motion defaults to edges');
    await defaults.emulateMedia({ reducedMotion: 'no-preference' });
    await defaults.waitForFunction(() => document.querySelector('.pet-tempo').dataset.tailMotion === 'bounce');
    await defaults.emulateMedia({ reducedMotion: 'reduce' });
    await defaults.waitForFunction(() => document.querySelector('.pet-tempo').dataset.tailMotion === 'edges');
    await defaults.close();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    const focus = name => page.getByRole('navigation', { name: 'tUno tools' }).getByRole('link', { name, exact: true }).click();
    await focus('Metronome');
    const pet = page.locator('.pet-tempo');
    const head = pet.locator('.pet-head');
    const body = pet.locator('.pet-body');
    const tempo = page.getByLabel('Tempo (BPM)', { exact: true });
    // Aim once. A second look at the target between taps can use up the 300 ms a double tap allows.
    const doubleTap = async () => {
      await body.scrollIntoViewIfNeeded();
      const box = await body.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.touchscreen.tap(x, y); await page.waitForTimeout(80); await page.touchscreen.tap(x, y);
    };
    const nods = () => pet.locator('svg[data-uno]').evaluate(node => Number(node.dataset.nods ?? 0));
    // Pressing a control can scroll the page, so measure his head inside his own drawing.
    const headTop = () => pet.locator('svg[data-uno]').evaluate(svg =>
      svg.querySelector('.uno-head').getBoundingClientRect().y - svg.getBoundingClientRect().y);
    const resting = await headTop();
    // Follow the whole dip. His collar must stay under his chin all the way down.
    // Start recording at the key press itself, so a slow reply cannot miss the start.
    await pet.evaluate(node => { window.dip = new Promise(done => node.querySelector('.pet-head').addEventListener('click', () => {
      const start = performance.now(), frames = [];
      (function sample() {
        const top = node.querySelector('svg[data-uno]').getBoundingClientRect().y, skull = node.querySelector('.uno-head').getBoundingClientRect();
        const collar = node.querySelector('[id$="-collar"]').getBoundingClientRect();
        frames.push({ y: skull.y - top, overlap: skull.bottom - collar.top });
        if (performance.now() - start > 420) done(frames);
        else requestAnimationFrame(sample);
      })();
    }, { once: true })); });
    await head.press('Enter');
    assert.equal(await nods(), 1, 'keyboard head taps nod');
    const dip = await page.evaluate(() => window.dip);
    assert.ok(Math.max(...dip.map(f => f.y)) > resting + 2, 'Uno leans down toward the hand');
    assert.ok(dip.every(f => f.overlap > 0), 'his chin stays over his collar');
    assert.ok(Math.abs(dip.at(-1).y - resting) < 1, 'and he lifts his head again');
    // Hand him the frames of one nod, with the second-to-last 12 ms late. He must still finish it.
    const late = await pet.evaluate(node => {
      const svg = node.querySelector('svg[data-uno]');
      const top = () => svg.querySelector('.uno-head').getBoundingClientRect().y - svg.getBoundingClientRect().y;
      const native = { now: performance.now, raf: window.requestAnimationFrame };
      const start = performance.now(), rest = top();
      let time = start, waiting = [];
      performance.now = () => time;
      window.requestAnimationFrame = callback => waiting.push(callback);
      const frame = (due, delay = 0) => {
        time = start + due + delay;
        for (const callback of waiting.splice(0)) callback(start + due);
        return top() - rest;
      };
      try {
        node.querySelector('.pet-head').click();
        const low = frame(120);
        frame(237, 12);
        return { low, end: frame(261) };
      } finally {
        performance.now = native.now;
        window.requestAnimationFrame = native.raf;
        waiting.forEach(callback => requestAnimationFrame(callback));
      }
    });
    assert.ok(late.low > 2 && Math.abs(late.end) < .1, 'a late frame never leaves his head lowered ' + JSON.stringify(late));
    const headBox = await head.boundingBox();
    await page.mouse.move(headBox.x + headBox.width / 2, headBox.y + headBox.height / 2);
    await page.mouse.down();
    assert.equal(await nods(), 3, 'head nods on contact before release');
    await page.mouse.up();
    await page.waitForTimeout(320);
    assert.equal(await nods(), 3, 'head tap nods only once');
    await head.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'head double taps never switch the tail');
    const beforeBody = await nods();
    const beforeBodyTempo = await tempo.inputValue();
    await doubleTap();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'sides', 'body double taps switch the tail');
    assert.equal(await nods(), beforeBody, 'body taps never nod');
    assert.equal(await tempo.inputValue(), beforeBodyTempo, 'body taps never set tempo');
    // Chromium shows a tapped button as pressed for a moment. When that ends it also
    // drops a Space press in progress, so let it end before using the keyboard.
    await page.waitForFunction(() => !document.querySelector('.pet-body').matches(':active'));
    await body.press('Enter');
    assert.equal(await pet.getAttribute('data-tail-motion'), 'edges', 'keyboard reaches green edges');
    await body.press('Space');
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'keyboard completes the three-way cycle');

    for (const target of [tempo, page.locator('.tempo-drag-area')]) {
      await tempo.fill('96'); await tempo.press('Enter');
      await tempo.click();
      const box = await target.boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y); await page.mouse.down();
      assert.equal(await pet.locator('.uno-looking').count(), 0, 'contact alone does not turn the head');
      await page.mouse.move(x, y - 60, { steps: 5 });
      assert.equal(await tempo.inputValue(), '106');
      assert.equal(await pet.locator('.uno-looking').count(), 1, 'dragging tempo turns the head left');
      assert.equal(await pet.locator('.uno-head').evaluate(node => getComputedStyle(node).transitionDuration), '0s', 'drag follows without smoothing');
      await page.waitForTimeout(180);
      const turn = await pet.evaluate(node => {
        const box = id => node.querySelector(id).getBoundingClientRect();
        const head = box('.uno-head'), collar = box('[id$="-collar"]'), nose = box('[id$="-nose"]');
        return {overlap:head.bottom - collar.top, offset:(nose.left + nose.width/2 - collar.left)/collar.width};
      });
      assert.ok(turn.overlap > 0 && turn.offset < .48, 'Uno looks toward the tempo with his chin still over his collar');
      await reviewScreenshot(page, { path: `dist/validation/animations/${engine.name()}-${mode}-drag.png` });
      await page.mouse.up();
      assert.equal(await pet.locator('.uno-looking').count(), 0, 'release restores the head');
      if (engine === chromium) {
        const touch = await context.newCDPSession(page);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 60 }] });
        assert.equal(await tempo.inputValue(), '116');
        assert.equal(await pet.locator('.uno-looking').count(), 1);
        // Chromium can report the cancel as sent before the page has received it.
        await page.evaluate(() => { window.cancelled = false; addEventListener('pointercancel', () => { window.cancelled = true; }, { once: true }); });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        await page.waitForFunction(() => window.cancelled);
        assert.equal(await pet.locator('.uno-looking').count(), 0, 'touch cancellation restores the head');
        await touch.detach();
      }
    }
    const beforeTouch = await nods();
    await head.tap();
    assert.equal(await nods(), beforeTouch + 1, 'touch head tap nods immediately');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'system preference changes preserve an explicit choice');
    await head.press('Enter'); await head.tap();
    assert.equal(await nods(), beforeTouch + 1, 'reduced motion suppresses nod');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    await page.setViewportSize({ width: 1120, height: 1000 });
    await tempo.fill('120'); await tempo.press('Enter');
    await page.getByLabel('Accent', { exact: true }).selectOption('3/4');
    await page.getByLabel('Subdivision', { exact: true }).selectOption('3');
    await page.evaluate(() => {
      window.clickTimes = [];
      const NativeWorkletNode = window.AudioWorkletNode;
      window.AudioWorkletNode = class extends NativeWorkletNode {
        constructor(...args) {
          super(...args);
          window.beatContext = this.context;
          const seen = new Set();
          this.port.addEventListener('message', ({ data }) => {
            for (const pulse of data) if (!seen.has(pulse.time)) {
              seen.add(pulse.time); window.clickTimes.push(pulse.time);
            }
          });
          this.port.start();
        }
      };
    });
    // Where the ivory mark near the tip of his tail is, in his own drawing.
    await page.evaluate(() => {
      window.tailTip = () => {
        const mark = document.querySelector('.pet-tempo [data-uno=storybook] [id$="-tail"] path[fill="#fff0d5"]').getBBox();
        return { x: mark.x + mark.width / 2, y: mark.y + mark.height / 2 };
      };
    });
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    await page.waitForFunction(() => window.clickTimes.length > 0);
    const samples = await page.evaluate(() => new Promise(done => {
      const samples = [];
      const start = performance.now();
      function sample() {
        const context = window.beatContext;
        const now = context.getOutputTimestamp?.().contextTime || context.currentTime;
        samples.push({ time: now, ...window.tailTip() });
        if (performance.now() - start > 2300) done({ samples, first: window.clickTimes[0] });
        else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }));
    const valid = samples.samples.filter(s => s.time >= samples.first)
      .map(s => ({ ...s, phase: ((s.time - samples.first) / 0.5) % 1 }));
    assert.ok(valid.length > 30);
    const beats = valid.filter(s => s.phase < 0.04), lifted = valid.filter(s => s.phase > 0.3 && s.phase < 0.55);
    assert.ok(beats.length && beats.every(s => s.y > 740) && lifted.length && lifted.every(s => s.y < 690), 'tail is down on each beat and up halfway through, independent of subdivisions');
    await doubleTap();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'sides');
    const sides = await page.evaluate(() => new Promise(done => {
      const samples = [];
      const start = performance.now();
      function sample() {
        samples.push({ beat: document.querySelector('.pet-tempo').dataset.beat, ...window.tailTip() });
        if (performance.now() - start > 1100) done(samples);
        else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }));
    // His pelvis is at x=306. The tail sweeps the floor behind him and reaches a side on each beat.
    assert.ok(sides.some(s => s.beat === 'left' && s.x > 600) && sides.some(s => s.beat === 'right' && s.x < 20), 'tail reaches both sides');
    assert.ok(sides.some(s => s.x > 150 && s.x < 460), 'tail crosses Uno centerline');
    assert.ok(sides.every(s => s.y > 780 && s.y < 850), 'tail stays along the floor');
    await reviewScreenshot(page, { path: `dist/validation/animations/${engine.name()}-${mode}-tail-sides.png` });
    await body.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'edges', 'mouse double-click reaches green edges');
    await page.waitForTimeout(60);
    assert.notEqual(await pet.evaluate(node => getComputedStyle(node).boxShadow), 'none', 'edges work without reduced motion');
    const atRest = await page.evaluate(() => window.tailTip());
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(() => window.tailTip()), atRest, 'edges leave the tail on the floor');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(60);
    assert.match(await pet.getAttribute('data-beat'), /left|right/);
    assert.notEqual(await pet.evaluate(node => getComputedStyle(node).boxShadow), 'none');
    assert.deepEqual(await page.evaluate(() => window.tailTip()), atRest);
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.pet-tempo')).boxShadow === 'none');
    await doubleTap();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'reduced-motion users can select vertical wag');
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    await page.waitForFunction(() => window.tailTip().y < 700);
    assert.equal(await pet.evaluate(node => getComputedStyle(node).boxShadow), 'none');
    await body.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'sides');
    await page.waitForFunction(() => window.tailTip().x < 40);
    await body.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'edges', 'reduced-motion cycle returns to edges');
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
    await body.press('Enter');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await tempo.fill('30'); await tempo.press('Enter');
    for (const motion of ['bounce', 'sides']) {
      if (await pet.getAttribute('data-tail-motion') !== motion) await body.press('Enter');
      for (let restart = 0; restart < 2; restart++) {
        await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
        await page.waitForFunction(motion => {
          const dog = document.querySelector('.pet-tempo');
          if (!dog.querySelector('.uno-playing')) return false;
          const { x, y } = window.tailTip();
          return motion === 'sides' ? x > 600 : y > 780;
        }, motion, { timeout: 700 });
        await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
        await page.waitForTimeout(220);
      }
    }
    await tempo.fill('240'); await tempo.press('Enter');
    const face = () => pet.evaluate(dog => ['brow-right', 'ear-right'].map((part, i) =>
      Number(dog.querySelector('[id$="-' + part + '"]').getAttribute('transform').match(/-?[\d.]+/g)[1 - i])));
    await page.getByLabel('Accent', { exact: true }).selectOption('4/4');
    await page.getByRole('button', { name: 'Accent beat 3', exact: true }).click();
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    const accents = await page.evaluate(() => new Promise(done => {
      const frames = [];
      const start = performance.now();
      const sample = () => {
        const dog = document.querySelector('.pet-tempo');
        const read = part => dog.querySelector('[id$="-' + part + '"]').getAttribute('transform').match(/-?[\d.]+/g).map(Number);
        frames.push({ beat: [...document.querySelectorAll('.beat')].findIndex(node => node.getAttribute('aria-current') === 'true'),
          brow: read('brow-right')[1], ear: read('ear-right')[0] });
        if (performance.now() - start > 1600) done(frames);
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }));
    for (const beat of [0, 2]) {
      assert.ok(accents.some(frame => frame.beat === beat && frame.brow < -7 && frame.brow >= -12 && frame.ear > 7 && frame.ear <= 15), 'accent lifts brows and turns ears');
    }
    assert.ok(accents.some(frame => frame.beat === 1), 'sample includes an unaccented beat');
    assert.ok(accents.filter(frame => frame.beat === 1 || frame.beat === 3).every(frame => frame.brow >= -4 && frame.ear <= 6), 'unaccented beats and their subdivisions only nod');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    assert.ok(await face().then(([brow, ear]) => brow >= -4 && Math.abs(ear) <= 6), 'reduced motion clears accent animation');
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(60);
    assert.deepEqual(await face(), [0, 0], 'stop resets the face');
    // Keep the live transport and its keyboard gestures when switching rigs.
    const choose = async id => {
      await page.locator('.theme-toggle').click();
      await page.locator('[data-choice='+id+']').click();
    };
    await page.getByRole('button', {name:'Start metronome',exact:true}).first().click();
    assert.equal(await pet.getAttribute('data-tail-motion'),'sides');
    await body.press('Enter'); await body.press('Enter');
    assert.equal(await pet.getAttribute('data-tail-motion'),'bounce');
    await choose('classic');
    const classic = pet.locator('svg[data-drawing="uno/classic-beat"]');
    const storybook = pet.locator('svg[data-uno=storybook]:not([data-drawing="uno/classic-beat"])');
    assert(await classic.isVisible() && !await storybook.isVisible());
    assert.equal(await tempo.inputValue(),'240');
    // The tail carries the beat, so it has to rise and fall.
    const tails = await classic.evaluate(svg => new Promise(done => {
      const tail = svg.querySelector('[id$="-tail"]'), seen = [], start = performance.now();
      const sample = () => {
        seen.push(tail.getBoundingClientRect().top / svg.getBoundingClientRect().height);
        if (performance.now() - start > 1200) done(seen); else requestAnimationFrame(sample);
      };
      sample();
    }));
    assert(Math.max(...tails) - Math.min(...tails) > .04, 'Classic Uno beats time with his tail '+[Math.min(...tails),Math.max(...tails)]);
    const connected = () => classic.evaluate(svg => {
      const box = name => svg.querySelector('g[id$="-'+name+'"]').getBoundingClientRect();
      const head = box('head'), torso = box('torso');
      return head.bottom > torso.top && head.left < torso.right && head.right > torso.left;
    });
    assert(await connected(), 'Classic Uno keeps his head on at rest');
    const tapped = Number(await classic.getAttribute('data-nods'));
    await head.press('Enter');
    assert.equal(Number(await classic.getAttribute('data-nods')), tapped + 1, 'Classic Uno nods for a tap');
    assert(await connected(), 'Classic Uno stays attached during a tap');
    const drag = await page.locator('.tempo-drag-area').boundingBox();
    const x = drag.x + drag.width / 2, y = drag.y + drag.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 30, { steps: 5 });
    await page.waitForTimeout(320);
    assert.equal(await pet.locator('.uno-looking').count(), 1);
    assert(await connected(), 'Classic Uno stays attached while tracking tempo');
    await page.mouse.up();
    await choose('sunny');
    assert(await storybook.isVisible() && !await classic.isVisible());
    await page.getByRole('button', {name:'Stop metronome',exact:true}).first().click();
    // Exercise each pose drawing through the same detector, including offline.
    if(mode==='hosted-offline') await choose('classic');
    await focus('Tuner');
    await page.evaluate(() => {
      const ac = new AudioContext();
      const oscillator = ac.createOscillator(), gain = ac.createGain(), destination = ac.createMediaStreamDestination();
      oscillator.frequency.value = 440; gain.gain.value = 0.2;
      oscillator.connect(gain).connect(destination); oscillator.start();
      window.signal = { ac, oscillator, gain };
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => { await ac.resume(); return destination.stream; } });
      const treat = document.querySelector('.pitch-dog .treat');
      window.flights = new Set();
      new MutationObserver(() => window.flights.add(treat.getAttribute('transform')))
        .observe(treat, { attributes: true, attributeFilter: ['transform'] });
    });
    assert.equal(await page.locator('.tuner-friend .uno').getAttribute('data-pose'), 'sleep');
    const hint = page.locator('.hold-caption');
    assert.equal(await hint.isVisible(), false);
    assert.equal(await page.locator('.tuner-friend .pitch-dog > img').isVisible(), false);
    assert.equal(await page.locator('.tuner-friend .pitch-dog > svg[data-uno]').isVisible(), true);
    await page.getByRole('button', { name: 'Wake Uno!', exact: true }).click();
    const pose = value => page.waitForFunction(value => document.querySelector('.tuner-friend .uno').dataset.pose === value, value);
    await pose('wag'); await pose('beg'); await page.waitForTimeout(320);
    await reviewScreenshot(page, { path: `dist/validation/animations/${engine.name()}-${mode}-beg.png` });
    await pose('catch');
    // This collar is above the shoulders and the tag is free to swing.
    // Check both carpi and the visible toes against the fixed drawing frame.
    const reach=await page.locator('.tuner-friend svg[data-uno]').evaluate(svg=>{
      const bounds=svg.getBoundingClientRect();
      // Classic draws each foreleg whole, so compare where it ends with the floor under his hind paws.
      if(svg.dataset.drawing?.startsWith('uno/classic')) return ['near','far'].map(side=>{
        const leg=svg.querySelector('g[id$="-'+side+'-foreleg"]').getBoundingClientRect();
        const floor=Math.max(...[...svg.querySelectorAll('g[id]')].map(part=>part.getBoundingClientRect().bottom));
        return {lift:(floor-leg.bottom)/bounds.height,hang:1,flex:-1,classic:true};
      });
      if(svg.dataset.uno==='storybook') return [['near',212,915,898],['far',392,890,889]].map(([side,x,y,floor])=>{
        const paw=svg.querySelector('[id$="-'+side+'-wrist"]');
        const joint=new DOMPoint(x,y).matrixTransform(paw.getScreenCTM());
        const seated=new DOMPoint(0,floor).matrixTransform(svg.getScreenCTM());
        return {lift:(seated.y-joint.y)/bounds.height,hang:paw.getBoundingClientRect().bottom-joint.y,flex:-1};
      });
      return ['near','far'].map(side=>{
        const wrist=svg.querySelector('[id$="-'+side+'-wrist"]');
        const joint=new DOMPoint().matrixTransform(wrist.getScreenCTM());
        const toes=wrist.querySelector('path:nth-child(2)').getBoundingClientRect();
        const seatedY=svg.dataset.uno==='classic'?(side==='near'?430:423):(side==='near'?898:889);
        const seated=new DOMPoint(0,seatedY).matrixTransform(svg.getScreenCTM());
        const palm=wrist.firstElementChild.getScreenCTM();
        return {lift:(seated.y-joint.y)/bounds.height,hang:toes.bottom-joint.y,flex:Math.atan2(palm.b,palm.a)};
      });
    });
    assert.ok(reach.every(w=>w.lift>(w.classic?.1:.33) && w.hang>0 && w.flex<-.4),'two bent, lifted paws '+JSON.stringify(reach));
    assert.equal(await page.locator('.tuner-coin-group').isVisible(), true);
    await page.waitForTimeout(500);
    await reviewScreenshot(page, { path: `dist/validation/animations/${engine.name()}-${mode}-catch.png` });
    await pose('happy'); await page.waitForTimeout(2800);
    assert.equal(await hint.isVisible(), true);
    assert.equal(await hint.textContent(), 'Hold a note to give Uno a treat');
    assert.ok(await page.evaluate(() => window.flights.size > 3), 'treat travels to Uno');
    await page.evaluate(() => window.flights.clear());
    await page.evaluate(() => { window.signal.gain.gain.value = 0; });
    await pose('rest');
    // The same note earns another treat only after 500 ms of unbroken silence, and
    // he rests well before that. Time the silence the tuner reports, frame by frame.
    await page.evaluate(() => new Promise(done => {
      const level = document.querySelector('.pitch-feedback');
      let since = null, last = performance.now();
      (function listen() {
        const now = performance.now();
        // A long gap between frames restarts the tuner's own count too.
        if (!level.textContent.startsWith('Play a note') || now - last > 200) since = null;
        else since ??= now;
        last = now;
        if (since !== null && now - since >= 600) done();
        else requestAnimationFrame(listen);
      })();
    }));
    assert.equal(await page.locator('.tuner-friend .pitch-dog > svg').first().isVisible(), true, 'silence while listening leaves Uno awake');
    assert.equal(await page.locator('.tuner-friend .pitch-dog > img').isVisible(), false);
    assert.equal(await page.locator('.tuner-coin-group').isVisible(), false);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => { window.signal.gain.gain.value = 0.2; });
    await pose('catch');
    assert.ok(await page.evaluate(() => window.flights.size <= 1), 'reduced motion catch is static');
    // Every painted frame: the words may say "Hold steady" only while the treat is
    // filling or full. The observer runs until the microphone stops.
    await page.evaluate(() => {
      const bar = document.querySelector('.hold-progress'), words = document.querySelector('.pitch-feedback');
      let last = null;
      window.disagreements = []; window.steadyFrames = 0;
      const look = () => {
        const steady = /Hold steady/.test(words.textContent);
        const next = { steady, value: bar.value };
        if (steady) window.steadyFrames++;
        const unit = document.querySelector('.pitch-unit').textContent;
        if (steady !== /in tune/.test(unit)) window.disagreements.push(['words', words.textContent, unit]);
        if (last?.steady && steady && next.value < last.value && next.value > 0) window.disagreements.push(['draining', last.value, next.value]);
        if (last && !last.steady && !steady && next.value > last.value) window.disagreements.push(['filling', last.value, next.value]);
        last = next;
        window.watching = requestAnimationFrame(look);
      };
      look();
    });
    // Exercise the real detector and reward loop outside each former entry window.
    // Changing accuracy resets the hold, so each level must earn afresh.
    for (const [label, cents] of [['ADV', 7], ['INT', -10.5], ['BEG', 16.5]]) {
      await page.evaluate(cents => { window.signal.oscillator.frequency.value = 440 * 2 ** (cents / 1200); }, cents);
      await page.getByRole('button', { name: 'Tuner accuracy', exact: true }).click();
      await page.getByRole('menuitemradio', { name: label, exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.hold-progress').value < 0.2);
      await pose('catch');
      assert.match(await page.locator('.pitch-feedback').textContent(), /Hold steady\./, `${label}: feedback matches the relaxed window`);
      await pose('happy');
    }
    const cents = value => page.evaluate(value => { window.signal.oscillator.frequency.value = 440 * 2 ** (value / 1200); }, value);
    const accuracy = async label => {
      await page.getByRole('button', { name: 'Tuner accuracy', exact: true }).click();
      await page.getByRole('menuitemradio', { name: label, exact: true }).click();
    };
    // Between the limits: a note that never entered stays out, and nothing fills.
    await cents(-15.5); await page.waitForTimeout(300); await accuracy('INT'); await page.waitForTimeout(900);
    assert.match(await page.locator('.pitch-detail').textContent(), /cents flat/, 'between the limits is not in tune yet');
    assert.equal(await page.locator('.hold-progress').evaluate(bar => bar.value), 0);
    // The same pitch keeps filling once the note has entered.
    await cents(0); await page.waitForTimeout(400); await cents(-15.5); await page.waitForTimeout(500);
    assert.match(await page.locator('.pitch-feedback').textContent(), /Hold steady/, 'in tune lasts until the second limit');
    // Leaving drains the treat gradually instead of emptying it.
    await page.waitForFunction(() => document.querySelector('.hold-progress').value > 0.7);
    await page.evaluate(() => {
      const bar = document.querySelector('.hold-progress'); window.levels = [];
      const read = () => { window.levels.push(bar.value); if (window.levels.length < 400 && bar.value > 0) requestAnimationFrame(read); else window.drained = true; };
      window.signal.oscillator.frequency.value = 440 * 2 ** (35 / 1200); read();
    });
    await page.waitForFunction(() => window.drained);
    const levels = await page.evaluate(() => window.levels);
    assert.ok(levels.filter(value => value > 0.1 && value < 0.6).length >= 5, `a wobble drains gradually: ${levels.map(value => value.toFixed(2))}`);
    assert.match(await page.locator('.pitch-detail').textContent(), /cents sharp/);
    assert.equal(await page.locator('.tuner-friend .uno').getAttribute('data-pose'), 'rest');
    await page.evaluate(() => cancelAnimationFrame(window.watching));
    assert.ok(await page.evaluate(() => window.steadyFrames > 50));
    assert.deepEqual(await page.evaluate(() => window.disagreements), [], 'words and treat agree on every frame');
    await page.getByRole('button', { name: 'Stop listening', exact: true }).first().click();
    await pose('sleep');
    await page.waitForTimeout(950);
    assert.ok(await page.locator('.tuner-friend svg[data-uno]').evaluate(svg => svg.dataset.drawing?.startsWith('uno/classic')
      ? !svg.querySelector('g[id$="-near-eye-open"]').checkVisibility({ opacityProperty: true, visibilityProperty: true })
      : svg.querySelector('[id$="-catchlight-left"]').getAttribute('opacity') === '0'), 'closed eyelid after settling');
    assert.equal(await page.getByRole('button', { name: 'Wake Uno!', exact: true }).isVisible(), true);
    assert.equal(await page.locator('.tuner-friend .pitch-dog > img').isVisible(), false, 'stopping the microphone closes Uno’s eye');
    assert.equal(await page.locator('.tuner-friend .pitch-dog > svg[data-uno]').isVisible(), true);
    await page.evaluate(() => window.signal.ac.close());
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${engine.name()} ${mode}: poses, rewards, audio phase, pet taps/drags, cancellation and reduced motion passed`);
  } catch (error) {
    await captureFailure(browser, error, mode);
    throw error;
  } finally { await browser.close(); }
});
