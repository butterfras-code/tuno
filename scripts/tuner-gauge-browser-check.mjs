import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
import { TUNER_ACCURACIES } from '../src/music/tool-options.ts';
import { fit, measure, near } from './tuner-measure.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';

// Both Tuner views must show the pitch, the target and the accuracy preset truthfully at every size,
// and the target must move only when someone means to move it.
const engine = process.env.TUNO_BROWSER || 'chromium';
const out = `dist/validation/tuner-gauge-${engine}`;
mkdirSync(out, { recursive: true });
const host = await hostBuild(), browser = await { chromium, firefox }[engine].launch();
const profiles = [...primaryViewports, ...secondaryViewports];

const choose = async (page, label) => {
  await page.getByRole('button', { name: 'Tuner accuracy', exact: true }).click();
  await page.getByRole('menuitemradio', { name: label, exact: true }).click();
};
const showView = async (page, name) => {
  await page.locator('.tuner-view').getByRole('button', { name, exact: true }).click();
  await page.waitForFunction(name => document.querySelector('.tuner-stage').dataset.view === name.toLowerCase(), name);
};
const sample = async (page, cents, words, number = Math.abs(Math.round(cents))) => {
  await page.evaluate(cents => {
    const form = document.querySelector('#pitch-form');
    form.querySelector('input').value = String(440 * 2 ** (cents / 1200));
    form.requestSubmit();
  }, cents);
  await page.waitForFunction(([number, words]) =>
    Number(document.querySelector('.pitch-cents').textContent.replace(/[+−]/, '')) === number
      && document.querySelector('.pitch-unit').textContent.includes(words), [number, words ?? '']);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
};
// The live drag check exercises single steps. Use the same keyboard shortcuts
// as a player moving across the scale to set up each wording and geometry case.
async function aim(page, target) {
  await page.locator('.tuner-target').focus();
  if (target === 40) await page.keyboard.press('End');
  else {
    let delta = target;
    while (Math.abs(delta) >= 5) {
      await page.keyboard.press(delta > 0 ? 'PageUp' : 'PageDown');
      delta -= Math.sign(delta) * 5;
    }
    for (let i = 0; i < Math.abs(delta); i++) await page.keyboard.press(delta > 0 ? 'ArrowUp' : 'ArrowDown');
  }
  assert.equal(await page.locator('.tuner-target').getAttribute('aria-valuenow'), String(target));
}
async function atEverySize({ id, viewport, hasTouch }) {
  const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'reduce' }), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(host.url);
  await page.locator('.tuner-stage[data-layout]').waitFor();
  await page.evaluate(() => { document.querySelector('#pitch-form').closest('details').open = true; return document.fonts.ready; });
  // The stage is measured before its first paint, which a busy computer can delay.
  await page.locator('.tuner-rim,.tuner-frame').first().waitFor({ state: 'attached' });
  const problems = await fit(page, `${id} asleep`);
  for (const view of ['Dial', 'Trail']) {
    await showView(page, view);
    for (const { label, enterCents, leaveCents } of TUNER_ACCURACIES) {
      await choose(page, label);
      for (const target of label === 'INT' ? [0, -14] : [0]) {
        await aim(page, target);
        const name = `${id} ${view} ${label} target ${target}`;
        for (const [off, inside] of [[enterCents - .6, true], [-(enterCents - .6), true], [enterCents + 1, false]]) {
          // Words measure from a moved target.
          const aimed = target !== 0;
          await sample(page, target + off, aimed ? off > 0 ? 'above target' : 'below target' : inside ? 'in tune' : off > 0 ? 'sharp' : 'flat',
            aimed ? Math.abs(Math.round(off)) : undefined);
          const m = await measure(page);
          near(m.pitch, target + off, .4, `${name} marker`);
          if (m.needle !== null) near(m.needle, target + off, 1.5, `${name} needle`);
          assert.equal(m.check, inside, `${name}: the check mark means in tune at ${target + off}`);
        }
        const m = await measure(page);
        near(m.enter[0], target - enterCents, .4, `${name} light band`); near(m.enter[1], target + enterCents, .4, `${name} light band`);
        near(m.stay[0], target - leaveCents, .4, `${name} edge`); near(m.stay[1], target + leaveCents, .4, `${name} edge`);
        // On the dial the number sits outside the arc and on the trail it sits on its line.
        near(m.target, target, .6, `${name} house`);
        if (target) {
          problems.push(...await fit(page, name));
          assert.equal(await page.locator('.tuner-target').getAttribute('aria-valuetext'), '14 cents below the center');
          await page.locator('.tuner-reset').click();
          assert.equal(await page.locator('.tuner-target').getAttribute('aria-valuenow'), '0');
          assert.equal(await page.locator('.tuner-reset').isVisible(), false);
        }
      }
    }
    await sample(page, -48); problems.push(...await fit(page, `${id} ${view} flat`));
    await reviewScreenshot(page.locator('.tuner-body'), { path: `${out}/${id}-${view.toLowerCase()}.png` });
    await page.evaluate(() => [...document.querySelectorAll('.sample-form button')].at(-1).click());
  }
  assert.deepEqual(problems, []);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(id, 'gauges, bands and target passed');
}

