/** Check is silent, and Uno stops only at wrong spots. After a try that needs work, Hear It plays the written rhythm in time at the student's tempo. */
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { practiceFixtures } from '../src/apps/rhythm-walk/shared/fixtures.ts';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { deriveScore } from '../src/music/score.ts';

const host = await hostBuild(), origin = new URL(host.url).origin;
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();

/** Half a second for each quarter, or for each dotted quarter in 6/8. */
function written(plan) {
  const beat = plan.source.measures[0].meter[1] === 8 ? 3 / 8 : 1 / 4;
  return deriveScore(plan.source).attacks.map(({ start }) => start[0] / start[1] / beat * .5);
}
/** Not Uno's own 120, so the student's tempo has to arrive. */
const tempo = 150;
/** `wrong` is the place of one count to get wrong on the first Check. */
async function measure(fixture, wrong) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(20_000); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.knocks = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) { knocks.push({ when, now: this.context.currentTime }); return start.call(this, when, ...rest); };
  });
  await page.goto(`${origin}/rhythm/?fixture=${fixture}`);
  const plan = buildCountingPlan(practiceFixtures.find(f => f.id === fixture).score), due = written(plan);
  const slot = count => page.locator(`.practice-workspace:not(.dig-ending *) .count-slot[data-count-id="${count.id}"]`);
  const enter = async (count, token) => { await slot(count).focus(); await page.locator(`.plan-token-palette button[aria-label="Enter ${token === '&' ? '+' : token}"]`).click(); };
  for (const [i, count] of plan.counts.entries()) await enter(count, i === wrong ? count.expectedToken === '1' ? '2' : '1' : count.expectedToken);
  for (const unit of plan.units) for (const [key, wanted] of [['r', unit.expectedRest], ['c', unit.durationApplicable]]) if (wanted) { await slot(unit.counts[0]).focus(); await page.keyboard.press(key); }
  const reached = state => page.waitForFunction(state => document.querySelector('.dig-ending').open && document.querySelector('.dig-ending').dataset.state === state, state);
  async function check(state) {
    await page.evaluate(() => { knocks.length = 0; });
    // How long he stands still at each place, from the run's own frames.
    await page.evaluate(() => {
      window.stands = []; let left = null, before = 0;
      const watch = now => {
        const dog = document.querySelector('.dig-ending .dig-runner'), dialog = document.querySelector('.dig-ending');
        if (dialog.open && dialog.dataset.state !== 'run') return;
        if (dog && !dog.hidden) { if (dog.style.left === left) stands.at(-1).ms += now - before; else stands.push({ left: left = dog.style.left, ms: 0 }); }
        before = now; requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await page.locator('.count-check').click(); await reached(state);
    const stops = await page.evaluate(() => stands.slice(1, -1).filter(stand => stand.ms > 250).length), spots = await page.locator('.unearth-lump').count();
    assert.equal(stops, spots, `${fixture}: Uno stops once at each wrong spot and nowhere else`);
    assert.equal(await page.evaluate(() => knocks.length), 0, `${fixture}: Check makes no sound`);
    assert.equal(await page.locator('[data-way=hear]').count(), 0, `${fixture}: nothing to hear before a try`);
  }
  await check(wrong === undefined ? 'done' : 'result');
  if (wrong !== undefined) {
    // The chosen lump opens its count, like Edit Counts.
    await page.locator('.unearth-lump.is-chosen').click();
    assert.equal(await page.locator('.dig-ending').evaluate(node => node.open), false);
    await enter(plan.counts[wrong], plan.counts[wrong].expectedToken); await check('done');
  }
  await page.locator('[data-way=tap]').click();
  await page.locator('.score-tempo input').fill(String(tempo)); await page.locator('.score-tempo input').press('Tab');
  await page.getByRole('button', { name: 'Performance pad', exact: true }).focus(); await page.keyboard.press('Space');
  // One tap is not the rhythm.
  await page.waitForFunction(() => document.querySelector('.performance-surface .status').textContent === 'Performing'); await page.waitForTimeout(300); await page.keyboard.press('Space');
  await reached('retry'); await page.locator('.timing-timeline').first().waitFor({ state: 'attached' });
  const hear = page.locator('[data-way=hear]');
  await page.waitForFunction(() => !document.querySelector('.ending-stage').inert);
  await page.evaluate(() => { knocks.length = 0; }); await hear.click();
  await page.waitForFunction(() => knocks.length); assert.equal(await hear.textContent(), 'Stop');
  const heard = (await page.evaluate(() => knocks)).map(knock => Math.max(knock.when, knock.now));
  assert.equal(heard.length, due.length, `${fixture}: one knock for each note`);
  heard.forEach((time, i) => { const late = (time - heard[0] - (due[i] - due[0]) * 120 / tempo) * 1000; assert.ok(Math.abs(late) < 5, `${fixture}: knock ${i + 1} is ${late.toFixed(1)} ms from the written rhythm`); });
  await hear.click(); assert.equal(await hear.textContent(), 'Hear It');
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.dig-ending').evaluate(node => node.open), false);
  assert.deepEqual(errors, []); await context.close();
}
/** Closing while the popup is still laying out its music leaves no error behind. */
async function closeEarly() {
  const page = await browser.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/rhythm/?fixture=quarters`); await page.locator('.count-slot').first().focus(); await page.keyboard.press('1');
  const closed = await page.evaluate(async () => {
    const dialog = document.querySelector('.dig-ending'), check = document.querySelector('.count-check'); let closed = 0;
    for (let turn = 0; turn < 15; turn++) {
      let left = 1 + turn % 5;
      const shut = () => { if (--left) requestAnimationFrame(shut); else if (dialog.open) { dialog.close(); closed++; } };
      requestAnimationFrame(shut); check.click(); for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    }
    return closed;
  });
  assert.equal(closed, 15); assert.deepEqual(errors, []); await page.close();
}
try {
  await Promise.all([closeEarly(), measure('triplet-mixed'), measure('triplet-isolated', 1), measure('six-quarter-eighth', 1), measure('tie-across-bar'), measure('uil-percussion')]);
  console.log('Check is silent, Uno stops only at wrong spots, and Hear It keeps the written rhythm.');
} finally { await browser.close(); await host.close(); }
