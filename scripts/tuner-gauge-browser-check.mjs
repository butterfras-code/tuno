import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
import { TUNER_ACCURACIES } from '../src/music/tool-options.ts';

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
  const button = page.locator('.tuner-view');
  if (await button.textContent() !== `View: ${name}`) await button.click();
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
/** Everything in cents from the note's center, read from the drawn ticks alone. */
const measure = page => page.evaluate(() => {
  const stage = document.querySelector('.tuner-stage'), dial = stage.dataset.view === 'dial';
  const point = (path, at) => { const p = path.getPointAtLength(at * path.getTotalLength()); return new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM()); };
  const tick = cents => { const path = stage.querySelector(`.tuner-tick[data-cents="${cents}"]`), a = point(path, 0), b = point(path, 1); return { a, b }; };
  let read;
  if (dial) {
    // The two outer ticks point at the dial's center, so an angle between them is a number of cents.
    const [l, r] = [tick(-50), tick(50)], cross = (p, q) => p.x * q.y - p.y * q.x;
    const d1 = { x: l.b.x - l.a.x, y: l.b.y - l.a.y }, d2 = { x: r.b.x - r.a.x, y: r.b.y - r.a.y };
    const t = cross({ x: r.a.x - l.a.x, y: r.a.y - l.a.y }, d2) / cross(d1, d2), center = { x: l.a.x + d1.x * t, y: l.a.y + d1.y * t };
    const angle = p => Math.atan2(p.x - center.x, center.y - p.y), edge = angle(r.b);
    read = p => angle(p) / edge * 50;
  } else {
    const top = tick(50).a.y, bottom = tick(-50).a.y;
    read = p => 50 - (p.y - top) / (bottom - top) * 100;
  }
  const middle = node => { const box = node.getBoundingClientRect(); return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }; };
  const band = name => {
    const node = stage.querySelector(name);
    if (dial) return [read(point(node, 0)), read(point(node, 1))];
    const box = node.getBoundingClientRect();
    return [read({ y: box.bottom }), read({ y: box.top })];
  };
  const visible = node => node && node.getBoundingClientRect().width > 0;
  const mark = stage.querySelector(dial ? '.tuner-coin-group .tuner-coin' : '.tuner-nose');
  return {
    pitch: read(middle(mark)),
    needle: dial ? read(point(stage.querySelector('.tuner-needle'), .5)) : null,
    enter: band(dial ? '.tuner-enter' : '.tuner-walk'), stay: band(dial ? '.tuner-stay' : '.tuner-walk-edge'),
    target: read(middle(stage.querySelector('.tuner-plate'))),
    check: visible(stage.querySelector('.tuner-coin-check')), words: document.querySelector('.pitch-unit').textContent,
  };
});
const near = (actual, expected, by, message) => assert.ok(Math.abs(actual - expected) <= by, `${message}: ${actual.toFixed(2)}, not ${expected}`);

/** Words, scale and controls stay on the stage, apart from each other and within reach. */
const fit = (page, label) => page.evaluate(label => {
  const problems = [], stage = document.querySelector('.tuner-stage').getBoundingClientRect();
  const box = node => node.getBoundingClientRect(), shown = node => node && !node.closest('[hidden]') && box(node).width > 0;
  const words = ['.pitch-note', '.pitch-cents', '.pitch-unit', '.pitch-feedback'].map(name => document.querySelector(name)).filter(node => shown(node) && node.textContent);
  const range = node => { const r = document.createRange(); r.selectNodeContents(node); return r.getBoundingClientRect(); };
  const hit = (a, b, slack = 1) => a.left < b.right - slack && b.left < a.right - slack && a.top < b.bottom - slack && b.top < a.bottom - slack;
  for (const word of words) {
    const r = range(word);
    if (r.left < stage.left || r.right > stage.right) problems.push(`${word.className} leaves the stage`);
    if (r.right > innerWidth || r.left < 0) problems.push(`${word.className} leaves the screen`);
  }
  const scale = [...document.querySelectorAll('.tuner-rim,.tuner-frame')].map(box)[0];
  const extras = ['.wake-uno-button', '.tuner-reset', '.hold-caption'].map(name => document.querySelector(name)).filter(shown);
  for (const node of extras) if (hit(box(node), scale, 6) && scale.width < stage.width * .8) problems.push(`${node.className} covers the scale`);
  const [wake, reset] = ['.wake-uno-button', '.tuner-reset'].map(name => document.querySelector(name));
  if (shown(wake) && shown(reset) && hit(box(wake), box(reset))) problems.push('Reset covers Wake');
  for (const word of words) for (const node of extras) if (hit(range(word), box(node), 6)) problems.push(`${node.className} covers ${word.className}`);
  const options = [...document.querySelectorAll('.tuner-options button')].filter(shown);
  for (const button of options) if (button.scrollWidth > button.clientWidth + 1) problems.push(`${button.textContent} is cut off`);
  if (document.documentElement.scrollWidth > innerWidth) problems.push('sideways scrolling');
  return problems.map(problem => `${label}: ${problem}`);
}, label);