async function live({ id, viewport, hasTouch }, view) {
  const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'no-preference' }), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext(), oscillator = context.createOscillator(), gain = context.createGain(), output = context.createMediaStreamDestination();
      gain.gain.value = .2; oscillator.connect(gain).connect(output); oscillator.start(); await context.resume();
      window.play = (cents, from = 440) => { oscillator.frequency.value = from * 2 ** (cents / 1200); };
      window.hush = quiet => { gain.gain.value = quiet ? 0 : .2; };
      return output.stream;
    };
  });
  await page.goto(host.url);
  await page.locator('.tuner-stage[data-layout]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await showView(page, view);
  const target = page.locator('.tuner-target'), now = async () => Number(await target.getAttribute('aria-valuenow'));
  // The drawn house sits under the handle.
  const box = await target.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  const drag = async (dx, dy) => {
    const at = await target.boundingBox(), sx = at.x + at.width / 2, sy = at.y + at.height / 2;
    await page.mouse.move(sx, sy); await page.mouse.down(); await page.mouse.move(sx + dx / 2, sy + dy / 2, { steps: 4 }); await page.mouse.move(sx + dx, sy + dy, { steps: 4 });
    const words = await page.locator('.pitch-feedback').textContent();
    await page.mouse.up();
    return words;
  };
  await page.mouse.click(x, y);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 2, y - 2); await page.mouse.up();
  assert.equal(await now(), 0, 'a tap leaves the target alone');
  const words = view === 'Dial' ? await drag(45, 12) : await drag(0, -25), moved = await now();
  assert.ok(moved > 5 && moved < 40, `${id} ${view}: dragging toward sharp raises the target, ${moved}`);
  assert.match(words, /^Target \+\d+$/, 'the words follow the drag');
  // Far past the end, but inside the window: Firefox reports a pointer sent outside it at the top left.
  const held = await target.boundingBox(), hx = held.x + held.width / 2, hy = held.y + held.height / 2;
  await drag(...(view === 'Dial' ? [viewport.width - 4 - hx, Math.min(250, viewport.height - 4 - hy)] : [0, 4 - hy]));
  assert.equal(await now(), 40, 'the target stops at 40 cents');
  await target.focus();
  for (const [key, value] of [['Home', -40], ['PageUp', -35], ['ArrowUp', -34], ['ArrowLeft', -35], ['End', 40]]) {
    await page.keyboard.press(key); assert.equal(await now(), value, key);
  }
  await page.getByRole('button', { name: /^Reset the target/ }).click();
  assert.equal(await now(), 0);

  // A sharp F♯ for a clarinet barrel. The note stays F♯ and the bottom strip agrees.
  await target.focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('PageUp');
  await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
  const F_SHARP = 440 * 2 ** (-3 / 12), play = (cents, from) => page.evaluate(([cents, from]) => window.play(cents, from), [cents, from]);
  const note = value => page.waitForFunction(value => document.querySelector('.pitch-note').textContent === value, value);
  await page.waitForFunction(() => window.play); await play(32, F_SHARP); await note('F♯4');
  await page.waitForFunction(words => document.querySelector('.pitch-unit').textContent.includes(words), 'above target');
  await play(58, F_SHARP); await page.waitForFunction(() => /^2[78]$/.test(document.querySelector('.pitch-cents').textContent));
  assert.equal(await page.locator('.pitch-note').textContent(), 'F♯4');
  assert.equal(await page.locator('.pitch-feedback').textContent(), 'A little lower.');
  if (await page.locator('.mini-note').count()) assert.equal(await page.locator('.mini-note').first().textContent(), 'F♯4');
  // Changing the view or stopping keeps the target. Leaving the Tuner lets it go.
  const other = view === 'Dial' ? 'Trail' : 'Dial';
  await showView(page, other); await showView(page, view);
  await page.getByRole('button', { name: 'Stop listening', exact: true }).first().click();
  assert.equal(await now(), 30);
  const tools = page.getByRole('navigation', { name: 'tUno tools' });
  await tools.getByRole('link', { name: 'Reference tone', exact: true }).click(); await tools.getByRole('link', { name: 'Tuner', exact: true }).click();
  assert.equal(await now(), 0, 'coming back starts at the center');
  assert.equal(await page.locator('.tuner-reset').isVisible(), false);

  // A pitch on the line between two notes does not flip between them.
  await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
  // A busy computer can lose the sound for a moment. That shows a dash and proves nothing here, so watch another stretch.
  for (let stretch = 1, names = ['—']; names.includes('—'); stretch++) {
    assert.ok(stretch <= 4, 'The note was lost in every stretch');
    await play(44); await note('A4'); await page.waitForTimeout(500);
    await page.evaluate(() => { const node = document.querySelector('.pitch-note'), names = window.names = new Set([node.textContent]); window.naming?.disconnect(); window.naming = new MutationObserver(() => names.add(node.textContent)); window.naming.observe(node, { childList: true, characterData: true, subtree: true }); });
    for (let i = 0; i < 12; i++) { await play(i % 2 ? 44 : 56); await page.waitForTimeout(130); }
    names = await page.evaluate(() => [...window.names]);
    assert.deepEqual(names.filter(name => name !== '—'), ['A4']);
  }
  await play(100); await note('B♭4');
  if (view === 'Trail') {
    assert.ok(await page.locator('.tuner-prints > g').count() >= 2, 'the trail remembers where the pitch was');
    const spot = () => page.locator('.tuner-walker').evaluate(node => node.getAttribute('transform'));
    await page.evaluate(() => window.hush(true)); await page.waitForFunction(() => document.querySelector('.pitch-feedback').textContent === 'Play a note.');
    await page.waitForTimeout(1500);
    const [stood, street] = [await spot(), await page.locator('.tuner-steps').getAttribute('transform')];
    assert.ok(await page.locator('.tuner-walker').isVisible() && await page.locator('.tuner-leash').isVisible(), 'in silence the buddy stands on the path');
    assert.equal(await page.locator('.tuner-friend').isVisible(), false, 'and nobody sits watching');
    assert.equal(await page.locator('.tuner-arrow').isVisible(), false, 'with no pitch there is no reading');
    await page.waitForTimeout(400);
    assert.deepEqual([await spot(), await page.locator('.tuner-steps').getAttribute('transform')], [stood, street], 'nothing moves until the next note');
    assert.ok(await page.locator('.tuner-prints > g').count() >= 2, 'a rest leaves the last notes up');
  }
  await showView(page, other);
  assert.deepEqual(errors, []);
  // The view is remembered.
  await page.reload();
  assert.equal(await page.locator('.tuner-view [aria-pressed=true]').textContent(), other);
  await page.close();
  console.log(id, view, 'dragging, keys, steady notes and leaving passed');
}

