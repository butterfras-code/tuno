/** Every Watch journey in the ordinary app, with real input. The journey says what to do. This file says what must be true,
 * looking for itself at each milestone. JOURNEYS=chromatic-tug,note-names runs some of them. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { catalog } from '../src/watch/catalog.ts';
import { community } from './built-brand.mjs';
import { JourneyFailure, performJourney, requireComplete } from './journeys/runner.mjs';
import { workers } from './journeys/workers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', only = process.env.JOURNEYS?.split(',');
const evidence = `dist/validation/journeys-${engine}`;
await mkdir(evidence, { recursive: true });
const usual = { id: '1366x768', viewport: { width: 1366, height: 768 } };
const host = await hostBuild(), origin = new URL(host.url).origin;

const text = (page, selector) => page.locator(selector).first().textContent();
const pressedValves = page => page.locator('.warm-up [aria-label^="Valve"][aria-pressed=true]').evaluateAll(nodes => nodes.map(node => node.ariaLabel));
/** Keys outside the range look unavailable and stay solid: the case behind them is dark. TUNODEVELO-126. */
async function solidKeys(page) {
  const keys = await page.locator('.keyboard-answers .piano-key:visible').evaluateAll(nodes => nodes.map(node => {
    const { opacity, backgroundImage } = getComputedStyle(node);
    return { off: node.disabled, black: node.classList.contains('piano-key--black'), opacity, backgroundImage };
  }));
  assert.ok(keys.some(key => key.off && key.black) && keys.some(key => key.off && !key.black), 'This range leaves out black and white keys');
  assert.deepEqual([...new Set(keys.map(key => key.opacity))], ['1'], 'Every key is solid');
  const white = off => keys.find(key => !key.black && key.off === off).backgroundImage;
  assert.notEqual(white(true), white(false), 'A key outside the range looks different');
}
const checks = {
  'chromatic-tug': variant => {
    let kept;
    return {
      async raised(page) { assert.match(await text(page, '.tug-inline .tug-stats strong'), /^8 notes/); },
      async colored(page) {
        kept = Number(/^(\d+) notes selected/.exec(await text(page, '.tug-inline .tug-stats strong'))?.[1]);
        assert.ok(kept > 8, 'The added note joins the eight in the key');
        assert.equal(await page.getByRole('button', { name: variant.settings.add, exact: true }).getAttribute('aria-pressed'), 'true');
      },
      // The round ends on the same rope and offers the same notes again (B06).
      async rope(page) {
        const said = await page.locator('.tug-outro[open]').innerText();
        assert.match(said, new RegExp(`named all \\d+ notes in ${variant.settings.key}`, 'i'));
        assert.match(said, new RegExp(`the same ${kept} notes`));
      },
    };
  },
  'note-names': () => ({
    async 'first-answer'(page) { assert.match(await text(page, '#practice-counts'), /^1 correct \/ 1 attempts · Accuracy 100%/); },
    // A miss is named, costs the streak, and the round goes on (P04).
    async miss(page) { assert.match(await text(page, '#practice-counts'), /^3 correct \/ 4 attempts .* Streak 0 \(best 3\)/); },
    async recovered(page) { assert.match(await text(page, '#practice-counts'), /^4 correct \/ 5 attempts .* Streak 1/); },
    async finished(page) { assert.match(await page.locator('.tug-outro[open]').innerText(), /named 10 of 11 notes/); },
  }),
  'trumpet-warm-up': () => ({
    async 'first-valve'(page) { assert.deepEqual(await pressedValves(page), ['Valve 1']); },
    async 'two-valves'(page) { assert.deepEqual(await pressedValves(page), ['Valve 1', 'Valve 2']); },
    // Open is a lift, never a press (B03).
    async open(page) { assert.deepEqual(await pressedValves(page), []); },
    // One clear next step (TUNODEVELO-125).
    async finished(page) {
      await page.locator('.warm-up .warm-up-next').waitFor();
      assert.equal(await page.locator('.warm-up .control--cta:visible:not(.control--alternative)').count(), 1);
      await page.getByRole('button', { name: 'Play again', exact: true }).waitFor();
    },
  }),
  'bass-fixed-do': () => ({
    async 'first-answer'(page) {
      assert.match(await page.locator('.staff-panel > .staff:visible').getAttribute('aria-label'), /^bass clef, no key signature/);
      await page.getByRole('button', { name: 'Fa', exact: true }).waitFor();
    },
    async finished(page) { assert.match(await page.locator('.tug-outro[open]').innerText(), /10 of 11/); },
  }),
  'piano-challenge': () => ({
    'first-answer': solidKeys,
    async miss(page) { assert.match(await text(page, '#challenge-stats'), /3 \/ 10 correct · 0 in a row/); },
    async finished(page) { assert.match(await text(page, '.challenge-outro[open] .outro-said'), /10 of 10.*91%/); },
  }),
  'big-dream': () => ({
    async roar(page) {
      if (community) return;
      assert.equal(await page.locator('.celebration [data-drawing="ollie/daydream"]').count(), 1, 'It is his turn');
      assert.equal(await page.locator('.celebration h2').isVisible(), false, 'The message waits for him');
    },
    async message(page) { assert.ok(await page.locator('.celebration h2').isVisible()); },
    async finished(page) { assert.equal(await page.locator('.celebration').count(), 0); },
  }),
  'count-then-play': () => {
    let exercise;
    const same = async page => assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'), exercise);
    return {
      async counted(page) { exercise = await page.locator('.passage').getAttribute('data-exercise-id'); assert.ok(exercise); },
      async checked(page) { assert.match(await text(page, '.counting-totals'), /100%/); await same(page); },
      async played(page) { await page.locator('#performance-results-heading').filter({ hasText: 'Performance results' }).waitFor({ state: 'attached' }); await same(page); },
    };
  },
};

