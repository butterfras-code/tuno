import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { adjustHand, hand, handFits, handSizes } from './hand-stage-helpers.mjs';
import { choosePreset } from './notes-setup-helpers.mjs';
import { hostBuild } from './test-host.mjs';
import { warmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';

// "Move my hand" in the middle of every activity with fingering pads. The hand decides where the pads go, the activity
// waits exactly as it was, and nothing done on the hand screen can be scored.
// node scripts/notes-move-hand-browser-check.mjs [part of a scene name]
const engine = process.env.TUNO_BROWSER || 'chromium', only = process.argv[2] ?? '';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild(), output = `dist/validation/move-hand-${engine}`;
await mkdir(output, { recursive: true });
const errors = [], failures = [], scenes = [];
const sizes = { ...handSizes, tablet: [1024, 768], phone320: [320, 568], class: [1920, 1080] };


/** Fingers across the bottom, or down a side. The thumb of a horn hand sits below its index finger. */
function spots(instrument, [w, h], where = 'bottom') {
  const count = ['trumpet-bb', 'horn-f'].includes(instrument) ? 3 : 4, gap = Math.min(82, (Math.min(w, 1000) - 100) / count), rise = [0, -18, -16, 6];
  if (where === 'bottom') {
    const middle = w > h ? w * .68 : w / 2, list = Array.from({ length: count }, (_, i) => [middle + (i - (count - 1) / 2) * gap, h * .76 + rise[i]]);
    return instrument === 'horn-f' ? [...list.reverse(), [list[0][0] + 30, Math.min(h - 26, h * .76 + 78)]] : list;
  }
  const step = Math.min(80, (h - 130) / count), x = i => where === 'right' ? w - 74 + rise[i] : 74 - rise[i];
  const list = Array.from({ length: count }, (_, i) => [x(i), h * .56 + (i - (count - 1) / 2) * step]);
  // A left hand's index finger and thumb are at the top on the right side, and at the bottom on the left.
  if (instrument === 'horn-f') return where === 'right' ? [...list, [w - 30, list[0][1] - 62]] : [...list.reverse(), [30, list[0][1] + 62]];
  return list;
}
async function open(size, { instrument = 'trumpet-bb', touch = size !== 'keys' && size !== 'class', path = '/notes/', stored = {} } = {}) {
  const [width, height] = sizes[size];
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, ...(touch && engine === 'chromium' ? { isMobile: true } : {}), reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(stored => { if (!sessionStorage.ready) { sessionStorage.ready = '1'; for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value); } },
    { 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': instrument, 'tunotes:fingering-tip-dismissed': 'true', ...stored });
  await page.goto(new URL(path, host.url).href);
  const h = await hand(page, warmUpLesson(instrument), touch, engine, output);
  h.size = sizes[size]; h.instrument = instrument;
  h.choose = async () => { // Notes this instrument can finger.
    if (['trumpet-bb', 'horn-f'].includes(instrument)) return;
    const strings = instrument === 'violin', id = `${strings ? 'violin' : 'euphonium'}-starter`;
    if (!path.includes('game=')) { await choosePreset(page, id); return chooseInput(); }
    await page.getByRole('button', { name: 'Choose notes', exact: true }).click(); const picker = page.locator('.range-picker-dialog[open]');
    await picker.getByRole('button', { name: `${strings ? 'Orchestra' : 'Band'} instruments`, exact: true }).click();
    await picker.getByRole('button', { name: strings ? 'Violin' : 'Euphonium (bass clef)', exact: true }).click();
    await picker.locator(`[data-preset-id="${id}"]`).click();
    if (path.includes('yard')) await picker.getByRole('button', { name: 'Keep this range', exact: true }).click();
    await chooseInput();
  };
  const chooseInput = async () => {
    await page.getByRole('button', { name: /^Input method:/ }).filter({ visible: true }).click(); const input = page.getByRole('dialog', { name: 'Answer with' });
    await input.locator('[data-input-tile="instrument"]').click(); await input.locator(`[data-instrument="${instrument}"]`).click(); await input.getByRole('button', { name: 'Close input options' }).click();
  };
  h.frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  h.move = async () => { await page.locator('.fingering-panel:visible').getByRole('button', { name: 'Move my hand', exact: true }).click(); await page.locator('.hand-first').waitFor(); await h.wait(200); };
  h.done = async (label = 'Done') => { await h.tap(label); await page.locator('.hand-first').waitFor({ state: 'detached' }); await h.frames(); };
  h.pads = selector => page.locator(selector).evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width]; }));
  h.valves = () => h.pads('.fingering-panel:not([hidden]) .fingering-valve');
  h.place = async (where = 'bottom') => { await h.move(); await h.phase('rest'); await h.hand(spots(instrument, h.size, where)); await h.says(/^Try your/); return h.pads('.hand-valve'); };
  /** The pads as they are in the activity: large enough, on screen, apart, touchable, and over nothing else. */
  h.fits = async (over = []) => {
    const problems = await page.evaluate(over => {
      const root = document.querySelector('.fingering-panel:not([hidden]) .fingering-input'), pads = [...root.querySelectorAll('.fingering-valve')], out = [];
      const boxes = pads.map(node => node.getBoundingClientRect()), others = over.flatMap(selector => [...document.querySelectorAll(selector)]).filter(node => node.checkVisibility({ visibilityProperty: true })).map(node => [node.className || node.textContent, node.getBoundingClientRect()]);
      boxes.forEach((a, i) => {
        if (a.width < 47.9) out.push(`pad ${i} is ${a.width}`);
        if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(`pad ${i} is off the screen`);
        if (!document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2)?.closest('.fingering-valve')) out.push(`pad ${i} is covered`);
        for (const [name, b] of [...boxes.slice(i + 1).map((b, j) => [`pad ${i + j + 1}`, b]), ...others]) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`pad ${i} covers ${name}`);
      });
      return out;
    }, over);
    assert.deepEqual(problems, []);
  };
  return h;
}
const scene = (title, size, run, options) => { if (`${size} ${title}`.includes(only)) scenes.push(async () => {
  let h; const from = performance.now();
  try { h = await open(size, options); await run(h); await h.page.context().close(); console.log(`${engine}: ${size} ${title} passed. ${Math.round(performance.now() - from)} ms`); }
  catch (error) { failures.push(error); console.error(`${engine}: ${size} ${title} FAILED. ${error.stack}`); await h?.shot(`FAILED-${size}-${title}`).catch(() => {}); await h?.page.context().close(); }
}); };
const close = (a, b, within = 1.5) => assert.ok(a.length === b.length && a.every(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1]) <= within), JSON.stringify({ a, b }));
const order = (pads, axis) => pads.slice(0, 3).map(p => p[axis]).every((v, i, all) => !i || v > all[i - 1]) ? 'up' : 'down';

