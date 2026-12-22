import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { Parallel, replayParallel } from './parallel.ts';
import { preset } from './config.ts';
import { rules } from './formats.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
const out = process.argv[2] ?? 'lab/results/competition';
for (const key of ['screens', 'sessions']) mkdirSync(out + '/' + key, { recursive: true });
const server = await serve(0),
  browser = await chromium.launch(),
  page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' });
const url = 'http://127.0.0.1:' + server.address().port,
  errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack);
});
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 120));
});
page.on('request', (r) => {
  if (new URL(r.url()).origin !== url) errors.push(r.url());
});
page.setDefaultTimeout(6000);
const click = (id) => page.click('#' + id),
  select = (id, v) => page.selectOption('#' + id, String(v));
const shot = (name) => page.screenshot({ path: out + '/screens/' + name + '.png', animations: 'disabled' });
const ui = page.frameLocator('iframe'),
  msg = ui.locator('#message');
async function save(id) {
  const [dl] = await Promise.all([page.waitForEvent('download'), click(id)]);
  return readFileSync(await dl.path(), 'utf8');
}
async function review(name) {
  await click('reviewRound');
  await shot(name + '-report');
  const json = await save('roundJSON'),
    csv = await save('roundCSV');
  const data = JSON.parse(json);
  writeFileSync(out + '/sessions/' + name + '.json', json);
  writeFileSync(out + '/sessions/' + name + '.csv', csv);
  const copy = replayParallel(data.recording);
  assert.deepEqual(
    copy.opportunities.map((a) => a.correct),
    data.openings.map((a) => a.correct),
  );
  assert.deepEqual(copy.winners, data.winners);
  console.log(name, 'replayed', copy.turn, 'shared windows', data.personal.length, 'device turns');
  await click('exitRound');
  return data;
}
async function join(format, n, buddy = 'Ollie', split = false) {
  const teams = Math.min(6, Math.max(2, Math.floor(n / 3)));
  const ref = new Parallel(preset(n), { ...rules, format, teams });
  const index = ref.seats.indexOf(ref.teams[0].active);
  await click('join');
  await select('size', n);
  await select('competition', format);
  await select('chair', index);
  await select('buddy', buddy);
  if (split) await select('view', 'Split');
  await click('begin');
  await msg
    .getByText('Your turn', { exact: true })
    .or(ui.getByRole('heading', { name: 'Your turn', exact: true }))
    .first()
    .waitFor();
  const joined = new Parallel(
    preset(n),
    { ...rules, format, teams },
    { index, range: 'tuba-one-and-half-octaves', team: -1 },
  );
  joined.advance(1100);
  const a = joined.attempts[0];
  const expected = spelling(a.seat.p.range.pool[a.index]);
  return { expected, index };
}
const key = (v) =>
  ui
    .locator('button[aria-label="' + v + '"]:visible')
    .first()
    .click();
