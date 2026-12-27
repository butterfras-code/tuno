// Ranges with individual note choices in Class Mode. Official build and local Wrangler.
// The server refuses to launch one, so pages that must read one get it from a rewritten server message,
// as they would from a later server.
// Works with Chromatic Tug open, as every build has it, and closed. With Tug open, a student's page refuses its own range
// with note choices, so nothing plays it; tug-class-browser-test.mjs covers that choice and the relay.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../scripts/test-browsers.mjs';
import { answerName, printedNote } from '../scripts/notes-setup-helpers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { defaultPreset, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = new URL('../dist/validation/collection-ranges/', import.meta.url);
await mkdir(output, { recursive: true });
const { rows } = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/collections-v1.json', import.meta.url), 'utf8'));
const row = id => rows.find(item => item.id === id);
const selection = id => captureRange(normalizePreset(row(id).source), false, false);
const unsupported = { source: { ...row('f-sharp-major').source, id: 'custom-shared', collection: { ...row('f-sharp-major').source.collection, version: 2 } }, pool: row('f-sharp-major').notes.split(' '), expansionPools: [], adaptive: false, showKeySignature: false };
const settings = (mode, range = captureRange(defaultPreset, false, false)) => ({ mode, ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
const refusal = 'Ranges with individual note choices can’t be sent yet. Choose another range.';

const assets = fileURLToPath(new URL('../dist/hosted/', import.meta.url));
const tugOpen = globSync('**/*.js', { cwd: assets }).some(file => readFileSync(path.join(assets, file), 'utf8').includes('chromatic-tug'));
const browser = await chromium.launch(), errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
/** `assigned` replaces the teacher's range in server messages. `local` fills this device's storage. */
async function seat({ assigned, local = {} } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, hasTouch: true });
  await context.addInitScript(({ assigned, local }) => {
    for (const [key, value] of Object.entries(local)) if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    const append = Element.prototype.append;
    Element.prototype.append = function (...nodes) {
      if (this.id === 'app' && location.pathname === '/notes/' && localStorage.getItem('test.break')) throw new Error('Broken on purpose.');
      return append.apply(this, nodes);
    };
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args); window.socket = this;
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (data.role) window.view = data;
          if (data.error) window.rejected = data.error;
          if (!assigned || !event.isTrusted || !data.classMode?.notes) return;
          data.classMode.notes.ranges[0] = assigned;
          event.stopImmediatePropagation();
          this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) }));
        });
      }
    };
  }, { assigned, local });
  const page = await context.newPage();
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  return page;
}
async function playsOnly(page, id, staff) {
  const allowed = row(id).notes.split(' '), seen = new Set();
  for (let i = 0; i < 10; i++) {
    const note = await printedNote(page, staff); seen.add(note);
    assert.ok(allowed.includes(note), `${id}: ${note}`);
    await page.locator('.answers:visible').getByRole('button', { name: answerName(note), exact: true }).first().click();
  }
  assert.ok(seen.size > 2);
}
try {
  const saved = emptySnapshot(); saved.customPresets.push(row('both-names').source); saved.configuration.presetId = row('both-names').source.id;
  const [teacher, projector, later, reader, own, broken] = await Promise.all([
    seat({ local: { 'tunotes:data:v1': JSON.stringify(saved) } }), seat({ assigned: unsupported }),
    seat({ assigned: unsupported, local: { 'tunotes:class-personal-range': JSON.stringify(captureRange(defaultPreset, false, false)) } }), seat({ assigned: selection('chromatic'), local: { 'tunotes:class-personal-range': JSON.stringify(selection('unlinked-chromatic')) } }),
    seat({ local: { 'tunotes:class-personal-range': JSON.stringify(selection('black-key-extra')) } }), seat(),
  ]);
  await teacher.goto(base); await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await Promise.all([projector.goto(new URL(display, base).href), ...[later, reader, own, broken].map(page => page.goto(join))]);

  // The teacher sees why the range can't go out, before sending anything.
  await teacher.goto(base + '/notes/');
  const summary = teacher.locator('.teacher-launch-summary');
  for (const [delivery, action] of [['Live together', 'Start with class'], ['Independent practice', 'Send to class']]) {
    await btn(teacher, delivery).click();
    await summary.filter({ hasText: refusal }).waitFor();
    assert.equal(await btn(teacher, action).isDisabled(), true, delivery);
    await teacher.screenshot({ path: new URL(`teacher-${action.split(' ')[0].toLowerCase()}.png`, output).pathname });
  }
  await btn(teacher, 'Demo on my screen').click(); await btn(teacher, 'Show demo on projector').click();
  await teacher.locator('.teacher-launch-status').filter({ hasText: refusal }).waitFor();

  // A page that skips its own check is refused by the server, and the class keeps its activity.
  const round = await teacher.evaluate(() => view.round);
  for (const message of [{ action: 'launch', activity: 'practice', rangePolicy: 'assigned', settings: settings('practice', selection('both-names')) },
    { action: 'launch', activity: 'challenge', rangePolicy: 'personal', collective: true, settings: settings('challenge', selection('both-names')) },
    { action: 'projectorDemo', activity: 'practice', settings: settings('practice', selection('both-names')) }]) {
    await teacher.evaluate(message => { window.rejected = undefined; socket.send(JSON.stringify({ round: view.round, ...message })); }, message);
    await teacher.waitForFunction(() => window.rejected);
    assert.equal(await teacher.evaluate(() => view.round), round);
  }
  const launch = message => teacher.evaluate(message => socket.send(JSON.stringify({ action: 'launch', round: view.round, closeCurrent: !!view.open, ...message })), message);

  // Assigned independent practice. An unreadable range is refused by the page. A readable one gives its own notes.
  await broken.evaluate(() => localStorage.setItem('test.break', 'yes'));
  await launch({ activity: 'practice', rangePolicy: 'assigned', settings: settings('practice') });
  for (const page of [later, projector]) {
    await page.waitForURL(/\/class\/.*held=/);
    await page.getByText(page === later ? /Your class started .+ to join in/ : /This display needs a refresh/).waitFor();
    assert.equal(await page.locator('.staff:visible').count(), 0); assert.equal(await page.locator('.answers:visible').count(), 0);
  }
  for (const { id, viewport } of primaryViewports) {
    await later.setViewportSize(viewport);
    assert.ok(await later.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id);
    await later.screenshot({ path: new URL(`student-refresh-${id}.png`, output).pathname });
  }
  await teacher.waitForFunction(() => view.roster.some(seat => seat.readiness === 'cannot-open'));
  await btn(later, 'Join my class').click(); await btn(later, 'Try again').waitFor();
  // Warming up is not taking part: the class still does not wait for this student.
  const readiness = async page => { const name = await page.evaluate(() => view.name); return teacher.evaluate(name => view.roster.find(seat => seat.name === name).readiness, name); };
  await later.locator('.lobby-choice').click(); await later.locator('.answers:visible button:enabled').first().click(); await btn(later, 'Try again').waitFor();
  assert.equal(await readiness(later), 'cannot-open');

  // An activity that fails to open says so. The words stay through Eyes up, and a refresh opens it.
  const failed = broken.getByText('This activity didn’t open. Refresh to try again. Your place in class is saved.');
  await failed.waitFor(); await broken.screenshot({ path: new URL('student-did-not-open.png', output).pathname }); assert.equal(await readiness(broken), 'cannot-open');
  for (const action of ['pause', 'resume']) { await teacher.evaluate(action => socket.send(JSON.stringify({ action, round: view.round })), action); await broken.waitForFunction(paused => view.classMode.paused === paused, action === 'pause'); }
  assert.equal(await failed.isVisible(), true);
  await broken.evaluate(() => localStorage.removeItem('test.break')); await btn(broken, 'Refresh').click(); await btn(broken, 'Begin').click(); await broken.locator('.practice-play').waitFor();
  await teacher.waitForFunction(() => view.roster.filter(seat => seat.readiness === 'cannot-open').length === 1);
  await btn(reader, 'Begin').click(); await reader.locator('.practice-play').waitFor();
  assert.match(await reader.locator('.notes-workspace-header').textContent(), /Teacher’s range · C4–C♯6 · C major · C4–C♯6/);
  await playsOnly(reader, 'chromatic');

  // A live Challenge round reads the same way.
  await launch({ activity: 'challenge', rangePolicy: 'assigned', collective: true, settings: settings('challenge') });
  await later.waitForFunction(() => window.view?.classMode?.mode === 'challenge'); await btn(later, 'Join my class').waitFor();
  await reader.locator('.class-staff .staff').waitFor(); await playsOnly(reader, 'chromatic', '.class-staff .staff');

  // A student keeps their own range, whichever ordinary range the teacher has.
  await launch({ activity: 'practice', rangePolicy: 'personal', settings: settings('practice') });
  if (tugOpen) {
    await own.getByText('can’t be used in a class yet.', { exact: false }).waitFor();
    assert.equal(await own.locator('.practice-play:visible').count(), 0);
  } else {
    await btn(own, 'Begin').click(); await own.locator('.practice-play').waitFor();
    assert.match(await own.locator('.notes-workspace-header').textContent(), /Your range · D♭4–D5/);
    await playsOnly(own, 'black-key-extra');

    // Hot Dog Relay is the one message that carries a student's own range. The server deals from it and shows it to nobody else.
    const ordinary = captureRange(defaultPreset, false, false);
    await launch({ activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: { players: 2, seats: [{ source: ordinary.source, notes: ordinary.pool, input: 'names', instrument: '' }], showKeySignature: false, speed: 'Classic' } });
    for (const page of [own, reader]) await btn(page, 'I’m ready').click();
    await teacher.waitForFunction(() => view.classMode?.relay?.ready?.length === 2);
    await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'relayStart', round: view.round, cap: 0 })));
    for (const [page, id] of [[own, 'black-key-extra'], [reader, 'unlinked-chromatic']]) {
      await page.waitForFunction(() => view.classMode?.relay?.note);
      const { note, range } = await page.evaluate(() => view.classMode.relay);
      assert.deepEqual(range.source.collection, row(id).source.collection);
      assert.ok(row(id).notes.split(' ').includes(pitchLabel(note)), `${id}: ${JSON.stringify(note)}`);
    }
    for (const page of [teacher, projector]) assert.equal(await page.evaluate(() => JSON.stringify(view).includes('"collection"')), false);
  }

  // An ordinary range still goes out from the teacher's screen.
  await teacher.locator('.activity-setup-toolbar:visible').getByRole('button', { name: /^(?:Choose Notes|Change notes)/ }).click();
  const dialog = teacher.locator('.range-picker-dialog[open]');
  await btn(dialog, 'Clef').click(); await btn(dialog, 'Bass').click(); await dialog.locator('[data-preset-id="bass-lines"]').click(); await btn(dialog, 'Keep this range').click();
  await btn(teacher, 'Independent practice').click();
  await teacher.waitForFunction(() => !document.querySelector('.teacher-launch-summary')?.textContent.includes('can’t be sent'));
  assert.equal(await btn(teacher, 'Send to class').isDisabled(), false);
  assert.deepEqual(errors, []);
  console.log('Collection range rehearsal passed: refused by teacher screen and server, explained on an older page, and read exactly on a current one. Chromatic Tug was ' + (tugOpen ? 'open.' : 'closed.'));
} finally { await browser.close(); }
