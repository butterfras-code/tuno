// Ranges with individual note choices in Class Mode. Official build and local Wrangler.
// Version 1 goes out from the teacher's screen. Version 2 and a version from the future come from a rewritten server
// message, as they would from a later server. TUNO_BROWSER=firefox runs it there.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { answerName, printedNote } from '../scripts/notes-setup-helpers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { defaultPreset, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { openSaved } from '../src/apps/tunotes/domain/saved-range.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = new URL('../dist/validation/collection-ranges/', import.meta.url);
await mkdir(output, { recursive: true });
const { rows } = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/collections-v1.json', import.meta.url), 'utf8'));
const row = id => rows.find(item => item.id === id);
const selection = id => captureRange(normalizePreset(row(id).source), false, false);
const unsupported = { source: { ...row('f-sharp-major').source, id: 'custom-shared', collection: { ...row('f-sharp-major').source.collection, version: 3 } }, pool: row('f-sharp-major').notes.split(' '), expansionPools: [], adaptive: false, showKeySignature: false };
const settings = (mode, range = captureRange(defaultPreset, false, false)) => ({ mode, ranges: [range], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' });
const doubles = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/saved-ranges-v2.json', import.meta.url), 'utf8')).rows.map(item => captureRange(openSaved(item.source), false, false)).find(range => /𝄪/u.test(range.pool.join()));

const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch(), errors = [];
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
async function playsOnly(page, id, staff, allowed = row(id).notes.split(' ')) {
  const seen = new Set();
  for (let i = 0; i < 10; i++) {
    const note = await printedNote(page, staff); seen.add(note);
    assert.ok(allowed.includes(note), `${id}: ${note}`);
    await page.locator('.answers:visible').getByRole('button', { name: answerName(note), exact: true }).first().click();
  }
  assert.ok(seen.size > 2);
}
try {
  const saved = emptySnapshot(); saved.customPresets.push(row('both-names').source); saved.configuration.presetId = row('both-names').source.id;
  const [teacher, projector, later, reader, own, broken, written, wall] = await Promise.all([
    seat({ local: { 'tunotes:data:v1': JSON.stringify(saved) } }), seat({ assigned: unsupported }),
    seat({ assigned: unsupported, local: { 'tunotes:class-personal-range': JSON.stringify(captureRange(defaultPreset, false, false)) } }), seat({ assigned: selection('chromatic'), local: { 'tunotes:class-personal-range': JSON.stringify(selection('unlinked-chromatic')) } }),
    seat({ local: { 'tunotes:class-personal-range': JSON.stringify(selection('black-key-extra')) } }), seat(),
    seat({ assigned: doubles }), seat(),
  ]);
  await teacher.goto(base); await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await Promise.all([...[projector, wall].map(page => page.goto(new URL(display, base).href)), ...[later, reader, own, broken, written].map(page => page.goto(join))]);

  // The teacher sends a range with both names of one key, and every way of sending it delivers all of it.
  const whole = row('both-names').notes;
  await teacher.goto(base + '/notes/');
  const summary = teacher.locator('.teacher-launch-summary');
  await btn(teacher, 'Demo on my screen').click(); await btn(teacher, 'Show demo on projector').click();
  await wall.waitForFunction(notes => window.view?.classMode?.projectorDemo?.settings.ranges[0].pool.join(' ') === notes, whole);
  await wall.frameLocator('iframe').getByText('individual notes chosen').or(wall.frameLocator('iframe').locator('.staff .notehead')).first().waitFor(); await wall.screenshot({ path: new URL('projector-demo.png', output).pathname });
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'clearProjectorDemo', round: view.round })));
  await btn(teacher, 'Live together').click(); await summary.filter({ hasText: 'C4–C5' }).waitFor();
  assert.equal(await btn(teacher, 'Start with class').isDisabled(), false); await teacher.screenshot({ path: new URL('teacher-start.png', output).pathname });
  await btn(teacher, 'Start with class').click(); await btn(teacher, 'Start round').click();
  await teacher.waitForFunction(() => window.view?.classMode?.prompt);
  for (const page of [teacher, broken]) assert.equal(await page.waitForFunction(() => window.view?.classMode?.notes?.ranges[0].pool.join(' ')).then(handle => handle.jsonValue()), whole);
  for (let i = 0; i < 4; i++) {
    const { id, pitch } = await teacher.evaluate(() => view.classMode.prompt), note = pitchLabel(pitch);
    for (const page of [broken, wall]) await page.waitForFunction(id => window.view?.classMode?.prompt?.id === id, id);
    assert.ok(whole.split(' ').includes(note)); assert.equal(await printedNote(broken, '.class-staff .staff'), note);
    await broken.locator('.answers:visible').getByRole('button', { name: answerName(note), exact: true }).first().click();
    await teacher.waitForFunction(() => view.roster.some(seat => seat.submitted));
    await teacher.evaluate(prompt => socket.send(JSON.stringify({ action: 'nextNote', prompt, round: view.round })), id); await teacher.waitForFunction(id => view.classMode.prompt.id !== id, id);
  }
  await wall.screenshot({ path: new URL('projector-live.png', output).pathname });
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
  // Double sharps can be read here before any release sends them.
  await btn(written, 'Begin').click(); await written.locator('.practice-play').waitFor(); await playsOnly(written, 'version 2', undefined, doubles.pool); await written.screenshot({ path: new URL('student-doubles.png', output).pathname });
  await btn(reader, 'Begin').click(); await reader.locator('.practice-play').waitFor();
  assert.match(await reader.locator('.notes-workspace-header').textContent(), /Teacher’s range · C4–C♯6 · C major · C4–C♯6/);
  await playsOnly(reader, 'chromatic');

  // A live Challenge round reads the same way.
  await launch({ activity: 'challenge', rangePolicy: 'assigned', collective: true, settings: settings('challenge') });
  await later.waitForFunction(() => window.view?.classMode?.mode === 'challenge'); await btn(later, 'Join my class').waitFor();
  await reader.locator('.class-staff .staff').waitFor(); await playsOnly(reader, 'chromatic', '.class-staff .staff');

  // A student keeps their own range, whichever ordinary range the teacher has.
  await launch({ activity: 'practice', rangePolicy: 'personal', settings: settings('practice') });
  {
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

  // An ordinary range goes out from the teacher's screen as before.
  await teacher.evaluate(() => socket.send(JSON.stringify({ action: 'endRound', round: view.round }))); await teacher.waitForFunction(() => window.view?.classMode?.mode === 'lobby'); await teacher.goto(base + '/notes/');
  await teacher.locator('.activity-setup-toolbar:visible').getByRole('button', { name: /^(?:Choose Notes|Change notes)/ }).click();
  const dialog = teacher.locator('.range-picker-dialog[open]');
  await btn(dialog, 'Clef').click(); await btn(dialog, 'Bass').click(); await dialog.locator('[data-preset-id="bass-lines"]').click(); await btn(dialog, 'Keep this range').click();
  await btn(teacher, 'Independent practice').click();
  assert.equal(await btn(teacher, 'Send to class').isDisabled(), false);
  assert.deepEqual(errors, []);
  console.log('Collection range rehearsal passed: sent whole from the teacher’s screen, explained on an older page, and read exactly on a current one.');
} finally { await browser.close(); }
