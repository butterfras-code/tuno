// Setting the time in place and the full-screen finish. Run on a build:
//   node scripts/board-timer-browser-check.mjs [scenario ...]
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { verifySurface } from './board-geometry.mjs';
import { fillAlarmTime, openTray } from './board-press.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';

const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium';
const out = process.env.BOARD_CAPTURE || 'dist/validation/timer-' + engine;
await mkdir(out, { recursive: true });
const community = JSON.parse(await readFile('dist/release.json', 'utf8')).edition === 'community';
const chosen = process.argv.slice(2),
  scenarios = [];
const minute = 60000;

function scenario(id, run, { theme = 'sunny', viewport = { width: 1366, height: 768 }, ...options } = {}) {
  if (chosen.length && !chosen.includes(id)) return;
  scenarios.push([id, run, theme, viewport, options]);
}
async function perform(browser, [id, run, theme, viewport, options]) {
  const ctx = await browser.newContext({ viewport, hasTouch: true, ...options });
  const p = await ctx.newPage(),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(9000);
  // The page's own clock moves on request. Its timers follow. A long wait skips ahead with fastForward,
  // because runFor also plays every animation frame on the way.
  await p.clock.install({ time: new Date(2026, 8, 8, 10, 0, 0) });
  await p.addInitScript(() => {
    window.notes = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.notes++;
      return start.apply(this, args);
    };
    let away = false;
    Object.defineProperty(document, 'hidden', { get: () => away });
    window.away = (value) => {
      away = value;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  });
  const button = (name, scope = p) => scope.getByRole('button', { name, exact: true });
  const timer = p.locator('[data-kind=timer]');
  const screen = p.locator('.alarm-alert');
  const h = {
    p,
    button,
    timer,
    screen,
    click: (name, scope) => button(name, scope).click(),
    reads: (time) => timer.locator('.time[aria-label="' + time + '"]').waitFor(),
    ready: async () => {
      await p.locator('main:not([inert]) .dock').waitFor();
      await p.evaluate(() => document.fonts.ready);
    },
    notes: () => p.evaluate(() => window.notes),
    gone: () => screen.waitFor({ state: 'detached' }),
    focused: (locator) => locator.evaluate((n) => n === document.activeElement),
    sound: async (name) => {
      await timer.hover();
      await p.getByLabel('Alarm sound').selectOption(name);
    },
    shot: (name, options = { path: out + '/' + name + '.png' }) => (/^fail/i.test(name) ? p.screenshot(options) : reviewScreenshot(p, options)),
    // Where the digits and Start are, to a tenth of a pixel.
    places: () =>
      timer.evaluate((node) =>
        [...node.querySelectorAll('.unit:not([hidden]) .digits, .control--transport')].map((n) => {
          const { x, y, width, height } = n.getBoundingClientRect();
          // Start, Pause and Restart can differ in width beside Reset. Their top edge must not.
          return n.matches('.digits') ? [x, y, width, height].map((v) => v.toFixed(1)).join() : y.toFixed(1);
        }),
      ),
  };
  try {
    await p.goto(new URL('/board/?theme=' + theme, host.url).href);
    await h.ready();
    await p.clock.pauseAt(new Date(2026, 8, 8, 10, 1, 0));
    await button('Clock & timer').click();
    await timer.waitFor();
    await run(h);
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (e) {
    await h.shot('failed-' + id).catch(() => {});
    e.message = id + ': ' + e.message;
    throw e;
  } finally {
    await ctx.close();
  }
}

scenario('arrows', async ({ p, click, reads, button, focused, timer }) => {
  await reads('02:00');
  assert.equal(await button('Custom').count(), 0);
  await click('Add 1 minute');
  await reads('03:00');
  await click('Add 5 seconds');
  await reads('03:05');
  await click('Remove 5 seconds');
  await click('Remove 5 seconds');
  await reads('02:55');
  await click('1 min');
  await reads('01:00');
  assert.equal(await p.locator('dialog[open],.widget-editor').count(), 0);
  // Nothing to apply: a reload keeps it.
  await click('Add 1 minute');
  await p.clock.runFor(400);
  await p.reload();
  await reads('02:00');
  // 00:00 never starts, and the arrows stop there.
  await click('Remove 1 minute');
  await click('Remove 1 minute');
  await reads('00:00');
  assert(await button('Start').isDisabled());
  await timer.getByText('Set a time').waitFor();
  assert.equal(await button('Remove 5 seconds').getAttribute('aria-disabled'), 'true');
  await button('Remove 5 seconds').dispatchEvent('click');
  await reads('00:00');
  await click('Add 5 seconds');
  await reads('00:05');
  assert(!(await button('Start').isDisabled()));
  // The keyboard works an arrow, and it keeps the focus.
  await button('Add 1 minute').focus();
  await p.keyboard.press('Enter');
  await p.keyboard.press('Space');
  await reads('02:05');
  assert(await focused(button('Add 1 minute')));
  // The new time is said once, when the pressing stops.
  await p.clock.runFor(700);
  assert.equal(await timer.locator('.spoken').textContent(), '02:05');
});

scenario('hold', async ({ p, click, reads, button, timer }) => {
  const arrow = button('Add 1 minute');
  const box = await arrow.boundingBox();
  const value = async () => {
    const parts = (await timer.locator('.time').getAttribute('aria-label')).split(':').map(Number);
    return parts.reduce((total, n) => total * 60 + n, 0);
  };
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.clock.runFor(400);
  assert.equal(await value(), 120);
  await p.clock.runFor(1000);
  const early = (await value()) / 60 - 2;
  await p.clock.runFor(1000);
  const later = (await value()) / 60 - 2 - early;
  assert(early >= 3 && later > early, `Slow, then faster: ${early} then ${later}`);
  await p.mouse.up();
  const held = await value();
  await p.clock.runFor(2000);
  assert.equal(await value(), held, 'Letting go stops, and the release is not another press');
  // Held to the end, it stops at the longest time. Every frame of a held button is played, so skip the middle of the day.
  const hold = async () => {
    await arrow.focus();
    const { x, y, width, height } = await arrow.boundingBox();
    await p.mouse.move(x + width / 2, y + height / 2);
    await p.mouse.down();
  };
  await hold();
  for (let i = 0; i < 30 && (await value()) < 3600; i++) await p.clock.runFor(1000);
  await p.mouse.up();
  // Past an hour, the hours have their own arrow.
  while ((await value()) < 23 * 3600) await button('Add 1 hour').click();
  assert((await value()) < 24 * 3600 - 1, 'There is still some way to go');
  await hold();
  await p.clock.runFor(15000);
  await reads('23:59:59');
  await p.mouse.up();
  await verifySurface(p, 'longest time');
  await button('Remove 1 hour').click();
  await reads('22:59:59');
  if (engine !== 'chromium') return;
  // A swipe that scrolls the board can start on an arrow without pressing it.
  await button('1 min').click();
  await click('Metronome');
  await click('Tuner');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.clock.runFor(300);
  const from = await arrow.boundingBox();
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, y) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + 20, y: from.y + 20 - y }],
    });
  await touch('touchStart', 0);
  for (let y = 5; y <= 60; y += 5) await touch('touchMove', y);
  await p.clock.runFor(3000);
  await touch('touchEnd');
  await reads('01:00');
});