/** In both views every place that puts the pitch into words agrees with the house. */
async function wording({ id, viewport, hasTouch }) {
  const page = await browser.newPage({ viewport, hasTouch });
  await page.goto(host.url);
  await page.locator('.tuner-stage[data-layout]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { document.querySelector('#pitch-form').closest('details').open = true; });
  const read = cents => page.evaluate(async cents => {
    const form = document.querySelector('#pitch-form');
    form.querySelector('input').value = String(440 * 2 ** (cents / 1200)); form.requestSubmit();
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const text = name => document.querySelector(name).innerText.replace(/\s+/g, ' ').trim();
    const strip = document.querySelector('.tool-strip .tool-status');
    const inside = node => { const range = document.createRange(); range.selectNodeContents(node); const a = range.getBoundingClientRect(), b = node.getBoundingClientRect(); return a.left >= b.left && a.right <= b.right && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; };
    const box = document.querySelector('.pitch-unit').getBoundingClientRect(), gauge = document.querySelector('.tuner-frame,.tuner-rim').getBoundingClientRect(), hint = document.querySelector('.pitch-feedback').getBoundingClientRect();
    const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    return { big: text('.pitch-detail'), hint: text('.pitch-feedback'), strip: strip?.textContent, fits: !strip || !strip.checkVisibility() || inside(strip), clear: apart(box, gauge) && apart(box, hint) && box.right <= innerWidth, spoken: text('#pitch-result') };
  }, cents);
  const rows = {
    15: [[0, '15 cents below target', 'A little higher.'], [12, '3 cents below target', 'Right there.'], [15, 'On target', 'Right there.'], [19, '4 cents above target', 'Right there.'], [40, '25 cents above target', 'A little lower.']],
    '-15': [[0, '15 cents above target', 'A little lower.'], [-15, 'On target', 'Right there.'], [-16, '1 cent below target', 'Right there.'], [-40, '25 cents below target', 'A little higher.']],
    40: [[-5, '45 cents below target', 'A little higher.'], [40, 'On target', 'Right there.']],
  };
  for (const view of ['Dial', 'Trail']) {
    await showView(page, view);
    for (const [target, readings] of Object.entries(rows)) {
      const reset = page.getByRole('button', { name: /^Reset the target/ });
      if (await reset.isVisible()) await reset.click();
      await aim(page, Number(target));
      for (const [cents, words, hint] of readings) {
        const said = await read(cents), name = `${id} ${view}: house ${target}, note ${cents}`;
        assert.equal(said.big, words, name); assert.equal(said.hint, hint, `${name} hint`);
        assert.equal(said.strip, words === 'On target' ? 'A4 On target' : `A4 · ${words.replace(/ cents?/, '¢')}`, `${name} strip`);
        assert.ok(said.spoken.endsWith(words), `${name} spoken: ${said.spoken}`);
        assert.ok(said.fits && said.clear, `${name}: the words fit ${JSON.stringify(said)}`);
      }
    }
    await page.getByRole('button', { name: /^Reset the target/ }).click();
    for (const [cents, big, strip] of [[0, '0 cents · in tune', 'A4 · 0.0¢'], [30, '30 cents sharp', 'A4 · +30.0¢'], [-30, '30 cents flat', 'A4 · −30.0¢']]) {
      const said = await read(cents); assert.equal(said.big, big); assert.equal(said.strip, strip);
    }
  }
  await page.close();
}

/** A tipped head stays on its shoulders: whatever shows of the neck's top edge is under the head. */
async function joined(theme) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.addInitScript(() => {
    localStorage.setItem('tuno.buddy.v1', 'Ollie');
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext(), oscillator = context.createOscillator(), output = context.createMediaStreamDestination();
      oscillator.connect(output); oscillator.start(); await context.resume();
      window.play = cents => { oscillator.frequency.value = 440 * 2 ** (cents / 1200); };
      return output.stream;
    };
  });
  await page.goto(`${host.url}?theme=${theme}`);
  await page.locator('.tuner-mic').click();
  await page.waitForFunction(() => window.play);
  for (const cents of [-45, 45]) {
    await page.evaluate(cents => window.play(cents), cents);
    await page.waitForTimeout(1600);
    const bare = await page.evaluate(() => {
      const svg = document.querySelector('.tuner-friend .pitch-dog > svg'), find = end => [...svg.querySelectorAll('[id]')].find(node => node.id.toLowerCase().endsWith(end));
      // Classic Ollie's outlines are drawn once and used for both his coat and its shading.
      const outlines = root => (root.matches('path') ? [root] : [...root.querySelectorAll('path, use')]).filter(node => node.checkVisibility() && !node.closest('defs, clipPath'))
        .map(node => ({ shape: node.matches('use') ? svg.querySelector(node.getAttribute('href')) : node, place: node.getScreenCTM() }))
        .filter(({ place }) => Math.abs(place.a * place.d - place.b * place.c) > 1e-6);
      const [{ shape: path, place }] = outlines(find('-torso')), head = outlines(find('-head'));
      const length = path.getTotalLength(), points = Array.from({ length: 400 }, (_, i) => path.getPointAtLength(length * i / 400));
      const top = Math.min(...points.map(p => p.y));
      return points.filter(p => p.y < top + 6).filter(p => {
        const at = new DOMPoint(p.x, p.y).matrixTransform(place);
        return !head.some(({ shape, place }) => shape.isPointInFill(at.matrixTransform(place.inverse())));
      }).length;
    });
    assert.equal(bare, 0, `Ollie's head covers the top of his neck at ${cents} cents in ${theme}`);
  }
  await page.close();
  console.log('Ollie stays joined at the neck in', theme);
}

