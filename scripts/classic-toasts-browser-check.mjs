// The six Classic super toasts on the real board, with a controlled clock: whole on every screen, in from beyond the edge,
// one message at the right moment, nothing left running after an early exit, and one picture with reduced motion.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { community } from './built-brand.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const out = process.env.TUNO_EVIDENCE_DIR || 'dist/validation/classic-toasts-' + engine;
await mkdir(out, { recursive: true });
const host = await hostBuild();
const browser = await { chromium, firefox }[engine].launch();
const errors = [];
const stage = '.celebration';
const names = ['uno', 'percy', 'trooper', 'daisy', 'ollie', 'squirrels'];
/** Moments worth a look, and when each is over: its length and a short hold. */
const films = {
  uno: { at: [250, 700, 2300, 5400], end: 9300 },
  percy: { at: [400, 1900, 4350, 6500], end: 7500 },
  trooper: { at: [400, 2700, 4980, 7300], end: 8300 },
  daisy: { at: [700, 1250, 3900, 7900], end: 8500 },
  squirrels: { at: [300, 1750, 2300, 2620, 4300], end: 6300 },
  ollie: { at: [400, 3300, 4360, 5600, 7200], end: 9700, reveal: 3760 },
};

async function open({ viewport, hasTouch }, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, hasTouch, reducedMotion });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'warning' && /drawing/i.test(m.text()) && errors.push(m.text()));
  await page.clock.install();
  await page.goto(new URL('/board/?theme=classic', host.url).href);
  await page.getByRole('button', { name: 'Super celebration', exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.clock.pauseAt(Date.now() + 60000);
  return page;
}
const press = async (page) => {
  await page.getByRole('button', { name: 'Super celebration', exact: true }).click();
  await page.locator(stage).waitFor();
  const drawing = await page.locator(stage + ' .wide-act > svg').getAttribute('data-drawing');
  return names.find((name) => drawing.startsWith(`classic/${name}/`));
};
const leave = async (page) => {
  await page.keyboard.press('Escape');
  await page.locator(stage).waitFor({ state: 'detached' });
};
const read = (page, elapsed) =>
  page.evaluate((ms) => {
    const at = (node) => { const { left, top, right, bottom, width } = node.getBoundingClientRect(); return { left, top, right, bottom, width }; };
    const node = document.querySelector('.celebration'), title = node.querySelector('h2'), svg = node.querySelector('.wide-act > svg');
    // Playwright's clock advances the actors, but CSS runs on the document timeline.
    // Measure the same instant in both. A just-started scale-in can pull a flying biscuit on screen.
    if (ms !== undefined) {
      for (const animation of node.getAnimations({ subtree: true })) {
        if (animation.animationName !== 'pop') continue;
        animation.pause();
        animation.currentTime = ms;
      }
    }
    const flight = svg.querySelector('[id$="-flight"]');
    return {
      message: getComputedStyle(title).visibility, title: at(title), act: at(svg.parentElement), width: innerWidth, height: innerHeight,
      flight: flight && flight.getAttribute('display') !== 'none' ? at(flight) : null,
      ids: [...node.querySelectorAll('[id]')].map((n) => n.id),
      // What is drawn of the runner, wherever she is.
      runner: svg.dataset.drawing === 'classic/daisy/run' ? at([...svg.children].find((n) => n.tagName === 'g')) : null,
    };
  }, elapsed);

try {
  if (community) console.log('The community edition has no Classic buddies. Skipped.');
  else {
    // The primary sizes watch every film to its end. The others look at the moments that depend on the size of the screen.
    const profiles = [...primaryViewports.map((p) => ({ ...p, whole: true })), ...secondaryViewports];
    const each = async (profile) => {
      const page = await open(profile);
      // Each picture comes from elapsed time. Play one complete sequence
      // frame by frame, then jump between the same measured poses elsewhere.
      const advance = async ms => {
        if (profile.id === 'chromebook') return page.clock.runFor(ms);
        await page.clock.fastForward(ms - 50);
        await page.clock.runFor(50);
      };
      const seen = new Set();
      // Super deals everyone once a round.
      for (let turn = 0; turn < names.length; turn++) {
        const name = await press(page);
        assert.ok(names.includes(name) && !seen.has(name), `unexpected or repeated performer ${name}`);
        seen.add(name);
        const film = films[name];
        let last = 0;
        for (const ms of profile.whole ? film.at : film.at.slice(0, 3)) {
          await advance(ms - last);
          last = ms;
          const now = await read(page, ms), { act, title, width, height } = now, where = `${profile.id} ${name} at ${ms}`;
          assert.equal(now.message, film.reveal && ms < film.reveal ? 'hidden' : 'visible', `${where}: the message`);
          assert.equal(new Set(now.ids).size, now.ids.length, `${where}: every id is used once`);
          assert.ok(act.left >= -1 && act.right <= width + 1 && act.top >= -1 && act.bottom <= height + 1, `${where}: fits ${JSON.stringify(act)}`);
          assert.ok(title.left >= -1 && title.right <= width + 1 && title.top >= -1, `${where}: the message fits`);
          if (name === 'uno' && ms === 250) assert.ok(!now.flight || now.flight.right <= 1, `${where}: the biscuit starts out of sight`);
          if (name === 'daisy' && ms === 1250) assert.ok(!now.runner || now.runner.right <= 1, `${where}: she has left the screen`);
          if (profile.whole) await reviewScreenshot(page, { path: `${out}/${profile.id}-${name}-${ms}.png` });
        }
        if (!profile.whole) { await leave(page); continue; }
        if (film.reveal > last) {
          await page.clock.runFor(film.reveal + 60 - last);
          last = film.reveal + 60;
          assert.equal((await read(page)).message, 'visible', `${profile.id} ${name}: the message comes`);
          await page.clock.runFor(500);
          last += 500;
          await reviewScreenshot(page, { path: `${out}/${profile.id}-${name}-message.png` });
        }
        await advance(film.end + 100 - last);
        await page.locator(stage).waitFor({ state: 'detached' });
      }
      assert.equal(seen.size, names.length, `${profile.id}: everyone had a turn`);
      await page.context().close();
    };
    await Promise.all(Array.from({ length: 6 }, async () => { while (profiles.length) await each(profiles.shift()); }));

    // Leaving in the middle ends it. The next one starts from its own beginning, without the first one's message.
    const page = await open(primaryViewports[1]);
    for (let turn = 0; turn < names.length; turn++) {
      await press(page);
      await page.clock.runFor(3000);
      await leave(page);
      await page.clock.runFor(9000);
      assert.equal(await page.locator(stage).count(), 0, 'nothing comes back');
    }
    await page.context().close();

    const still = await open(primaryViewports[0], 'reduce');
    for (let turn = 0; turn < names.length; turn++) {
      const name = await press(still);
      await still.clock.runFor(400);
      assert.equal((await read(still)).message, 'visible', 'reduced motion has nothing to wait for');
      const picture = () => still.locator(stage + ' .wide-act').innerHTML();
      const before = await picture();
      await still.clock.runFor(1500);
      assert.equal(await picture(), before, `${name} is one picture`);
      await reviewScreenshot(still, { path: `${out}/reduced-${name}.png` });
      await leave(still);
    }
    await still.context().close();
  }
  assert.deepEqual(errors, []);
  console.log('Classic super toasts passed.');
} finally {
  await browser.close();
  await host.close?.();
}
