// Ollie's Super celebration on the real board, with a controlled clock: the tiger fits every screen, the message comes with
// his roar, large and clear of his face, leaving early ends all of it, and reduced motion is one picture with its message.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { community } from './built-brand.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
import { REVEAL } from '../src/official/shared/ui/ollie/dream.js';
import { reviewScreenshot } from './verification-screenshots.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const out = process.env.TUNO_EVIDENCE_DIR || 'dist/validation/ollie-daydream-' + engine;
await mkdir(out, { recursive: true });
const host = await hostBuild();
const browser = await { chromium, firefox }[engine].launch();
const errors = [];
const stage = '.celebration';

async function open({ viewport, hasTouch }, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, hasTouch, reducedMotion });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'warning' && /drawing/i.test(m.text()) && errors.push(m.text()));
  await page.clock.install();
  await page.goto(new URL('/board/?theme=sunny', host.url).href);
  await page.getByRole('button', { name: 'Super celebration', exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.pauseAt(Date.now() + 60000);
  return page;
}
/** Super deals the buddies in a random order, everyone once a round. Ask until it is his. */
async function callOllie(page) {
  for (let i = 0; i < 10; i++) {
    await page.getByRole('button', { name: 'Super celebration', exact: true }).click();
    await page.locator(stage).waitFor();
    if (await page.locator(stage + ' [data-drawing="ollie/daydream"]').count()) return;
    await page.keyboard.press('Escape');
    await page.locator(stage).waitFor({ state: 'detached' });
  }
  assert.fail('Ollie never had his turn');
}
const read = (page) =>
  page.evaluate(() => {
    const at = (node) => { const { left, top, right, bottom } = node.getBoundingClientRect(); return { left, top, right, bottom }; };
    const node = document.querySelector('.celebration'), title = node.querySelector('h2');
    return {
      message: getComputedStyle(title).visibility, confetti: getComputedStyle(node.querySelector('i')).visibility, label: node.ariaLabel,
      title: at(title), act: at(node.querySelector('.wide-act')), width: innerWidth, height: innerHeight,
      ids: [...node.querySelectorAll('[id]')].map((n) => n.id),
    };
  });
/** Puts these words in the title, dressed as the board would, and measures the letters themselves once they are still. */
const say = (words) => {
  const node = document.querySelector('.celebration'), title = node.querySelector('h2');
  title.textContent = words;
  title.classList.toggle('named-cheer', words.includes(','));
  title.classList.toggle('long-cheer', words.length > 30);
  for (const animation of node.getAnimations({ subtree: true })) if (animation.animationName === 'pop') animation.finish();
  const letters = document.createRange();
  letters.selectNodeContents(title);
  // A line of text is measured with the font's own spare room. The letters and their tails fill 0.55 of the size each way from its middle.
  const size = parseFloat(getComputedStyle(title).fontSize);
  const rects = [...letters.getClientRects()].map(({ left, right, top, bottom }) => ({ left, right, top: (top + bottom) / 2 - size * 0.55, bottom: (top + bottom) / 2 + size * 0.55 }));
  const box = { left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)), top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
  const { left, bottom } = node.querySelector('[aria-label="Dismiss celebration"]').getBoundingClientRect();
  // In his own scene the tiger's whiskers start at x = -50, and his ears at y = -420.
  const svg = node.querySelector('.wide-act > svg'), { x, y } = new DOMPoint(-50, -420).matrixTransform(svg.getScreenCTM());
  return { size, box, face: { left: x, top: y }, close: { left, bottom }, wide: innerWidth, high: innerHeight };
};

try {
  if (community) console.log('The community edition has no Ollie. Skipped.');
  else {
    const profiles = [...primaryViewports, ...secondaryViewports];
    const each = async (profile) => {
      const page = await open(profile);
      await callOllie(page);
      let title;
      let last = 0;
      for (const [ms, name] of [[1500, 'alert'], [2600, 'growing'], [4300, 'tiger'], [5600, 'roar'], [6540, 'shrinking'], [7200, 'still-roaring'], [8400, 'surprised']]) {
        await page.clock.runFor(ms - last);
        last = ms;
        const now = await read(page);
        const seen = ms < REVEAL ? 'hidden' : 'visible';
        assert.equal(now.message, seen, `${profile.id}: the message at ${name}`);
        assert.equal(now.confetti, seen, `${profile.id}: the confetti at ${name}`);
        assert.ok(now.label.length > 5, 'a screen reader has the message from the start');
        assert.equal(new Set(now.ids).size, now.ids.length, 'every id is used once');
        const { act, width, height } = now;
        assert.ok(act.left >= -1 && act.right <= width + 1 && act.top >= -1 && act.bottom <= height + 1, `${profile.id}: he fits ${JSON.stringify(act)}`);
        title ??= now.title;
        assert.deepEqual(now.title.top, title.top, 'nothing moves when it comes');
        await reviewScreenshot(page, { path: `${out}/${profile.id}-${name}.png` });
      }
      await page.clock.runFor(10400 - last);
      // Every usual message, and the longest kind of name, at the size it settles on.
      for (const words of ['What an effort!', 'You kept at it!', 'Look at you go!', 'What an effort, Alexandria!', 'You kept at it, Alexandria-Josephine Montgomery-Featherstonehaugh!']) {
        const { size, box, face, close, wide, high } = await page.evaluate(say, words);
        const where = `${profile.id} “${words}”`;
        assert.ok(box.left >= 0 && box.right <= wide && box.top >= 0 && box.bottom <= high, `${where}: fits ${JSON.stringify(box)}`);
        assert.ok(box.right <= face.left || box.bottom <= face.top, `${where}: clear of his face ${JSON.stringify({ box, face })}`);
        assert.ok(box.right <= close.left || box.top >= close.bottom, `${where}: clear of the close button`);
        // The usual size is min(11vw, 14dvh).
        if (!words.includes(',')) assert.ok(size >= Math.min(wide * 0.11, high * 0.14) * 1.3, `${where}: clearly larger, ${size}`);
      }
      await page.clock.runFor(2000);
      await page.locator(stage).waitFor({ state: 'detached' });
      await page.context().close();
    };
    await Promise.all(Array.from({ length: 3 }, async () => { while (profiles.length) await each(profiles.shift()); }));

    // Leaving in the middle ends it. Nothing arrives later for the next celebration.
    const page = await open(primaryViewports[1]);
    await callOllie(page);
    await page.clock.runFor(5600);
    await page.keyboard.press('Escape');
    await page.locator(stage).waitFor({ state: 'detached' });
    await page.clock.runFor(3000);
    await callOllie(page);
    await page.clock.runFor(1500);
    assert.equal((await read(page)).message, 'hidden', 'the first message does not turn up in the second');
    await page.context().close();

    const still = await open(primaryViewports[0], 'reduce');
    await callOllie(still);
    await still.clock.runFor(400);
    assert.equal((await read(still)).message, 'visible', 'reduced motion has nothing to wait for');
    const picture = () => still.locator(stage + ' .wide-act').innerHTML();
    const before = await picture();
    await still.clock.runFor(1500);
    assert.equal(await picture(), before, 'and it is one picture');
    await reviewScreenshot(still, { path: out + '/reduced.png' });
    await still.context().close();
  }
  assert.deepEqual(errors, []);
  console.log('Ollie’s daydream passed.');
} finally {
  await browser.close();
  await host.close?.();
}
