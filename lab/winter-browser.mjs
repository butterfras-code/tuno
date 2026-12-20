import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { Parallel, replayParallel } from './parallel.ts';
import { preset } from './config.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
const out = process.argv[2] ?? 'lab/results/winter-browser';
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
import { finalists, finalist } from './finalists.ts';
try {
  await page.goto(url);
  for (const k of finalists) {
    const c = preset(),
      o = finalist(k),
      r = new Parallel(c, o);
    const i = r.seats.indexOf(r.teams[0].active);
    const m = new Parallel(c, o, { index: i, range: 'tuba-one-and-half-octaves', team: -1 });
    m.advance(1100);
    const a = m.attempts[0],
      expected = spelling(a.seat.p.range.pool[a.index]);
    await click('formats');
    await shot('winter');
    await page.click('[data-play="' + k + '"]');
    if (k !== 'Relay') assert.equal(await page.inputValue('#chair'), String(i));
    await select('chair', i);
    await select('view', 'Split');
    await click('begin');
    await msg
      .getByText('Your turn', { exact: true })
      .or(ui.getByRole('heading', { name: 'Your turn', exact: true }))
      .first()
      .waitFor();
    await shot(k + '-play');
    await ui
      .locator('button[aria-label="' + expected + '"]:visible')
      .first()
      .click();
    await ui.getByText('Correct!', { exact: true }).first().waitFor();
    await click('reviewRound');
    if (k === 'Hybrid') await page.locator('[data-question]').first().selectOption('Unsure');
    await shot(k + '-reflection');
    const json = await save('roundJSON'),
      data = JSON.parse(json);
    assert.equal(Object.keys(data.reflection).length, k === 'Hybrid' ? 1 : 0);
    assert.equal(data.personal[0].correct, true);
    assert.equal(data.recording.rules.series.kind, k);
    assert.equal(replayParallel(data.recording).opportunities[0].correct, true);
    writeFileSync(out + '/sessions/' + k + '.json', json);
    await click('exitRound');
    console.log(k, 'human answer, reflection and replay passed');
  }
  await click('formats');
  await page.click('[data-watch="Hybrid"]');
  await select('groupView', 'Projector');
  await select('watchSpeed', 20);
  for (const stage of ['Build', 'Survive', 'Showdown']) {
    await page.locator('#stage').filter({ hasText: stage }).waitFor({ timeout: 9000 });
    await page.waitForTimeout(170);
    await shot(stage);
  }
  await click('finishRound');
  const json = await save('roundJSON'),
    data = JSON.parse(json);
  assert.deepEqual(replayParallel(data.recording).winners, data.winners);
  writeFileSync(out + '/sessions/observer.json', json);
  await click('exitRound');
  assert.deepEqual(errors, []);
  console.log('Three shared stages, 20× observer and projector, no external requests or browser errors');
} catch (e) {
  await shot('failed');
  console.log(errors);
  throw e;
} finally {
  await browser.close();
  server.close();
}