scenario('typing', async ({ p, reads, button, focused, timer }) => {
  const minutes = p.getByLabel('Minutes', { exact: true }),
    seconds = p.getByLabel('Seconds', { exact: true });
  await timer.locator('.pair').nth(1).click();
  assert(await focused(minutes));
  await p.keyboard.type('7');
  await reads('07:00');
  await p.keyboard.press('Tab');
  await seconds.click();
  await p.keyboard.type('3x0');
  await p.keyboard.press('Enter');
  await reads('07:30');
  assert(await focused(button('Start')));
  // Up and Down use the same steps as the arrows.
  await minutes.focus();
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  await reads('09:30');
  assert.equal(await minutes.inputValue(), '09');
  await seconds.focus();
  await p.keyboard.press('ArrowDown');
  await reads('09:25');
  // Ninety minutes becomes an hour and a half, with its own pair and arrows.
  await minutes.fill('90');
  await p.keyboard.press('Enter');
  await reads('01:30:25');
  await p.getByLabel('Hours', { exact: true }).fill('3');
  await button('Add 1 hour').click();
  await reads('04:30:25');
  await verifySurface(p, 'hours');
  await p.getByLabel('Hours', { exact: true }).fill('99');
  await p.keyboard.press('Enter');
  await reads('23:59:59');
  await p.getByLabel('Hours', { exact: true }).fill('1');
  await minutes.fill('0');
  await reads('01:00:59');
  await p.getByLabel('Hours', { exact: true }).focus();
  await p.keyboard.press('ArrowDown');
  await reads('00:59');
  assert(await focused(minutes), 'Focus stays with the time when the hours go away');
  // Escape takes the typing back. In an enlarged timer the next one restores its size.
  await button('5 min').click();
  await timer.hover();
  await button('Enlarge').click();
  await minutes.focus();
  await p.keyboard.type('44');
  await p.keyboard.press('Escape');
  await reads('05:00');
  await p.locator('.board-area.expanded').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.board-area:not(.expanded)').waitFor();
  // Start takes what has been typed so far. Emptying a pair changes nothing.
  await seconds.fill('');
  await minutes.focus();
  await reads('05:00');
  await minutes.fill('3');
  await button('Start').dispatchEvent('click');
  await reads('03:00');
  await button('Pause').waitFor();
  assert.equal(await p.getByRole('spinbutton').count(), 0);
});

