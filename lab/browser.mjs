import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { serve } from './serve.mjs';
import { Simulation } from './engine.ts';
import { preset } from './config.ts';
import { results } from './metrics.ts';

const dir = process.argv[2] ?? 'lab/results/screens';
mkdirSync(dir, { recursive: true });
const server = await serve(0),
  browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:')) errors.push(r.url());
  });
  await p.goto('http://127.0.0.1:' + server.address().port);
  const click = (id) => p.locator('#' + id).click();
  const save = async (id) => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(id)]);
    return JSON.parse(readFileSync(await d.path(), 'utf8'));
  };
  assert.equal(await p.locator('.seat').count(), 50);
  await click('event');
  await click('turn');
  await click('run');
  await p.waitForTimeout(250);
  await click('run');
  assert.match(await p.locator('#run').innerText(), /Resume/);
  await click('restart');
  for (let i = 0; i < 56; i++) await click('turn');
  const away = p.locator('.seat.away');
  if (await away.count()) {
    await away.first().click();
    assert.match(await p.locator('article').innerText(), /without music/);
  } else await p.locator('.eligible').first().click();
  for (const { id, viewport } of [
    { id: 'desktop', viewport: { width: 1366, height: 768 } },
    ...viewportProfiles,
  ]) {
    await p.setViewportSize(viewport);
    await p.screenshot({ path: dir + '/' + id + '.png', fullPage: true, animations: 'disabled' });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, id);
    const overlap = await p.locator('.seat').evaluateAll((nodes) => {
      const boxes = nodes.map((e) => e.getBoundingClientRect());
      return boxes.some((a, i) =>
        boxes
          .slice(i + 1)
          .some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
      );
    });
    assert.equal(overlap, false, id);
    console.log(id, 'no page overflow or seat overlap');
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  for (const speed of ['1', '5', '20']) {
    await p.selectOption('#speed', speed);
    await click('run');
    await p.waitForTimeout(180);
    await click('run');
  }
  await click('finish');
  await click('review');
  await p.screenshot({ path: dir + '/results.png' });
  for (const [tab, name] of [
    ['Five minutes', 'five'],
    ['Waits', 'queue'],
    ['Full results', 'overall'],
  ]) {
    await p.getByRole('button', { name: tab, exact: true }).click();
    await p.screenshot({ path: dir + '/' + name + '.png' });
  }
  const sim = new Simulation(preset());
  sim.advance();
  const { history, ...data } = await save('export');
  assert.deepEqual(data, JSON.parse(JSON.stringify(results(sim))));
  assert.deepEqual(
    history,
    sim.seats.map((s) => s.history),
  );
  console.log('Browser stepping + 1×/5×/20× + Finish matches headless including all student histories');
  await p.locator('#details .close').click();
  await click('settings');
  await p.selectOption('#preset', '64');
  const config = await save('save');
  assert.deepEqual(config, preset(64));
  await p.locator('input[type=file]').setInputFiles({
    name: 'class.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...config, seed: 1234 })),
  });
  await p.waitForFunction(() => document.querySelector('[name=seed]').value === '1234');
  await p.screenshot({ path: dir + '/settings.png' });
  await p.locator('footer .primary').click();
  assert.equal(await p.locator('.seat').count(), 64);
  await click('finish');
  await click('review');
  const large = new Simulation({ ...config, seed: 1234 });
  large.advance();
  assert.deepEqual((await save('export')).summary, results(large).summary);
  await p.locator('#details .close').click();
  await click('experiments');
  await p.screenshot({ path: dir + '/latency.png' });
  await click('compare');
  await p.locator('#case').waitFor();
  await p.screenshot({ path: dir + '/experiments.png' });
  await p.locator('#study .close').click();
  await click('calibrate');
  await p.screenshot({ path: dir + '/setup.png' });
  await p.check('#audible');
  await p.fill('#count', '5');
  await p.fill('#wait', '0.6');
  await p.fill('#lead', '0.3');
  await p.selectOption('#method', 'Keyboard');
  await p.locator('#session button').click();
  await p.locator('#prompt.competitive').waitFor();
  await p.screenshot({ path: dir + '/prompt.png' });
  await click('hold');
  await click('hold');
  for (let i = 0; i < 5; i++) {
    await p.locator('#prompt.competitive').waitFor({ timeout: 5000 });
    await p.keyboard.press('a');
    await p.locator('#prompt.competitive').waitFor({ state: 'detached', timeout: 1500 });
  }
  const trials = await save('saveTrials');
  assert.equal(trials.config.audible, true);
  assert.equal(trials.summary.invalid, 1);
  assert.equal(new Set(trials.records.filter((t) => !t.invalid).map((t) => t.condition)).size, 5);
  assert.ok(trials.records.slice(1).every((t) => t.latency >= 0 && !t.timeout));
  await p.locator('#personal .close').click();
  await click('calibrate');
  await p.fill('#wait', '0.5');
  await p.fill('#lead', '0.2');
  await p.selectOption('#instrument', '10');
  assert.equal(await p.inputValue('#clef'), 'bass');
  await p.locator('#session button').click();
  await p.locator('#prompt.competitive').waitFor({ timeout: 5000 });
  await p.locator('#keys button').first().click();
  await click('endSession');
  const partial = await save('saveTrials');
  assert.ok(partial.records[0].latency !== null && partial.records[0].method === 'Buttons');
  await p.locator('#personal .close').click();
  console.log('Button input, bass clef selection and early end passed.');
  console.log(
    'Minute, wait, comparison and personal trial screens passed. Manual pause excluded and replayed. No external requests.',
  );
  assert.deepEqual(errors, []);
  console.log('64-seat import, playback and export passed');
} finally {
  await browser.close();
  server.close();
}
