// Run against the Pages build served by the local classroom Worker.
import { reviewScreenshot } from '../scripts/verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { openData } from '../scripts/notes-setup-helpers.mjs';
import { waitNotesSaved } from '../scripts/notes-storage-helpers.mjs';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = new URL('../screenshots/class-actions/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const shot = (p, name) => reviewScreenshot(p, { path: new URL(name + '.png', output).pathname });
async function seat(range) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: true });
  await ctx.addInitScript((range) => {
    if (range && !localStorage.getItem('tunotes:class-personal-range'))
      localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.socket = this;
        this.addEventListener('message', (e) => {
          const msg = JSON.parse(e.data);
          if (msg.role) window.view = msg;
          if (msg.error) window.rejected = msg.error;
        });
      }
      send(data) {
        if (JSON.parse(data).action === 'challengeResult' && sessionStorage.getItem('interruptResult')) {
          sessionStorage.removeItem('interruptResult');
          this.close();
          return;
        }
        const log = JSON.parse(sessionStorage.getItem('frames') ?? '[]');
        log.push(JSON.parse(data));
        sessionStorage.setItem('frames', JSON.stringify(log));
        super.send(data);
      }
    };
  }, range);
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
}
const state = (p) => p.evaluate(() => window.view);
// Readiness is a separate presence message, never an answer or score.
const frames = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('frames') ?? '[]').filter(frame => !['studentStatus','challengeProgress'].includes(frame.action)));
async function fit(p, selector) {
  const box = await p.locator(selector).first().boundingBox();
  assert(box && box.y >= 0 && box.y + box.height <= 768, selector + ' ' + JSON.stringify(box));
}
async function reviewProfiles(page, screen) {
  const directory = new URL('../dist/validation/class-action-layout/', import.meta.url);
  await mkdir(directory, { recursive: true });
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      screen + ' ' + profile.id,
    );
    if (primaryViewports.includes(profile)) {
      await reviewScreenshot(page, { path: new URL(screen + '-' + profile.id + '.png', directory).pathname });
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}
try {
  const ranges = ['clarinet', 'trumpet'].map((name) =>
    captureRange(
      presets.find((p) => p.id.includes(name)),
      false,
      false,
    ),
  );
  const [teacher, projector, a, b, c] = await Promise.all(
    [undefined, undefined, ...ranges, undefined].map(seat),
  );
  // B has a saved trumpet profile and a different guest choice on the same device.
  await b.goto(base + '/notes/');
  await openData(b);
  await btn(b, 'Add profile').click();
  await b.locator('#profile-preset').click();
  const profilePicker = b.locator('.preset-dialog:visible');
  await btn(profilePicker, 'Band').click();
  await btn(profilePicker, 'B♭ Trumpet').click();
  await profilePicker.locator('[data-preset-id="trumpet-bb-starter"]').click();
  await waitNotesSaved(b);
  await b.evaluate(guest => localStorage.setItem('tunotes:class-personal-range', JSON.stringify(guest)), ranges[0]);
  await teacher.goto(base);
  await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await Promise.all([projector.goto(new URL(display, base).href), ...[a, b, c].map((p) => p.goto(join))]);
  await teacher.goto(base + '/notes/');
  const send = async () => { await btn(teacher, 'Independent practice').click(); await btn(teacher, 'Send to class').click(); await btn(teacher, 'Send activity').click(); };
  const start = async () => { await btn(teacher, 'Live together').click(); await btn(teacher, 'Start with class').click(); await btn(teacher, 'Start round').click(); };
  await send();
  for (const [i, p] of [a, b].entries()) {
    await btn(p, 'Begin').click();
    const preview = p.locator('.preview-start');
    if ((await state(p)).classMode.notes.intro) await preview.click();
    await p.locator('.practice-view[data-screen=playing]').waitFor();
    assert((await p.locator('.notes-workspace-header').textContent()).includes(ranges[i].source.name));
    await fit(p, '.answers:visible');
  }
  const ownStaff = await b.locator('.practice-view .staff:visible').first().innerHTML();
  await a.locator('.answer:enabled:visible').first().tap();
  assert.equal(await b.locator('.practice-view .staff:visible').first().innerHTML(), ownStaff);
  await start();
  const shared = '.class-staff .staff';
  for (const p of [a, b, c, projector]) await p.locator(shared).waitFor();
  const note = await teacher.locator('.class-round-results .staff').innerHTML();
  for (const p of [projector, a, b, c]) assert.equal(await p.locator(shared).innerHTML(), note);
  const initial = await state(a);
  const first = (await state(teacher)).classMode.prompt.answer;
  await a.keyboard.press(first);
  const other = b
    .locator('.answer:enabled:visible')
    .filter({ hasNotText: new RegExp('^' + first + '$') })
    .first();
  const second = await other.getAttribute('aria-label');
  await other.tap();
  await teacher.getByText('2 of 3 answered', { exact: true }).waitFor();
  assert.deepEqual(
    (await state(teacher)).roster
      .filter((s) => s.submitted)
      .map((s) => s.response)
      .sort(),
    [first, second].sort(),
  );
  assert.equal((await state(projector)).roster, undefined);
  assert.equal(await projector.locator('.class-note-round').innerText(), 'tuNotes Practice');
  await shot(teacher, 'practice-roster');
  await Promise.all([
    reviewProfiles(teacher, 'roster'),
    reviewProfiles(a, 'practice'),
    reviewProfiles(projector, 'projector'),
  ]);
  assert.equal(initial.classMode.prompt.answer, undefined);
  const expected = (await state(teacher)).classMode.prompt.answer;
  await btn(teacher, 'Reveal answer').click();
  await projector.getByText('Answer · ' + expected, { exact: true }).waitFor();
  await c.reload();
  await c.locator(shared).waitFor();
  assert.equal(await c.locator(shared).innerHTML(), note);
  await btn(teacher, 'Next note').click();
  await teacher.getByText('0 of 3 answered', { exact: true }).waitFor();
  await a.evaluate(
    ({ round, classMode }) =>
      socket.send(JSON.stringify({ action: 'noteAnswer', round, prompt: classMode.prompt.id, answer: 'A' })),
    initial,
  );
  await a.waitForFunction(() => window.rejected);
  for (const p of [a, b, c, projector]) await p.waitForFunction(() => view.classMode.prompt.id === 2);
  await btn(teacher, 'Change exercise').click();
  await btn(teacher, 'Challenge').click();
  await send();
  await b.getByLabel('Duration (seconds)').fill('20');
  await btn(b, 'Begin').click();
  await b.locator('.practice-view[data-screen=playing]').waitFor();
  await teacher.getByLabel('Duration (seconds)').fill('60');
  await start();
  await c.getByRole('heading', { name: 'Choose an instrument' }).waitFor();
  await a.locator(shared).waitFor();
  await a.locator('.answer:enabled:visible').first().tap();
  await fit(a, '.answers');
  await fit(a, shared);
  await shot(a, 'challenge-play');
  await teacher.waitForFunction(() => view.roster.some(s => s.progress?.attempts === 1));
  assert.match(await teacher.locator('.teacher-seat').filter({hasText:initial.name}).innerText(), /1 (correct|incorrect)/);
  await shot(teacher, 'challenge-timed-live');
  const current = (await state(a)).round;
  const afterAnswer = await a.locator(shared).innerHTML();
  await a.reload();
  await a.locator(shared).waitFor();
  assert.equal(await a.locator(shared).innerHTML(), afterAnswer);
  await btn(teacher, 'Eyes up').click();
  await a.getByRole('dialog', { name: 'Eyes up!' }).waitFor();
  const frozen = await a.locator('.class-note-round strong').innerText();
  await a.waitForTimeout(1600);
  assert.equal(await a.locator('.class-note-round strong').innerText(), frozen);
  await btn(teacher, 'Resume class').click();
  await reviewProfiles(a, 'challenge');
  await c.waitForTimeout(15000);
  await btn(c, 'Flute').click();
  await c.locator('dialog[open] [data-preset-id]:visible').first().click();
  await c.locator('.class-note-round strong').filter({ hasText: /^60s/ }).waitFor();
  for (const p of [b, c]) {
    for (let i = 0; i < 4; i++) await p.locator('.answer:visible:enabled').first().tap();
  }
  await c.evaluate(() => sessionStorage.setItem('interruptResult', '1'));
  for (const p of [a, b, c])
    assert.deepEqual(
      (await frames(p)).filter((f) => f.round === current),
      [],
    );
  await teacher.getByText('3 of 3 results received').waitFor({ timeout: 70000 });
  const results = (await state(teacher)).roster;
  assert.equal(new Set(results.map((s) => s.name)).size, 3);
  for (const p of [a, b, c]) {
    const messages = (await frames(p)).filter((f) => f.round === current);
    assert.deepEqual(
      messages.map((m) => m.action),
      ['challengeResult'],
    );
    assert.equal(messages[0].result.activeMs, 60000);
  }
  assert.equal(results.find((s) => s.name === initial.name).response.attempts, 1);
  await shot(teacher, 'challenge-results');
  await reviewProfiles(teacher, 'results');
  const summary = (await frames(b)).find((f) => f.action === 'challengeResult');
  await b.evaluate((msg) => socket.send(JSON.stringify(msg)), summary);
  await b.reload();
  await b.getByText(/Received by teacher/).waitFor();
  assert.deepEqual((await state(teacher)).roster, results);
  await teacher.goto(base + '/rhythm/');
  await teacher.getByRole('button', { name: 'Counting style', exact: true }).click();
  await teacher.locator('label:has([data-counting-style="te"])').click();
  await teacher.locator('[data-save-counting]').click();
  await teacher.locator('#settings-view-dialog').waitFor({state:'hidden'});
  await start();
  await a.locator('.count-slot').last().focus();
  await a.keyboard.press('c');
  await btn(a, 'Submit').click();
  await btn(teacher, initial.name + ' · × Incorrect').click();
  await btn(teacher, 'Show on projector').click();
  await projector.waitForFunction(() => view.projected?.kind === 'answer');
  const exercise = (await state(a)).exercise;
  assert.equal(exercise.preferences.counting.vocabulary, 'syllables');
  await btn(teacher, 'Change exercise').click();
  await send();
  for (const p of [a, b, c]) {
    await p.waitForURL('**/rhythm/?launch=*');
    await p.locator('#practice-view').waitFor();
    assert.equal(await p.locator('#custom-exercise[open], #settings-view-dialog[open]').count(), 0);
    assert.deepEqual((await state(p)).classMode.independentRhythm.preferences, exercise.preferences);
  }
  const scoreId = (p) => p.locator('.passage').getAttribute('data-exercise-id');
  const before = await Promise.all([a, b, c].map(scoreId));
  await a.getByRole('button', { name: 'Counting style', exact: true }).click();
  await btn(a, 'Cancel').click();
  assert.equal(await scoreId(a), before[0]);
  await btn(a, 'Next Exercise').click();
  assert.notEqual(await scoreId(a), before[0]);
  assert.deepEqual(await Promise.all([b, c].map(scoreId)), before.slice(1));
  const convention =
    exercise.preferences.counting.vocabulary === 'syllables' ? 'te' : exercise.preferences.counting.offbeat;
  for (const p of [a, b, c])
    assert.equal(await p.locator('[data-counting-style]:checked').inputValue(), convention);
  await teacher.goto(base + '/notes/');
  await reviewProfiles(teacher, 'toolbar-hints');
  await btn(teacher, 'Choose Notes').click();
  const notesChooser = teacher.locator('dialog.range-picker-dialog[open]');
  await btn(notesChooser, 'Clef').click();
  await btn(notesChooser, 'Bass').click();
  await notesChooser.locator('[data-preset-id="bass-lines"]').click();
  await btn(notesChooser, 'Keep this range').click();
  await btn(teacher, 'Independent practice').click();
  await teacher.getByLabel('Note range on student devices').selectOption('assigned');
  await btn(teacher, 'Challenge').click();
  assert.equal(await teacher.getByLabel('Note range on student devices').inputValue(), 'assigned');
  await send();
  for (const p of [a, b])
    await p.locator('.notes-workspace-header').filter({ hasText: 'Teacher’s range · Bass — Lines' }).waitFor();
  await start();
  await a.locator('.class-note-round').filter({ hasText: 'Teacher’s range · Bass — Lines' }).waitFor();
  await btn(teacher, 'Change exercise').click();
  await teacher.getByLabel('Note range on student devices').selectOption('personal');
  await send();
  for (const [index, p] of [a, b].entries())
    await p.locator('.notes-workspace-header').filter({ hasText: ranges[index].source.name }).waitFor();
  await btn(teacher, 'Change exercise').click();
  assert.deepEqual(await b.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range'))), ranges[0]);
  await btn(teacher, 'Goal').click();
  await teacher.getByLabel('Correct notes', {exact:true}).fill('2');
  await start();
  await a.locator('.class-staff .notehead').waitFor();
  const correctAnswer = async () => {
    const transform = await a.locator('.class-staff .notehead').getAttribute('transform');
    const y = Number(transform.match(/translate\(\S+ (\S+)\)/)[1]);
    // Personal clarinet range uses treble clef and natural notes.
    const letter = 'CDEFGAB'[(30 + Math.round((140-y)/10)) % 7];
    await a.keyboard.press(letter);
  };
  await correctAnswer();
  await teacher.waitForFunction(() => view.roster.some(s => s.progress?.correct === 1));
  const row = teacher.locator('.teacher-seat').filter({hasText:initial.name});
  assert.match(await row.innerText(), /1 correct · 0 incorrect.*s elapsed.*Goal 1\/2/);
  await shot(teacher, 'challenge-target-live');
  await correctAnswer();
  await a.getByText(/Received by teacher/).waitFor();
  assert.match(await row.innerText(), /2 correct · 0 incorrect.*s elapsed · Complete.*Goal 2\/2/);
  const final = (await state(teacher)).roster.find(s=>s.name===initial.name).response;
  await a.waitForTimeout(1200);
  assert.deepEqual((await state(teacher)).roster.find(s=>s.name===initial.name).response, final);
  await shot(teacher, 'challenge-target-final');
  assert.deepEqual(errors, []);
  console.log('Class actions rehearsal passed.');
} finally {
  await browser.close();
}
