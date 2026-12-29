import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { tugOnScreen } from './notes-setup-helpers.mjs';
import { handFits, handPage, spots } from './hand-stage-helpers.mjs';
import { hostBuild } from './test-host.mjs';
import { shard } from './shard.mjs';

// What a student sees on the hand screen is what they play, in every activity with fingerings. Each scene starts with a
// browser that remembers nothing, and compares the center and size of every pad before and after Done.
// node scripts/notes-games-hand-browser-check.mjs [part of a scene name]
const engine = process.env.TUNO_BROWSER || 'chromium', only = process.argv[2] ?? '';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild(), output = `dist/validation/games-hand-${engine}`;
await mkdir(output, { recursive: true });
const errors = [], failures = [], scenes = [];
const sizes = { tall: [390, 844], mid: [412, 760], small: [360, 640], short: [800, 360], wide: [844, 390], tablet: [1024, 768], upright: [768, 1024], keys: [1366, 650] };
const instruments = ['trumpet-bb', 'horn-f', 'euphonium-4', 'violin'];
const open = handPage({ browser, host, engine, output, errors, sizes });
const scene = (title, size, run, options) => { if (`${size} ${title}`.includes(only)) scenes.push(async () => {
  let h; const from = performance.now(), name = `${size}-${title}`.replaceAll(/[ ,]+/g, '-');
  try { h = await open(size, { empty: true, ...options }); await run(h); console.log(`${engine}: ${size} ${title} passed. ${Math.round(performance.now() - from)} ms`); }
  catch (error) { failures.push(error); console.error(`${engine}: ${size} ${title} FAILED. ${error.stack}`); await h?.shot(`FAILED-${name}`).catch(() => {}); }
  await h?.page.context().close();
}); };

