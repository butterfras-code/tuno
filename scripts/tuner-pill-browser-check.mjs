import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
import { TUNER_ACCURACIES } from '../src/music/tool-options.ts';

// The pill shows where in tune begins and the tint on the bar shows how far a note
// already in tune can drift. Both must match the preset at every lane size.
const engine = process.env.TUNO_BROWSER || 'chromium';
const out = `dist/validation/tuner-pill-${engine}`;
mkdirSync(out, { recursive: true });
const host = await hostBuild(), browser = await { chromium, firefox }[engine].launch();
const profiles = [...primaryViewports, ...secondaryViewports];

const choose = async (page, label) => {
  await page.getByRole('button', { name: 'Tuner accuracy', exact: true }).click();
  await page.getByRole('menuitemradio', { name: label, exact: true }).click();
};
const sample = async (page, cents) => {
  await page.evaluate(cents => {
    const form = document.querySelector('#pitch-form');
    form.querySelector('input').value = String(440 * 2 ** (cents / 1200));
    form.closest('details').open = true; form.requestSubmit(); form.closest('details').open = false;
  }, cents);
  await page.waitForFunction(cents => Math.abs(parseFloat(document.querySelector('.pitch-marker').style.top) - (50 - cents)) < 0.01, cents);
};
/** Everything in cents from center, using the drawn +50 and -50 ticks as the scale. */
const measure = page => page.evaluate(() => {
  const middle = rect => (rect.top + rect.bottom) / 2;
  const box = selector => document.querySelector(selector).getBoundingClientRect();
  const ticks = [...document.querySelectorAll('.lane-tick')].map(tick => tick.getBoundingClientRect().top);
  const scale = (ticks[4] - ticks[0]) / 100, zero = (ticks[4] + ticks[0]) / 2;
  const cents = y => (zero - y) / scale;
  const pill = box('.lane-center'), stay = box('.lane-stay');
  const covers = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const labels = [...document.querySelectorAll('.lane-tick:not(.lane-tick--center) span')].map(label => label.getBoundingClientRect());
  return {
    pixel: 1 / scale, pill: [cents(pill.top), cents(pill.bottom)], stay: [cents(stay.top), cents(stay.bottom)],
    bone: cents(middle(box('.pitch-marker'))), touched: labels.filter(label => covers(label, pill) || covers(label, stay)).length,
  };
});
const near = (actual, expected, tolerance, message) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual.toFixed(2)}, expected ${expected}`);

async function check({ id, viewport, hasTouch }) {
  const context = await browser.newContext({ viewport, hasTouch, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(new URL('/tune/?theme=sunny', host.url).href);
  await page.locator('.pitch-lane').waitFor();
  for (const { label, enterCents, leaveCents } of [...TUNER_ACCURACIES].reverse()) {
    await choose(page, label);
    for (const [cents, inside] of [[enterCents - 0.5, true], [enterCents + 0.5, false], [-enterCents + 0.5, true], [-enterCents - 0.5, false]]) {
      await sample(page, cents);
      // Reduced motion: the new size is already there, with no transition to wait for.
      const seen = await measure(page), where = `${engine} ${id} ${label}`;
      const rounding = seen.pixel;
      near(seen.pill[0], enterCents, rounding, `${where} pill top`);
      near(seen.pill[1], -enterCents, rounding, `${where} pill bottom`);
      near(seen.stay[0], leaveCents, rounding, `${where} drift top`);
      near(seen.stay[1], -leaveCents, rounding, `${where} drift bottom`);
      near(seen.bone, cents, rounding, `${where} bone`);
      assert.equal(seen.touched, 0, `${where}: number labels stay clear of the pill and tint`);
      await page.waitForFunction(inside => /In tune/.test(document.querySelector('.pitch-feedback').textContent) === inside, inside,
        { timeout: 2000 }).catch(() => assert.fail(`${where}: words disagree with the pill at ${cents} cents`));
    }
    await page.screenshot({ path: `${out}/${id}-${label}.png` });
  }
  await context.close();
}
try {
  // Three at a time keeps the shared computer usable.
  const queue = [...profiles];
  await Promise.all([1, 2, 3].map(async () => { while (queue.length) await check(queue.shift()); }));

  // With motion allowed, the pill passes through sizes in between.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(new URL('/tune/?theme=sunny', host.url).href);
  await page.locator('.pitch-lane').waitFor();
  const heights = await page.evaluate(async () => {
    const pill = document.querySelector('.lane-center'), sizes = [];
    const read = () => pill.getBoundingClientRect().height;
    document.querySelector('[aria-label="Tuner accuracy"]').click();
    [...document.querySelectorAll('[role=menuitemradio]')].find(item => item.textContent.trim() === 'ADV').click();
    for (const start = performance.now(); performance.now() - start < 500;) { sizes.push(read()); await new Promise(requestAnimationFrame); }
    return sizes;
  });
  assert.ok(heights.some(height => height < heights[0] - 2 && height > heights.at(-1) + 2), `smooth resize: ${heights}`);
  near(heights.at(-1) / heights[0], 8 / 18, 0.02, 'settles at the Advanced size');
  await context.close();
  console.log(`${engine}: pill, drift tint, bone and words match all three presets at ${profiles.length} sizes`);
} finally { await browser.close(); }
process.exit(0);
