/** After Check, and after Check Again, the knocks play the written rhythm in time. */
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
/** `wrong` is the place of one count to get wrong on the first Check. It leaves out that note's knock. */
async function measure(fixture, wrong) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 } }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(15_000); page.on('pageerror', error => errors.push(error.message));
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
  async function check(expected, state) {
    await page.evaluate(() => { knocks.length = 0; });
    await page.locator('.count-check').click();
    await page.waitForFunction(state => document.querySelector('.dig-ending').dataset.state === state, state);
    const heard = (await page.evaluate(() => knocks)).map(knock => Math.max(knock.when, knock.now));
    assert.equal(heard.length, expected.length, `${fixture}: one knock for each note`);
    heard.forEach((time, i) => { const late = (time - heard[0] - (expected[i] - expected[0])) * 1000; assert.ok(Math.abs(late) < 5, `${fixture}: knock ${i + 1} is ${late.toFixed(1)} ms from the written rhythm`); });
  }
  await check(wrong === undefined ? due : due.filter((_, i) => i !== wrong), wrong === undefined ? 'done' : 'result');
  if (wrong !== undefined) {
    // Check Again plays the whole rhythm at the same speed.
    await page.locator('.ending-go').click(); await enter(plan.counts[wrong], plan.counts[wrong].expectedToken); await check(due, 'done');
  }
  assert.deepEqual(errors, []); await context.close();
}
try {
  await Promise.all([measure('triplet-mixed'), measure('triplet-isolated', 1), measure('six-quarter-eighth', 1), measure('tie-across-bar'), measure('uil-percussion')]);
  console.log('The knocks after Check keep the written rhythm.');
} finally { await browser.close(); await host.close(); }