// ---- Practice
const practice = async h => {
  const { page } = h; await h.choose(); await page.locator('#notes-practice .start-split-main').click();
  await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor(); if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await page.locator('.practice-play .fingering-input[data-docked]').waitFor(); await h.frames();
};
const counts = h => h.page.locator('#practice-counts').innerText(), prompt = h => h.page.locator('.practice-play .notehead').first().getAttribute('transform');
for (const size of ['tall', 'wide', 'small', 'fold', 'phone320', 'tablet']) for (const instrument of ['trumpet-bb', 'horn-f', 'euphonium-4', 'violin']) scene(`Practice ${instrument}`, size, async h => {
  await practice(h); const before = await prompt(h), first = await h.valves(); await h.shot(`practice-${size}-${instrument}-0`);
  const preview = await h.place(); await h.shot(`practice-${size}-${instrument}-1-hand`);
  await h.hold('1'); await h.wait(60); assert.equal(await h.page.locator('.hand-valve').first().getAttribute('aria-pressed'), 'true'); await h.wait(450); await h.let('1');
  await h.done(); const now = await h.valves(); await h.shot(`practice-${size}-${instrument}-2`);
  close(now, preview); await h.fits(['.staff-panel', '.practice-play-header', '.fingering-actions', '.control-row']); assert.ok(first.some((p, i) => Math.hypot(p[0] - now[i][0], p[1] - now[i][1]) > 3), 'the hand moved them');
  assert.equal(await prompt(h), before); assert.match(await counts(h), /0 attempts/); assert.ok(await h.page.getByRole('button', { name: 'Pause', exact: true }).isVisible(), 'running again');
  assert.equal((await handFits(h.page)).length, 1); await h.wait(500); assert.match(await counts(h), /0 attempts/);
}, { instrument });
scene('Practice, a side', 'tall', async h => { await practice(h); const preview = await h.place('right'); await h.done(); close(await h.valves(), preview); await h.fits(['.staff-panel']); assert.equal(await h.page.locator('.fingering-input').getAttribute('data-docked'), 'right'); });
scene('Practice, violin on either side', 'tall', async h => { await practice(h); for (const where of ['left', 'right']) { const preview = await h.place(where); await h.done(); close(await h.valves(), preview); assert.equal(order(await h.valves(), 1), 'up', 'index at the top (B04)'); } }, { instrument: 'violin' });
scene('Practice, Swap', 'tall', async h => { await practice(h); const preview = await h.place(); await h.tap('Swap 1 and 3'); await h.wait(100); const swapped = await h.pads('.hand-valve'); close(swapped, [...preview].reverse()); await h.done(); close(await h.valves(), swapped); });
scene('Practice, Cancel and Back change nothing', 'tall', async h => {
  await practice(h); const before = await h.valves(); await h.place(); await h.done('Cancel'); close(await h.valves(), before); assert.deepEqual(await handFits(h.page), []);
  await h.move(); await h.wait(1100); await h.page.evaluate(() => document.querySelector('.hand-first').dispatchEvent(new Event('cancel', { cancelable: true }))); await h.page.locator('.hand-first').waitFor({ state: 'detached' });
  assert.ok(await h.page.getByRole('button', { name: 'Pause', exact: true }).isVisible());
});
scene('Practice, paused stays paused', 'tall', async h => { await practice(h); await h.page.getByRole('button', { name: 'Pause', exact: true }).click(); const preview = await h.place(); await h.done(); assert.ok(await h.page.getByRole('button', { name: 'Resume', exact: true }).isVisible()); close(await h.valves(), preview); });
scene('Practice, the newest hand wins after a reload', 'tall', async h => {
  await practice(h); await h.place(); await h.done(); const latest = await h.place('right'); await h.done(); close(await h.valves(), latest);
  await h.page.reload(); await practice(h); close(await h.valves(), latest); assert.equal((await handFits(h.page)).length, 1);
});
scene('Practice, Adjust', 'small', async h => {
  await practice(h); const automatic = await h.valves(); await h.place(); await h.tap('Adjust size and spacing'); await h.wait(100); await h.shot('adjust-small'); const { page } = h, panel = page.locator('.hand-panel');
  const size = panel.getByRole('slider', { name: /Target size/ }); await size.press('Home'); await h.wait(60); assert.equal(await size.inputValue(), '48'); assert.ok((await h.pads('.hand-valve')).every(p => p[2] >= 47.9), 'never under 48 px');
  for (const label of ['Left', 'Right', 'Bottom']) { await panel.getByRole('button', { name: label, exact: true }).click(); await h.wait(60); assert.equal(await panel.getByRole('button', { name: label, exact: true }).getAttribute('aria-pressed'), 'true'); await covered(h); }
  await panel.getByRole('button', { name: 'Reverse order' }).click(); await panel.getByRole('button', { name: 'Back', exact: true }).click(); await h.says(/^Try your valves/); await h.sound();
  const preview = await h.pads('.hand-valve'); assert.equal(order(preview, 0), 'down'); await h.done(); close(await h.valves(), preview); assert.ok(Math.abs((await h.valves())[0][2] - 48) < 1);
  // A new hand keeps the size chosen for it.
  await h.place(); assert.ok(Math.abs((await h.pads('.hand-valve'))[0][2] - 48) < 1); await h.done();
  await adjustHand(page, { reset: true }); close(await h.valves(), automatic); assert.deepEqual(await handFits(page), []);
});
/** The panel never covers a pad, and its own buttons can all be reached. */
async function covered(h) {
  assert.deepEqual(await h.page.evaluate(() => {
    const panel = document.querySelector('.hand-panel').getBoundingClientRect(), out = [];
    for (const pad of document.querySelectorAll('.hand-valve')) { const b = pad.getBoundingClientRect(); if (Math.min(b.right, panel.right) - Math.max(b.left, panel.left) > 1 && Math.min(b.bottom, panel.bottom) - Math.max(b.top, panel.top) > 1) out.push('the panel covers a pad'); }
    if (panel.left < -1 || panel.right > innerWidth + 1 || panel.top < -1 || panel.bottom > innerHeight + 1 || panel.height < 150) out.push(`the panel is cut off: ${JSON.stringify(panel)}`);
    return out;
  }), []);
}
for (const [size, instrument] of [['tall', 'horn-f'], ['wide', 'trumpet-bb'], ['wide', 'horn-f'], ['phone320', 'horn-f'], ['fold', 'violin'], ['tablet', 'euphonium-4'], ['keys', 'trumpet-bb'], ['class', 'horn-f']]) scene(`Adjust ${instrument}`, size, async h => {
  await practice(h); if (sizes[size] === sizes.keys || size === 'class') await h.move(); else await h.place(); await h.tap('Adjust size and spacing'); await h.wait(100); await h.shot(`adjust-${size}-${instrument}`); await covered(h);
  for (const label of ['Left', 'Bottom', 'Right']) { await h.page.locator('.hand-panel').getByRole('button', { name: label, exact: true }).click(); await h.wait(60); await covered(h); }
}, { instrument });
scene('Practice, turned while placing', 'tall', async h => {
  await practice(h); await h.move(); await h.rest(spots('trumpet-bb', sizes.tall)); await h.page.setViewportSize({ width: 844, height: 390 }); h.size = sizes.wide; await h.wait(300); await h.says(/turned the screen/); await h.lift(); await h.wait(100);
  await h.hand(spots('trumpet-bb', sizes.wide)); await h.wait(200); const preview = await h.pads('.hand-valve'); await h.done(); close(await h.valves(), preview); await h.fits(['.staff-panel']);
});
scene('Practice by keyboard alone', 'keys', async h => {
  await practice(h); const { page } = h, before = await prompt(h), button = page.getByRole('button', { name: 'Move my hand', exact: true });
  await button.focus(); await page.keyboard.press('Enter'); await h.phase('play'); await h.sound(); await h.says(/Press J, K, L or click/); await h.shot('keys-move');
  await page.keyboard.down('j'); assert.equal(await page.locator('.hand-valve').first().getAttribute('aria-pressed'), 'true'); await h.wait(500); await page.keyboard.up('j'); await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Adjust size and spacing' }).focus(); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Left');
  await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await h.says(/^Try/); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Adjust');
  const preview = await h.pads('.hand-valve'); await page.locator('.hand-actions').getByRole('button', { name: 'Done', exact: true }).focus(); await page.keyboard.press('Enter'); await page.locator('.hand-first').waitFor({ state: 'detached' }); await h.frames();
  close(await h.valves(), preview); assert.equal(await page.locator('.fingering-input').getAttribute('data-docked'), 'left'); assert.equal(await prompt(h), before); await h.wait(500); assert.match(await counts(h), /0 attempts/);
  assert.equal(await page.evaluate(() => document.activeElement.ariaLabel), 'Valve 1', 'focus is back on the pads');
});
scene('Practice by mouse alone', 'keys', async h => { await practice(h); await h.move(); await h.phase('play'); await h.page.mouse.click(...(await h.pads('.hand-valve'))[1].slice(0, 2)); assert.equal(await h.page.locator('.hand-valve').nth(1).getAttribute('aria-pressed'), 'true'); await h.wait(250); await h.done('Cancel'); assert.match(await counts(h), /0 attempts/); });

