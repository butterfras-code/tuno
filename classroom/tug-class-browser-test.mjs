// With Chromatic Tug open, no range with note choices reaches a class: not from the teacher, and not a student's own.
// Needs a build made as beta makes it (CF_PAGES=1 CF_PAGES_BRANCH=dev npm run build:official) and local Wrangler.
// TUNO_BROWSER=firefox runs it there. Not in rehearse.mjs, which uses the ordinary build.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';
import { openSaved } from '../src/apps/tunotes/domain/saved-range.ts';
import { defaultPreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787', engine = process.env.TUNO_BROWSER || 'chromium';
const output = new URL('../dist/validation/tug-class/', import.meta.url); await mkdir(output, { recursive: true });
const read = name => JSON.parse(readFileSync(new URL(`../tests/fixtures/musical-model/${name}.json`, import.meta.url), 'utf8')).rows;
const one = { ...read('collections-v1').find(row => row.id === 'black-key-extra').source, id: 'custom-one', name: 'My choices' }, two = { ...read('saved-ranges-v2')[0].source, id: 'custom-two', name: 'My doubles' };
/** The last range that a guest used in Tug, as Tug stores it. */
const choice = source => { const { pool, version, ...own } = openSaved({ ...source, id: 'custom-shared' }); return { 'tunotes:class-personal-range': JSON.stringify({ source: own, pool: pool.map(pitchLabel), expansionPools: [], adaptive: false, showKeySignature: true }), 'tunotes:class-personal-preset-id': source.id }; };
const saved = JSON.stringify({ ...emptySnapshot(), customPresets: [one, two], configuration: { ...emptySnapshot().configuration, presetId: one.id } }); // A teacher page opens the stored preset.
const browser = await ({ chromium, firefox })[engine].launch(), errors = [], sent = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
async function seat(source, viewport = { width: 1366, height: 650 }) {
  const context = await browser.newContext({ viewport, hasTouch: true });
  await context.addInitScript(local => { for (const [key, value] of Object.entries(local)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    window.WebSocket = class extends WebSocket { constructor(...args) { super(...args); window.socket = this; this.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.role) window.view = data; }); } }; }, { 'tunotes:data:v1': saved, ...choice(source) });
  const page = await context.newPage(); page.setDefaultTimeout(12000); page.on('pageerror', error => errors.push(error.message));
  page.on('websocket', socket => socket.on('framesent', ({ payload }) => sent.push(String(payload)))); return page;
}
const starter = presets.find(preset => preset.id === 'trumpet-bb-starter');
const pick = async dialog => { const tile = dialog.locator(`[data-preset-id="${starter.id}"]`); if (!await tile.isVisible()) await btn(dialog, starter.name.split(' — ')[0]).click(); await tile.click(); };
/** Told why, the student picks an ordinary range. My Presets names what cannot be used. */
async function choose(page, name) {
  await page.getByText(`“${name}” can’t be used in a class yet.`, { exact: false }).waitFor();
  for (const { id, viewport } of name === 'My doubles' ? primaryViewports : []) { await page.setViewportSize(viewport); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id); await page.screenshot({ path: new URL(`${engine}-refused-${id}.png`, output).pathname }); }
  await page.getByRole('button', { name: /^Choose (instrument|range)$/ }).click(); const dialog = page.locator('.range-picker-dialog[open]');
  await pick(dialog);
}
const say = page => page.evaluate(() => [location.pathname, document.querySelector('.teacher-launch-summary')?.textContent, document.querySelector('#preset-summary')?.textContent, localStorage.getItem('tunotes:class-personal-range')]);
try {
  const [teacher, first, second] = await Promise.all([seat(one), seat(one), seat(two)]);
  await teacher.goto(base); await btn(teacher, 'Start class').click(); const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  await Promise.all([first, second].map(page => page.goto(join)));
  // The teacher keeps the ordinary chooser, and is told before sending.
  await teacher.goto(base + '/notes/'); const summary = teacher.locator('.teacher-launch-summary');
  await btn(teacher, 'Independent practice').click(); await summary.filter({ hasText: 'Ranges with individual note choices can’t be sent yet. Choose another range.' }).waitFor(); assert.equal(await btn(teacher, 'Send to class').isDisabled(), true);
  await teacher.screenshot({ path: new URL(`${engine}-teacher-choices.png`, output).pathname });
  await teacher.locator('.activity-setup-toolbar:visible').getByRole('button', { name: /^(?:Choose Notes|Change notes)/ }).click(); const dialog = teacher.locator('.range-picker-dialog[open]');
  await dialog.waitFor(); assert.equal(await teacher.locator('.chromatic-tug[open]').count(), 0); await btn(dialog, 'My Presets').click(); await dialog.locator('[data-preset-id="custom-two"]').click(); await btn(dialog, 'Keep this range').click();
  await summary.filter({ hasText: 'These notes can’t be shared yet. Choose a range without double sharps or flats.' }).waitFor(); assert.equal(await btn(teacher, 'Send to class').isDisabled(), true); await teacher.screenshot({ path: new URL(`${engine}-teacher-doubles.png`, output).pathname });
  // A student's own range, in assigned practice and in the relay.
  const ordinary = captureRange(defaultPreset, false, false), launch = message => teacher.evaluate(message => socket.send(JSON.stringify({ action: 'launch', round: view.round, closeCurrent: !!view.open, ...message })), message);
  await launch({ activity: 'practice', rangePolicy: 'personal', settings: { mode: 'practice', ranges: [ordinary], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' } });
  await choose(first, 'My choices'); await choose(second, 'My doubles');
  for (const page of [first, second]) { await page.locator('.class-range').getByRole('button', { name: /^Open / }).click(); await btn(page, 'Begin').waitFor(); }
  await Promise.all([[first, one], [second, two]].map(([page, source]) => page.evaluate(local => { for (const [key, value] of Object.entries(local)) localStorage.setItem(key, value); }, choice(source))));
  await launch({ activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: { players: 2, seats: [{ source: ordinary.source, notes: ordinary.pool, input: 'names', instrument: '' }], showKeySignature: false, speed: 'Classic' } });
  for (const [page, name] of [[first, 'My choices'], [second, 'My doubles']]) {
    const dialog = page.locator('.range-picker-dialog[open]'); await dialog.waitFor(); // A relay opens the chooser at once.
    await pick(dialog); assert.ok(name); await btn(page, 'I’m ready').click();
  }
  await teacher.waitForFunction(() => view.classMode?.relay?.ready?.length === 2);
  assert.ok(sent.some(message => message.includes('relayReady') && message.includes('trumpet-bb-starter'))); assert.deepEqual(sent.filter(message => message.includes('"collection"')), [], 'nothing sent has note choices');
  // The student's own work is as it was.
  for (const page of [first, second]) assert.ok((await page.evaluate(() => JSON.stringify(localStorage))).length);
  assert.deepEqual(errors, []); console.log(`${engine}: with Tug open, teacher and students are told, and no range with note choices was sent.`);
} catch (error) { for (const context of browser.contexts()) for (const page of context.pages()) console.log(await say(page)); throw error; } finally { await browser.close(); }