scenario('paused', async ({ p, click, reads, button, screen, gone, timer }) => {
  // Two more minutes than the full time, then back to it.
  await click('Start');
  await p.clock.fastForward(90000);
  await click('Pause');
  await reads('00:30');
  await click('Add 1 minute');
  await reads('01:30');
  await click('Add 1 minute');
  await reads('02:30');
  await button('Resume').waitFor();
  await click('Resume');
  await p.clock.fastForward(30000);
  await reads('02:00');
  await click('Pause');
  await click('Reset');
  await reads('02:00');
  await button('Start').waitFor();
  // Less time, by typing.
  await click('Start');
  await p.clock.fastForward(10000);
  await click('Pause');
  await p.getByLabel('Minutes', { exact: true }).fill('0');
  await p.getByLabel('Seconds', { exact: true }).fill('20');
  await p.keyboard.press('Enter');
  await reads('00:20');
  await click('Resume');
  await p.clock.fastForward(20500);
  await screen.waitFor();
  await p.keyboard.press('Escape');
  await gone();
  // After time is up, the arrows give extra time.
  await timer.getByText('Time’s up!').waitFor();
  await click('Add 1 minute');
  await reads('01:00');
  assert.equal(await timer.getByText('Time’s up!').count(), 0);
  await click('Resume');
  await p.clock.fastForward(61000);
  await screen.waitFor();
  await p.keyboard.press('Enter');
  await gone();
  await click('Restart');
  await reads('02:00');
  await click('Reset');
  // Extra time past the original survives a reload, still paused.
  await click('Start');
  await p.clock.fastForward(60000);
  await click('Pause');
  for (let i = 0; i < 3; i++) await click('Add 1 minute');
  await reads('04:00');
  await p.clock.runFor(400);
  await p.reload();
  await reads('04:00');
  await button('Resume').waitFor();
});