// ---- The activities. `start` presses the button that starts the clock. `clock` is what must not run meanwhile. `over` is what a pad may never cover.
const click = (h, name) => h.page.getByRole('button', { name, exact: true }).click(), text = (h, ...list) => Promise.all(list.map(selector => h.page.locator(selector).first().textContent()));
const games = {
  yard: { path: '/notes/?game=yard-guard', start: h => click(h, 'Start game'), clock: h => text(h, '.yard-hud-timer', '.yard-hud-treats'), playing: '.yard-play .fingering-valve:enabled',
    over: ['.yard-scene', '.yard-queue-staff', '.yard-hud-stats', '.yard-notice', '.yard-upgrade-btn', '.yard-hud-actions button', '.fingering-actions button'], see: { '.yard-scene': [150, 84], '.yard-queue-staff .staff-queue': [180, 56], '.yard-hud-timer': [20, 12], '.yard-pause-btn': [44, 44], '.yard-upgrade-btn': [30, 44], '.fingering-open': [44, 44], '.move-hand': [44, 44] } },
  memory: { path: '/notes/?game=memory', start: h => click(h, 'Start game'), clock: async h => [await h.page.locator('.memory-view').getAttribute('data-phase')], playing: '.memory-view[data-phase="response"] .fingering-valve:enabled',
    over: ['.memory-stage', '.memory-clock', '.memory-heading', '.memory-play > .control', '.fingering-actions button'], see: { '.memory-stage': [150, 90], '.memory-clock progress': [60, 4], '.memory-heading h2': [40, 16], '.fingering-open': [44, 44], '.move-hand': [44, 44] } },
  relay: { path: '/notes/?game=hot-dog', start: h => h.page.getByRole('button', { name: /^Start Relay$/i }).click(), clock: h => text(h, '.relay-beats', '.relay-stats'), playing: '.relay-play .fingering-valve:enabled',
    over: ['.relay-staff .staff', '.relay-beats', '.relay-players', '.relay-bar', '.relay-feedback', '.relay-actions .control', '.fingering-actions button'], see: { '.relay-staff .staff': [110, 60], '.relay-beats': [24, 14], '.relay-players h2': [20, 14], '.relay-stats': [40, 12], '.fingering-open': [44, 44], '.move-hand': [44, 44] } },
  challenge: { path: '/notes/', async setup(h) { await h.page.getByRole('navigation', { name: /Notes modes$/ }).getByRole('button', { name: 'Challenge', exact: true }).click(); }, start: h => click(h, 'Start Challenge'),
    clock: h => text(h, '#challenge-status'), async ready(h) { await click(h, 'Ready'); }, playing: '.challenge-scene[data-phase="playing"]',
    over: ['.challenge-notation .staff', '.challenge-hud', '.practice-play > .feedback', '.practice-play > .control-row .control', '.fingering-actions button'], see: { '.challenge-notation .staff': [150, 84], '#challenge-status': [40, 12], '.fingering-open': [44, 44], '.move-hand': [44, 44] } },
};
const stage = h => h.page.locator('.hand-first, .string-fit');
const split = '.fingering-panel:not([hidden]) .string-input';
const stringPads = ':is(.string-stop,.string-attack)';
const playingSelector = (game, h) => h.instrument === 'violin' ? game.playing.replace('.fingering-valve','.string-attack') : game.playing;
/** From a fresh setup screen to the full-screen hand step. */
async function begin(h, game, choose = true) {
  if (choose) { await h.choose(); await game.setup?.(h); }
  await game.start(h);
  await stage(h).waitFor(); await h.frames();
}
async function playing(h, game) { await stage(h).waitFor({ state: 'detached' }); await game.ready?.(h); await h.page.locator(playingSelector(game, h)).first().waitFor(); await h.frames(); await h.wait(120); }
/** Centers within 2 px and the same size. */
function same(now, shown) {
  assert.equal(now.length, shown.length);
  for (const [i, [x, y, size]] of now.entries()) assert.ok(Math.hypot(x - shown[i][0], y - shown[i][1]) <= 2 && Math.abs(size - shown[i][2]) <= 2, `pad ${i} plays somewhere else: ${JSON.stringify({ shown, now })}`);
}
/** Everything a player needs is on the screen, large enough, in full, with nothing on top, and the page does not scroll. */
async function readable(h, game) {
  assert.deepEqual(await h.page.evaluate(see => {
    const out = [], root = document.scrollingElement;
    for (const [selector, [width, height]] of Object.entries(see)) for (const node of document.querySelectorAll(selector)) {
      if (!node.checkVisibility({ visibilityProperty: true })) { out.push(`${selector} is hidden`); continue; }
      const b = node.getBoundingClientRect();
      if (b.width < width || b.height < height) out.push(`${selector} is ${Math.round(b.width)} by ${Math.round(b.height)}`);
      if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(`${selector} leaves the screen: ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`);
      const top = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
      if (getComputedStyle(node).pointerEvents !== 'none' && top && !node.contains(top) && !top.contains(node)) out.push(`${selector} is under ${top.className || top.tagName}`);
      // Viewport-fixed controls escape overflow clipping. The hit test above still checks their actual target.
      if (getComputedStyle(node).position === 'fixed' || node.closest('.string-input[data-docked]')) continue;
      for (let p = node.parentElement; p; p = p.parentElement) if (['auto', 'hidden', 'scroll', 'clip'].includes(getComputedStyle(p).overflowY)) { const c = p.getBoundingClientRect(); if (b.bottom > c.bottom + 2 || b.top < c.top - 2 || b.right > c.right + 2 || b.left < c.left - 2) out.push(`${selector} is cut off by ${p.className || p.id}`); }
    }
    // The music starts at its clef: no staff is wider than its frame.
    for (const staff of document.querySelectorAll('.staff')) if (staff.checkVisibility({ visibilityProperty: true })) { const a = staff.getBoundingClientRect(), b = staff.parentElement.getBoundingClientRect(); if (a.left < b.left - 1 || a.right > b.right + 1) out.push(`the staff is cut off: ${Math.round(a.width)} in ${Math.round(b.width)}`); }
    if (root.scrollHeight > innerHeight + 1 || root.scrollWidth > innerWidth + 1) out.push(`the page scrolls: ${root.scrollWidth} by ${root.scrollHeight}`);
    return [...new Set(out)];
  }, game.see), []);
}
async function good(h, game, shown) { same(await h.valves(), shown); await h.fits(game.over); await readable(h, game); }

