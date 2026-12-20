// Browser-only evidence. No room, teacher or network fixtures. Use a separate output folder.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { Session, replay } from './session.ts';
import { preset } from './config.ts';
import { classroom } from './classroom.ts';
const out = process.argv[2] ?? 'lab/results';
for (const folder of ['screens', 'sessions']) mkdirSync(out + '/' + folder, { recursive: true });
const server = await serve(0),
  browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const url = 'http://127.0.0.1:' + server.address().port;
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.error(e.stack);
});
page.on('request', (r) => {
  if (new URL(r.url()).origin !== url) errors.push(r.url());
});
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 100));
});
page.setDefaultTimeout(6000);
const click = (id) => page.click('#' + id);
const select = (id, v) => page.selectOption('#' + id, String(v));
const shot = (id) => page.screenshot({ path: out + '/screens/' + id + '.png', animations: 'disabled' });
const ui = page.frameLocator('iframe');
const live = ui.locator('.class-staff .notehead').first();
const unlocked = ui.locator('.class-relay button[aria-disabled=false]:visible').first();
const save = async (id) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(id)]);
  return readFileSync(await dl.path(), 'utf8');
};
const finish = async (name) => {
  await click('stop');
  await page.fill('#annotation', 'Automated browser test only');
  const data = JSON.parse(await save('json'));
  assert.equal(data.annotation, 'Automated browser test only');
  const csv = await save('csv');
  assert.match(csv, /timeline/);
  writeFileSync(out + '/sessions/' + name + '.json', JSON.stringify(data, null, 2));
  writeFileSync(out + '/sessions/' + name + '.csv', csv);
  const replayed = replay(data.recording).export();
  assert.deepEqual(data.classroom, JSON.parse(JSON.stringify(replayed.classroom)));
  assert.deepEqual(
    data.observed.turns.map((t) => t.correct),
    replayed.observed.turns.map((t) => t.correct),
  );
  await shot(name + '-report');
  await click('done');
  console.log(
    name,
    'replay OK',
    data.recording.inputs.length,
    'events',
    data.observed.turns.length,
    'openings',
    data.observed.practice.length,
    'practice attempts',
  );
  return data;
};
const tuba = 'tuba-one-and-half-octaves';
const first = (n) => {
  const roster = classroom(preset(n));
  return roster.indexOf(roster.toSorted((a, b) => a.ready - b.ready)[0]);
};
async function start(n, index = first(n), split = false) {
  await click('join');
  await select('size', n);
  await select('chair', index);
  if (split) await select('view', 'Split');
}
try {
  await page.addInitScript(() => {
    window.clicks = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (t) {
      window.clicks.push(t);
      return start.call(this, t);
    };
  });
  await page.goto(url);
  await start(50);
  assert.equal(await page.inputValue('#range'), tuba);
  await shot('join');
  await click('begin');
  await live.waitFor();
  await unlocked.waitFor();
  await shot('student');
  await select('perspective', 'Split');
  await shot('split');
  assert.equal(await page.locator('#miniseats button').count(), 50);
  assert.equal(await page.isDisabled('#skip'), true);
  const ref = new Session(preset(50), first(50), tuba);
  const wrong = spelling(ref.sim.r.note.pitch) === 'C' ? 'D' : 'C';
  ref.act({ kind: 'relayCue', turn: 1 });
  ref.act({ kind: 'relaySeen', turn: 1 });
  ref.advance(1100);
  ref.act({ kind: 'answer', turn: 1, answer: wrong });
  const answer = async (v) =>
    ui
      .locator('button[aria-label="' + v + '"]:visible')
      .first()
      .click();
  await answer(wrong);
  await ui.locator('.doghouse').waitFor();
  await shot('doghouse');
  assert.equal(await page.isDisabled('#skip'), true);
  for (let i = 0; i < 11; i++) {
    const pitch = ref.seat.game.pitch;
    await answer(spelling(pitch));
    ref.act({ kind: 'practice', answer: pitch });
  }
  await ui.getByText(/queued for the next round/).waitFor();
  await shot('queued');
  await click('skip');
  await ui.locator('.waiting-practice').waitFor();
  await shot('readmitted');
  await click('freeze');
  const count = await page.evaluate(() => window.clicks.length);
  assert.ok(count > 0);
  await page.waitForTimeout(180);
  assert.equal(await page.evaluate(() => window.clicks.length), count);
  await click('freeze');
  await live.waitFor({ timeout: 16000 });
  await unlocked.waitFor();
  await answer('C');
  const game = await finish('recovery');
  assert.equal(game.observed.recovery[0].extra, 1);
  assert.ok(game.observed.recovery[0].next > game.observed.recovery[0].admitted);
  assert.ok(game.observed.skips.length === 1);
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.locator('.seat').first().click();
  await click('join');
  assert.equal(await page.inputValue('#chair'), '0');
  await select('method', 'tuba-3');
  await select('view', 'Split');
  await click('begin');
  await ui.locator('.waiting-practice').waitFor();
  await shot('valves');
  await ui.getByRole('button', { name: /Open \(/ }).click();
  await select('perspective', 'Observer');
  await shot('observer');
  await select('perspective', 'Student');
  await ui.locator('.waiting-practice').waitFor();
  await ui.getByRole('button', { name: /Open \(/ }).click();
  const practice = await finish('fingering');
  assert.equal(practice.observed.practice.length, 2);
  assert.equal(practice.observed.timeline.filter((e) => e.kind === 'Control').length, 2);
  await start(15);
  await select('instrument', 'flute');
  await select('buddy', 'Percy');
  await select('theme', 'under');
  const beforeSilent = await page.evaluate(() => window.clicks.length);
  await page.uncheck('#audio');
  await click('begin');
  await unlocked.waitFor();
  await shot('flute');
  const f = new Session(preset(15), first(15), 'flute-one-and-half-octaves');
  await answer(spelling(f.sim.r.note.pitch));
  const flute = await finish('flute');
  assert.equal(flute.observed.turns[0].correct, true);
  assert.equal(await page.evaluate(() => window.clicks.length), beforeSilent);
  await start(64, 0, true);
  await select('waiting', 'rapid');
  await click('begin');
  await page.locator('#rate', { hasText: /Skipped/ }).waitFor();
  await shot('rapid');
  const quick = await finish('stress');
  assert.equal(quick.observed.skips.length, 1);
  assert.equal(quick.observed.turns.length, 0);
  await start(6);
  await click('begin');
  await unlocked.waitFor();
  await click('freeze');
  await page.waitForTimeout(250);
  await click('freeze');
  await ui.locator('.doghouse').waitFor();
  const timeout = await finish('timeout');
  assert.equal(timeout.observed.turns[0].timeout, true);
  assert.ok(timeout.observed.turns[0].invalid.includes('Pause'));
  assert.equal(timeout.observed.turns[0].deadline - timeout.observed.turns[0].opens, 4000);
  await click('join');
  await click('quick');
  await page.locator('iframe').waitFor();
  await ui.locator('.class-relay').waitFor();
  assert.equal((await finish('quick')).classroom.simulatedPeers.length, 5);
  for (const { id, viewport } of viewportProfiles) {
    await page.setViewportSize(viewport);
    await start(6);
    await click('begin');
    await live.waitFor();
    if (viewport.height <= 600 && viewport.width <= 400) {
      await ui.locator('.class-staff').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    }
    await unlocked.waitFor();
    await shot('student-' + id);
    assert.ok(await page.evaluate(() => document.querySelector('iframe').clientWidth <= innerWidth));
    await click('stop');
    await click('done');
    console.log(id, 'production prompt acknowledged and controls unlocked');
  }
  assert.deepEqual(errors, []);
  console.log(
    'No external requests or browser errors. Web Audio scheduling only, physical listening pending.',
  );
} catch (e) {
  await shot('failure');
  console.error(errors);
  throw e;
} finally {
  await browser.close();
  server.close();
}