scenario('steady', async ({ p, click, reads, places, button, timer, sound, screen, gone }) => {
  for (const viewport of [...primaryViewports.map((v) => v.viewport), { width: 844, height: 390 }, { width: 2560, height: 1440 }]) {
    await p.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const big of [false, true]) {
      const id = viewport.width + (big ? ' enlarged' : '');
      if (big) {
        await timer.hover();
        await click('Enlarge');
      }
      await p.clock.runFor(300);
      for (const time of ['2 min', 'hours']) {
        await click('2 min');
        if (time === 'hours') {
          await p.getByLabel('Minutes', { exact: true }).fill('90');
          await p.keyboard.press('Enter');
          await reads('01:30:00');
        }
        await sound(time === 'hours' ? 'Chime' : 'Silent');
        await verifySurface(p, id);
        const small = await timer.evaluate((node) =>
          [...node.querySelectorAll('.step,.pair,.presets button,.timer-actions button')]
            .filter((n) => n.checkVisibility({ visibilityProperty: true }))
            .map((n) => [n.ariaLabel || n.textContent, n.getBoundingClientRect(), node.getBoundingClientRect()])
            .filter(
              ([name, r, frame]) =>
                r.width < 43.9 || (r.height < 43.9 && !/^\d+$/.test(name)) || r.right > frame.right || r.bottom > frame.bottom,
            )
            .map(([name, r]) => `${name} ${r.width}×${r.height}`),
        );
        assert.deepEqual(small, [], id + ' targets');
        const before = await places();
        await click('Start');
        assert.deepEqual(await places(), before, id + ' ' + time + ' started');
        assert.equal(await button('Add 1 minute').count(), 0);
        await p.clock.runFor(400);
        await click('Pause');
        assert.deepEqual(await places(), before, id + ' ' + time + ' paused');
        if (time !== 'hours') {
          await click('Resume');
          await p.clock.fastForward(121000);
          await screen.waitFor();
          await p.keyboard.press('Escape');
          await gone();
          assert.deepEqual(await places(), before, id + ' finished');
        }
        await click('Reset');
      }
      if (big) await click('Restore size');
    }
  }
});

scenario('silent', async ({ p, click, reads, screen, gone, notes, timer, button, focused, shot }) => {
  for (const ending of ['itself', 'Escape', 'Enter', 'Space', 'tap', 'Dismiss']) {
    await click(ending === 'itself' ? 'Start' : 'Restart');
    await p.clock.fastForward(2 * minute + 200);
    await screen.waitFor();
    assert(await focused(button('Dismiss')));
    // Named once, for a screen reader, and nothing behind it can speak.
    assert.equal(await screen.getAttribute('aria-label'), 'Time’s up!');
    assert.equal(await p.locator('.alarm-alert [role=status], .alarm-alert [role=alert], .alarm-alert [aria-live]').count(), 0);
    if (ending === 'itself') {
      const { width, height } = p.viewportSize();
      assert.deepEqual(await screen.boundingBox(), { x: 0, y: 0, width, height });
      const words = await screen.locator('h2').boundingBox();
      assert(words.height > height * 0.2, 'Readable from the back of a room');
      await shot('silent');
      await p.clock.fastForward(6500);
      assert.equal(await screen.count(), 1);
      await p.clock.runFor(1500);
    } else if (ending === 'tap') await p.touchscreen.tap(40, 700);
    else if (ending === 'Dismiss') await click('Dismiss');
    else await p.keyboard.press(ending);
    await gone();
    assert.equal(await notes(), 0);
    await timer.getByText('Time’s up!').waitFor();
    assert(await focused(button('Restart')), 'Focus returns after ' + ending);
    await reads('00:00');
  }
  // A long press that stopped the screen does not go on to restart the timer.
  await click('Restart');
  await p.clock.fastForward(2 * minute + 200);
  await screen.waitFor();
  await p.keyboard.down('Enter');
  await gone();
  await p.keyboard.down('Enter');
  await p.keyboard.up('Enter');
  await button('Restart').waitFor();
  await p.keyboard.press('Enter');
  await button('Pause').waitFor();
  // Hiding the timer takes its screen along.
  await p.clock.fastForward(2 * minute + 200);
  await screen.waitFor();
  await p.evaluate(() => document.querySelector('.dock [aria-label="Clock & timer"]').click());
  await gone();
});

