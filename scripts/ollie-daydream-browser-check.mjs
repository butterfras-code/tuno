// Ollie's Super celebration on the real board, with a controlled clock: the tiger fits every screen, the message waits for him,
// leaving early ends all of it, and reduced motion is one picture with its message.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { community } from './built-brand.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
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
        assert.equal(now.message, 'hidden', `${profile.id}: the message waits at ${name}`);
        assert.equal(now.confetti, 'hidden', `${profile.id}: so does the confetti`);
        assert.ok(now.label.length > 5, 'a screen reader has the message from the start');
        assert.equal(new Set(now.ids).size, now.ids.length, 'every id is used once');
        const { act, width, height } = now;
        assert.ok(act.left >= -1 && act.right <= width + 1 && act.top >= -1 && act.bottom <= height + 1, `${profile.id}: he fits ${JSON.stringify(act)}`);
        title ??= now.title;
        assert.deepEqual(now.title.top, title.top, 'nothing moves while it waits');
        await reviewScreenshot(page, { path: `${out}/${profile.id}-${name}.png` });
      }
      await page.clock.runFor(10400 - last);
      const end = await read(page);
      assert.equal(end.message, 'visible', `${profile.id}: the message comes`);
      assert.ok(end.title.left >= -1 && end.title.right <= end.width + 1 && end.title.top >= -1, `${profile.id}: the message fits`);
      await reviewScreenshot(page, { path: `${out}/${profile.id}-message.png` });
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
