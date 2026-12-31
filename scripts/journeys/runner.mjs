/** Performs a Watch journey in the ordinary app, with real clicks, drags and keys. */
import { areas, catalog } from '../../src/watch/catalog.ts';
import { scripts } from '../../src/watch/journeys/index.ts';
import { musician } from '../../src/watch/frame/musician.ts';
import { stoppableClock } from '../../src/watch/frame/clock.ts';
import { describe, seedChance, touch } from '../../src/watch/journeys/stage.ts';


/** Names the journey, variant and step in every failure. */
export class JourneyFailure extends Error {
  constructor(journey, variant, trail, cause) {
    super(`${journey.id} (${variant.id}) stopped after “${trail.at(-1) ?? 'opening the page'}”: ${cause.message}\nSteps: ${trail.slice(-8).join(' → ')}`, { cause });
    this.name = 'JourneyFailure'; this.journey = journey.id; this.variant = variant.id; this.trail = trail;
  }
}
/** Each check passes the milestones it saw, so a journey that ends early can never count. */
export function requireComplete(journey, reached) {
  const expected = journey.milestones.map(milestone => milestone.id);
  if (JSON.stringify(reached) !== JSON.stringify(expected)) throw Error(`Expected ${expected.join(', ')}. Reached ${reached.join(', ') || 'nothing'}.`);
}

function browserStage(page, variant, { trail, look, reached }) {
  const button = (name, within) => (within ? page.locator(within) : page).getByRole('button', { name, exact: true, disabled: false }).filter({ visible: true }).first();
  const step = (words, act) => { trail.push(words); return act(); };
  /** A step that presses once, however many tries the browser needs. */
  const pressing = (words, act) => step(words, async () => { await page.evaluate(() => window.watchPress()); return act(); });
  let rate = 1;
  const pace = times => { rate = times; return page.evaluate(times => window.watchClock.speed(times, times !== 1), times); };
  return {
    setting: name => variant.settings[name] ?? '',
    open: () => step('open', async () => { if (rate !== 1) await pace(1); }),
    rush: pace,
    see: selector => page.locator(selector).evaluateAll(describe),
    press: (name, { center, within, keyboard } = {}) => pressing('press ' + name, async () => {
      const target = button(name, within);
      if (center) await target.evaluate(node => node.scrollIntoView({ block: 'center', inline: 'nearest' }));
      // Like the frame's button.click(), Enter activates a drag handle with click detail zero.
      if (keyboard) return target.press('Enter');
      // A pointer arrives before it presses, and the board brings its faded controls back for it.
      await target.hover({ force: true });
      await target.click();
    }),
    choose: (label, option) => step(`choose ${option} for ${label}`, () =>
      page.getByRole('combobox', { name: label, exact: true }).filter({ visible: true }).first().selectOption({ label: option })),
    tick: label => pressing('tick ' + label, () => page.getByRole('checkbox', { name: label, exact: true }).check()),
    calm: () => page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),
    grab: (selector, { quick } = {}) => pressing('hold ' + selector, async () => {
      const target = page.locator(selector).filter({ visible: true }).first();
      // Phones float Start over the bottom edge, where it could take the press.
      if (!quick) await target.evaluate(node => node.scrollIntoView({ block: 'center' }));
      // A toy that moves by itself never counts as stable, so hold it where it is now.
      const box = await target.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y); await page.mouse.down();
      return {
        move: (dx, dy) => step(`drag to ${Math.round(dx)}, ${Math.round(dy)}`, () => page.mouse.move(x + dx, y + dy, { steps: 12 })),
        drop: () => step('let go', () => page.mouse.up()),
      };
    }),
    rest: (selector, tips) => pressing('rest fingertips on ' + selector, async () => {
      const target = page.locator(selector).filter({ visible: true }).first();
      if (!await target.evaluate((node, tips) => tips.every(({ x, y }) => node.contains(document.elementFromPoint(x, y))), tips)) throw Error('A finger would land on something else');
      await target.evaluate(touch, ['pointerdown', tips]);
      return { lift: () => step('lift the hand', () => target.evaluate(touch, ['pointerup', tips])) };
    }),
    hands: names => step('rest a hand', async () => { for (const name of names) await button(name).waitFor(); }),
    hold: key => step('hold ' + key, () => page.keyboard.down(key)),
    release: key => step('release ' + key, () => page.keyboard.up(key)),
    tone: (hz, ms) => page.evaluate(([hz, ms]) => { if (hz === null) window.watchMusician.rest(); else window.watchMusician.glide(hz, ms); }, [hz, ms]),
    linger: async () => {},
    pass: ms => new Promise(done => setTimeout(done, Math.max(0, ms / rate))),
    now: () => performance.now(),
    reach: milestone => step('reach ' + milestone, async () => { reached.push(milestone); await look?.(milestone, page); }),
  };
}

class Enough extends Error {}

/** Plays one journey in a fresh page of `context`. `look` runs at every milestone. `stopAt` ends there, for a picture:
 * only a journey played to its end counts as checked. Give each Firefox page its own browser, because they share focus. */
export async function performJourney(context, origin, id, { variant: wanted, look, theme = 'sunny', stopAt } = {}) {
  const journey = catalog.find(item => item.id === id), variant = journey?.variants.find(item => item.id === wanted) ?? journey?.variants[0];
  if (!journey || wanted && variant.id !== wanted) throw Error(`Unknown journey: ${id} ${wanted ?? ''}`);
  const page = await context.newPage(), trail = [], reached = [], problems = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', error => problems.push(error.message));
  // Only the clock that hurries through an opening comes from Watch. The app and its rules are the ordinary ones.
  if (journey.underWay) await page.addInitScript(`window.watchClock = (${stoppableClock})()`);
  if (journey.musician) await page.addInitScript(`window.watchMusician = (${musician})(AudioContext);
    Object.defineProperty(navigator, 'mediaDevices', { value: window.watchMusician.devices });`);
  await page.addInitScript(`window.watchPress = (${seedChance})(${variant.seed})`);
  try {
    await page.goto(`${origin}${areas[journey.area].page}?${journey.opens ? journey.opens + '&' : ''}theme=${theme}`);
    await scripts[id](browserStage(page, variant, { trail, reached, look: async (milestone, shown) => {
      await look?.(milestone, shown);
      if (milestone === stopAt) throw new Enough();
    } }));
    requireComplete(journey, reached);
    if (problems.length) throw Error('Page errors: ' + problems.join('; '));
  } catch (error) {
    if (error instanceof Enough) return { page, journey, variant, reached, trail };
    throw Object.defineProperty(new JourneyFailure(journey, variant, trail, error), 'page', { value: page });
  }
  return { page, journey, variant, reached, trail };
}