scenario('sound', async ({ p, click, screen, gone, notes, sound, button, focused, timer }) => {
  await sound('Beep');
  for (const ending of ['Escape', 'Enter', 'Space', 'tap', 'Stop alarm', 'limit']) {
    const restart = button('Restart');
    await click((await restart.count()) ? 'Restart' : 'Start');
    const before = await notes();
    await p.clock.fastForward(2 * minute + 200);
    await screen.waitFor();
    assert(await focused(button('Stop alarm')));
    await p.clock.fastForward(ending === 'limit' ? 58000 : 9500);
    assert.equal(await screen.count(), 1, 'A ringing screen stays past the silent limit');
    assert((await notes()) > before);
    if (ending === 'limit') await p.clock.runFor(2500);
    else if (ending === 'tap') await p.touchscreen.tap(1300, 60);
    else if (ending === 'Stop alarm') await click(ending);
    else await p.keyboard.press(ending);
    await gone();
    const stopped = await notes();
    await p.clock.runFor(4000);
    assert.equal(await notes(), stopped, ending + ' ends the sound at once');
    await timer.getByText('Time’s up!').waitFor();
  }
});

scenario('together', async ({ p, click, screen, gone, notes, shot }) => {
  // A silent countdown and a clock alarm share one screen that then waits as the alarm does.
  await click('1 min');
  await click('Start');
  await click('All tools');
  await click('Add another Clock & timer');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  const second = p.locator('[data-kind=timer]').nth(1);
  await second.hover();
  await second.getByLabel('Timer mode').selectOption('alarm');
  await fillAlarmTime(second, '10:03');
  await second.getByLabel('Alarm sound').selectOption('Bells');
  await click('Set alarm', second);
  // A celebration on screen gives way to it.
  await click('Celebrate');
  await p.clock.runFor(1000);
  await p.locator('.celebration[open]').waitFor();
  await p.evaluate(() => window.away(true));
  await p.clock.fastForward(3 * minute);
  assert.equal(await screen.count(), 0, 'It waits for the teacher to come back');
  const before = await notes();
  await p.evaluate(() => window.away(false));
  await p.clock.runFor(300);
  await screen.waitFor();
  assert.equal(await screen.count(), 1);
  assert.equal(await p.locator('.celebration').count(), 0);
  assert.equal(await screen.locator('h2').count(), 2);
  await screen.getByText('Time’s up!').waitFor();
  await screen.getByText(/^Alarm · 10:03/).waitFor();
  await p.clock.fastForward(10000);
  assert((await notes()) > before);
  for (const { id, viewport } of [...primaryViewports, { id: 'landscape', viewport: { width: 844, height: 390 } }]) {
    const { width, height } = viewport;
    await p.setViewportSize({ width, height });
    for (const part of await screen.locator('h2,button,.uno').all()) {
      const b = await part.boundingBox();
      assert(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, id + ' fits');
    }
    await shot('together-' + id);
  }
  await click('Stop alarm');
  await gone();
});

scenario('busy', async ({ p, click, screen, gone, focused, button }) => {
  await click('1 min');
  await click('Start');
  await click('Announcement');
  const text = p.locator('textarea');
  await text.fill('');
  await p.clock.fastForward(59000);
  // Mid-sentence: every word lands, and a space is a space.
  await text.pressSequentially('Pack up');
  await p.clock.runFor(1200 - 400);
  await p.keyboard.type(',');
  await p.clock.runFor(500);
  await screen.waitFor();
  await p.keyboard.type(' quietly plz');
  await p.keyboard.press('Backspace');
  await p.keyboard.press('Enter');
  await p.keyboard.type('Thanks');
  assert.equal(await screen.count(), 1);
  assert.equal(await text.inputValue(), 'Pack up, quietly pl\nThanks');
  // After a pause a space answers the screen instead, and the cursor is where it was.
  await p.clock.runFor(1500);
  await p.keyboard.press('Space');
  await gone();
  assert(await focused(text));
  await p.keyboard.type('!');
  assert.equal(await text.inputValue(), 'Pack up, quietly pl\nThanks!');
  // Time runs out in the middle of a stroke.
  await click('Whiteboard');
  await click('Restart');
  await p.clock.fastForward(59000);
  const paper = p.locator('.paper canvas').first();
  const box = await paper.boundingBox();
  await p.mouse.move(box.x + 60, box.y + 80);
  await p.mouse.down();
  await p.mouse.move(box.x + 160, box.y + 110, { steps: 4 });
  await p.clock.runFor(1500);
  await screen.waitFor();
  await p.mouse.move(box.x + 240, box.y + 90, { steps: 4 });
  await p.mouse.up();
  assert.equal(await screen.count(), 1, 'Lifting the pen is not a tap');
  await p.keyboard.press('Escape');
  await gone();
  await p.clock.runFor(500);
  assert(
    await paper.evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 0)),
    'The stroke is kept',
  );
  assert(!(await button('Undo').first().isDisabled()));
});