/** The nose is the tip of the needle: however he turns and walks, it stays level with the arrow on the scale. */
async function nose(buddy, reducedMotion) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion }), name = `${buddy}, ${reducedMotion}`;
  await page.addInitScript(buddy => {
    localStorage.setItem('tuno.buddy.v1', buddy);
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext(), oscillator = context.createOscillator(), output = context.createMediaStreamDestination();
      oscillator.connect(output); oscillator.start(); await context.resume();
      window.slide = () => { const t = context.currentTime; for (let i = 0; i < 6; i++) oscillator.frequency.linearRampToValueAtTime(440 * 2 ** ((i % 2 ? 45 : -45) / 1200), t + .3 + i * .7); };
      return output.stream;
    };
  }, buddy);
  await page.goto(host.url);
  await page.locator('.tuner-mic').click();
  await page.waitForFunction(() => window.slide);
  await showView(page, 'Trail');
  await page.waitForTimeout(800);
  const seen = await page.evaluate(() => new Promise(resolve => {
    const frames = [], end = performance.now() + 3600; let blank = 0, settled = 0; window.slide();
    const look = () => {
      const walker = document.querySelector('.tuner-walker'), marker = document.querySelector('.tuner-arrow');
      // On a busy computer the reading can drop out for long enough to be a rest. The buddy may then walk over again.
      const now = performance.now(), heard = document.querySelector('.pitch-note').textContent !== '—';
      if (!heard) blank ||= now;
      else if (blank) { if (now - blank > 200) settled = now + 600; blank = 0; }
      if (heard && now > settled && walker?.getBoundingClientRect().width && marker?.getBoundingClientRect().width) {
        const nose = walker.querySelector('.tuner-nose'), m = nose.getScreenCTM(), shape = nose.getBBox(), tip = new DOMPoint(shape.x + shape.width, 0).matrixTransform(m), box = marker.getBoundingClientRect();
        frames.push({ x: tip.x, y: tip.y, off: tip.y - (box.top + box.bottom) / 2, turn: Math.atan2(m.b, m.a) * 180 / Math.PI, feet: walker.querySelector('.tuner-paws--a')?.getAttribute('transform') ?? '' });
      }
      performance.now() < end ? requestAnimationFrame(look) : resolve(frames);
    };
    look();
  }));
  const range = key => Math.max(...seen.map(frame => frame[key])) - Math.min(...seen.map(frame => frame[key]));
  // A busy renderer can drop frames. Require actual travel with the changing pitch,
  // including in reduced motion where a frozen drawing would also have zero turn.
  assert.ok(range('y') > 20, `${name}: the nose followed the pitch over ${range('y')}px`);
  assert.ok(reducedMotion === 'reduce' ? range('turn') === 0 : range('turn') > 4, `${name} turns: ${range('turn')} over ${seen.length} frames`);
  assert.ok(range('x') < .6, `${name}: the nose stays at one distance, not ${range('x')}`);
  assert.ok(Math.max(...seen.map(frame => Math.abs(frame.off))) < 1, `${name}: the nose is level with the arrow`);
  const poses = new Set(seen.map(frame => frame.feet)).size;
  if (buddy !== 'Ollie') assert.ok(reducedMotion === 'reduce' ? poses === 1 : poses > 5, `${name}: ${poses} foot positions`);
  await page.close();
  console.log('The nose stays on the pitch for', name);
}