// ---- Layouts from the earlier controls
const legacy = { 'tunotes:grip:portrait': '{"position":"right"}', 'tunotes:arrangement-v2:trumpet-bb:right:portrait': 'true', 'tunotes:finger-scale:portrait': '{"x":0.9,"y":0.9}' };
const challenge = async h => {
  const { page } = h; await h.choose(); await page.getByRole('navigation', { name: /Notes modes$/ }).getByRole('button', { name: 'Challenge', exact: true }).click(); await page.getByRole('button', { name: 'Start Challenge', exact: true }).click();
  await page.getByRole('button', { name: 'Ready', exact: true }).click(); await page.locator('.challenge-scene[data-phase="playing"]').waitFor(); await h.frames();
};
const grip = h => h.page.locator('.note-entry:visible').first().getAttribute('data-grip-position');
scene('an earlier layout stays, until Reset', 'tall', async h => {
  await challenge(h); assert.equal(await grip(h), 'right'); assert.equal(await h.page.locator('.fingering-input').getAttribute('data-flipped'), 'true'); assert.equal(await h.page.locator('.note-entry').getAttribute('data-hand-scale'), '0.9');
  await h.move(); await h.done('Cancel'); assert.equal(await grip(h), 'right');
  await adjustHand(h.page, { reset: true }); assert.equal(await grip(h), 'bottom'); assert.equal(await h.page.locator('.fingering-input').getAttribute('data-flipped'), 'false'); assert.equal(await h.page.locator('.note-entry').getAttribute('data-hand-scale'), '1');
}, { stored: legacy });
scene('a new hand replaces an earlier layout', 'tall', async h => { await challenge(h); await h.place('left'); await h.done(); assert.equal(await grip(h), 'left'); await h.fits(['.challenge-scene']); }, { stored: legacy });