async function atEverySize({ id, viewport, hasTouch }) {
  const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'reduce' }), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(host.url);
  await page.locator('.tuner-stage[data-layout]').waitFor();
  await page.evaluate(() => { document.querySelector('#pitch-form').closest('details').open = true; return document.fonts.ready; });
  const problems = await fit(page, `${id} asleep`);
  for (const view of ['Dial', 'Trail']) {
    await showView(page, view);
    for (const { label, enterCents, leaveCents } of TUNER_ACCURACIES) {
      await choose(page, label);
      for (const target of label === 'INT' ? [0, -14] : [0]) {
        await page.locator('.tuner-target').focus();
        for (let i = 0; i < -target; i++) await page.keyboard.press('ArrowDown');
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
    await page.locator('.tuner-body').screenshot({ path: `${out}/${id}-${view.toLowerCase()}.png` });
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
  await page.locator('.tuner-view').click(); await page.locator('.tuner-view').click();
  await page.getByRole('button', { name: 'Stop listening', exact: true }).first().click();
  assert.equal(await now(), 30);
  const tools = page.getByRole('navigation', { name: 'tUno tools' });
  await tools.getByRole('link', { name: 'Reference tone', exact: true }).click(); await tools.getByRole('link', { name: 'Tuner', exact: true }).click();
  assert.equal(await now(), 0, 'coming back starts at the center');
  assert.equal(await page.locator('.tuner-reset').isVisible(), false);

  // A pitch on the line between two notes does not flip between them.
  await page.getByRole('button', { name: 'Start listening', exact: true }).first().click();
  await note('A4'); await play(44); await page.waitForTimeout(500);
  await page.evaluate(() => { window.names = new Set(); const node = document.querySelector('.pitch-note'); window.names.add(node.textContent); new MutationObserver(() => window.names.add(node.textContent)).observe(node, { childList: true, characterData: true, subtree: true }); });
  for (let i = 0; i < 12; i++) { await play(i % 2 ? 44 : 56); await page.waitForTimeout(130); }
  assert.deepEqual(await page.evaluate(() => [...window.names]), ['A4']);
  await play(100); await note('B♭4');
  if (view === 'Trail') {
    assert.ok(await page.locator('.tuner-prints > g').count() >= 2, 'the trail remembers where the pitch was');
    await page.evaluate(() => window.hush(true)); await page.locator('.tuner-walker').waitFor({ state: 'hidden' });
    assert.ok(await page.locator('.tuner-prints > g').count() >= 2, 'a rest leaves the last notes up');
  }
  await page.locator('.tuner-view').click();
  assert.deepEqual(errors, []);
  // The view is remembered.
  await page.reload();
  assert.equal(await page.locator('.tuner-view').textContent(), `View: ${view === 'Dial' ? 'Trail' : 'Dial'}`);
  await page.close();
  console.log(id, view, 'dragging, keys, steady notes and leaving passed');
}

/** In both views every place that puts the pitch into words agrees with the house. */
async function wording({ id, viewport, hasTouch }, view) {
  const page = await browser.newPage({ viewport, hasTouch });
  await page.goto(host.url);
  await page.locator('.tuner-stage[data-layout]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await showView(page, view);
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
  for (const [target, readings] of Object.entries(rows)) {
    const reset = page.getByRole('button', { name: /^Reset the target/ });
    if (await reset.isVisible()) await reset.click();
    await page.locator('.tuner-target').focus();
    for (let i = 0; i < Math.abs(target); i++) await page.keyboard.press(target > 0 ? 'ArrowUp' : 'ArrowDown');
    await page.waitForFunction(value => document.querySelector('.tuner-target').getAttribute('aria-valuenow') === value, String(+target));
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
      const svg = document.querySelector('.tuner-friend .pitch-dog > svg'), find = end => [...svg.querySelectorAll('[id]')].find(node => node.id.endsWith(end));
      const torso = find('-Torso'), path = torso.matches('path') ? torso : torso.querySelector('path'), head = [...find('-Head').querySelectorAll('path')];
      const length = path.getTotalLength(), points = Array.from({ length: 400 }, (_, i) => path.getPointAtLength(length * i / 400));
      const top = Math.min(...points.map(p => p.y));
      return points.filter(p => p.y < top + 6).filter(p => {
        const at = new DOMPoint(p.x, p.y).matrixTransform(path.getScreenCTM());
        return !head.some(shape => shape.isPointInFill(at.matrixTransform(shape.getScreenCTM().inverse())));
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
    const frames = [], end = performance.now() + 3600; window.slide();
    const look = () => {
      const walker = document.querySelector('.tuner-walker'), marker = document.querySelector('.tuner-arrow');
      if (walker?.getBoundingClientRect().width && marker?.getBoundingClientRect().width) {
        const nose = walker.querySelector('.tuner-nose'), m = nose.getScreenCTM(), shape = nose.getBBox(), tip = new DOMPoint(shape.x + shape.width, 0).matrixTransform(m), box = marker.getBoundingClientRect();
        frames.push({ x: tip.x, off: tip.y - (box.top + box.bottom) / 2, turn: Math.atan2(m.b, m.a) * 180 / Math.PI, feet: walker.querySelector('.tuner-paws--a')?.getAttribute('transform') ?? '' });
      }
      performance.now() < end ? requestAnimationFrame(look) : resolve(frames);
    };
    look();
  }));
  const range = key => Math.max(...seen.map(frame => frame[key])) - Math.min(...seen.map(frame => frame[key]));
  assert.ok(seen.length > 30 && (reducedMotion === 'reduce' ? range('turn') === 0 : range('turn') > 4), `${name} turns: ${range('turn')} over ${seen.length} frames`);
  assert.ok(range('x') < .6, `${name}: the nose stays at one distance, not ${range('x')}`);
  assert.ok(Math.max(...seen.map(frame => Math.abs(frame.off))) < 1, `${name}: the nose is level with the arrow`);
  const poses = new Set(seen.map(frame => frame.feet)).size;
  if (buddy !== 'Ollie') assert.ok(reducedMotion === 'reduce' ? poses === 1 : poses > 5, `${name}: ${poses} foot positions`);
  await page.close();
  console.log('The nose stays on the pitch for', name);
}

try {
  // A few pages at a time keeps the microphone timing honest.
  const jobs = profiles.map(profile => () => atEverySize(profile));
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  // Firefox delivers one page's mouse to the others open beside it, so these take turns.
  for (const id of ['chromebook', 'phone']) for (const view of ['Dial', 'Trail']) await live(profiles.find(profile => profile.id === id), view);
  const rest = profiles.flatMap(profile => ['Dial', 'Trail'].map(view => [profile, view]));
  await Promise.all(Array.from({ length: 4 }, async () => { while (rest.length) await wording(...rest.shift()); }));
  console.log('Words measured from the house passed');
  for (const theme of ['sunny', 'classic']) await joined(theme);
  for (const [buddy, motion] of [['Uno', 'no-preference'], ['Uno', 'reduce'], ['Ollie', 'no-preference']]) await nose(buddy, motion);
} finally {
  await browser.close();
  await host.close();
}