/** The buddy on the Trail stands at the last note, whichever view heard it, and a fresh microphone starts them at the target. */
async function remembers() {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext(), oscillator = context.createOscillator(), gain = context.createGain(), output = context.createMediaStreamDestination();
      gain.gain.value = 0; oscillator.connect(gain).connect(output); oscillator.start(); await context.resume();
      window.play = cents => { gain.gain.value = cents === null ? 0 : .2; if (cents !== null) oscillator.frequency.value = 440 * 2 ** (cents / 1200); };
      return output.stream;
    };
  });
  await page.goto(host.url);
  const mic = page.locator('.tuner-mic'), quiet = () => page.waitForFunction(() => document.querySelector('.pitch-feedback').textContent === 'Play a note.');
  const play = async (cents, words) => {
    await page.evaluate(cents => window.play(cents), cents);
    await (cents === null ? quiet() : page.waitForFunction(words => document.querySelector('.pitch-unit').textContent.includes(words) && Number(document.querySelector('.pitch-cents').textContent) >= 39, words));
    await page.waitForTimeout(700);
  };
  // Cents above the middle of the street, from the nose and the marks on the scale.
  const stands = () => page.evaluate(() => {
    const nose = document.querySelector('.tuner-walker .tuner-nose'), shape = nose.getBBox(), y = new DOMPoint(shape.x + shape.width, 0).matrixTransform(nose.getScreenCTM()).y;
    const mark = cents => { const box = document.querySelector(`.tuner-tick[data-cents="${cents}"]`).getBoundingClientRect(); return (box.top + box.bottom) / 2; };
    return (mark(0) - y) / (mark(0) - mark(50)) * 50;
  });
  await showView(page, 'Trail'); await mic.click(); await quiet();
  await play(40, 'sharp'); await play(null); near(await stands(), 40, 2, 'the last note, heard on the Trail');
  await showView(page, 'Dial'); await play(-40, 'flat'); await play(null);
  await showView(page, 'Trail'); near(await stands(), -40, 2, 'the last note, heard on the Dial');
  await showView(page, 'Dial'); await mic.click(); await page.waitForFunction(() => !document.querySelector('.tuner-stage').hasAttribute('data-live'));
  await mic.click(); await quiet();
  await showView(page, 'Trail'); near(await stands(), 0, 1, 'a fresh microphone');
  await page.close();
  console.log('The buddy remembers the last note in both views');
}