/** Two independent reaches, with the game held until the second stage ends. */
async function splitHands(h, game, where) {
  const waiting = await game.clock(h), dialog = stage(h);
  const act = name => dialog.getByRole('button', { name, exact: true }).click();
  await h.page.locator('.string-fit[data-step=fingers]').waitFor();
  if (where === 'high') { await dialog.locator('summary').click(); await dialog.getByRole('slider', { name: 'Position' }).press('Home'); }
  await h.shot(h.name + '-fingers');
  await act('Next');
  await h.page.locator('.string-fit[data-step=strings]').waitFor();
  if (where === 'left' || where === 'right') { await dialog.locator('summary').click(); await dialog.getByRole('slider', { name: 'Position' }).press(where === 'left' ? 'Home' : 'End'); }
  const shown = await h.pads('.string-fit ' + stringPads);
  assert.equal(shown.length, 13);
  await h.wait(300); assert.deepEqual(await game.clock(h), waiting, 'the clock waits for both hands');
  await h.shot(h.name + '-strings');
  await act('Play'); await playing(h, game);
  same(await h.pads(split + ' ' + stringPads), shown);
  const see = { ...game.see, '.string-attack': [47.9, 47.9], '.string-stop': [47.9, 47.9], '.string-sticky': [44, 44] };
  delete see['.fingering-open'];
  assert.equal(await h.page.locator('.fingering-open:visible').count(), 0);
  await readable(h, { see }); await h.shot(h.name + '-play');
  if (where === 'auto') { await again(h, game); same(await h.pads(split + ' ' + stringPads), shown); }
}

/** Rest a hand before the clock starts, then play with exactly those pads. */
const first = (id, where, extra = '') => async h => {
  const game = games[id]; h.name = `${id}-${h.instrument}-${h.size.join('x')}-${where}${extra}`; await begin(h, game);
  if (h.instrument === 'violin') return splitHands(h, game, where);
  const waiting = await game.clock(h); await h.phase('rest'); await h.says(/^Rest your/); await h.wait(300); assert.deepEqual(await game.clock(h), waiting, 'the clock waits');
  const wanted = where === 'high' ? spots(h.instrument, h.size).map(([x, y]) => [x, y - h.size[1] * .36]) : spots(h.instrument, h.size, where); await h.hand(wanted); const shown = await h.pads('.hand-valve'); await h.shot(`${h.name}-1-hand`);
  const moved = shown.some(([x, y]) => wanted.every(spot => Math.hypot(x - spot[0], y - spot[1]) > 6));
  if (moved) await h.says(/moved|Moved/);
  await stage(h).getByRole('button', { name: 'Play', exact: true }).click(); await playing(h, game); await h.shot(`${h.name}-2-play`);
  await good(h, game, shown);
};
// Pads follow the hand, so the tightest screens stand for the rest: every layout on the smallest phone and the shortest
// sideways one, and one layout at each other size. The place takes turns, so every game meets all three on both.
const places = ['bottom', 'left', 'right'];
for (const [g, id] of Object.keys(games).entries()) {
  const rest = (size, instrument, where) => scene(`${id} ${instrument} ${where}`, size, first(id, where), { instrument, path: games[id].path });
  for (const [s, size] of ['small', 'short'].entries()) for (const [i, instrument] of instruments.entries()) rest(size, instrument, places[(g + s + i) % 3]);
  for (const [s, size] of ['tall', 'wide', 'tablet', 'upright'].entries()) rest(size, instruments[(g + s) % 4], places[(g + s) % 3]);
}

// A hand high on the screen, where it leaves the least room above it. If the pads move for the game, the hand screen says so first.
for (const id of Object.keys(games)) for (const instrument of ['trumpet-bb', 'horn-f', 'violin']) scene(`${id} ${instrument} high`, 'small', first(id, 'high'), { instrument, path: games[id].path });

// ---- Larger text
for (const id of Object.keys(games)) for (const [size, instrument, where] of [['small', 'horn-f', 'bottom'], ['short', 'horn-f', 'left']]) scene(`${id} ${instrument} ${where} with large text`, size, async h => {
  await h.page.addStyleTag({ content: ':root { font-size: 20px !important; }' }); await first(id, where, '-large')(h);
}, { instrument, path: games[id].path });