// ---- Challenge and the games keep their own strip
const texts = (h, ...selectors) => Promise.all(selectors.map(selector => h.page.locator(selector).first().textContent()));
/** Same side and finger order as the hand, held still meanwhile, and nothing covered. */
async function inGame(h, where, { state, over, label }) {
  const { page } = h, held = await state(h); await h.move(); await h.wait(350); const waiting = await state(h);
  await h.phase('rest'); await h.hand(spots(h.instrument, h.size, where)); const preview = await h.pads('.hand-valve'); await h.says(/game keeps your side/); if (where === 'bottom') await h.shot(`${label}-1-hand`);
  await h.hold('1', '2'); await h.wait(700); await h.let('1', '2'); await h.wait(150); assert.deepEqual(await state(h), waiting, 'the activity waits');
  await h.done(); await h.shot(`${label}-2-${where}`); const pads = await h.valves(), axis = where === 'bottom' ? 0 : 1;
  assert.equal(await grip(h), where); assert.equal(order(pads, axis), order(preview, axis)); await h.fits(over); return { held, waiting };
}
for (const [size, instrument] of [['tall', 'trumpet-bb'], ['tall', 'horn-f'], ['small', 'violin'], ['wide', 'trumpet-bb'], ['wide', 'horn-f'], ['tablet', 'euphonium-4'], ['fold', 'horn-f'], ['phone320', 'trumpet-bb']]) {
  scene(`Challenge ${instrument}`, size, async h => {
    await challenge(h);
    for (const where of ['bottom', 'right', 'left']) await inGame(h, where, { label: `challenge-${size}-${instrument}`, over: ['.challenge-notation', '.fingering-actions'], state: async h => [await h.page.locator('.challenge-notation .notehead').first().getAttribute('transform'), await counts(h)] });
    assert.ok(await h.page.getByRole('button', { name: 'Pause', exact: true }).isVisible());
  }, { instrument });
  scene(`Yard Guard ${instrument}`, size, async h => {
    await h.choose(); await h.page.getByRole('button', { name: 'Start game', exact: true }).click(); await h.page.locator('.yard-play .fingering-valve:enabled').first().waitFor();
    for (const where of ['bottom', 'right', 'left']) await inGame(h, where, { label: `yard-${size}-${instrument}`, over: ['.fingering-actions', '.yard-queue-staff', '.yard-hud'], state: h => texts(h, '.yard-hud-timer', '.yard-hud-treats') });
    assert.equal(await h.page.locator('.yard-pause-overlay').isVisible(), false); await h.page.waitForFunction(before => document.querySelector('.yard-hud-timer').textContent !== before, (await texts(h, '.yard-hud-timer'))[0]);
  }, { instrument, path: '/notes/?game=yard-guard' });
  scene(`Uno Says ${instrument}`, size, async h => {
    await h.choose(); await h.page.getByRole('button', { name: 'Start game', exact: true }).click(); await h.page.locator('.memory-view[data-phase="response"]').waitFor(); const left = async h => [h.page ? await h.page.locator('.memory-view').getAttribute('data-phase') : '', (await texts(h, '.memory-play meter + *, .memory-play time, .memory-clock'))[0]];
    const { waiting } = await inGame(h, 'bottom', { label: `memory-${size}-${instrument}`, over: ['.fingering-actions', '.arcade-fingering-stimulus .staff', '.memory-clock'], state: left });
    assert.equal(waiting[0], 'response'); assert.equal((await left(h))[0], 'response', 'the reply still has its time');
  }, { instrument, path: '/notes/?game=memory' });
  if (instrument !== 'violin' && instrument !== 'euphonium-4') scene(`Hot Dog Relay ${instrument}`, size, async h => {
    const { page } = h; await page.getByRole('button', { name: /^Input method:/ }).click(); const input = page.getByRole('dialog', { name: 'Answer with' });
    await input.locator('[data-input-tile="instrument"]').click(); await input.locator(`[data-instrument="${instrument}"]`).click(); await input.getByRole('button', { name: 'Close input options' }).click();
    await page.getByRole('button', { name: /^Start Relay$/i }).click(); await page.locator('.relay-play .notehead').waitFor();
    const { waiting } = await inGame(h, 'bottom', { label: `relay-${size}-${instrument}`, over: ['.fingering-actions', '.relay-staff .staff', '.relay-beats'], state: h => texts(h, '.relay-beats', '.relay-stats', '.relay-players h2') });
    assert.match(waiting[1], /Round 1/); assert.equal((await texts(h, '.relay-players h2'))[0], waiting[2], 'the same turn');
  }, { instrument, path: '/notes/?game=hot-dog' });
}
// The teacher's pause arrives as class-pause. The hand screen goes first, so the game it pauses is the running one.
for (const [game, start, clock] of [['yard-guard', '.yard-play .fingering-valve:enabled', '.yard-hud-timer'], ['memory', '.memory-view[data-phase="response"] .fingering-valve:enabled', '.memory-clock']]) scene(`a class pause during ${game}`, 'tall', async h => {
  const { page } = h, time = async () => page.locator(clock).evaluate(node => node.textContent + (node.style.cssText ?? '') + (node.value ?? '')); await page.getByRole('button', { name: 'Start game', exact: true }).click(); await page.locator(start).first().waitFor(); await h.move(); await h.phase('rest'); await h.hand(spots('trumpet-bb', h.size, 'left')); await h.wait(200);
  await page.evaluate(() => window.dispatchEvent(new Event('class-pause'))); await page.locator('.hand-first').waitFor({ state: 'detached' }); await h.frames();
  assert.equal((await handFits(page)).length, 1, 'the hand is kept'); assert.equal(await grip(h), 'left'); const waiting = await time(); await h.wait(1300); assert.equal(await time(), waiting, 'the game is paused');
  await page.evaluate(() => window.dispatchEvent(new Event('class-resume'))); await page.waitForFunction(([clock, waiting]) => { const node = document.querySelector(clock); return node.textContent + (node.style.cssText ?? '') + (node.value ?? '') !== waiting; }, [clock, waiting]); assert.ok(await page.locator('.fingering-valve:enabled').count(), 'and goes on');
}, { path: `/notes/?game=${game}` });
scene('a hand from a game reaches Practice', 'tall', async h => {
  await h.page.getByRole('button', { name: 'Start game', exact: true }).click(); await h.page.locator('.yard-play .fingering-valve:enabled').first().waitFor(); await h.move(); await h.phase('rest'); await h.hand(spots('trumpet-bb', h.size)); await h.done();
  await h.page.goto(new URL('/notes/', host.url).href); await practice(h); close((await h.valves()), spots('trumpet-bb', h.size).map(p => [...p]), 2);
}, { path: '/notes/?game=yard-guard' });
scene('the tip opens the same screen, then the game begins', 'tall', async h => {
  const { page } = h; await page.getByRole('button', { name: 'Start game', exact: true }).click(); const tip = page.getByRole('dialog', { name: 'Make it feel like your instrument' }); await tip.waitFor(); await h.shot('tip');
  assert.match(await tip.innerText(), /Rest your hand where you want to play/); await tip.getByRole('button', { name: 'Move my hand' }).click(); await h.phase('rest'); assert.equal(await page.locator('.memory-view').getAttribute('data-phase'), 'setup');
  await h.hand(spots('trumpet-bb', h.size)); await h.done(); await page.locator('.memory-view:not([data-phase="setup"])').waitFor();
}, { path: '/notes/?game=memory', stored: { 'tunotes:fingering-tip-dismissed': 'false' } });
scene('nothing offers the old controls', 'tall', async h => { await challenge(h); assert.equal(await h.page.getByRole('button', { name: /Fit to my hand|Adjust Input|Move Panel|Flip/ }).count(), 0); });

try {
  const [part, parts] = (process.env.TUNO_SHARD ?? '1/1').split('/').map(Number); scenes.splice(0, scenes.length, ...scenes.filter((_, i) => i % parts === part - 1));
  const total = scenes.length;
  await Promise.all(Array.from({ length: 8 }, async () => { while (scenes.length) await scenes.shift()(); }));
  console.log(`${engine}: ${total - failures.length} of ${total} scenes passed.`);
  assert.deepEqual(errors, []);
  if (failures.length) throw failures[0];
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