scenario('restored', async ({ p, click, screen, timer, gone, ready }) => {
  // It ran out while the board was closed. That is old news, so only the timer says so.
  await click('1 min');
  await click('Start');
  await p.clock.runFor(500);
  await p.goto('about:blank');
  await p.clock.fastForward(2 * minute);
  await p.goBack();
  await ready();
  await timer.getByText('Time’s up!').waitFor();
  await p.clock.runFor(1000);
  assert.equal(await screen.count(), 0);
  // One still running at the reload does get its screen.
  await click('Restart');
  await p.clock.runFor(1000);
  await p.reload();
  await ready();
  await p.clock.fastForward(minute);
  await screen.waitFor();
  await p.keyboard.press('Escape');
  await gone();
});

scenario('full-screen', async ({ p, click, screen, gone }) => {
  await openTray(p);
  await click('Full screen');
  let full = false;
  for (let i = 0; i < 30 && !full; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    full = await p.evaluate(() => !!document.fullscreenElement);
  }
  if (!full) return console.log(engine, 'has no full screen here');
  await click('Start');
  await p.clock.fastForward(2 * minute + 200);
  await screen.waitFor();
  // The browser keeps this Escape for itself. The one press still ends both.
  await p.evaluate(() => document.exitFullscreen());
  await gone();
});

for (const theme of community ? ['classic', 'under'] : ['classic', 'under', 'wonderland'])
  scenario(
    'still-' + theme,
    async ({ p, click, screen, shot, gone }) => {
      await shot('set-' + theme);
      await click('Start');
      await p.clock.fastForward(2 * minute + 200);
      await screen.waitFor();
      assert.equal(await screen.evaluate((n) => n.getAnimations().length), 0);
      await p.clock.runFor(500);
      const drawn = () => screen.locator('.uno').evaluate((n) => n.innerHTML);
      const still = await drawn();
      await p.clock.runFor(1500);
      assert.equal(await drawn(), still, 'Nothing moves with reduced motion');
      await shot('up-' + theme);
      await p.clock.fastForward(7000);
      await gone();
    },
    { theme, reducedMotion: 'reduce' },
  );

if (!community)
  for (const buddy of ['Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels'])
    scenario('buddy-' + buddy, async ({ p, click, screen, shot, ready }) => {
      const key = await p.evaluate(() => Object.keys(localStorage).find((k) => /buddy/i.test(k)));
      await p.evaluate(([key, buddy]) => localStorage.setItem(key ?? 'tuno.buddy.v1', buddy), [key, buddy]);
      await p.reload();
      await ready();
      await click('Start');
      await p.clock.fastForward(2 * minute + 200);
      await screen.waitFor();
      await p.clock.runFor(700);
      await shot('up-' + buddy);
      assert.equal(await screen.locator('.uno').getAttribute('data-buddy'), buddy);
    });

try {
  if (chosen.length) assert.equal(scenarios.length, new Set(chosen).size, 'Unknown scenario');
  // Each lane has its own browser, because pages that share one also share its focus and full screen.
  const failures = [];
  await Promise.all(
    [0, 1, 2].map(async () => {
      const browser = await { chromium, firefox }[engine].launch();
      for (let next; (next = scenarios.shift()); ) await perform(browser, next).catch((e) => failures.push(e));
      await browser.close();
    }),
  );
  for (const e of failures) console.error(e);
  if (failures.length) process.exitCode = 1;
} finally {
  await host.close();
}