/** Hiding the buddy takes away only the buddy. Everything that shows the pitch is there in both, at every step. */
async function hidden(id, view, reducedMotion) {
  const { viewport, hasTouch } = profiles.find(profile => profile.id === id), page = await browser.newPage({ viewport, hasTouch, reducedMotion }), name = `${id} ${view}, ${reducedMotion}`;
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext(), oscillator = context.createOscillator(), gain = context.createGain(), output = context.createMediaStreamDestination();
      gain.gain.value = 0; oscillator.connect(gain).connect(output); oscillator.start(); await context.resume();
      window.play = cents => { gain.gain.value = cents === null ? 0 : .2; if (cents !== null) oscillator.frequency.value = 440 * 2 ** (cents / 1200); };
      return output.stream;
    };
  });
  await page.goto(host.url);
  await showView(page, view);
  await page.locator('.wake-uno-button').click();
  await page.waitForFunction(() => window.play);
  const dog = page.locator('#view-tuner .buddy-toggle');
  const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  // Which parts can be seen, and how many cents above the middle of the street the pointer is.
  // A busy computer can drop the note for a moment, and the arrow rightly goes with it. So look while it is heard, in one go.
  const look = (cents, words) => page.evaluate(async ([cents, words]) => {
    const heard = () => cents === null ? document.querySelector('.pitch-feedback').textContent === 'Play a note.'
      : document.querySelector('.pitch-unit').textContent.includes(words) && Math.abs(Number(document.querySelector('.pitch-cents').textContent.replace('−', '-')) - Math.abs(cents)) <= 1;
    for (const end = performance.now() + 8000; !heard(); await new Promise(requestAnimationFrame)) if (performance.now() > end) throw Error(`The tuner lost the note at ${cents}`);
    const find = name => document.querySelector(`.tuner-stage .${name}`), seen = name => { const node = find(name), box = node?.getBoundingClientRect(); return !!node?.checkVisibility() && box.width + box.height > 0; };
    const parts = ['tuner-needle', 'tuner-leash-cord', 'tuner-arrow', 'tuner-coin-check', 'tuner-line', 'tuner-trace', 'tuner-prints', 'tuner-houses', 'tuner-slab', 'tuner-home', 'hold-progress'].filter(seen);
    const tick = cents => { const box = find(`tuner-tick[data-cents="${cents}"]`).getBoundingClientRect(); return (box.top + box.bottom) / 2; };
    const tip = (seen('tuner-point') ? find('tuner-point') : find('tuner-nose')), box = tip?.getBBox(), at = tip && new DOMPoint(box.x + box.width, tip.matches('.tuner-point') ? box.y + box.height / 2 : 0).matrixTransform(tip.getScreenCTM());
    return { parts, stands: at ? (tick(0) - at.y) / (tick(0) - tick(50)) * 50 : null, buddy: seen('tuner-walker') || seen('tuner-friend'), pointer: seen('tuner-point') || seen('tuner-needle') };
  }, [cents, words]);
  for (const [cents, words] of [[null, ''], [1, 'in tune'], [32, 'sharp'], [-28, 'flat'], [null, ''], [40, 'sharp']]) {
    await page.evaluate(cents => window.play(cents), cents);
    await page.waitForFunction(([cents, words]) => cents === null ? document.querySelector('.pitch-feedback').textContent === 'Play a note.'
      : document.querySelector('.pitch-unit').textContent.includes(words) && Math.abs(Number(document.querySelector('.pitch-cents').textContent.replace('−', '-')) - Math.abs(cents)) <= 1, [cents, words]);
    await page.waitForTimeout(900);
    // The first print comes with the first steps, not with the first sound.
    if (view === 'Trail' && words === 'in tune') await page.waitForFunction(() => document.querySelectorAll('.tuner-prints > g').length >= 2);
    const step = `${name} at ${cents ?? 'silence'}`, shown = await look(cents, words);
    await dog.click(); await frame();
    const alone = await look(cents, words);
    await dog.click(); await frame();
    assert.ok(shown.buddy && !alone.buddy, `${step}: only the buddy goes`);
    assert.deepEqual(alone.parts, shown.parts, `${step}: hiding the buddy keeps every part`);
    assert.equal(alone.parts.includes('tuner-coin-check'), words === 'in tune', `${step}: the check mark means in tune`);
    if (view === 'Trail') {
      assert.ok(alone.pointer && alone.parts.includes('tuner-leash-cord'), `${step}: a pointer is on the leash`);
      assert.equal(alone.parts.includes('tuner-arrow'), cents !== null && words !== 'in tune', `${step}: the arrow shows a pitch off the target`);
      near(alone.stands, shown.stands, 1.5, `${step}: the pointer is where the nose was`);
      if (cents !== null) near(alone.stands, cents, 1.5, `${step}: the pointer is at the pitch`);
    } else assert.equal(alone.pointer, cents !== null, `${step}: the needle shows a pitch`);
  }
  await page.close();
  console.log('Hiding the buddy keeps the rest of', name);
}

try {
  // A few pages at a time keeps the microphone timing honest.
  const jobs = profiles.map(profile => () => atEverySize(profile));
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  // Firefox delivers one page's mouse to the others open beside it, so these take turns.
  for (const id of ['chromebook', 'phone']) for (const view of ['Dial', 'Trail']) await live(profiles.find(profile => profile.id === id), view);
  const rest = [...profiles];
  await Promise.all(Array.from({ length: 4 }, async () => { while (rest.length) await wording(rest.shift()); }));
  console.log('Words measured from the house passed');
  await remembers();
  for (const [id, view, motion] of [['chromebook', 'Trail', 'no-preference'], ['phone', 'Trail', 'reduce'], ['phone', 'Dial', 'no-preference']]) await hidden(id, view, motion);
  for (const theme of ['sunny', 'classic']) await joined(theme);
  for (const [buddy, motion] of [['Uno', 'no-preference'], ['Uno', 'reduce'], ['Ollie', 'no-preference'], ['Squirrels', 'no-preference'], ['Squirrels', 'reduce']]) await nose(buddy, motion);
} finally {
  await browser.close();
  await host.close();
}