// ---- One onboarding
const move = h => h.page.locator('.fingering-panel:visible').getByRole('button', { name: 'Fit my hand', exact: true });
/** Starting over, with whatever the browser remembers by now. */
async function again(h, game) { await h.page.reload(); await game.setup?.(h); await game.start(h); await game.ready?.(h); await h.page.locator(playingSelector(game, h)).first().waitFor(); await h.frames(); assert.equal(await stage(h).count(), 0, 'it asks only once'); assert.ok(await move(h).isVisible()); }
/** Comfortable without a hand: 64 px, not crowded, and along the bottom of an upright screen. */
function comfortable(h, pads) {
  assert.ok(pads.every(pad => pad[2] >= 63 && pad[2] <= (Math.min(...h.size) < 600 ? 65 : 80)), `64 px: ${JSON.stringify(pads)}`); pads.slice(1, 3).forEach((pad, i) => assert.ok(Math.hypot(pad[0] - pads[i][0], pad[1] - pads[i][1]) >= 68, `apart: ${JSON.stringify(pads)}`));
  if (h.size[1] > h.size[0]) assert.ok(pads.every(pad => pad[1] > h.size[1] * .6), `at the bottom: ${JSON.stringify(pads)}`);
}
for (const id of Object.keys(games)) {
  const game = games[id], { path } = game;
  for (const [size, instrument] of [['tall', 'trumpet-bb'], ['small', 'violin'], ['mid', 'euphonium-4'], ['short', 'trumpet-bb'], ['tablet', 'horn-f']]) scene(`${id} ${instrument} placed for me`, size, async h => {
    h.name = `${id}-${instrument}-${h.size.join('x')}-auto`; await begin(h, game); if (instrument === 'violin') return splitHands(h, game, 'auto'); await h.tap('Place them for me'); await h.says(/^Try your/); await h.sound(); const shown = await h.pads('.hand-valve'); comfortable(h, shown);
    await h.tap('Play'); await playing(h, game); await h.shot(`${h.name}-2-play`); await good(h, game, shown); await again(h, game); same(await h.valves(), shown);
  }, { instrument, path });
  for (const [size, instrument] of [['tall', 'horn-f'], ['wide', 'trumpet-bb']]) scene(`${id} ${instrument} skipped`, size, async h => {
    await begin(h, game); await h.tap('Skip'); await playing(h, game); const pads = await h.valves(); comfortable(h, pads); await good(h, game, pads); await again(h, game); same(await h.valves(), pads);
  }, { instrument, path });
  scene(`${id} after the old tip`, 'tall', async h => { await h.choose(); await game.setup?.(h); await game.start(h); await game.ready?.(h); await h.page.locator(playingSelector(game, h)).first().waitFor(); assert.equal(await stage(h).count(), 0, 'no second introduction'); await h.frames(); comfortable(h, await h.valves()); assert.ok(await move(h).isVisible()); }, { path, stored: { 'tunotes:fingering-tip-dismissed': 'true' } });
  scene(`${id} by keyboard alone`, 'keys', async h => {
    await begin(h, game); await h.phase('play'); await h.says(/Press J, K, L or click/); const shown = await h.pads('.hand-valve'); await h.page.getByRole('button', { name: 'Play', exact: true }).focus(); await h.page.keyboard.press('Enter');
    await playing(h, game); await good(h, game, shown); await h.page.keyboard.down('j'); assert.equal(await h.page.locator('.fingering-valve:visible').first().getAttribute('aria-pressed'), 'true'); await h.page.keyboard.up('j'); await again(h, game);
  }, { path });
  scene(`${id} turned and back`, 'tall', async h => {
    h.name = `${id}-turned`; await begin(h, game); await h.hand(spots(h.instrument, h.size, 'right')); const shown = await h.pads('.hand-valve'); await h.tap('Play'); await playing(h, game); const [width, height] = h.size;
    await h.page.setViewportSize({ width: height, height: width }); await h.wait(400); assert.equal(await stage(h).count(), 0, 'no introduction in the middle of a round'); await h.shot(`${h.name}-sideways`); await h.fits(game.over); await readable(h, game);
    await h.page.setViewportSize({ width, height }); await h.wait(400); await good(h, game, shown);
  }, { path });
  scene(`${id} after the background`, 'short', async h => {
    await begin(h, game); await h.hand(spots(h.instrument, h.size, 'left')); const shown = await h.pads('.hand-valve'); await h.tap('Play'); await playing(h, game);
    for (const state of ['hidden', 'visible']) { await h.page.evaluate(state => { for (const [key, value] of [['visibilityState', state], ['hidden', state === 'hidden']]) Object.defineProperty(document, key, { configurable: true, get: () => value }); document.dispatchEvent(new Event('visibilitychange')); }, state); await h.wait(200); }
    // The yard waits, paused. Uno Says and the relay end their round, as they did before, and the next one has the same pads.
    if (id === 'memory' || id === 'relay') { await game.start(h); await playing(h, game); }
    same(await h.valves(), shown); await h.fits(game.over);
  }, { path });
}
scene('one hand plays everywhere', 'mid', async h => {
  let shown;
  for (const id of ['yard', 'memory', 'relay', 'challenge']) {
    const game = games[id]; await h.page.goto(new URL(game.path, host.url).href);
    if (!shown) { await begin(h, game); await h.hand(spots(h.instrument, h.size, 'right')); shown = await h.pads('.hand-valve'); await h.tap('Play'); } else { if (id !== 'challenge') await h.choose(); await game.setup?.(h); await game.start(h); }
    await playing(h, game); await good(h, game, shown);
  }
  await h.page.goto(new URL('/notes/', host.url).href);
  await tugOnScreen(h.page); await h.page.locator('#notes-practice .start-split-main').click();
  await h.page.locator('.practice-play .fingering-input[data-docked]').waitFor(); await h.frames(); same(await h.valves(), shown);
}, { path: games.yard.path });
scene('a browser that refuses to save still keeps the hand', 'tall', async h => {
  const game = games.yard, { page } = h; await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('Refused', 'QuotaExceededError'); }; });
  await begin(h, game); await h.hand(spots(h.instrument, h.size, 'left')); const shown = await h.pads('.hand-valve'); await h.tap('Play'); await playing(h, game); same(await h.valves(), shown); assert.deepEqual(await handFits(page), []);
  await click(h, 'Pause'); await page.locator('.yard-leave-btn').click(); await page.locator('dialog[open]').getByRole('button', { name: 'Return to setup', exact: true }).click(); await game.start(h); await playing(h, game); same(await h.valves(), shown);
}, { path: games.yard.path });
for (const size of ['small', 'short']) scene('a paused yard keeps its other buttons', size, async h => {
  const game = games.yard, { page } = h; await begin(h, game); await h.hand(spots(h.instrument, h.size, 'right')); const shown = await h.pads('.hand-valve'); await h.tap('Play'); await playing(h, game); await click(h, 'Pause'); await h.wait(150); await h.shot(`yard-paused-${size}`);
  same(await h.valves(), shown); const others = { '.yard-pause-btn': [48, 44], '.yard-range-btn': [48, 44], '.yard-mute-btn': [48, 44], '.yard-leave-btn': [48, 44], '.move-hand': [48, 44] };
  await h.fits(['.yard-scene', '.yard-queue-staff', ...Object.keys(others)]); await readable(h, { see: others });
  await page.getByRole('button', { name: 'Resume', exact: true }).filter({ visible: true }).first().click(); await h.wait(150); await good(h, game, shown);
}, { path: games.yard.path });
scene('two players, two instruments, both before the first beat', 'tall', async h => {
  const game = games.relay, { page } = h; await page.getByRole('button', { name: 'Choose Notes per player', exact: true }).click(); const editor = page.getByRole('dialog', { name: 'Choose Notes per Player' });
  for (const [seat, group, name, id, instrument] of [['1', 'Band', 'B♭ Trumpet', 'trumpet-bb-starter', 'trumpet-bb'], ['2', 'Orchestra', 'Violin', 'violin-starter', 'violin']]) {
    await editor.getByLabel('Choose player').selectOption(seat); await editor.getByRole('button', { name: 'Choose range', exact: true }).click(); const picker = page.locator('.range-picker-dialog[open]');
    await picker.getByRole('button', { name: `${group} instruments`, exact: true }).click(); await picker.getByRole('button', { name, exact: true }).click(); await picker.locator(`[data-preset-id="${id}"]`).click(); await editor.getByLabel('Input method').selectOption(instrument);
  }
  await editor.getByRole('button', { name: 'Use notes', exact: true }).click(); await game.start(h); const waiting = await game.clock(h), shown = [];
  await page.getByText('Rest your three fingers').waitFor(); await h.phase('rest'); await h.hand(spots('trumpet-bb', h.size, 'left'));
  shown.push(await h.pads('.hand-valve')); assert.deepEqual(await game.clock(h), waiting); await h.tap('Play');
  await stage(h).getByRole('button', { name: 'Next', exact: true }).click();
  shown.push(await h.pads('.string-fit ' + stringPads)); assert.deepEqual(await game.clock(h), waiting);
  await stage(h).getByRole('button', { name: 'Play', exact: true }).click();
  await playing(h, { ...game, playing: '.relay-play :is(.fingering-valve,.string-attack):enabled' });
  const pads = await h.pads('.fingering-panel:not([hidden]) :is(.fingering-valve,.string-attack,.string-stop)');
  same(pads, shown[pads.length === 13 ? 1 : 0]);
}, { path: games.relay.path });

try {
  const { parts, mine } = shard(); scenes.splice(0, scenes.length, ...scenes.filter(mine));
  const total = scenes.length;
  await Promise.all(Array.from({ length: parts > 1 ? 4 : 6 }, async () => { while (scenes.length) await scenes.shift()(); }));
  console.log(`${engine}: ${total - failures.length} of ${total} scenes passed.`);
  assert.deepEqual(errors, []);
  if (failures.length) throw failures[0];
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
