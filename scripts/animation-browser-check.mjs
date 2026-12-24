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
    await page.evaluate(() => {
      window.nods = 0;
      const animate = Element.prototype.animate;
      Element.prototype.animate = function(...args) {
        if (this.classList.contains('uno-head')) window.nods++;
        return animate.apply(this, args);
      };
    });
    const pet = page.locator('.pet-tempo');
    const head = pet.locator('.pet-head');
    const body = pet.locator('.pet-body');
    const tempo = page.getByLabel('Tempo (BPM)', { exact: true });
    const resting = await pet.locator('.uno-head').boundingBox();
    await head.press('Enter');
    assert.equal(await page.evaluate(() => window.nods), 1, 'keyboard head taps nod');
    const dip = await pet.locator('.uno-head').evaluate(node => {
      const nod = node.getAnimations()[0];
      nod.pause();
      nod.currentTime = nod.effect.getTiming().duration * .4;
      const { y, width, height } = node.getBoundingClientRect();
      return { y, width, height, matrix:getComputedStyle(node).transform };
    });
    assert.ok(dip.y > resting.y && dip.width > resting.width, 'Uno leans down and toward the hand');
    const [sx,xy,yx,sy]=dip.matrix.slice(7,-1).split(',').map(Number);
    assert.ok(sx>1 && sx===sy && !xy && !yx, 'the dip scales the two skull axes equally without skew');
    const headBox = await head.boundingBox();
    await page.mouse.move(headBox.x + headBox.width / 2, headBox.y + headBox.height / 2);
    await page.mouse.down();
    assert.equal(await page.evaluate(() => window.nods), 2, 'head nods on contact before release');
    await page.mouse.up();
    await page.waitForTimeout(320);
    assert.equal(await page.evaluate(() => window.nods), 2, 'head tap nods only once');
    await head.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'head double taps never switch the tail');
    const beforeBody = await page.evaluate(() => window.nods);
    const beforeBodyTempo = await tempo.inputValue();
    await body.tap(); await page.waitForTimeout(80); await body.tap();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'sides', 'body double taps switch the tail');
    assert.equal(await page.evaluate(() => window.nods), beforeBody, 'body taps never nod');
    assert.equal(await tempo.inputValue(), beforeBodyTempo, 'body taps never set tempo');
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
        const head = box('.uno-head'), collar = box('[id$="-collar"]'), nose = box('[id$="-nose-plane"]');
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
        await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
        assert.equal(await pet.locator('.uno-looking').count(), 0, 'touch cancellation restores the head');
        await touch.detach();
      }
    }
    const beforeTouch = await page.evaluate(() => window.nods);
    await head.tap();
    assert.equal(await page.evaluate(() => window.nods), beforeTouch + 1, 'touch head tap nods immediately');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'system preference changes preserve an explicit choice');
    await head.press('Enter'); await head.tap();
    assert.equal(await page.evaluate(() => window.nods), beforeTouch + 1, 'reduced motion suppresses nod');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    await page.setViewportSize({ width: 1120, height: 1000 });
    await tempo.fill('120'); await tempo.press('Enter');
    await page.getByLabel('Meter', { exact: true }).selectOption('3/4');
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
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    await page.waitForFunction(() => window.clickTimes.length > 0);
    const samples = await page.evaluate(() => new Promise(done => {
      const samples = [];
      const start = performance.now();
      function sample() {
        const context = window.beatContext;
        const now = context.getOutputTimestamp?.().contextTime || context.currentTime;
        samples.push({ time: now, angle: Number(document.querySelector('.pet-tempo .uno-tail').style.transform.match(/rotate\(([-\d.e+]+)/)?.[1]) });
        if (performance.now() - start > 2300) done({ samples, first: window.clickTimes[0] });
        else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }));
    const valid = samples.samples.filter(s => s.time >= samples.first && Number.isFinite(s.angle));
    assert.ok(valid.length > 30);
    assert.ok(valid.every(s => Math.abs(s.angle - (-6 + 30 * Math.cos(2 * Math.PI * (s.time - samples.first) / 0.5))) < 12), 'tail is down on each beat and up halfway through, independent of subdivisions');
    await body.tap(); await page.waitForTimeout(80); await body.tap();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'sides');
    const sides = await page.evaluate(() => new Promise(done => {
      const samples = [];
      const start = performance.now();
      function sample() {
        const tail = document.querySelector('.pet-tempo .uno-tail-side');
        const angle = document.querySelector('.pet-tempo .uno-tail').style.transform;
        const svg = document.querySelector('.pet-tempo .uno-animated > svg');
        const origin = new DOMPoint(466, 424).matrixTransform(svg.getScreenCTM());
        const corner = new DOMPoint(1028, 986).matrixTransform(svg.getScreenCTM());
        const dog = { left: origin.x, top: origin.y, width: corner.x - origin.x, height: corner.y - origin.y };
        const bounds = tail.getBoundingClientRect();
        const tip = new DOMPoint(219, -65).matrixTransform(tail.querySelector('path').getScreenCTM());
        samples.push({ beat: document.querySelector('.pet-tempo').dataset.beat, transform: tail.style.transform,
          angle, tipY: (tip.y - dog.top) / dog.height, tipX: (tip.x - dog.left) / dog.width, center: bounds.left + bounds.width / 2 - dog.left - dog.width / 2 });
        if (performance.now() - start > 1100) done(samples);
        else requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    }));
    assert.ok(sides.some(sample => sample.beat === 'left' && sample.transform === 'scaleX(-1)'));
    assert.ok(sides.some(sample => sample.beat === 'right' && sample.transform === ''));
    assert.ok(sides.every(sample => ['', 'scaleX(-1)'].includes(sample.transform)), 'tail mirrors across Uno rather than rotating in place');
    assert.ok(sides.every(sample => /^rotate\(-/.test(sample.angle)), 'tail stays up on both sides');
    assert.ok(sides.some(sample => sample.center < 0) && sides.some(sample => sample.center > 0), 'tail crosses Uno centerline');
    // The new arc is centred on the pelvis at (747, 851) in a 562-unit
    // square. Its 228-unit radius puts the tip at y=0.354 at full lift.
    const levels = sides.map(s => s.tipY);
    assert.ok(Math.min(...levels) < 0.36 && Math.max(...levels) > 0.63, 'full lift and drop behind the chest between beats');
    assert.ok(sides.every(s => Math.abs(Math.hypot(s.tipX - .5, s.tipY - 427/562) - Math.hypot(219,65)/562) < .004), 'tail tip maintains its radius around the pelvis');
    assert.ok(sides.some(sample => sample.tipX < 0.25) && sides.some(sample => sample.tipX > 0.75), 'tail tip stays distinct from the torso on each side');
    await reviewScreenshot(page, { path: `dist/validation/animations/${engine.name()}-${mode}-tail-sides.png` });
    await body.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'edges', 'mouse double-click reaches green edges');
    await page.waitForTimeout(60);
    assert.notEqual(await pet.evaluate(node => getComputedStyle(node).boxShadow), 'none', 'edges work without reduced motion');
    assert.equal(await pet.locator('.uno-tail').evaluate(node => node.style.transform), 'rotate(0deg)');
    assert.ok(await pet.locator('[id$="-near-brow"], [id$="-far-ear"]').evaluateAll(nodes => nodes.length === 2 && nodes.every(node => !node.style.translate)), 'edges leave the face still');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(60);
    assert.match(await pet.getAttribute('data-beat'), /left|right/);
    assert.notEqual(await pet.evaluate(node => getComputedStyle(node).boxShadow), 'none');
    assert.equal(await page.locator('.pet-tempo .uno-tail').evaluate(node => getComputedStyle(node).transform), 'none');
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.pet-tempo')).boxShadow === 'none');
    await body.tap(); await page.waitForTimeout(80); await body.tap();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'bounce', 'reduced-motion users can select vertical wag');
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    await page.waitForFunction(() => {
      const tail = document.querySelector('.pet-tempo .uno-tail');
      return Math.abs(new DOMMatrix(getComputedStyle(tail).transform).b) > 0.1;
    });
    assert.equal(await pet.evaluate(node => getComputedStyle(node).boxShadow), 'none');
    await body.dblclick();
    assert.equal(await pet.getAttribute('data-tail-motion'), 'sides');
    await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.pet-tempo .uno-tail-side')).transform).a === -1);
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
          return motion === 'sides'
            ? dog.querySelector('.uno-tail-side').style.transform === 'scaleX(-1)'
            : Number(dog.querySelector('.uno-tail').style.transform.match(/rotate\(([-\d.e+]+)/)?.[1]) > 20;
        }, motion, { timeout: 700 });
        await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
        await page.waitForTimeout(220);
      }
    }
    await tempo.fill('240'); await tempo.press('Enter');
    await page.getByLabel('Meter', { exact: true }).selectOption('4/4');
    await page.getByRole('button', { name: 'Accent beat 3', exact: true }).click();
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    const accents = await page.evaluate(() => new Promise(done => {
      const frames = [];
      const start = performance.now();
      const sample = () => {
        const dog = document.querySelector('.pet-tempo');
        const brows = dog.querySelector('[id$="-near-brow"]'), ears = dog.querySelector('[id$="-far-ear"]');
        frames.push({ beat: [...document.querySelectorAll('.beat')].findIndex(node => node.getAttribute('aria-current') === 'true'),
          brow: parseFloat(brows.style.translate.split(' ')[1]) || 0, ear: parseFloat(ears.style.translate.split(' ')[1]) || 0 });
        if (performance.now() - start > 1600) done(frames);
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }));
    for (const beat of [0, 2]) {
      assert.ok(accents.some(frame => frame.beat === beat && frame.brow < -3 && frame.brow >= -8 && frame.ear > 1 && frame.ear <= 4), 'accent lifts brows and turns ears');
    }
    assert.ok(accents.some(frame => frame.beat === 1), 'sample includes an unaccented beat');
    assert.ok(accents.filter(frame => frame.beat === 1 || frame.beat === 3).every(frame => frame.brow === 0 && frame.ear === 0), 'unaccented beats and their subdivisions leave the face at rest');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(300);
    assert.ok(await pet.locator('[id$="-near-brow"], [id$="-far-ear"]').evaluateAll(nodes => nodes.length === 2 && nodes.every(node => !node.style.translate)), 'reduced motion clears accent animation');
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.ok(await pet.locator('[id$="-near-brow"], [id$="-far-ear"]').evaluateAll(nodes => nodes.length === 2 && nodes.every(node => !node.style.translate)), 'stop resets the face');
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
    const classic = pet.locator('[data-uno=classic]');
    assert(await classic.isVisible() && !await pet.locator('[data-uno=storybook]').isVisible());
    assert.equal(await tempo.inputValue(),'240');
    // Inspect the visible tip in the instrument's own viewBox.
    for(const down of [true,false])await page.waitForFunction(down=>{
      const svg=document.querySelector('.pulse-dog [data-uno=classic]');
      const tail=svg.querySelector('.beat-brush');
      const y=new DOMPoint(219,-65).matrixTransform(tail.getScreenCTM()).matrixTransform(svg.getScreenCTM().inverse()).y;
      return down?y>385:y<230;
    },down);
    const connected = () => classic.evaluate(svg => {
      const skull = svg.querySelector('[id$="-skull"] > path');
      const neck = svg.querySelector('[id$="-torso"] > path');
      const toHead = skull.getScreenCTM().inverse().multiply(neck.getScreenCTM());
      const collar=svg.querySelector('[id$="-collar"]');
      const toNeck=neck.getScreenCTM().inverse().multiply(collar.getScreenCTM());
      return [-8,0,8].every(x => {
        const point = new DOMPoint(x, -7).matrixTransform(toNeck);
        return neck.isPointInFill(point) && skull.isPointInFill(point.matrixTransform(toHead));
      });
    });
    assert(await connected(), 'Classic Uno overlaps the collar at rest');
    await head.press('Enter');
    assert(await classic.locator('.uno-head').evaluate(n=>n.getAnimations().length>0));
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
    assert(await pet.locator('[data-uno=storybook]').isVisible() && !await classic.isVisible());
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
    assert.equal(await hint.textContent(), 'Wake Uno!');
    assert.equal(await hint.evaluate(node => node.previousElementSibling?.classList.contains('hold-progress')), true);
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
    assert.ok(reach.every(w=>w.lift>.35 && w.hang>0 && w.flex<-.4),'two flexed, lifted paws '+JSON.stringify(reach));
    assert.equal(await page.locator('.pitch-marker').isVisible(), true);
    await page.waitForTimeout(500);
    await reviewScreenshot(page, { path: `dist/validation/animations/${engine.name()}-${mode}-catch.png` });
    await pose('happy'); await page.waitForTimeout(2800);
    assert.equal(await hint.isVisible(), true);
    assert.equal(await hint.textContent(), 'Hold a note to give Uno a treat');
    assert.ok(await page.evaluate(() => window.flights.size > 3), 'treat travels to Uno');
    await page.evaluate(() => window.flights.clear());
    await page.evaluate(() => { window.signal.gain.gain.value = 0; });
    await pose('rest'); await page.waitForTimeout(250);
    assert.equal(await page.locator('.tuner-friend .pitch-dog > svg').first().isVisible(), true, 'silence while listening leaves Uno awake');
    assert.equal(await page.locator('.tuner-friend .pitch-dog > img').isVisible(), false);
    assert.equal(await page.locator('.pitch-marker').isVisible(), false);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => { window.signal.gain.gain.value = 0.2; });
    await pose('catch');
    assert.ok(await page.evaluate(() => window.flights.size <= 1), 'reduced motion catch is static');
    // Exercise the real detector and reward loop just outside each former entry
    // window. Changing accuracy resets the hold, so each level must earn afresh.
    for (const [label, cents] of [['ADV', 6], ['INT', -6.7], ['BEG', 7.6]]) {
      await page.evaluate(cents => { window.signal.oscillator.frequency.value = 440 * 2 ** (cents / 1200); }, cents);
      await page.getByRole('button', { name: 'Tuner accuracy', exact: true }).click();
      await page.getByRole('menuitemradio', { name: label, exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.hold-progress').value < 0.2);
      await pose('catch');
      assert.match(await page.locator('.pitch-feedback').textContent(), /Hold steady\./, `${label}: feedback matches the relaxed window`);
      await pose('happy');
    }
    await page.getByRole('button', { name: 'Stop listening', exact: true }).first().click();
    await pose('sleep');
    await page.waitForTimeout(950);
    assert.ok(await page.locator('.tuner-friend [id$="-near-aperture"] path').evaluate(p=>p.getBBox().height<5),'closed eyelid after settling');
    assert.equal(await hint.textContent(), 'Wake Uno!');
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
