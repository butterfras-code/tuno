// E♯, B♯, C♭ and F♭ in Class Mode. Official build and local Wrangler.
// A class gets the notes that pages from before this change can read. A student's own range stays complete.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { printedNote } from '../scripts/notes-setup-helpers.mjs';
import { keySignature, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787', output = new URL('../dist/validation/uncommon-range/', import.meta.url);
await mkdir(output, { recursive: true });
const source = (id, key, range) => ({ id, name: `${key} scale`, clef: 'treble', range, content: 'lines-and-spaces', key: keySignature(key), accidentals: 'key-only' });
const sharp = source('custom-sharp', 'F#', ['F4', 'F5']), flat = source('custom-flat', 'Cb', ['C4', 'C5']);
const own = captureRange(normalizePreset(sharp), false, false);
const settings = (mode, range) => ({ mode, ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch(), errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const answer = (page, note) => page.locator('.answers:visible').getByRole('button', { name: new RegExp(`^${note[0]}(${{ '♯': '♯| sharp', '♭': '♭| flat' }[note[1]] ?? ''})$`) }).first();
async function seat(local = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, hasTouch: true });
  await context.addInitScript(local => {
    for (const [key, value] of Object.entries(local)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    window.WebSocket = class extends WebSocket { constructor(...args) { super(...args); window.socket = this; this.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.role) window.view = data; if (data.error) window.rejected = data.error; }); } };
  }, local);
  const page = await context.newPage(); page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message)); return page;
}
const played = async (page, count, staff) => { const seen = new Set(); for (let i = 0; i < count; i++) { const note = await printedNote(page, staff); seen.add(note); await answer(page, note).click(); } return seen; };
try {
  const saved = presetId => { const data = emptySnapshot(); data.customPresets.push(sharp, flat); data.configuration.presetId = presetId; return { 'tunotes:data:v1': JSON.stringify(data) }; };
  const [teacher, assigned, personal] = await Promise.all([seat(saved('custom-sharp')), seat(), seat({ 'tunotes:class-personal-range': JSON.stringify(own) })]);
  await teacher.goto(base); await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  await Promise.all([assigned, personal].map(page => page.goto(join)));

  // The teacher reads what the class will not get, before sending.
  await teacher.goto(base + '/notes/');
  await btn(teacher, 'Live together').click();
  await teacher.locator('.teacher-launch-summary').filter({ hasText: 'Class Mode leaves out E♯ for now.' }).waitFor();
  await teacher.screenshot({ path: new URL('teacher-f-sharp.png', output).pathname });
  await btn(teacher, 'Start with class').click(); await btn(teacher, 'Start round').click();
  await teacher.waitForFunction(() => view.classMode?.notes);
  const sent = await teacher.evaluate(() => view.classMode.notes.ranges[0]);
  assert.equal(sent.pool.join(' '), 'F♯4 G♯4 A♯4 B4 C♯5 D♯5 F♯5');

  // A page that skips its own check gets the same treatment from the server.
  const launch = message => teacher.evaluate(message => { window.rejected = undefined; socket.send(JSON.stringify({ action: 'launch', round: view.round, closeCurrent: !!view.open, ...message })); }, message);
  const round = await teacher.evaluate(() => view.round);
  await launch({ activity: 'practice', rangePolicy: 'assigned', settings: settings('practice', own) });
  await teacher.waitForFunction(round => view.round !== round, round);
  assert.deepEqual(await teacher.evaluate(() => view.classMode.notes.ranges[0].pool), sent.pool);
  await btn(assigned, 'Begin').click(); await assigned.locator('.practice-play').waitFor();
  const heard = await played(assigned, 25); assert.equal(heard.has('E♯5'), false); assert.ok(heard.size > 4);
  assert.match(await assigned.locator('#practice-counts').textContent(), /25 correct \/ 25 attempts/);

  // C♭ major is refused with a reason, and the class keeps its activity.
  const kept = await teacher.evaluate(() => view.round);
  await launch({ activity: 'practice', rangePolicy: 'assigned', settings: settings('practice', captureRange(normalizePreset(flat), false, false)) });
  await teacher.waitForFunction(() => window.rejected); assert.equal(await teacher.evaluate(() => view.round), kept);

  // A student's own range has every note.
  await launch({ activity: 'practice', rangePolicy: 'personal', settings: settings('practice', own) });
  await btn(personal, 'Begin').click(); await personal.locator('.practice-play').waitFor();
  assert.ok((await played(personal, 40)).has('E♯5'));

  // Hot Dog Relay deals from the student's own range, and Note Names can answer all of it.
  const { source: relaySource, pool } = own;
  await launch({ activity: 'hot-dog', rangePolicy: 'assigned', collective: true, settings: { players: 2, seats: [{ source: relaySource, notes: ['E♯5'], input: 'names', instrument: '' }], showKeySignature: false, speed: 'Classic' } });
  for (const page of [assigned, personal]) await btn(page, 'I’m ready').click();
  await teacher.waitForFunction(() => view.classMode?.relay?.ready?.length === 2);
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'relayStart', round: view.round, cap: 0 })));
  await personal.waitForFunction(() => view.classMode?.relay?.note);
  assert.equal(pitchLabel(await personal.evaluate(() => view.classMode.relay.note)), 'E♯5'); assert.ok(pool.includes('E♯5'));
  await answer(personal, 'E♯').waitFor(); await personal.screenshot({ path: new URL('relay-e-sharp.png', output).pathname });
  assert.deepEqual(errors, []);
  console.log('Uncommon note rehearsal passed: named for the teacher, left out by page and server, complete for a student’s own range, and answerable in the relay.');
} finally { await browser.close(); }