try {
  await page.addInitScript(() => {
    window.pulses = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (at) {
      window.pulses.push(at);
      return start.call(this, at);
    };
  });
  await page.goto(url);
  await click('formats');
  await shot('formats');
  await click('compareFormats');
  await shot('paired');
  assert.equal(await page.locator('#paired tbody tr').count(), 4);
  await click('watchFormat');
  await page.waitForTimeout(1250);
  await shot('group-hall');
  assert.equal(await page.locator('#arenaSeats .active').count(), 6);
  await select('groupView', 'Projector');
  await shot('projector');
  assert.equal(await page.evaluate(() => window.pulses.length), 1);
  await select('watchSpeed', 20);
  await page.waitForTimeout(220);
  const pulses = await page.evaluate(() => window.pulses.length);
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.pulses.length), pulses);
  await click('finishRound');
  const finished = JSON.parse(await save('roundJSON'));
  assert.equal(finished.recording.until, 300000);
  assert.deepEqual(replayParallel(finished.recording).opportunities, finished.openings);
  writeFileSync(out + '/sessions/synthetic.json', JSON.stringify(finished));
  console.log(
    'Full timed synthetic browser session matched',
    finished.openings.length,
    'headless openings',
  );
  await click('again');
  await page.waitForTimeout(1300);
  await review('observer');
  const h = await join('Heats', 50, 'Ollie', true);
  await shot('heats');
  assert.equal(await ui.locator('#pal .pitch-dog').getAttribute('data-buddy'), 'Ollie');
  assert.ok(
    await ui
      .locator('#pal')
      .evaluate(
        (e) =>
          matchMedia('(prefers-reduced-motion: reduce)').matches &&
          !e.getAnimations({ subtree: true }).some((a) => a.playState === 'running'),
      ),
  );
  await key(h.expected === 'C' ? 'D' : 'C');
  await ui.getByText(/Doghouse · 0/).waitFor();
  await shot('group-recovery');
  assert.equal(await page.isDisabled('#jumpRound'), true);
  const dev = new Parallel(
    preset(),
    { ...rules, format: 'Heats' },
    { index: h.index, range: 'tuba-one-and-half-octaves', team: -1 },
  );
  dev.advance(1400);
  dev.act({ kind: 'answer', turn: 1, answer: h.expected === 'C' ? 'D' : 'C' });
  dev.advance(5000);
  for (let i = 0; i < 10; i++) {
    const pitch = dev.human.game.pitch;
    await key(spelling(pitch));
    dev.act({ kind: 'practice', answer: pitch });
  }
  await ui.getByText(/earned re-entry/).waitFor();
  await shot('earned');
  await ui.locator('#optional').click();
  await key('C');
  const heat = await review('heats');
  assert.equal(heat.results.counts.earned, 1);
  await page.setViewportSize({ width: 1366, height: 650 });
  const t = await join('Teams', 6, 'Daisy');
  await key(t.expected === 'C' ? 'D' : 'C');
  await ui.getByText('On the Sidelines', { exact: true }).waitFor();
  await ui.getByRole('button', { name: 'Bravo' }).click();
  assert.ok(await ui.getByRole('button', { name: 'Bravo' }).isDisabled());
  await shot('sidelines');
  await ui.locator('#optional').click();
  await key('C');
  await review('teams');
  const r = await join('Team Relay', 15, 'Percy', true);
  await shot('continuous');
  await key(r.expected);
  await click('fastRound');
  await page.waitForTimeout(4200);
  await shot('after-jump');
  const relay = await review('relay');
  assert.ok(relay.personal[0].correct);
  assert.ok(relay.skips.length);
  await click('join');
  await select('competition', 'Teams');
  await select('chair', '2');
  await select('teamChoice', '5');
  await select('buddy', 'Trooper');
  await select('method', 'tuba-3');
  await click('begin');
  await ui.getByRole('button', { name: /Open \(/ }).click();
  await shot('group-valves');
  await select('groupView', 'Observer');
  await select('groupView', 'Student');
  await click('pauseRound');
  await click('pauseRound');
  await review('handoff');
  for (const { id, viewport } of viewportProfiles) {
    await page.setViewportSize(viewport);
    const { expected } = await join('Team Relay', 6, 'Uno');
    const button = ui.locator('button[aria-label="' + expected + '"]:visible').first();
    const box = await button.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width + 1, id);
    const visible = await ui.locator('.answers .answer:visible').evaluateAll(
      (keys) =>
        keys.length > 0 &&
        keys.every((el) => {
          const r = el.getBoundingClientRect();
          return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
        }),
    );
    assert.ok(visible, 'All available accidentals fit ' + id);
    await shot('group-' + id);
    await button.click();
    await ui.getByText('Correct!', { exact: true }).first().waitFor();
    await click('reviewRound');
    await click('exitRound');
    console.log(id, 'student controls answered');
  }
  assert.deepEqual(errors, []);
  console.log(
    'All five buddies, reduced motion, shared audio, silent acceleration, private input, Sidelines, recovery and browser replay passed. No outside requests.',
  );
} catch (error) {
  await shot('failed');
  console.log(errors);
  throw error;
} finally {
  await browser.close();
  server.close();
}
