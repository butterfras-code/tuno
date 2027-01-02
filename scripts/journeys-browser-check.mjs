/** Every Watch journey in the ordinary app, with real input. The journey says what to do. This file says what must be true,
 * looking for itself at each milestone. JOURNEYS=chromatic-tug,note-names runs some of them. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { catalog } from './journeys/built-catalog.mjs';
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
      async raised(page) { assert.match(await text(page, '.tug-inline .tug-count'), /^8 notes/); },
      async colored(page) {
        kept = Number(/^(\d+) notes selected/.exec(await text(page, '.tug-inline .tug-count'))?.[1]);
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
    // The app found the hand by itself, and nothing is played yet.
    async hand(page) {
      assert.equal(await page.locator('.warm-up .hand-stage').getAttribute('data-phase'), 'play');
      assert.equal(await page.locator('.warm-up .hand-valve:visible').count(), 3);
      assert.equal(await page.locator('.warm-up-note.is-done').count(), 0);
    },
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
  'yard-guard': () => {
    const dogs = page => page.locator('.yard-dog-slot:visible').count(), clock = page => text(page, '.yard-hud-timer');
    let few;
    return {
      // The opening was really played, so the clock and the pack are the game's own.
      async pressure(page) { assert.match(await clock(page), /^1:(3[0-2]|[12]\d)$/); few = await dogs(page); },
      async pack(page) { assert.equal(await dogs(page), few + 2, 'Two friends joined'); },
      async held(page) {
        assert.match(await clock(page), /^[01]:\d\d$/);
        assert.ok(await page.locator('.yard-play .staff-queue:visible').count(), 'The game goes on');
      },
    };
  },
  'mutt-merge': () => ({
    async chain(page) { assert.ok(await page.locator('.dw-cell[aria-label$=", Whole"]').count(), 'A whole note'); },
    async won(page) { assert.equal(await text(page, '.dw-feedback h2'), 'You made a double whole!'); },
  }),
  'bugle-call': variant => {
    const valves = page => page.locator('.explorer [aria-label^="Valve"][aria-pressed=true]').count(), reading = page => text(page, '.explorer-reading');
    return {
      async call(page) { assert.equal(await valves(page), 0, 'Every note came from the partials'); assert.match(await reading(page), /Open · Partial 3/); },
      async lowered(page) { assert.equal(await valves(page), 2); assert.match(await reading(page), /1 \+ 2/); },
      async slide(page) { assert.equal(await page.getByRole('combobox', { name: 'Instrument', exact: true }).evaluate(node => node.selectedOptions[0].text), variant.settings.second); },
      async farthest(page) { assert.match(await reading(page), /Position 7/); },
    };
  },
  'tuner-trail': () => {
    // The app hears the simulated player through its own pitch detection. On a busy computer the reading can drop out for a
    // moment, so each part has to be right in the same frame, soon.
    const reads = (page, detail, note = '', held = 0) => page.waitForFunction(([detail, note, held]) => {
      const text = selector => document.querySelector(selector)?.textContent ?? '';
      return text('.pitch-detail').includes(detail) && new RegExp('^[' + (note || '^—') + ']').test(text('.pitch-note')) && document.querySelector('.hold-progress').value >= held;
    }, [detail, note, held], { timeout: 1500 }).catch(async error => {
      throw Error(`The tuner never read ${detail} ${note}: ${await text(page, '.pitch-note')} ${await text(page, '.pitch-detail')}`, { cause: error });
    });
    return {
      sharp: page => reads(page, 'sharp', 'AB'),
      'too-far': page => reads(page, 'flat'),
      settled: page => reads(page, 'in tune'),
      treat: page => reads(page, 'in tune', 'F', 1),
    };
  },
  'rehearsal-board': variant => {
    const friend = variant.settings.friend;
    async function onBoard(page) {
      const dog = page.locator(`button.pet[aria-label="${friend}"]`);
      const box = await dog.boundingBox(), { width, height } = page.viewportSize();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, 'The whole dog is on screen');
      assert.equal(await page.locator(`button[aria-label="Move ${friend}"]`).getAttribute('aria-pressed'), 'true');
    }
    const alarm = page => page.locator('.alarm-alert[open]');
    return {
      async 'getting-ready'(page) { assert.match(await text(page, '.countdown .time'), /1[0-3]$/); assert.equal(await alarm(page).count(), 0); await onBoard(page); },
      distracted: onBoard,
      // An alarm takes the whole screen, whatever the teacher was doing.
      async alarm(page) {
        assert.match(await alarm(page).innerText(), /Time’s up!/);
        assert.ok(await alarm(page).locator('[data-buddy="Trooper"]').isVisible());
        assert.equal(await page.locator('.celebration').count(), 0);
      },
      async 'one-more'(page) { assert.equal(await alarm(page).count(), 0); await onBoard(page); },
    };
  },
  'rhythm-craft': variant => ({
    async solved(page) { assert.match(await text(page, '.rc-submit-btn'), /^Solved/); },
    async building(page) { assert.ok(await page.locator('.rc-crew-stage').isVisible()); },
    async built(page) { assert.equal(await text(page, '.rc-upgrade-title'), variant.settings.payoff + '!'); },
  }),
  'big-dream': () => ({
    async roar(page) {
      assert.equal(await page.locator('.celebration [data-drawing="ollie/daydream"]').count(), 1, 'It is his turn');
      assert.ok(await page.locator('.celebration h2').isVisible(), 'The message comes with the roar');
    },
    async message(page) { assert.ok(await page.locator('.celebration h2').isVisible()); },
    async finished(page) { assert.equal(await page.locator('.celebration').count(), 0); },
  }),
  'count-then-play': variant => {
    let exercise;
    const same = async page => assert.equal(await page.locator('.passage[data-exercise-id]').getAttribute('data-exercise-id'), exercise);
    return {
      async style(page) { assert.ok(await page.getByRole('button', { name: 'Numbers and plus' }).isVisible()); },
      async level(page) { assert.match(await text(page, '.dig-sentence strong'), /\D1$/); },
      async counted(page) {
        exercise = await page.locator('.passage[data-exercise-id]').getAttribute('data-exercise-id');
        assert.ok(exercise);
        if (variant.id === 'another-rhythm') assert.equal(await page.locator('.notation [data-kind=rest][data-event]').count(), 1, 'Carl mentions one rest');
      },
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
    // On a phone the dig's Start button names the level.
    // Without a touchscreen there is one more step before a hand can rest.
    // Three differ on purpose. Yard Guard runs on its own clock, so how many notes fit depends on the computer. A phone's
    // board leaves out the announcement, and Rhythm Craft pieces are tapped where they cannot be dragged.
    const asked = trail.filter(step => step.startsWith('press ') && step !== 'press Fit my hand')
      .map(step => journey.id === 'count-then-play' ? step.replace(/^press Start \D+\d$/, 'press Start Practice') : step).join(', ');
    const key = journey.id + variant.id + (['yard-guard', 'rehearsal-board', 'rhythm-craft'].includes(journey.id) ? profile.id : '');
    if (presses.has(key)) assert.equal(asked, presses.get(key), 'One variant always plays the same');
    else presses.set(key, asked);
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

/** On a busy computer the page can move under a press, so Playwright blocks it and tries again. The notes must not change. */
const repeatsPress = { name: 'a press that needed two tries', async run(browser) {
  const asked = [];
  for (const cover of [false, true]) {
    const context = await browser.newContext({ viewport: usual.viewport, serviceWorkers: 'block' });
    await context.addInitScript(cover => {
      window.blocked = 0;
      let moves = 0, sheet;
      addEventListener('mousemove', event => {
        // The first move only arrives. The second belongs to the press.
        if (!cover || event.target.closest?.('button')?.textContent.trim() !== 'Done' || ++moves !== 2) return;
        sheet = document.createElement('div');
        sheet.style.cssText = 'position:fixed;inset:0;z-index:2147483647';
        (event.target.closest('dialog') ?? document.body).append(sheet);
        setTimeout(() => sheet.remove(), 150);
      }, true);
      addEventListener('pointerdown', () => { if (sheet?.isConnected) window.blocked++; }, true);
    }, cover);
    const { page, trail } = await performJourney(context, origin, 'chromatic-tug', { variant: 'g-major' });
    assert.equal(await page.evaluate(() => window.blocked), Number(cover), 'The press was blocked once');
    asked.push(trail.filter(step => step.startsWith('press ')).join(', '));
    await context.close();
  }
  assert.equal(asked[1], asked[0]);
} };

try {
  const journeys = catalog.filter(journey => !only || only.includes(journey.id));
  for (const { id } of catalog) assert.ok(checks[id], `${id} has no checks of its own`);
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
  await workers(only ? jobs : [noticesChange, repeatsPress, ...jobs], () => ({ chromium, firefox })[engine].launch(), { size: 4 });
  console.log(`${engine}: ${jobs.length} performances of ${journeys.length} journeys passed`);
} finally { await host.close(); }