const presses = new Map();
const play = (journey, variant, profile) => ({ name: `${journey.id} (${variant.id}) at ${profile.id}`, async run(browser) {
  const context = await browser.newContext({ viewport: profile.viewport, hasTouch: profile.hasTouch, serviceWorkers: 'block' });
  try {
    const look = checks[journey.id](variant);
    const { page, trail } = await performJourney(context, origin, journey.id, { variant: variant.id, look: (milestone, page) => look[milestone]?.(page) });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Nothing scrolls sideways');
    await reviewScreenshot(page, { path: `${evidence}/${journey.id}-${variant.id}-${profile.id}.png` });
    // The same variant asks for the same things at every size, so a failure can be repeated.
    // Touch screens add a step that places the hand.
    const asked = trail.filter(step => step.startsWith('press ') && step !== 'press Place them for me').join(', '), key = journey.id + variant.id;
    assert.equal(asked, presses.get(key) ?? asked, 'One variant always plays the same');
    presses.set(key, asked);
  } catch (error) {
    await error.page?.screenshot({ path: `${evidence}/failed-${journey.id}-${variant.id}-${profile.id}.png` }).catch(() => {});
    throw error;
  } finally { await context.close(); }
} });

/** The check has to notice when an app changes. Rename one button and it must stop there and say so. */
const noticesChange = { name: 'a renamed button', async run(browser) {
  const context = await browser.newContext({ viewport: usual.viewport, serviceWorkers: 'block' });
  await context.addInitScript(() => new MutationObserver(() => {
    for (const node of document.querySelectorAll('button')) if (node.textContent.trim() === 'Finish') node.ariaLabel = 'Stop here';
  }).observe(document, { childList: true, subtree: true }));
  await assert.rejects(performJourney(context, origin, 'chromatic-tug', { variant: 'f-major' }), error => {
    assert.ok(error instanceof JourneyFailure);
    assert.match(error.message, /^chromatic-tug \(f-major\) stopped after “press Finish”/);
    return true;
  });
  await context.close();
} };

try {
  const journeys = catalog.filter(journey => !only || only.includes(journey.id));
  assert.deepEqual(Object.keys(checks).sort(), catalog.map(journey => journey.id).sort(), 'Every journey has checks of its own');
  for (const journey of catalog) {
    const known = new Set(journey.milestones.map(item => item.id));
    for (const name of Object.keys(checks[journey.id](journey.variants[0]))) assert.ok(known.has(name), `${journey.id} has no milestone ${name}`);
  }
  assert.throws(() => requireComplete(catalog[0], ['pulled']), /Expected pulled, raised/);
  const jobs = journeys.flatMap(journey => [
    ...journey.variants.map(variant => play(journey, variant, usual)),
    ...journey.viewports.map(id => {
      const profile = viewportProfiles.find(item => item.id === id);
      assert.ok(profile, `${journey.id} names an unknown viewport: ${id}`);
      return play(journey, journey.variants[0], profile);
    }),
  ]);
  await workers(only ? jobs : [noticesChange, ...jobs], () => ({ chromium, firefox })[engine].launch());
  console.log(`${engine}: ${jobs.length} performances of ${journeys.length} journeys passed`);
} finally { await host.close(); }
