import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { community, names as brand } from './built-brand.mjs';
import { shard } from './shard.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { holdCelebrations, otherCards, verifySurface } from './board-geometry.mjs';
import { alarmField, closeTray, isTrayAction, openTray, pressInTray, pressTool } from './board-press.mjs';
import jsQR from 'jsqr';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';

const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium',
  browser = await { chromium, firefox }[engine].launch();
const out = process.env.BOARD_CAPTURE || 'dist/validation/day-' + engine,
  video = !!process.env.BOARD_VIDEO,
  // Steps that only make something to look at. Nothing they do is checked.
  pictures = savesPictures() || video;
await mkdir(out, { recursive: true });
const size = { width: 1366, height: 768 };
const { mine } = shard();
let p;
const button = (name, scope = p) => scope.getByRole('button', { name, exact: true });
const label = (name) =>
  name === 'Announcement' ? widget('announcement').locator('.message') : p.getByLabel(name, { exact: true });
const widget = (k) => p.locator('[data-kind="' + k + '"]');
const pause = (ms) => p.waitForTimeout(video ? ms : 65);
async function click(name, scope) {
  if (!scope && isTrayAction(name)) await pressInTray(p, name);
  // A board's own controls sit on its card, so press the card near its corner.
  else await button(name, scope).click(name.startsWith('Switch to ') ? { position: { x: 12, y: 12 } } : {});
  await pause(370);
}
const shot = async (id) => {
  const failed = /^fail/i.test(id);
  if (!failed && !savesPictures()) return;
  await p.evaluate(() => document.fonts.ready);
  if (savesPictures()) await p.waitForTimeout(220);
  const options = { path: out + '/' + id + '.png' };
  await (failed ? p.screenshot(options) : reviewScreenshot(p, options));
};
const menu = () => click('Board menu');
async function ready() {
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  await p.locator('main:not([inert]) .dock').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(115);
}
/** `before` runs ahead of the only page load, for clocks and scripts the page must start with. */
async function scenario(id, run, theme = 'sunny', dpr = 1, { path = '/board/', before } = {}) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) return;
  if (!mine()) return;
  const started = performance.now();
  let outcome = 'failed';
  try {
    await perform(id, run, theme, dpr, path, before);
    outcome = 'passed';
  } finally {
    // From opening the browser context to closing it, so runs can be compared scenario by scenario.
    console.log('Timing:', engine, id, 'shard ' + (process.env.TUNO_SHARD ?? '1/1'), Math.round(performance.now() - started) + ' ms', outcome);
  }
}
async function perform(id, run, theme, dpr, path, before) {
  // Headless Chromium normally hides the scrollbar that can steal a word's worth of width.
  const runner = id === 'message' ? await { chromium, firefox }[engine].launch(
    engine === 'chromium' ? { ignoreDefaultArgs: ['--hide-scrollbars'] } :
      { firefoxUserPrefs: { 'widget.gtk.overlay-scrollbars.enabled': false, 'ui.useOverlayScrollbars': 0 } },
  ) : browser;
  const ctx = await runner.newContext({
    viewport: size,
    deviceScaleFactor: dpr,
    hasTouch: true,
    ...(video ? { recordVideo: { dir: out, size } } : {}),
  });
  p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (req) => {
    const u = new URL(req.url());
    if (
      u.protocol.startsWith('http') &&
      (u.origin !== new URL(host.url).origin ||
        req.method() !== 'GET' ||
        /Blue stands|Clarinets •|Gold stands/.test(decodeURIComponent(req.url())))
    )
      errors.push('Unexpected request ' + u.pathname);
  });
  p.setDefaultTimeout(8000);
  try {
    await before?.();
    await p.goto(new URL(path + '?theme=' + theme, host.url).href);
    if (path === '/board/') await ready();
    await run();
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (e) {
    await shot('failed-' + id);
    throw e;
  } finally {
    await ctx.close();
    if (runner !== browser) await runner.close();
    if (video) {
      await p.video().saveAs(out + '/' + id + '.webm');
      await p.video().delete();
    }
  }
}
async function create(template, name, show = false) {
  await menu();
  await click('New board');
  await click(template);
  await label('Board name').fill(name);
  if (show) {
    await shot('starters');
    await pause(900);
  }
  await click('Create board');
  await ready();
  await p.mouse.move(1, 1);
  await verifySurface(p, template);
}
async function switchBoard(name) {
  await menu();
  await click('Switch to ' + name);
  await ready();
  assert.equal(await button('Board menu').textContent(), name);
}
async function copy(name, mode = 'anonymous') {
  const from = await button('Board menu').textContent();
  await menu();
  await click('Copy ' + from);
  // The first press already made the copy. Naming it is where the other choices are.
  if (mode !== 'anonymous') await label('Copy options').selectOption(mode);
  await p.locator('.board-menu:not([inert])').waitFor();
  await label('Board name').fill(name);
  await shot('copy-' + mode);
  await pause(750);
  await label('Board name').press('Enter');
  await p.locator('.board-card:has(.rename:focus) .card-open').click({ position: { x: 12, y: 12 } });
  await ready();
}
async function download(include = false, all = false) {
  await menu();
  await click('Files & backup');
  await click('Download board');
  if (include) await label('Include name lists and picks').check();
  if (all) await label('Back up all boards on this device').check();
  const d = p.waitForEvent('download');
  await click('Download');
  const file = await d;
  return {
    name: file.suggestedFilename(),
    mimeType: 'application/json',
    buffer: await readFile(await file.path()),
  };
}
async function load(file, all = false) {
  await menu();
  await p.locator('input[type=file]').setInputFiles(file);
  await click(all ? 'Import boards' : 'Import board');
  await ready();
}
async function names(values) {
  await click('Add names');
  await label('Names').fill(values);
  await click('Save list');
}
async function tempo(value, meter) {
  await label('Beats per minute').fill(String(value));
  await label('Beats per minute').press('Enter');
  await widget('metronome').hover();
  await label('Meter').selectOption(meter);
  await p.mouse.move(3, 3);
}
/** What to draw: 'full' is notes, a triangle and a red circle, 'circle' only what proportions() measures, 'stroke' any ink at all. */
async function draw(what = 'circle') {
  if (pictures) what = 'full';
  const { x, y, width: w, height: h } = await p.locator('.paper canvas').boundingBox();
  const unit = Math.min(w / 3, h);
  async function path(pairs) {
    for (const [i, [a, b]] of pairs.entries()) {
      await p.mouse.move(x + w * 0.5 + a * unit, y + h * 0.5 + b * unit);
      if (!i) await p.mouse.down();
      if (video) await p.waitForTimeout(16);
    }
    await p.mouse.up();
  }
  if (what === 'stroke') {
    await path([[-0.2, 0], [0, 0.1], [0.2, 0]]);
    await p.mouse.move(2, 2);
    return;
  }
  if (what === 'full') {
    for (const a of [-0.9, -0.55, -0.2, 0.15])
      await path([
        [a, 0.12],
        [a + 0.04, 0.07],
        [a + 0.1, 0.08],
        [a + 0.11, 0.12],
        [a + 0.06, 0.155],
        [a, 0.15],
        [a, 0.12],
        [a + 0.11, 0.09],
        [a + 0.11, -0.22],
      ]);
    await path([
      [-0.44, -0.22],
      [-0.09, -0.22],
    ]);
    await path([
      [-0.14, 0.39],
      [-0.08, 0.25],
      [-0.02, 0.39],
      [-0.07, 0.32],
      [-0.11, 0.32],
    ]);
  }
  await widget('whiteboard').hover();
  await click('Red pen');
  await path(
    Array.from({ length: 49 }, (_, i) => [
      0.78 + Math.cos((i * Math.PI) / 24) * 0.255,
      Math.sin((i * Math.PI) / 24) * 0.255,
    ]),
  );
  await p.mouse.move(2, 2);
}
async function proportions() {
  await p.waitForTimeout(225);
  const shape = await p.locator('.paper canvas').evaluate((canvas) => {
    const { width: w, height: h } = canvas,
      data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let l = w,
      t = h,
      r = 0,
      b = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (data[i] > 135 && data[i + 1] < 110 && data[i + 3] > 80) {
          l = Math.min(l, x);
          t = Math.min(t, y);
          r = Math.max(r, x);
          b = Math.max(b, y);
        }
      }
    const staff = parseFloat(getComputedStyle(canvas.parentElement, '::before').height);
    return [(r - l) / (b - t), ((b - t) * canvas.parentElement.clientHeight) / h / staff, (b + t) / h];
  });
  assert(Math.abs(shape[0] - 1) < 0.06, 'circle ' + shape);
  assert(Math.abs(shape[2] - 1) < 0.04, 'center ' + shape);
  return shape[1];
}
/** Resizing and full screen move the drawing and the staff a few frames apart, longer on a busy computer. They must settle together. */
async function sameStaff(ratio, id) {
  const until = Date.now() + 3000;
  for (;;) {
    let now, wrong;
    try {
      now = await proportions();
    } catch (error) {
      if (error.code !== 'ERR_ASSERTION') throw error;
      wrong = error;
    }
    if (!wrong && Math.abs(now - ratio) < 0.055) return;
    if (Date.now() > until) throw wrong ?? new assert.AssertionError({ message: id + ' staff changed', actual: now, expected: ratio, operator: 'sameStaff' });
  }
}
const geometry = () =>
  p
    .locator('.widget')
    .evaluateAll((ns) => ns.map((n) => [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight]).sort());
const clarinet = 'First period · Clarinet',
  horn = 'Seventh period · Horn';
const text = 'Clarinets • page 42\nStart on written C.';
async function prepare() {
  await create('Beginning Band', clarinet, true);
  await label('Announcement').fill(text);
  await tempo(88, '3/4');
  await click('Name picker');
  await names('Blue stands, Gold stands, Green stands');
  await click('Tuner');
  await click('Arrange');
  await ready();
  await widget('tuner').hover();
  await label('Transposition').selectOption('2');
  await p.mouse.move(3, 3);
  await shot('clarinet');
}
try {
  await scenario('picker', async () => {
    await click('Name picker');
    await names('Flutes, Horns, Brass');
    const picked = p.locator('.picked');
    await click('Picker options');
    await click('Attendance');
    await label('Find a name').fill('horn');
    await label('Horns').uncheck();
    await label('Find a name').fill('');
    await label('Brass').uncheck();
    await shot('attendance');
    await click('Done');
    await click('Pick a name');
    assert.equal(await picked.innerText(), 'Flutes');
    await click('Lock layout');
    await click('Full screen');
    await button('Celebrate Flutes').tap();
    const title = p.locator('.celebration h2');
    await title.waitFor();
    assert.match(await title.innerText(), /, Flutes!$/);
    await p.waitForTimeout(670);
    await shot('named-celebration');
    await click('Dismiss celebration');
    await click('Exit full screen');
    await click('Unlock layout');
    await click('Picker options');
    await click('Undo pick');
    assert.equal(await picked.innerText(), 'Who’s next?');
    await click('Pick a name');
    await click('Picker options');
    await click('Sit out');
    assert(await button('Pick a name').isDisabled());
    await click('Picker options');
    await click('Attendance');
    await click('All present');
    await click('Done');
    await click('Pick a name');
    const first = await picked.innerText();
    await widget('picker').hover();
    await click('Edit names');
    await label('Names').fill('Percussion, Brass, Horns, Flutes');
    await click('Save list');
    assert.equal(await picked.innerText(), first);
    await click('Pick a name');
    assert.notEqual(await picked.innerText(), first);
    await shot('picker');
    for (const { id, viewport } of viewportProfiles) {
      await p.setViewportSize(viewport);
      await widget('picker').scrollIntoViewIfNeeded();
      await shot('picker-' + id);
      assert(await picked.evaluate(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getClientRects().length === 1;
      }), 'Short names should fit on one line at ' + id);
      assert(await widget('picker').locator('.picker-actions').evaluate(
        node => [node, ...node.children].every(el => el.scrollWidth <= el.clientWidth + 1)
      ), id);
    }
    await p.setViewportSize(size);
    await click('Picker options');
    await shot('picker-options');
    await click('Reset round');
    assert.equal(await p.locator('.pick-status').innerText(), '4 left');
    await widget('picker').hover();
    await click('Edit names');
    const long = 'A'.repeat(100);
    await label('Names').fill(long);
    await click('Save list');
    await click('Pick a name');
    await click('Celebrate ' + long);
    await p.waitForTimeout(720);
    for (const viewport of [{ width: 360, height: 640 }, { width: 844, height: 390 }, size]) {
      await p.setViewportSize(viewport);
      const box = await title.boundingBox();
      assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height);
    }
  });
  await scenario('alarm', async () => {
    await p.evaluate(() => {
      window.now = new Date(2026, 8, 8, 10, 23, 0).getTime();
      Date.now = () => window.now;
      window.notes = 0;
      window.peaks = [];
      const ramp = AudioParam.prototype.exponentialRampToValueAtTime;
      AudioParam.prototype.exponentialRampToValueAtTime = function (value, time) {
        if (value > 0.01) window.peaks.push(value);
        return ramp.call(this, value, time);
      };
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.notes++;
        return start.apply(this, args);
      };
    });
    await click('Clock & timer');
    const timer = widget('timer');
    await timer.hover();
    const sound = label('Alarm sound');
    assert.equal(await sound.inputValue(), 'Silent');
    await label('Timer mode').selectOption('alarm');
    await (await alarmField(p)).fill('09:10');
    await p.getByText('Tomorrow · Silent').waitFor();
    await (await alarmField(p)).fill('10:25');
    await sound.selectOption('Bells');
    await p.waitForFunction(() => window.notes === 4);
    await shot('set');
    await click('Set alarm');
    await p.getByText(/^Alarm at 10:25 .* · Bells if on screen.*in 2 min/).waitFor();
    await shot('armed');
    for (let i = 0; i < 8; i++) await timer.locator('.resize').press('ArrowLeft');
    await shot('compact-alarm');
    await verifySurface(p, 'compact alarm');
    await p.evaluate(() => (window.now += 120000));
    await p.getByText('Alarm!', { exact: true }).waitFor();
    await button('Stop alarm').waitFor();
    await shot('done');
    await p.waitForFunction(() => window.notes >= 12);
    const peaks = await p.evaluate(() => window.peaks);
    assert(peaks[4] > peaks[0] && peaks[8] > peaks[4], 'Alarm builds above the preview');
    await button('Stop alarm').tap();
    const stopped = await p.evaluate(() => window.notes);
    await p.waitForTimeout(2100);
    assert.equal(await p.evaluate(() => window.notes), stopped);
    await click('Set alarm');
    await click('Cancel alarm');
    await timer.hover();
    await sound.selectOption('Silent');
    await click('Set alarm');
    await p.evaluate(() => (window.now += 86400000));
    await p.getByText('Alarm!', { exact: true }).waitFor();
    await button('Dismiss').click();
    await p.locator('.alarm-alert').waitFor({ state: 'detached' });
    assert.equal(await p.evaluate(() => window.notes), stopped);
    await timer.hover();
    await sound.selectOption('Beep');
    await click('Set alarm');
    await click('Clock & timer');
    await click('Clock & timer');
    await button('Set alarm').waitFor();
    await p.setViewportSize({ width: 360, height: 740 });
    await timer.hover();
    await shot('phone');
    await verifySurface(p, 'clock alarm');
    await click('Set alarm');
    await p.waitForTimeout(450);
    await p.addInitScript((now) => { Date.now = () => now; }, await p.evaluate(() => window.now));
    await p.reload();
    await ready();
    await timer.hover();
    await p.getByText(/Silent after restore/).waitFor();
    assert.equal(await sound.inputValue(), 'Beep');
    await click('Cancel alarm');
    assert.equal(await (await alarmField(p)).inputValue(), '10:25');
    await label('Timer mode').selectOption('down');
    await click('1 min');
    await click('Start');
    await p.evaluate(() => {
      const later = Date.now() + 61000;
      Date.now = () => later;
    });
    await button('Stop alarm').waitFor();
    await shot('countdown-alert');
    await p.keyboard.press('Escape');
    await button('Stop alarm').waitFor({ state: 'detached' });
    await button('Restart').waitFor();
    // An alarm ends a celebration, and stopping it returns to the teacher's control.
    const soon = () =>
      p.evaluate(() => {
        const later = Date.now() + 61000;
        Date.now = () => later;
      });
    await click('Restart');
    await p.evaluate(() => document.documentElement.requestFullscreen()).catch(() => {});
    await button('Celebrate').press('Enter');
    await p.locator('.celebration[open]').waitFor();
    await soon();
    await button('Stop alarm').waitFor();
    assert.equal(await p.locator('.celebration').count(), 0);
    assert.equal(await p.locator('dialog[open]').count(), 1);
    await shot('alarm-over-celebration');
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({ state: 'detached' });
    assert.equal(await p.evaluate(() => document.activeElement.ariaLabel), 'Celebrate');
    await button('Celebrate').press('Enter');
    await p.locator('.celebration[open]').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({ state: 'detached' });
    // An open editor survives Escape, which stops only the alarm.
    await click('Restart');
    await pressTool(p, 'Resources');
    const link = label('Link');
    await link.pressSequentially('https://example.org/');
    await soon();
    await button('Stop alarm').waitFor();
    await p.keyboard.press('Escape');
    await button('Stop alarm').waitFor({ state: 'detached' });
    assert.equal(await link.inputValue(), 'https://example.org/');
    assert(await link.evaluate((node) => node === document.activeElement));
  });
  await scenario('alarm-away', async () => {
    // Playwright keeps every page visible, so report the tab state the way a browser does.
    await p.evaluate(() => {
      window.now = new Date(2026, 8, 8, 10, 23, 0).getTime();
      Date.now = () => window.now;
      let away = false;
      Object.defineProperty(document, 'hidden', { get: () => away });
      Object.defineProperty(document, 'visibilityState', { get: () => (away ? 'hidden' : 'visible') });
      window.away = (value) => {
        away = value;
        document.dispatchEvent(new Event('visibilitychange'));
      };
      window.notes = 0;
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.notes++;
        return start.apply(this, args);
      };
    });
    const alert = p.locator('.alarm-alert');
    const notes = () => p.evaluate(() => window.notes);
    const leave = () => p.evaluate(() => window.away(true));
    const back = () => p.evaluate(() => window.away(false));
    const later = async (ms) => {
      await p.evaluate((ms) => (window.now += ms), ms);
      await p.waitForTimeout(400);
    };
    const trip = async (ms) => {
      await leave();
      await later(ms);
      assert.equal(await alert.count(), 0);
      await back();
    };
    const stop = async () => {
      await button('Stop alarm').click();
      await alert.waitFor({ state: 'detached' });
    };
    const quiet = async () => {
      const before = await notes();
      await p.waitForTimeout(400);
      assert.equal(await alert.count(), 0);
      assert.equal(await notes(), before);
    };
    // The quiet pop-up a teacher finds long after the time: no sound, and nothing to stop.
    const dismissal = button('Dismiss', alert);
    const unheard = async () => {
      const before = await notes();
      await p.waitForTimeout(1500);
      assert.equal(await notes(), before);
      assert.equal(await button('Stop alarm').count(), 0);
    };
    const dismiss = async () => {
      await dismissal.click();
      await alert.waitFor({ state: 'detached' });
    };
    await click('Clock & timer');
    const timer = widget('timer');
    await timer.hover();
    await label('Timer mode').selectOption('alarm');
    await (await alarmField(p)).fill('10:25');
    await label('Alarm sound').selectOption('Chime');
    await p.waitForFunction(() => window.notes === 3);
    await click('Set alarm');

    // Due while away: the pop-up and sound wait for the teacher, once.
    await trip(150000);
    await button('Stop alarm').waitFor();
    await alert.getByText(/^Alarm · 10:25/).waitFor();
    await p.getByText('Alarm!', { exact: true }).waitFor();
    await p.waitForFunction(() => window.notes >= 6);
    await shot('back-to-alarm');
    await stop();
    await leave();
    await back();
    await quiet();

    // Coming back before the time keeps the alarm set. The label never promises sound outright.
    await (await alarmField(p)).fill('10:30');
    await click('Set alarm');
    await trip(60000);
    await p.getByText(/^Alarm at 10:30.* · Chime if on screen/).waitFor();
    await quiet();

    // Leaving a ringing alarm acknowledges it.
    await later(300000);
    await button('Stop alarm').waitFor();
    await leave();
    await alert.waitFor({ state: 'detached' });
    await back();
    await quiet();

    // Cancelled alarms show nothing. Silent ones show their screen without a sound.
    await (await alarmField(p)).fill('10:40');
    await click('Set alarm');
    await click('Cancel alarm');
    await trip(1200000);
    await quiet();
    await (await alarmField(p)).fill('11:00');
    await timer.hover();
    await label('Alarm sound').selectOption('Silent');
    await click('Set alarm');
    await trip(1800000);
    await p.getByText('Alarm!', { exact: true }).waitFor();
    await alert.getByText(/^Alarm · 11:00/).waitFor();
    await unheard();
    await dismiss();
    await quiet();

    // The next day the alarm names its day and sits above the offer to start the next class.
    await timer.hover();
    await label('Alarm sound').selectOption('Beep');
    await (await alarmField(p)).fill('14:15');
    await click('Set alarm');
    await trip(86400000);
    await dismissal.waitFor();
    await alert.getByText(/^Alarm · Tue.*2:15/).waitFor();
    await unheard();
    await shot('next-day');
    await dismiss();
    await click('Continue');
    await quiet();

    // Two finishes share one pop-up that names both. Blocked sound and a late full-screen
    // event, both normal on return, leave it showing. A celebration makes way.
    await timer.hover();
    await label('Timer mode').selectOption('down');
    await click('1 min', timer);
    await click('Start', timer);
    await click('All tools');
    await click('Add another Clock & timer');
    await ready();
    const second = widget('timer').nth(1);
    await second.hover();
    await second.getByLabel('Timer mode').selectOption('alarm');
    const now = await p.evaluate(() => new Date(Date.now() + 60000).toTimeString().slice(0, 5));
    await (await alarmField(second)).fill(now);
    await second.getByLabel('Alarm sound').selectOption('Bells');
    await click('Set alarm', second);
    await button('Celebrate').press('Enter');
    await p.locator('.celebration[open]').waitFor();
    const before = await notes();
    await p.evaluate(() => {
      Object.defineProperty(AudioContext.prototype, 'state', { configurable: true, get: () => 'suspended' });
      AudioContext.prototype.resume = () => new Promise(() => {});
    });
    await leave();
    await later(90000);
    await back();
    await button('Stop alarm').waitFor();
    await p.evaluate(() => document.dispatchEvent(new Event('fullscreenchange')));
    await p.waitForTimeout(300);
    assert.equal(await alert.count(), 1);
    assert.equal(await p.locator('.celebration').count(), 0);
    await alert.getByText('Time’s up!').waitFor();
    await alert.getByText(/^Alarm · /).waitFor();
    assert.equal(await notes(), before);
    await shot('two-finishes');
    await stop();
    await quiet();
  });
  const lateClock = async () => {
    // Browser timers follow this clock too, so the one-minute limit can be checked.
    await p.clock.install({ time: new Date(2026, 8, 8, 10, 0, 0) });
    await p.addInitScript(() => {
      let away = false;
      Object.defineProperty(document, 'hidden', { get: () => away });
      Object.defineProperty(document, 'visibilityState', { get: () => (away ? 'hidden' : 'visible') });
      window.away = (value) => {
        away = value;
        document.dispatchEvent(new Event('visibilitychange'));
      };
      window.notes = 0;
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.notes++;
        return start.apply(this, args);
      };
    });
  };
  await scenario('alarm-late', async () => {
    const alert = p.locator('.alarm-alert');
    const dismissal = button('Dismiss', alert);
    const stop = button('Stop alarm', alert);
    const notes = () => p.evaluate(() => window.notes);
    const leave = () => p.evaluate(() => window.away(true));
    const back = () => p.evaluate(() => window.away(false));
    const minute = 60000,
      hour = 60 * minute;
    const now = () => p.evaluate(() => Date.now());
    const until = async (time) => p.clock.fastForward(time - (await now()));
    // Long enough for a sound to start or repeat, 1.9 seconds for Bells. It repeats on the page's clock; a first one waits on the real one.
    // A skip still plays a repeat that is due, without drawing every frame on the way, which took as long as the wait.
    const silence = async () => {
      await p.waitForTimeout(150);
      await p.clock.fastForward(2000);
      await p.waitForTimeout(100);
    };
    // Returning after the board's own class gap also offers the next class underneath.
    const close = async (control) => {
      await control.click();
      await alert.waitFor({ state: 'detached' });
      const offer = button('Continue');
      if (await offer.count()) await offer.click();
      await ready();
      const before = await notes();
      await silence();
      assert.equal(await notes(), before, 'Closing the pop-up ends the sound');
    };
    const quiet = async (before) => {
      await dismissal.waitFor();
      await silence();
      assert.equal(await stop.count(), 0);
      assert.equal(await notes(), before, 'A long-missed finish makes no sound');
    };
    const rings = async (before) => {
      await stop.waitFor();
      assert.equal(await dismissal.count(), 0);
      assert.equal(await alert.count(), 1);
      await p.waitForFunction((before) => window.notes > before, before);
    };
    const views = async (id) => {
      for (const { id: name, viewport } of [...primaryViewports, { id: 'display', viewport: size }]) {
        const { width, height } = viewport;
        await p.setViewportSize({ width, height });
        for (const part of [alert, alert.locator('.alarm-titles'), alert.locator('.control--primary')]) {
          const box = await part.boundingBox();
          assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, id + name);
        }
        await shot(id + '-' + name);
      }
      await p.setViewportSize(size);
    };
    const pad = (n) => String(n).padStart(2, '0');
    const first = widget('timer').nth(0),
      second = widget('timer').nth(1);
    const choose = async (timer, mode, sound) => {
      await timer.hover();
      await timer.getByLabel('Timer mode').selectOption(mode);
      await timer.getByLabel('Alarm sound').selectOption(sound);
    };
    // Each returns the time it is due.
    const setAlarm = async (timer, ahead) => {
      const due = new Date((await now()) + ahead);
      due.setSeconds(0, 0);
      await (await alarmField(timer)).fill(pad(due.getHours()) + ':' + pad(due.getMinutes()));
      await click('Set alarm', timer);
      return due.getTime();
    };
    const countDown = async (timer) => {
      const restart = button('Restart', timer);
      const again = await restart.count();
      if (!again) await click('1 min', timer);
      const start = again ? restart : button('Start', timer);
      // Record the click itself, before the test driver can cross a minute boundary.
      await start.evaluate((node) => {
        node.addEventListener('click', () => { window.started = Date.now(); }, { once: true });
      });
      await start.click();
      return (await p.evaluate(() => window.started)) + minute;
    };
    await click('Clock & timer');
    await click('All tools');
    await click('Add another Clock & timer');
    await ready();

    // An alarm, then a countdown: just under an hour late rings, just over does not.
    // Timed from when each was due, even though the teacher left well before that.
    for (const [mode, start, text] of [
      ['alarm', () => setAlarm(first, 20 * minute), /^Alarm · \d/],
      ['down', () => countDown(first), 'Time’s up!'],
    ]) {
      await choose(first, mode, 'Chime');
      await p.waitForTimeout(700);
      let due = await start();
      let before = await notes();
      await leave();
      await until(due + hour - 10000);
      await back();
      await rings(before);
      await alert.getByText(text).waitFor();
      await close(stop);

      due = await start();
      before = await notes();
      await leave();
      await until(due + hour + 2000);
      await back();
      await quiet(before);
      await alert.getByText(text).waitFor();
      if (mode === 'alarm') await views('late');
      // It outlasts the ringing limit, a late full-screen event and another trip away.
      await p.clock.fastForward(2 * minute);
      await p.evaluate(() => document.dispatchEvent(new Event('fullscreenchange')));
      await leave();
      await p.clock.fastForward(5 * minute);
      await back();
      await quiet(before);
      if (mode === 'alarm') await close(dismissal);
      else {
        await p.keyboard.press('Escape');
        await alert.waitFor({ state: 'detached' });
        await button('Continue').click();
        await ready();
      }
    }

    // A computer that slept with the board in front is just as late.
    let due = await countDown(first);
    let before = await notes();
    await until(due + 8 * hour);
    await quiet(before);
    await close(dismissal);

    // Late and recent finishes together: one pop-up, with sound, whichever timer comes first.
    await choose(second, 'alarm', 'Bells');
    await choose(first, 'down', 'Chime');
    await p.waitForTimeout(1500);
    for (const [late, recent] of [
      [first, second],
      [second, first],
    ]) {
      await choose(late, 'down', 'Chime');
      await choose(recent, 'alarm', 'Bells');
      await p.waitForTimeout(1500);
      due = await countDown(late);
      const recentDue = await setAlarm(recent, 90 * minute);
      before = await notes();
      await leave();
      await until(recentDue + minute);
      await back();
      await rings(before);
      await alert.getByText('Time’s up!').waitFor();
      await alert.getByText(/^Alarm · /).waitFor();
      await stop.click();
      assert.equal(await dismissal.count(), 1, 'Stopping the live alarm keeps the missed countdown');
      await close(dismissal);
    }

    // A live alarm can end three ways. Each leaves the missed countdown waiting.
    for (const ending of ['stop', 'leave', 'minute']) {
      await choose(first, 'alarm', 'Bells');
      await choose(second, 'down', 'Chime');
      await p.waitForTimeout(1500);
      due = await countDown(second);
      const joining = await setAlarm(first, 90 * minute);
      before = await notes();
      await leave();
      await until(due + hour + minute);
      await back();
      await quiet(before);
      await until(joining);
      await rings(before);
      await alert.getByText('Time’s up!').waitFor();
      await alert.getByText(/^Alarm · /).waitFor();
      assert(await stop.evaluate((node) => node === document.activeElement));
      if (ending === 'stop') {
        await views('joined');
        await stop.click();
      } else if (ending === 'leave') await leave();
      else await p.clock.fastForward(minute);
      if (ending === 'leave') await back();
      assert.equal(await dismissal.count(), 1, ending + ' keeps the missed countdown');
      assert.equal(await alert.getByText(/^Alarm · /).count(), 0);
      await quiet(await notes());
      await close(dismissal);
    }

    // Two missed notices share the screen one at a time. A reload must neither
    // replay a sound nor bring back a notice the teacher already dismissed.
    await choose(first, 'down', 'Chime');
    await choose(second, 'alarm', 'Bells');
    await p.waitForTimeout(1500);
    const boxes = () => Promise.all([first.boundingBox(), second.boundingBox()]);
    const original = await boxes();
    due = await countDown(first);
    await setAlarm(second, 5 * minute);
    before = await notes();
    await leave();
    await until(due + 24 * hour);
    await back();
    await quiet(before);
    const title = alert.locator('h2');
    const countdown = await title.innerText();
    assert.match(countdown, /^Time’s up! · /);
    const [time, day] = await p.evaluate((due) => [
      new Date(due).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      new Date(due).toLocaleDateString([], { weekday: 'short' }),
    ], due);
    assert(countdown.includes(time) && countdown.includes(day), countdown);
    await views('missed');
    await p.reload();
    await quiet(0);
    assert.equal(await title.innerText(), countdown);
    await dismissal.click();
    await quiet(0);
    assert.match(await title.innerText(), /^Alarm · /);
    await p.reload();
    await quiet(0);
    assert.match(await title.innerText(), /^Alarm · /);
    await close(dismissal);
    await p.reload();
    await ready();
    assert.equal(await alert.count(), 0);
    assert.equal(await notes(), 0);
    assert.deepEqual(await boxes(), original);
  }, 'sunny', 1, { before: lateClock });
  // One line of tools at every width. Labels go first, then tools leave from the end for the tray. Nothing scrolls.
  await scenario('dock-room', async () => {
    await create('Full Rehearsal', 'Wind Ensemble, third period');
    const core = ['Announcement', 'Clock & timer', 'Metronome', 'Tuner', 'Whiteboard', 'Name picker'];
    const problems = [],
      seen = { full: 0, short: 0, none: 0, tray: 0 };
    // Every 20 and then 60 pixels. Wide windows are slow to draw and change little, so above 1400 take fewer: both sides
    // of the one breakpoint up there, 2200 in dock.css, and sizes between. BOARD_DENSE=1 keeps the even steps to the end.
    const widths = [];
    for (let width = 320; width <= (process.env.BOARD_DENSE ? 2560 : 1400); width += width < 1000 ? 20 : 60) widths.push(width);
    if (!process.env.BOARD_DENSE) widths.push(1420, 1540, 1660, 1800, 2000, 2200, 2201, 2380, 2560);
    for (const mic of [false, true]) {
      await p.locator('.mic-active').evaluate((node, on) => (node.hidden = !on), mic);
      for (const height of [480, 768])
        for (const width of widths) {
          await p.setViewportSize({ width, height });
          // The dock fits itself in the next layout.
          await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
          const found = await p.evaluate(() => {
            const dock = document.querySelector('.dock'),
              tools = dock.querySelector('.tools'),
              issues = [];
            const buttons = [...tools.children],
              last = buttons.at(-1);
            if (tools.scrollWidth > tools.clientWidth) issues.push('tools overflow');
            if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflow');
            for (const row of [...dock.children].filter((n) => n.offsetWidth && !n.matches('.tray'))) {
              const box = row.getBoundingClientRect();
              if (box.left < 0 || box.right > innerWidth || box.bottom > innerHeight) issues.push(row.className + ' off the page');
            }
            for (const b of buttons.filter((n) => !n.hidden)) {
              const box = b.getBoundingClientRect(),
                edge = tools.getBoundingClientRect();
              if (box.left < edge.left || box.right > edge.right + 0.5) issues.push(b.ariaLabel + ' cut off');
              if (box.width < 44 || box.height < 44) issues.push(b.ariaLabel + ' small ' + box.width + 'x' + box.height);
              if (b.scrollWidth > b.clientWidth + 1) issues.push(b.ariaLabel + ' label is wider than its button');
            }
            const away = buttons.map((b) => b.hidden),
              first = away.indexOf(true);
            if (last.hidden) issues.push('no way to the tray');
            if (first >= 0 && (away.slice(first, -1).includes(false) || dock.dataset.labels !== 'none'))
              issues.push('tools left before the labels, or out of order');
            return { issues, labels: dock.dataset.labels, shown: buttons.filter((b) => !b.hidden).map((b) => b.ariaLabel) };
          });
          problems.push(...found.issues.map((issue) => `${width}x${height}${mic ? ' mic' : ''}: ${issue}`));
          seen[found.labels]++;
          if (found.shown.length < 10) seen.tray++;
          if (width >= (height > 500 ? 380 : 700) && !core.every((name) => found.shown.includes(name)))
            problems.push(`${width}x${height}${mic ? ' mic' : ''}: a main tool is missing`);
        }
    }
    assert.deepEqual(problems, []);
    assert(Object.values(seen).every(Boolean), 'every step was needed somewhere ' + JSON.stringify(seen));
    // What the dock cannot show, the tray still can, on the smallest page too.
    await p.locator('.mic-active').evaluate((node) => (node.hidden = true));
    for (const { id, viewport } of viewportProfiles) {
      await p.setViewportSize(viewport);
      // The sweep above takes long enough for the controls to fade. A hand on the mouse brings them back.
      await p.mouse.move(20 + Math.random() * 200, 200);
      const tray = await openTray(p);
      assert.equal(await tray.locator('.tool-card').count(), 10, id);
      const box = await tray.boundingBox();
      assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height, id + ' tray');
      const tight = await tray.evaluate((node) =>
        [...node.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.ariaLabel || b.textContent),
      );
      assert.deepEqual(tight, [], id + ' tray labels fit');
      await tray.locator('.tool-card').last().scrollIntoViewIfNeeded();
      await shot('tray-' + id);
      await closeTray(p);
      await menu();
      const panel = await p.locator('.board-menu').boundingBox();
      assert(panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= viewport.width && panel.y + panel.height <= viewport.height, id + ' menu');
      await shot('menu-' + id);
      await p.keyboard.press('Escape');
    }
  });
  await scenario('narrow-copy', async () => {
    await p.setViewportSize(viewportProfiles.find(({ id }) => id === 'narrow').viewport);
    const tray = await openTray(p);
    await button('Add Whiteboard', tray).tap();
    await openTray(p);
    const card = await button('Hide Whiteboard', tray).boundingBox();
    // Tap the actual center even if a second button covers it.
    await p.touchscreen.tap(card.x + card.width / 2, card.y + card.height / 2);
    assert.equal(await widget('whiteboard').count(), 1);
    assert(await widget('whiteboard').isHidden());
    await openTray(p);
    await button('Show Whiteboard', tray).locator('svg').tap();
    await openTray(p);
    await button('Add another Whiteboard', tray).tap();
    assert.equal(await widget('whiteboard').count(), 2);
  });
  // Every board is managed from its own card, without opening it.
  await scenario('cards', async () => {
    const field = label('Board name'),
      open = () => button('Board menu').textContent(),
      names = () => p.locator('.board-card[data-board]').evaluateAll((nodes) => nodes.map((n) => n.ariaLabel)),
      focused = () => p.evaluate(() => document.activeElement.ariaLabel);
    await create('Sectionals', 'Period 2');
    await create('Independent Practice', 'Period 1');
    for (const { id, viewport } of primaryViewports) {
      await p.setViewportSize(viewport);
      await menu();
      await p.getByRole('heading', { name: 'My boards' }).waitFor();
      await p.locator('[data-board] .card-text small').getByText('Used today').first().waitFor();
      const cramped = await p.locator('.board-menu').evaluate((node) =>
        [...node.querySelectorAll('.board-card .symbol')].filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44).map((b) => b.ariaLabel));
      assert.deepEqual(cramped, [], id);
      await shot('cards-' + id);
      await p.keyboard.press('Escape');
    }
    await p.setViewportSize(size);
    await menu();
    assert.deepEqual(await names(), ['Period 1', 'Period 2', 'My board']);
    // Rename another board. Enter saves, Escape leaves it alone, and neither closes the menu or opens the board.
    await click('Rename Period 2');
    assert.equal(await field.evaluate((n) => n === document.activeElement && n.value.slice(n.selectionStart, n.selectionEnd)), 'Period 2');
    await field.fill('Not this');
    await field.press('Escape');
    assert.equal(await focused(), 'Rename Period 2');
    await p.keyboard.press('Enter');
    await field.fill('   ');
    await field.press('Enter');
    assert.equal(await field.count(), 1, 'a board needs a name');
    await field.fill('period 1');
    await field.press('Enter');
    await button('Rename period 1 (2)').waitFor();
    assert.equal(await open(), 'Period 1');
    await p.keyboard.press('Escape');
    // A second quick press on Copy finds the new card's controls under it, and must not end the naming.
    await p.setViewportSize({ width: 1366, height: 650 });
    await menu();
    const landed = [];
    for (const name of await names()) {
      await button('Copy ' + name).scrollIntoViewIfNeeded();
      const { x, y, width, height } = await button('Copy ' + name).boundingBox();
      const at = [x + width / 2, y + height / 2];
      await p.mouse.click(...at);
      await field.waitFor();
      landed.push(await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.ariaLabel, at));
      await p.mouse.click(...at);
      assert(await field.evaluate((n) => n === document.activeElement), name + ' is still being named');
      const made = await field.inputValue();
      await field.press('Escape');
      await click('Delete ' + made);
      await click('Delete board');
      await button('Delete ' + made).waitFor({ state: 'detached' });
    }
    assert(landed.includes('Save name'), 'a second press landed on Save: ' + landed);
    await p.keyboard.press('Escape');
    await p.setViewportSize(size);
    await menu();
    // One press copies without names, and the new title is ready to type over.
    await click('Copy Period 1');
    assert.equal(await field.inputValue(), 'Period 1 copy');
    assert.equal(await label('Copy options').inputValue(), 'anonymous');
    await field.press('Escape');
    assert.deepEqual(await names(), ['Period 1', 'Period 1 copy', 'period 1 (2)', 'My board'], 'canceling the name keeps the copy');
    await button('Copy Period 1').tap();
    await field.fill('With names');
    await label('Copy options').selectOption('all');
    await p.locator('.board-menu:not([inert])').waitFor();
    assert.equal(await field.inputValue(), 'With names', 'choosing what to copy keeps the typing');
    await shot('cards-copy');
    await button('Save name').tap();
    await click('Switch to With names');
    await ready();
    assert(await button('Pick a name').isVisible());
    await switchBoard('Period 1 copy');
    assert(await button('Add names').isVisible());
    await menu();
    // Deleting the original takes its names along. The copy keeps the name being typed, and offers nothing more.
    await click('Copy With names');
    await field.fill('Unfinished');
    await click('Delete With names');
    await click('Delete board');
    await button('Rename Unfinished').waitFor();
    assert.equal(await field.count() + (await label('Copy options').count()), 0);
    await click('Delete Unfinished');
    await click('Delete board');
    await button('Delete Unfinished').waitFor({ state: 'detached' });
    // A renamed or deleted card can drop out of a search. The keyboard waits in the search.
    while ((await names()).length < 6) {
      await click('Copy My board');
      await field.press('Escape');
    }
    const find = label('Find a board');
    await find.fill('copy (2)');
    await click('Rename My board copy (2)');
    await field.fill('Elsewhere');
    await field.press('Enter');
    await p.getByText('No matching boards').waitFor();
    assert.equal(await focused(), 'Find a board');
    await find.fill('elsewhere');
    await click('Delete Elsewhere');
    await click('Delete board');
    await p.getByText('No matching boards').waitFor();
    assert.equal(await focused(), 'Find a board');
    await find.fill('');
    for (const name of (await names()).filter((name) => /My board copy/.test(name))) {
      await click('Delete ' + name);
      await click('Delete board');
      await button('Delete ' + name).waitFor({ state: 'detached' });
    }
    await p.keyboard.press('Escape');
    await p.setViewportSize(size);
    // Delete a board that is not open, then the open one, then the last one.
    await menu();
    await click('Delete period 1 (2)');
    await p.getByRole('dialog', { name: 'Delete “period 1 (2)”?' }).waitFor();
    await click('Delete board');
    await button('Delete period 1 (2)').waitFor({ state: 'detached' });
    assert.equal(await open(), 'Period 1 copy');
    for (let left = 3; left; left--) {
      if (!(await p.locator('.board-menu').isVisible())) await menu();
      assert.equal((await names()).length, left);
      await click('Delete ' + (await open()));
      await click('Delete board');
      await ready();
    }
    assert.equal(await open(), 'My board');
    assert(await p.locator('.welcome').isVisible());
  });
  // The footer sits under the tools. Where there is no room for a line, one button opens it.
  await scenario('footer', async () => {
    await create('Full Rehearsal', 'Period 1');
    const opened = new Set();
    for (const { id, viewport } of viewportProfiles) {
      await p.setViewportSize(viewport);
      await p.waitForTimeout(100);
      await verifySurface(p, id + ' footer');
      const dots = button('More: appearance, accessibility and help'),
        look = p.getByRole('button', { name: /^Appearance/ }),
        small = await dots.isVisible();
      assert.equal(small, viewport.width < 700 || viewport.height <= 640, id);
      const crowded = await p.evaluate(() => {
        const boxes = [...document.querySelectorAll('.dock button')]
          .filter((b) => b.checkVisibility() && !b.closest('.tray'))
          .map((b) => [b.ariaLabel || b.textContent, b.getBoundingClientRect()]);
        return boxes.flatMap(([name, a], i) => [
          ...(a.left < 0 || a.right > innerWidth || a.bottom > innerHeight ? [name + ' off the page'] : []),
          ...boxes.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
            .map(([other]) => name + ' over ' + other),
        ]);
      });
      assert.deepEqual(crowded, [], id);
      // The line is slim and clear of the tools, but a finger still gets 44px, and none of it touches a tool.
      if (!small) {
        const line = await p.evaluate(() => {
          const box = (q) => document.querySelector(q).getBoundingClientRect(),
            tools = box('.dock > .tools'),
            nav = document.querySelector('.dock .information-navigation'),
            // Clear borders make the nav as tall as its targets. The visible pill is what they enclose.
            pill = { top: nav.getBoundingClientRect().top + nav.clientTop, height: nav.clientHeight },
            buttons = [...document.querySelectorAll('.dock .mute-all, .dock .information-navigation > button')],
            at = (y) => buttons.some((b) => b.contains(document.elementFromPoint(b.getBoundingClientRect().x + 20, y)));
          return {
            gap: pill.top - tools.bottom,
            pill: pill.height,
            total: innerHeight - tools.bottom,
            targets: buttons.map((b) => b.getBoundingClientRect().height),
            nearTools: at(tools.bottom + 1.5),
            nearPill: at(pill.top - 5),
          };
        });
        // Firefox can report 12px as 11.99997.
        assert(line.gap >= 11.9 && line.pill <= 32 && line.total <= 48.5, id + ' line ' + JSON.stringify(line));
        assert(line.targets.length === 5 && line.targets.every((h) => h >= 43.9), id + ' targets ' + line.targets);
        assert(!line.nearTools && line.nearPill, id + ' reach');
      }
      await shot('footer-' + id);
      if (small) {
        await dots.tap();
        const list = await p.locator('.information-navigation').boundingBox();
        assert(list.x >= 0 && list.y >= 0 && list.x + list.width <= viewport.width, id + ' list');
        await shot('footer-open-' + id);
      }
      // A trial finds the button in reach, with nothing over it, and does not press it.
      await look.tap({ trial: true });
      // Appearance opens once for each way the dock is laid out: a line under the tools, or buttons beside or below them.
      const mode = small
        ? await p.evaluate(() => {
            const bottom = document.querySelector('.dock > .tools').getBoundingClientRect().bottom;
            return document.querySelector('.dock .foot-more').getBoundingClientRect().top >= bottom ? 'below' : 'beside';
          })
        : 'line';
      if (opened.has(mode)) {
        if (small) {
          await p.keyboard.press('Escape');
          await p.locator(':popover-open').waitFor({ state: 'detached' });
        }
        continue;
      }
      opened.add(mode);
      await look.tap();
      await p.locator('.appearance-picker[open]').waitFor();
      await p.keyboard.press('Escape');
      await p.locator('.appearance-picker').waitFor({ state: 'detached' });
      if (small) assert(await dots.evaluate((n) => n === document.activeElement), id + ' focus');
    }
    assert.deepEqual([...opened].sort(), ['below', 'beside', 'line'], 'every layout opened Appearance');
    // A connection problem has a place on a wide page. On a phone it waits under More, so the board's own button stays.
    const trouble = 'Offline preparation failed · Reopen online to retry',
      warning = p.getByText(trouble, { exact: true });
    await p.locator('#offline-status').evaluate((n, words) => (n.textContent = words), trouble);
    await p.setViewportSize({ width: 1366, height: 768 });
    await warning.waitFor();
    for (const width of [390, 360]) {
      await p.setViewportSize({ width, height: 844 });
      await warning.waitFor({ state: 'hidden' });
      const board = await button('Board menu').boundingBox();
      assert(board && board.x >= 0 && board.width >= 44 && board.x + board.width <= width, width + ' board button');
      await button('More: appearance, accessibility and help').tap();
      await warning.waitFor();
      await p.keyboard.press('Escape');
    }
    await p.setViewportSize({ width: 390, height: 844 });
    // The microphone button needs room on the smallest phones. The celebration speaker moves in with the footer's choices.
    const mic = (on) => p.locator('.mic-active').evaluate((n, on) => (n.hidden = !on), on);
    const speaker = button('Celebration sound');
    await mic(true);
    assert(await speaker.isHidden());
    await button('More: appearance, accessibility and help').tap();
    await speaker.tap();
    assert.equal(await speaker.getAttribute('aria-pressed'), 'true');
    assert(await p.getByRole('button', { name: /^Appearance/ }).isVisible());
    await shot('footer-open-mic');
    await p.keyboard.press('Escape');
    await mic(false);
    assert(await speaker.isVisible(), 'the speaker is back beside Super');
    // About and its neighbors come back to the list they were opened from, even inside the small one.
    await button('More: appearance, accessibility and help').tap();
    await p.locator('.information-navigation > button').getByText('More', { exact: true }).tap();
    await click('Privacy');
    await p.locator('#privacy-information').getByRole('button', { name: 'Close' }).click();
    assert(await button('Privacy').evaluate((n) => n === document.activeElement && n.checkVisibility()));
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
    assert.equal(await p.locator(':popover-open').count(), 0);
  });
  // One press quiets everything the board plays. The beat and the news go on without sound.
  const listen = async () => {
    // Listen to what reaches the speakers.
    await p.addInitScript(() => {
      const connect = AudioNode.prototype.connect,
        ears = [];
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) {
          const ear = this.context.createAnalyser();
          ear.fftSize = 32768;
          connect.call(this, ear);
          ears.push(ear);
        }
        return connect.call(this, to, ...rest);
      };
      window.loudness = () =>
        Math.max(0, ...ears.map((ear) => {
          const wave = new Float32Array(ear.fftSize);
          ear.getFloatTimeDomainData(wave);
          return wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
        }));
    });
  };
  await scenario('mute', async () => {
    const sounding = () => p.waitForFunction(() => window.loudness() > 0.01);
    // The listening window is under a second long. Every sound in it must be gone.
    const silent = async (what) => {
      await p.waitForTimeout(900);
      for (let i = 0; i < 4; i++) {
        assert((await p.evaluate(() => window.loudness())) < 0.001, what);
        await p.waitForTimeout(200);
      }
    };
    const back = 'Muted. Turn sound back on';
    await click('Metronome');
    await click('Start', widget('metronome'));
    await sounding();
    await click('Mute all');
    await silent('metronome');
    const beat = () => p.locator('.beats').getAttribute('data-current');
    const now = await beat();
    await p.waitForFunction((was) => document.querySelector('.beats').dataset.current !== was, now);
    await shot('muted');
    await click(back);
    await sounding();
    // A silent celebration or alarm covers the dock too, and the metronome plays on under it.
    await click('Celebrate');
    await click('Mute all', p.locator('.celebration'));
    await silent('metronome under a silent celebration');
    await p.locator('.celebration').waitFor({ state: 'detached' });
    await click(back);
    await click('Clock & timer');
    const timer = widget('timer');
    const quietly = async () => {
      await click('Start', timer);
      await p.evaluate(() => {
        const now = Date.now, later = now() + 3600000;
        Date.now = () => later;
        window.restoreTime = () => (Date.now = now);
      });
      await p.locator('.alarm-alert[open]').waitFor();
      await p.evaluate(() => window.restoreTime());
    };
    await quietly();
    await click('Mute all', p.locator('.alarm-alert'));
    await silent('metronome under a silent alarm');
    await click(back, p.locator('.alarm-alert'));
    await click('Dismiss', p.locator('.alarm-alert'));
    await click('Stop', widget('metronome'));
    // An alarm covers the dock, so it carries the same switch, and the news stays up.
    await click('Reset', timer);
    await timer.hover();
    await timer.locator('select').filter({ hasText: 'Chime' }).selectOption({ label: 'Chime' });
    const finish = async () => {
      await click('Start', timer);
      await p.evaluate(() => {
        const later = Date.now() + 121000;
        Date.now = () => later;
      });
      await p.locator('.alarm-alert[open]').waitFor();
    };
    await finish();
    await sounding();
    const alert = p.locator('.alarm-alert');
    await click('Mute all', alert);
    await silent('alarm');
    assert(await button('Dismiss', alert).isVisible());
    await shot('muted-alarm');
    await button(back, alert).press('Enter');
    await sounding();
    await button('Stop alarm', alert).press('Enter');
    await alert.waitFor({ state: 'detached' });
    // Celebrations keep their own small speaker, and Mute all leaves it as it was.
    const speaker = button('Celebration sound');
    await click('Celebration sound');
    await click('Celebrate');
    await sounding();
    await click('Mute all', p.locator('.celebration'));
    assert.equal(await p.locator('.celebration').count(), 1, 'the buddy finishes');
    await p.keyboard.press('Escape');
    await silent('celebration');
    await click('Celebrate');
    await silent('muted celebration');
    await p.locator('.celebration').waitFor({ state: 'detached' });
    assert.equal(await speaker.getAttribute('aria-pressed'), 'true');
    // A quiet room says so after the controls fade. A reload starts with sound.
    assert(await p.locator('.muted-note').isHidden());
    await p.locator('main').evaluate((n) => n.classList.add('idle'));
    assert(await p.locator('.muted-note').isVisible());
    await p.reload();
    await ready();
    assert(await button('Mute all').isVisible());
  }, 'sunny', 1, { before: listen });
  // A dock button brings a covered or far away tool into view before it hides anything.
  await scenario('forward', async () => {
    const data = (kind, more) => ({ kind, ...more });
    const time = (duration) => data('timer', { duration, elapsed: 0, since: 0, up: false, bell: false });
    const at = (item, x, y, w, h) => ({ data: item, box: { x, y, w, h } });
    const file = {
      version: 1, locked: true, cast: [],
      items: [
        at(time(60000), 0, 0, 0.4, 0.5), at(time(120000), 0.05, 0.05, 0.4, 0.5),
        at(data('announcement', { text: 'On top', align: 'center', size: 0, bold: true, italic: false }), 0, 0, 0.6, 0.7),
      ],
    };
    await load({ name: 'Covered.board.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    const dock = button('Clock & timer');
    const top = () => p.locator('.widget:visible').evaluateAll((nodes) => {
      const last = nodes.sort((a, b) => a.style.zIndex - b.style.zIndex).at(-1);
      return last.dataset.kind + ' ' + (last.querySelector('.time')?.innerText.replace(/\s/g, '') ?? '');
    });
    assert.match(await top(), /^announcement/);
    const seen = new Set();
    for (let i = 0; i < 2; i++) {
      await dock.focus();
      assert.equal(await dock.getAttribute('data-hint'), 'Show Clock & timer (2)');
      await dock.press('Enter');
      assert.equal(await p.locator('[data-kind=timer]:visible').count(), 2);
      seen.add(await top());
    }
    assert.equal(seen.size, 2, 'each copy had its turn on top');
    assert.equal(await dock.getAttribute('data-hint'), 'Hide Clock & timer (2)');
    await dock.press('Enter');
    assert.equal(await p.locator('[data-kind=timer]:visible').count(), 0);
    await dock.press('Enter');
    assert.equal(await p.locator('[data-kind=timer]:visible').count(), 2);
    // On a phone the tools are one under another. The button scrolls to the one it names.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator('.board-area.stacked').waitFor();
    await p.locator('.board-area').evaluate((n) => (n.scrollTop = 0));
    await p.waitForTimeout(100);
    await widget('announcement').locator('.message').waitFor();
    for (let i = 0; i < 4 && (await p.locator('[data-kind=timer]:visible').count()); i++) {
      await dock.tap();
      await p.waitForTimeout(100);
    }
    assert.equal(await p.locator('[data-kind=timer]:visible').count(), 0);
  });
  // Controls nobody is using fade, and the touch that brings them back does nothing else.
  const restingClock = async () => {
    await p.clock.install({ time: new Date(2026, 8, 8, 10, 0, 0) });
  };
  await scenario('resting', async () => {
    const idle = () => p.locator('main.idle').count();
    const rest = () => p.clock.fastForward(46000);
    const wake = async () => {
      await p.mouse.move(300 + Math.random() * 300, 300);
      assert.equal(await idle(), 0);
    };
    await rest();
    assert.equal(await idle(), 0, 'An empty board keeps its tools');
    await click('Announcement');
    await label('Announcement').fill('Instruments ready');
    await p.clock.fastForward(30000);
    assert.equal(await idle(), 0);
    await rest();
    assert.equal(await idle(), 1);
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.dock')).opacity === '0');
    await shot('resting');
    await wake();
    await rest();
    await p.keyboard.press('Shift');
    assert.equal(await idle(), 0, 'A key wakes it');
    // The first touch lands where a button was, and only wakes the board.
    const tool = await button('Announcement').boundingBox();
    const tap = () => p.touchscreen.tap(tool.x + tool.width / 2, tool.y + tool.height / 2);
    await rest();
    assert.equal(await idle(), 1);
    await tap();
    assert.equal(await idle(), 0);
    assert(await widget('announcement').isVisible(), 'The waking touch hides nothing');
    await p.clock.runFor(700);
    await tap();
    assert(await widget('announcement').isHidden(), 'The next one works');
    await tap();
    // Nothing leaves while it is in use.
    for (const [open, close] of [
      [() => openTray(p), () => closeTray(p)],
      [menu, () => p.keyboard.press('Escape')],
      [() => button('Whiteboard').focus().then(() => p.keyboard.press('Tab')), () => p.evaluate(() => document.activeElement.blur())],
      [() => p.locator('.mic-active').evaluate((n) => (n.hidden = false)), () => p.locator('.mic-active').evaluate((n) => (n.hidden = true))],
    ]) {
      await open();
      await rest();
      assert.equal(await idle(), 0, 'in use');
      await close();
    }
    await rest();
    assert.equal(await idle(), 1);
  }, 'sunny', 1, { before: restingClock });
  // The clock tells the time first. An alarm is one press away, and it is plain when one is set.
  const nearlyTen = async () => {
    await p.clock.install({ time: new Date(2026, 8, 8, 9, 59, 30) });
  };
  await scenario('clock', async () => {
    await click('Clock & timer');
    const timer = widget('timer'),
      reads = (text) => timer.locator('.clock-now').filter({ hasText: text }).waitFor();
    await timer.hover();
    await label('Timer mode').selectOption('alarm');
    await reads(/^9:59\s*AM$/);
    const position = (rollover = false) => timer.locator('.clock-now > span').evaluateAll((parts, changingHour) =>
      parts.map((part, i) => {
        const { left, right, top, bottom } = part.getBoundingClientRect();
        // Only the leading edge of the hour can move when it gains a digit.
        return changingHour && !i ? { right, top, bottom } : { left, right, top, bottom };
      }), rollover,
    );
    const beforeTen = await position(true);
    await p.clock.fastForward(60000);
    await reads(/^10:00\s*AM$/);
    assert.deepEqual(await position(true), beforeTen, 'the separator stays put as the hour gains a digit');
    await p.clock.fastForward(120000);
    await reads(/^10:02\s*AM$/);
    await timer.getByText('Tuesday, September 8').waitFor();
    assert.equal(await button('Set alarm').count(), 0);
    const initial = await position();
    await p.mouse.move(2, 2);
    assert.deepEqual(await position(), initial, 'hiding the clock toolbar keeps the time still');
    await timer.hover();
    await label('Timer mode').focus();
    assert.deepEqual(await position(), initial, 'focusing the toolbar keeps the time still');
    await click('Lock layout');
    assert.deepEqual(await position(), initial, 'locking keeps the time still');
    await click('Unlock layout');
    assert.deepEqual(await position(), initial, 'unlocking keeps the time still');
    await shot('clock');
    // Skip to just before a minute turns, then let the page's own timers carry it across.
    const cross = async (minute) => {
      const left = new Date(2026, 8, 8, 10, minute).getTime() - (await p.evaluate(() => Date.now()));
      if (left > 1500) await p.clock.fastForward(left - 1500);
      await p.clock.runFor(2500);
    };
    await cross(3);
    await reads(/^10:03/);
    await click('Alarm in 5 min');
    await timer.getByText(/^Alarm at 10:08.* · Silent · in 5 min$/).waitFor();
    await reads(/^10:03/);
    await cross(4);
    await timer.getByText(/in 4 min$/).waitFor();
    await click('Cancel alarm');
    await click('Alarm at…');
    assert(await label('Alarm time').evaluate((n) => n === document.activeElement));
    await click('Back to quick alarms');
    assert(await button('Alarm at…').evaluate((n) => n === document.activeElement));
    await click('Alarm in 10 min');
    await p.clock.fastForward(10 * 60000);
    await p.getByText('Alarm!', { exact: true }).waitFor();
    await p.keyboard.press('Escape');
    // At every size the time, the date and the alarm keep clear of each other.
    const crowded = () =>
      timer.evaluate((node) => {
        const edge = node.getBoundingClientRect(),
          issues = [];
        const separator = node.querySelector('.clock-separator').getBoundingClientRect();
        const body = node.querySelector('.clock');
        if (separator.top < node.querySelector('.widget-head').getBoundingClientRect().bottom)
          issues.push('toolbar over time');
        if (body.scrollHeight > body.clientHeight || body.scrollWidth > body.clientWidth)
          issues.push('clock scrolls');
        if (Math.abs(separator.left + separator.width / 2 - (edge.left + edge.width / 2)) > 1)
          issues.push('clock separator off center');
        const boxes = [...node.querySelector('.widget-body').children]
          .filter((n) => n.checkVisibility() && n.getBoundingClientRect().height)
          .map((n) => {
            const range = document.createRange();
            range.selectNodeContents(n);
            const box = n.matches('input') ? n.getBoundingClientRect() : range.getBoundingClientRect();
            return [n.className, box];
          });
        for (const [i, [name, a]] of boxes.entries()) {
          if (a.left < edge.left - 1 || a.right > edge.right + 1 || a.top < edge.top - 1 || a.bottom > edge.bottom + 1) issues.push(name + ' outside');
          // A line of digits is taller than its ink.
          for (const [other, b] of boxes.slice(i + 1)) if (a.bottom - b.top > Math.max(3, a.height * 0.2)) issues.push(name + ' over ' + other);
        }
        for (const b of node.querySelectorAll('.widget-body button'))
          if (b.checkVisibility() && b.scrollWidth > b.clientWidth + 1) issues.push((b.ariaLabel || b.textContent) + ' cut off');
        return issues;
      });
    const problems = [];
    for (const state of ['quick', 'naming', 'armed']) {
      await timer.hover({ position: { x: 90, y: 60 } });
      if (await button('Cancel alarm').count()) await click('Cancel alarm');
      if (await button('Back to quick alarms').count()) await click('Back to quick alarms');
      if (state === 'naming') await click('Alarm at…');
      if (state === 'armed') await click('Alarm in 20 min');
      for (const [w, h] of [[265, 218], [320, 260], [410, 300], [340, 600], [700, 260], [730, 218], [1100, 560]]) {
        await timer.evaluate((node, [w, h]) => Object.assign(node.style, { left: 0, top: 0, width: w + 'px', height: h + 'px' }), [w, h]);
        problems.push(...(await crowded()).map((issue) => `${state} ${w}x${h}: ${issue}`));
        await shot(`clock-${state}-${w}x${h}`);
      }
    }
    assert.deepEqual(problems, []);
  }, 'sunny', 1, { before: nearlyTen });
  // A clock in the yard with the buddies, worth leaving up. It borrows a clock when the board has none.
  await scenario('yard', async () => {
    const view = (await openTray(p)).getByRole('button', { name: /^(Yard|Clock) view$/ });
    const name = await view.innerText();
    await closeTray(p);
    await click('Announcement');
    await label('Announcement').fill('Instruments ready');
    await p.waitForTimeout(450);
    const before = await geometry();
    const inside = () => p.locator('main.in-yard').count();
    // It takes the whole screen where the browser allows it, and gives it back.
    await click(name);
    await p.waitForFunction(() => document.fullscreenElement);
    await click('Exit ' + name);
    await p.waitForFunction(() => !document.fullscreenElement);
    assert.deepEqual(await geometry(), before);
    // A window in full screen cannot change size, so look at the rest without it.
    await p.evaluate(() => {
      document.documentElement.requestFullscreen = async () => {
        throw new TypeError('denied');
      };
    });
    await click(name);
    assert.equal(await inside(), 1);
    assert.equal(await p.locator('.widget:visible').count(), 1);
    assert(await p.locator('.dock').isHidden());
    await widget('timer').locator('.clock-now').waitFor();
    for (const armed of [false, true]) {
      if (armed) await click('Alarm in 5 min');
      for (const { id, viewport } of viewportProfiles) {
        await p.setViewportSize(viewport);
        await p.mouse.move(viewport.width / 2, viewport.height - 20);
        await p.waitForTimeout(120);
        const issues = await p.evaluate(() => {
          const found = [],
            card = document.querySelector('.in-yard [data-kind=timer] .widget-body').getBoundingClientRect(),
            exit = document.querySelector('.in-yard [data-kind=timer] .maximize').getBoundingClientRect();
          const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          if (card.left < 0 || card.top < 0 || card.right > innerWidth || card.bottom > innerHeight) found.push('card off the page');
          const parts = [...document.querySelectorAll('.in-yard [data-kind=timer] .widget-body > *')].filter((n) => n.checkVisibility() && n.offsetHeight);
          for (const n of parts) {
            const box = n.getBoundingClientRect();
            if (box.top < card.top - 1 || box.bottom > card.bottom + 1 || box.left < card.left - 1 || box.right > card.right + 1) found.push(n.className + ' outside the card');
            if (meet(box, exit)) found.push(n.className + ' under Exit');
          }
          for (const [i, a] of parts.entries()) for (const b of parts.slice(i + 1)) if (meet(a.getBoundingClientRect(), b.getBoundingClientRect())) found.push(a.className + ' over ' + b.className);
          for (const b of document.querySelectorAll('.in-yard [data-kind=timer] button'))
            if (b.checkVisibility() && b.scrollWidth > b.clientWidth + 1) found.push((b.ariaLabel || b.textContent) + ' cut off');
          for (const pet of document.querySelectorAll('.pet')) if (pet.checkVisibility() && meet(pet.getBoundingClientRect(), card)) found.push('a buddy behind the card');
          return found;
        });
        assert.deepEqual(issues, [], id + (armed ? ' armed' : ''));
        await shot(`yard-${armed ? 'armed-' : ''}${id}`);
      }
      await p.setViewportSize(size);
    }
    // Left alone, only the time and the buddies stay.
    await p.waitForTimeout(120);
    const yardDigits = widget('timer').locator('.clock-separator');
    const awake = await yardDigits.boundingBox();
    await p.mouse.move(400, 700);
    await p.locator('main.idle').waitFor({ timeout: 9000 });
    await p.waitForFunction(() => getComputedStyle(document.querySelector('.in-yard [data-kind=timer] .widget-head')).opacity === '0');
    assert(await widget('timer').locator('.clock-now').isVisible());
    assert.deepEqual(await yardDigits.boundingBox(), awake, 'fading Yard controls keeps the time still');
    await shot('yard-resting');
    await p.mouse.move(420, 690);
    assert.equal(await p.locator('main.idle').count(), 0);
    // A borrowed clock goes back unless its alarm is still waiting.
    await p.keyboard.press('Escape');
    assert.equal(await inside(), 0);
    assert.equal(await widget('timer').count(), 1, 'an alarm keeps its clock');
    await widget('timer').hover();
    await click('Remove Clock & timer');
    await click(name);
    assert.equal(await inside(), 1);
    await click('Exit ' + name);
    assert.equal(await inside(), 0);
    assert.equal(await widget('timer').count(), 0);
    assert.deepEqual(await geometry(), before);
    assert.equal(JSON.parse((await download()).buffer).items.length, 1);
    // Closing the page in the middle leaves nothing behind.
    await click(name);
    await p.waitForTimeout(450);
    await p.reload();
    await ready();
    assert.equal(await p.locator('.widget').count(), 1);
    assert.equal(await inside(), 0);
  });
  await scenario('celebrations', async () => {
    const stage = p.locator('.celebration');
    const super_ = 'Super celebration';
    const gone = () => stage.waitFor({ state: 'detached' });
    const act = () => p.locator('.celebration .uno, .celebration .wide-act');
    const drawn = () => act().evaluate((node) => node.innerHTML);
    const official = JSON.parse(await readFile('dist/release.json', 'utf8')).edition !== 'community';
    const fits = async (id) => {
      const { width, height } = p.viewportSize();
      for (const part of [stage.locator('h2'), act(), button('Dismiss celebration')]) {
        const box = await part.boundingBox();
        assert(
          box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
          id + JSON.stringify(box),
        );
      }
      const [title, dog] = [await stage.locator('h2').boundingBox(), await act().boundingBox()];
      // A shouted message stands beside its performance on a wide screen.
      const beside = title.x + title.width <= dog.x + 1;
      assert((beside || title.y + title.height <= dog.y + dog.height * 0.2) && dog.height > 40, id + ' title clear of the act');
    };
    // One press each, and every way out returns to the button that was pressed.
    for (const name of ['Celebrate', super_]) {
      for (const leave of ['Escape', 'Enter', 'click']) {
        await button(name).press('Enter');
        await stage.waitFor();
        assert.equal(await p.getByRole('dialog').count(), 1);
        assert.equal(await stage.ariaSnapshot().then((tree) => tree.match(/img|status|alert/g)), null);
        if (leave === 'click') await p.mouse.click(200, 300);
        else await p.keyboard.press(leave);
        await gone();
        assert.equal(await p.evaluate(() => document.activeElement.ariaLabel), name);
      }
    }
    // Standard ends by itself in about four seconds. Super keeps moving well past that.
    await p.evaluate(() =>
      document.addEventListener('animationstart', (e) => (window.faded ||= e.animationName === 'depart')),
    );
    await button('Celebrate').press('Enter');
    await gone();
    assert(await p.evaluate(() => window.faded), 'The ending fades instead of cutting out');
    assert.equal(await p.evaluate(() => document.activeElement.ariaLabel), 'Celebrate');
    await click(super_);
    await p.waitForTimeout(4200);
    await fits('super');
    const before = await drawn();
    await p.waitForTimeout(350);
    if (official) assert.notEqual(await drawn(), before, 'Super is still performing');
    await stage.waitFor({ state: 'detached', timeout: 9000 });
    assert.equal(await p.evaluate(() => document.activeElement.ariaLabel), super_);
    // Reduced motion holds one complete picture.
    await p.emulateMedia({ reducedMotion: 'reduce' });
    for (let i = 0; i < 2; i++) {
      await click(super_);
      const still = await drawn();
      await p.waitForTimeout(700);
      assert.equal(await drawn(), still);
      assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), 0);
      await shot('super-still-' + i);
      await p.keyboard.press('Escape');
      await gone();
    }
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await click('Full screen');
    await holdCelebrations(p);
    for (const name of ['Celebrate', super_]) {
      await click(name);
      await p.waitForTimeout(500);
      await fits('full screen ' + name);
      await shot('fullscreen-' + (name === super_ ? 'super' : 'standard'));
      await click('Dismiss celebration');
      await gone();
      assert(await p.evaluate(() => !!document.fullscreenElement), name + ' keeps the full screen');
    }
    await click('Exit full screen');
    // A new page deals the performers afresh. Everyone has a turn before anyone has a second (tests/board-turns.test.mjs),
    // so the six named Supers below show all six, as long as nothing else starts a Super first.
    await p.reload();
    await ready();
    await holdCelebrations(p);
    // The picker offers both levels for the picked name, which is stored nowhere new.
    await click('Name picker');
    const long = 'Alexandria-Josephine Montgomery-Featherstonehaugh';
    await names(long);
    await click('Pick a name');
    const picker = widget('picker');
    const stored = () => p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    const kept = await stored();
    // Both levels show an icon and a whole name, whatever room they have.
    const named = async (within, where) =>
      assert.deepEqual(
        await within.evaluate((node) =>
          [...node.querySelectorAll('button')].flatMap((b) => {
            const text = b.innerText.trim();
            if (!/^(Celebrate|Super)$/.test(text)) return [];
            const box = b.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(b);
            const inside = [range.getBoundingClientRect(), b.querySelector('svg').getBoundingClientRect()].every(
              (r) => r.width > 0 && r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom,
            );
            return [text + (inside ? '' : ' is clipped')];
          }),
        ),
        ['Celebrate', 'Super'],
        where,
      );
    await p.setViewportSize({ width: 1366, height: 650 });
    for (const [width, height] of [[246, 184], [300, 250], [410, 190], [440, 300], [565, 330], [700, 420]]) {
      const was = await picker.evaluate((node, [w, h]) => {
        const style = node.getAttribute('style');
        node.style.width = w + 'px';
        node.style.height = h + 'px';
        return style;
      }, [width, height]);
      await p.waitForTimeout(100);
      const where = `picker ${width} by ${height}`;
      await named(picker.locator('.picker-actions'), where);
      assert(
        await picker.evaluate((node) => {
          const edge = node.getBoundingClientRect();
          return [...node.querySelectorAll('.picker-actions > *')].every((el) => {
            const box = el.getBoundingClientRect();
            return el.scrollWidth <= el.clientWidth + 1 && box.right <= edge.right && box.bottom <= edge.bottom;
          });
        }),
        where + ' controls fit',
      );
      await picker.evaluate((node, style) => node.setAttribute('style', style), was);
    }
    // The microphone button takes dock room on a phone without pushing either name out.
    const mic = (on) => p.locator('.mic-active').evaluate((node, show) => (node.hidden = !show), on);
    await mic(true);
    for (const [width, height] of [[400, 650], [390, 844], [320, 568]]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(100);
      await named(p.locator('.dock'), `microphone dock ${width}`);
      const edges = await p.locator('.dock > .b-row').evaluateAll((rows) =>
        rows.map((row) => row.getBoundingClientRect()).map((box) => [box.left, box.right]),
      );
      assert(edges.every(([left, right]) => left >= 0 && right <= width), `microphone dock ${width} ${edges}`);
    }
    await mic(false);
    // A performance is laid out as it opens, so each of these opens at its own size. The buttons are checked at every size.
    const launches = {
      standard: ['narrow', 'phone-landscape'],
      super: ['classroom', 'phone', 'chromebook-short', 'fold8-cover-short', 'narrow', 'phone-landscape'],
    };
    let launched = 0;
    for (const { id, viewport } of viewportProfiles) {
      await p.setViewportSize(viewport);
      await picker.scrollIntoViewIfNeeded();
      const both = [button('Celebrate ' + long), button(super_ + ' for ' + long)];
      for (const control of both) {
        const box = await control.boundingBox();
        assert(box.width >= 40 && box.height >= 40, id + ' picker target');
      }
      assert(
        await picker.locator('.picker-actions').evaluate((node) =>
          [node, ...node.children].every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
        id + ' picker labels fit',
      );
      await named(picker.locator('.picker-actions'), id + ' picker');
      await named(p.locator('.dock'), id + ' dock');
      await shot('levels-' + id);
      for (const [level, control] of Object.entries({ standard: both[0], super: both[1] })) {
        if (!launches[level].includes(id)) {
          // In reach, with nothing over it.
          await control.click({ trial: true });
          continue;
        }
        launched++;
        await control.click();
        // Some performances bring the message in themselves.
        await stage.locator('h2').waitFor();
        assert.match(await stage.locator('h2').innerText(), new RegExp(', ' + long + '!$'));
        await p.waitForTimeout(620);
        await fits(level + ' ' + id);
        await shot('named-' + level + '-' + id);
        await click('Dismiss celebration');
        await gone();
      }
      assert(await button(super_).isVisible(), id + ' dock');
    }
    assert.equal(launched, 8);
    assert.equal(await stored(), kept);
  });
  await scenario('message', async () => {
    await click('Announcement');
    const box = widget('announcement'),
      text = label('Announcement');
    const shows = async (want, why) => assert.equal(await text.evaluate((n) => n.innerHTML), want, why);
    const key = (name) => p.keyboard.press(name);
    const fits = async () => assert(await text.evaluate((n) =>
      n.scrollHeight <= n.clientHeight && n.scrollWidth <= n.clientWidth &&
      n.parentElement.scrollHeight <= n.parentElement.clientHeight,
    ), 'The whole announcement fits without a scrollbar');
    // Reproduce the short panel from Arrange. A scrollbar used to strand the 1 on a second line.
    const style = await box.getAttribute('style');
    await box.evaluate((n) => Object.assign(n.style, { width: '544px', height: '230px' }));
    await text.fill('Period 1');
    await fits();
    await box.hover();
    await fits();
    const autoSize = await text.evaluate((n) => n.style.fontSize);
    await text.fill('Period 1 '.repeat(260));
    assert(await text.evaluate((n) => {
      n.scrollTop = n.scrollHeight;
      return getComputedStyle(n).overflowY === 'auto' && n.scrollTop > 0;
    }), 'A long message still scrolls at the minimum size');
    await text.fill('Period 1');
    await fits();
    assert.equal(await text.evaluate((n) => n.style.fontSize), autoSize, 'A previous scrollbar cannot shrink Auto');
    // Half a classroom display is tall enough to tempt Auto into splitting the word.
    await box.evaluate((n) => Object.assign(n.style, { width: '925px', height: '854px' }));
    await text.fill('Period 1');
    await fits();
    const lines = () => text.evaluate((n) => {
      const word = document.createRange(), node = document.createTreeWalker(n, NodeFilter.SHOW_TEXT).nextNode();
      word.setStart(node, 0);
      word.setEnd(node, node.data.search(/\s|$/));
      return new Set([...word.getClientRects()].map((r) => Math.round(r.top))).size;
    });
    assert.equal(await lines(), 1, 'Auto keeps a word whole');
    await text.fill('https://example.com/' + 'music'.repeat(20));
    await fits();
    assert(await lines() > 1, 'A long web address may break');
    await box.evaluate((n, original) => n.setAttribute('style', original), style);
    await text.fill('Get out your music\nPage 42 please');
    await shows('<div><b>Get out your music</b></div><div><b>Page 42 please</b></div>', 'A new message is bold');
    // Only the selection changes, from a button, the keyboard or a button reached by keyboard.
    await key('Control+End');
    await key('Shift+Home');
    await click('Bold', box);
    await shows('<div><b>Get out your music</b></div><div>Page 42 please</div>', 'Bold came off the second line');
    assert(await text.evaluate((n) => n === document.activeElement), 'The caret stays in the message');
    await key('End');
    await key('Control+i');
    await p.keyboard.type(' now');
    await key('Control+i');
    await p.keyboard.type(', horns');
    await shows('<div><b>Get out your music</b></div><div>Page 42 please<i> now</i>, horns</div>', 'The next words');
    await key('Enter');
    await button('Bulleted list', box).focus();
    await key('Enter');
    await text.focus();
    await p.keyboard.type('Tune');
    await key('Enter');
    await p.keyboard.type('Play');
    await key('Enter');
    await key('Enter');
    await key('Control+Home');
    await click('Heading', box);
    const done =
      '<h3><b>Get out your music</b></h3><div>Page 42 please<i> now</i>, horns</div><ul><li>Tune</li><li>Play</li></ul><div><br></div>';
    await shows(done, 'A heading and a list');
    await fits();
    // Undo covers the formatting and the typing.
    for (let i = 0; i < 3; i++) await key('Control+z');
    await shows(done.replace(/h3/g, 'div').replace('<div><br></div>', '').replace('<li>Play</li>', '<li>Play</li><li><br></li>').replace('<li><br></li></ul>', '</ul>'), 'Undo');
    for (let i = 0; i < 3; i++) await key('Control+y');
    await shows(done, 'Redo');
    await key('Control+End');
    await key('Backspace');
    // Still sized to fit.
    assert(await text.evaluate((n) => n.scrollHeight <= n.clientHeight + 1 && parseFloat(n.style.fontSize) > 20));
    await verifySurface(p, 'formatted message');
    await shot('message');
    // An older version can still read the words in the file, and this one opens it the same.
    const saved = await download(true);
    const data = JSON.parse(saved.buffer).items[0].data;
    assert.equal(data.text, 'Get out your music\nPage 42 please now, horns\nTune\nPlay');
    assert.deepEqual(data.format.lines, ['heading', 'text', 'bullet', 'bullet']);
    await p.reload();
    await ready();
    await shows(done.replace('<div><br></div>', ''), 'Saved');
    await fits();
    // Paste through the clipboard, as another page or app would fill it.
    const paste = async (html, words) => {
      await text.fill('x');
      await key('Control+a');
      await p.evaluate(
        ([html, words]) =>
          document.addEventListener(
            'copy',
            (e) => {
              e.preventDefault();
              e.stopImmediatePropagation();
              if (html) e.clipboardData.setData('text/html', html);
              e.clipboardData.setData('text/plain', words);
            },
            { capture: true, once: true },
          ),
        [html, words],
      );
      await key('Control+c');
      await key('Control+v');
    };
    const docs = `<b style="font-weight:normal" id="docs-internal-guid-1"><h1 style="margin-top:20pt"><span style="font-size:20pt;color:#f00;font-weight:400">Concert day</span></h1><p><span style="font-weight:700">Bring</span><span style="font-weight:400"> your </span><span style="font-style:italic">music</span></p><ul><li><p role="presentation"><span>Black shoes</span></p></li></ul></b><br class="Apple-interchange-newline">`;
    await paste(docs, 'words');
    await shows('<h3>Concert day</h3><div><b>Bring</b> your <i>music</i></div><ul><li>Black shoes</li></ul>', 'Google Docs');
    const word = `<html><head><style>p.MsoNormal {margin:0in}</style></head><body><!--StartFragment--><p class=MsoNormal><b>Low brass</b> in the\nhall<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p><p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><![if !supportLists]><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp;</span></span><![endif]>March<o:p></o:p></p><!--EndFragment--></body></html>`;
    await paste(word, 'words');
    await shows('<div><b>Low brass</b> in the hall</div><div><br></div><ol><li>March</li></ol>', 'Word');
    await paste('<span style="font-size:60px;color:red">Plain</span>', 'Plain');
    await shows('<div><b>Plain</b></div>', 'Words with no style join the message');
    await paste('<img src="https://example.org/a.png">', 'The words');
    await shows('<div><b>The words</b></div>', 'The words always come through');
    // Nothing pasted can run or load. The scenario also fails on any request to another place.
    await p.evaluate(() => (window.ran = []));
    await paste(
      '<b>Hi</b><script>ran.push(1)</script><img src=x onerror="ran.push(2)"><svg onload="ran.push(3)"></svg><a href="javascript:ran.push(4)" onclick="ran.push(5)"> link</a><iframe srcdoc="<script>parent.ran.push(6)</script>"></iframe><style>*{display:none}</style><p style="background:url(https://example.org/b.png)" onmouseover="ran.push(7)">&lt;img src=x onerror=ran.push(8)&gt;</p>',
      'words',
    );
    await shows('<div><b>Hi</b> link</div><div>&lt;img src=x onerror=ran.push(8)&gt;</div>', 'Unsafe');
    await text.hover();
    await p.waitForTimeout(300);
    assert.deepEqual(await p.evaluate(() => window.ran), []);
    // A narrow panel keeps the rest behind one button, on a line of its own.
    await box.evaluate((n) => (n.style.cssText += 'left:0;top:0;width:240px;height:200px'));
    assert(await button('Heading', box).isHidden());
    await click('More text options', box);
    await click('Numbered list', box);
    assert.equal(await box.locator('ol li').count(), 1, 'The line with the caret');
    await verifySurface(p, 'narrow message');
    await shot('message-narrow');
    // A file changed by hand is refused unless its formatting fits.
    data.format.lines[0] = 'script';
    const file = JSON.parse(saved.buffer);
    file.items[0].data = data;
    await menu();
    await p.locator('input[type=file]').setInputFiles({ name: 'edited.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
    await p.locator('dialog[open]').filter({ hasText: 'Cannot open this file' }).first().waitFor();
  });
  await scenario('metronome', async () => {
    await click('Metronome');
    const met = widget('metronome'),
      bpm = label('Beats per minute');
    const reads = async (value) => assert.equal(await bpm.inputValue(), String(value));
    const pressed = (beat) => button('Accent beat ' + beat).getAttribute('aria-pressed');
    // A new widget has its first accent. The steps are the ones UnoMet has.
    assert.deepEqual([await pressed(1), await pressed(2)], ['true', 'false']);
    for (const [name, value] of [['5 BPM faster', 101], ['1 BPM faster', 102], ['5 BPM slower', 97], ['1 BPM slower', 96]]) {
      await click(name);
      await reads(value);
    }
    // Dragging the number or the strip beside it changes the tempo and never the layout, locked or not.
    const drag = async (node, dy) => {
      const b = await node.boundingBox();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await p.mouse.down();
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + dy, { steps: 5 });
      await p.mouse.up();
    };
    for (const lock of [false, true]) {
      if (lock) await click('Lock layout');
      const at = await met.boundingBox();
      await drag(bpm, -60);
      await reads(106);
      await drag(met.locator('.tempo-grip'), 60);
      await reads(96);
      assert.deepEqual(await met.boundingBox(), at, 'The widget stays put');
    }
    await click('Unlock layout');
    // The keyboard reaches everything.
    await bpm.focus();
    await p.keyboard.press('ArrowUp');
    await reads(97);
    await bpm.fill('999');
    await p.keyboard.press('Enter');
    await reads(240);
    assert.equal(await button('5 BPM faster').getAttribute('aria-disabled'), 'true');
    await met.hover();
    await click('Enlarge');
    await p.mouse.move(3, 3);
    await bpm.focus();
    await p.keyboard.press('Escape');
    await button('Restore size').waitFor();
    await p.keyboard.press('Escape');
    await button('Enlarge').waitFor({ state: 'attached' });
    // Changes land while it plays, and every beat still follows the last.
    await bpm.fill('180');
    await p.keyboard.press('Enter');
    await click('Start', met);
    await p.evaluate(() => {
      const node = document.querySelector('.beats');
      window.seen = [];
      new MutationObserver(() => window.seen.push(Number(node.dataset.current))).observe(node, {
        attributeFilter: ['data-current'],
      });
    });
    for (const beat of [2, 4, 1]) {
      await button('Accent beat ' + beat).press('Space');
      await click(beat === 4 ? '5 BPM slower' : '1 BPM faster');
      await p.waitForTimeout(400);
    }
    const seen = await p.evaluate(() => window.seen);
    assert(seen.length > 2, 'Beats pass while it plays');
    seen.slice(1).forEach((beat, i) => assert.equal(beat, (seen[i] + 1) % 4, 'In order: ' + seen));
    await click('Stop', met);
    // Every size: the steps of 1 and the drag strip always, the steps of 5 wherever they fit. A fingertip fits them all.
    await label('Meter').selectOption('7/4');
    // The dock and its footer need their own room below the tallest of these.
    await p.setViewportSize({ width: 1366, height: 900 });
    // The board lays its tools out again for the new window, which would undo the first size below.
    await met.evaluate(
      (n) =>
        new Promise((done) => {
          let last = '',
            still = 0;
          (function look() {
            const now = innerHeight === 900 ? n.style.cssText : '';
            still = now && now === last ? still + 1 : 0;
            last = now;
            if (still < 12) requestAnimationFrame(look);
            else done();
          })();
        }),
    );
    for (const [w, h, fives] of [[278, 216, false], [278, 250, true], [382, 218, true], [340, 450, true], [537, 410, true], [1000, 600, true]]) {
      await met.evaluate((n, [w, h]) => (n.style.cssText += `left:0;top:0;width:${w}px;height:${h}px`), [w, h]);
      await p.waitForTimeout(60);
      const at = w + ' by ' + h;
      await verifySurface(p, at);
      assert.equal(await button('5 BPM faster').isVisible(), fives, at);
      assert(await met.locator('.tempo-grip').isVisible(), at);
      for (const node of await met.locator('.tempo button:visible, .beat').all()) {
        const b = await node.boundingBox();
        assert(b.width > 31.9 && b.height > 31.9, at + ' ' + (await node.getAttribute('aria-label')) + ' ' + b.width + ' by ' + b.height);
      }
      await shot('metronome-' + w + 'x' + h);
    }
    // Whatever shape Arrange gives the panel, from its minimum up, nothing in it is cut off or scrolls.
    const cut = await met.evaluate((panel) => {
      const kept = panel.style.cssText;
      const at = (selector) => panel.querySelector(selector);
      const box = (node) => node.getBoundingClientRect();
      const type = (selector) => parseFloat(getComputedStyle(at(selector)).fontSize);
      const faults = [];
      const sizes = [278, 370, 440, 480, 600, 651, 879, 1200, 1500, 1880, 2600].flatMap((w) =>
        [216, 230, 244, 245, 260, 300, 350, 380, 381, 386, 410, 450, 520, 521, 560, 625, 700, 900].map((h) => [w, h, 1]),
      );
      // Arrange shrinks a panel that has less than its minimum, and its header grows to stay usable (windows.ts).
      for (const zoom of [0.9, 0.75, 0.65, 0.6, 0.45, 0.3])
        sizes.push(...[278, 480, 940, 1500].map((w) => [w, 230, zoom]), ...[245, 260, 300, 400, 530].map((h) => [278, h, zoom]));
      for (const [w, h, zoom] of sizes) {
        panel.style.width = w + 'px';
        panel.style.height = h + 'px';
        panel.style.zoom = zoom;
        panel.style.setProperty('--board-handle', 44 / zoom + 'px');
        panel.classList.toggle('tiny-tool', zoom < 0.65);
        const body = at('.widget-body');
        const face = box(at('.met-face'));
        const size = w + ' by ' + h + ' at ' + zoom + ': ';
        if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1) faults.push(size + 'scrolls');
        for (const node of body.querySelectorAll('button, .beat, .tempo-grip')) {
          if (!node.checkVisibility()) continue;
          const r = box(node);
          const room = node.closest('.met-face') ? face : box(body);
          if (r.top < room.top - 1 || r.bottom > room.bottom + 1 || r.left < room.left - 1 || r.right > room.right + 1)
            faults.push(size + (node.ariaLabel || node.textContent || node.className) + ' is cut off');
        }
        if (type('.bpm input') <= type('[data-by="1"]')) faults.push(size + 'the number is not the largest');
      }
      panel.style.cssText = kept;
      panel.classList.remove('tiny-tool');
      return faults;
    });
    assert.deepEqual(cut, []);
    await p.setViewportSize(size);
    // Accents are saved with the board.
    await p.waitForTimeout(400);
    await p.reload();
    await ready();
    assert.equal((await met.locator('.beat').evaluateAll((n) => n.map((b) => (b.ariaPressed === 'true' ? 1 : 0)))).join(''), '0101000');
  });
  await scenario('dock-toggle', async () => {
    const white = widget('whiteboard');
    const toggle = button('Whiteboard');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    await toggle.tap();
    await white.hover();
    await click('Staff');
    const size = label('Staff size');
    await size.selectOption('0.7');
    const staffHeight = () => white.locator('.paper').evaluate((n) => parseFloat(getComputedStyle(n, '::before').height));
    const tall = await staffHeight();
    await size.selectOption('0.3');
    assert(tall > 2 * (await staffHeight()));
    await draw('stroke');
    assert(await size.isDisabled());
    await click('Clock & timer');
    await click('Start', widget('timer'));
    await click('All tools');
    await click('Add another Clock & timer');
    await white.hover();
    await shot('dock-on');
    await click('Lock layout');
    await button('Clock & timer').tap();
    assert.equal(await p.locator('[data-kind=timer]:visible').count(), 0);
    await button('Clock & timer').tap();
    assert.equal(await p.locator('[data-kind=timer]:visible').count(), 2);
    await button('Resume').waitFor();
    const original = await white.boundingBox();
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
    assert(await white.isHidden());
    await shot('dock-off');
    await toggle.tap();
    assert.deepEqual(await white.boundingBox(), original);
    await white.hover();
    assert(await button('Undo', white).isEnabled());
    await toggle.tap();
    await p.waitForTimeout(450);
    await p.reload();
    await ready();
    assert(await white.isHidden());
    await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
    await white.hover();
    assert.equal(await size.inputValue(), '0.3');
    assert(await size.isDisabled());
    await click('Unlock layout');
    await p.setViewportSize({ width: 360, height: 760 });
    await white.hover();
    await shot('staff-phone');
    await verifySurface(p, 'staff palette');
    await p.setViewportSize({ width: 1366, height: 768 });
    await click('Metronome');
    await click('Start', widget('metronome'));
    await button('Stop').waitFor();
    await button('Metronome').tap();
    assert(await widget('metronome').isHidden());
    await button('Metronome').tap();
    await button('Start', widget('metronome')).waitFor();
    await widget('metronome').hover();
    await click('Remove Metronome');
    assert.equal(await button('Metronome').getAttribute('aria-pressed'), 'false');
  });
  await scenario('day', async () => {
    await prepare();
    const a = await download(true);
    await copy(horn);
    assert(await button('Add names').isVisible());
    await label('Announcement').fill('Horns • page 18\nMatch the concert F.');
    await tempo(116, '6/8');
    await names('High horns, Low horns');
    await widget('tuner').hover();
    await label('Transposition').selectOption('7');
    const b = await download(true);
    assert(
      a.buffer.includes('Gold stands') && !b.buffer.includes('Gold stands') && b.buffer.includes('High horns'),
    );
    await switchBoard(clarinet);
    await click('Start', widget('timer'));
    await click('Start', widget('metronome'));
    await button('Stop').waitFor();
    await draw();
    await click('Pick a name');
    await click('Pick a name');
    const picked = await p.locator('.picked').innerText();
    await p.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const ac = new AudioContext(),
          osc = ac.createOscillator(),
          dest = ac.createMediaStreamDestination();
        osc.frequency.value = 440;
        osc.connect(dest);
        osc.start();
        await ac.resume();
        window.track = dest.stream.getAudioTracks()[0];
        return dest.stream;
      };
    });
    await click('Start mic');
    await p.locator('.pitch-note').filter({ hasText: 'B4' }).waitFor();
    await p.mouse.move(1, 1);
    await shot('first-period');
    await verifySurface(p, 'first period');
    await click('Lock layout');
    await click('Full screen');
    await holdCelebrations(p);
    await button('Celebrate').tap();
    await button('Celebrate').evaluate((b) => b.click());
    assert.equal(await p.locator('.celebration').count(), 1);
    await shot('celebration');
    await pause(1200);
    await click('Dismiss celebration');
    await p.locator('.celebration').waitFor({ state: 'detached' });
    await button('Pause').waitFor();
    await button('Stop').waitFor();
    assert.equal(await p.evaluate(() => window.track.readyState), 'live');
    await click('Exit full screen');
    await click('Unlock layout');
    await menu();
    await shot('switch');
    await pause(900);
    await click('Switch to ' + horn);
    await ready();
    assert.equal(await p.evaluate(() => window.track.readyState), 'ended');
    assert.equal(await button('Stop').count(), 0);
    assert(await button('Start mic').isVisible());
    assert.equal(await label('Beats per minute').inputValue(), '116');
    assert.equal(await label('Meter').inputValue(), '6/8');
    assert.equal(await label('Transposition').inputValue(), '7');
    assert((await label('Announcement').innerText()).startsWith('Horns'));
    assert.equal(await p.locator('.pick-status').innerText(), '2 left');
    await shot('horn');
    await pause(900);
    await switchBoard(clarinet);
    assert.equal(await p.locator('.picked').innerText(), picked);
    assert.equal(await label('Announcement').innerText(), text);
    assert.equal(await label('Beats per minute').inputValue(), '88');
    assert.equal(await label('Transposition').inputValue(), '2');
    await button('Resume').waitFor();
    await proportions();
    await shot('return');
    await pause(1050);
    await p.reload();
    await ready();
    assert.equal(await button('Board menu').textContent(), clarinet);
    await button('Resume').waitFor();
    await proportions();
  });
  await scenario(
    'templates',
    async () => {
      for (const [i, name] of [
        'Beginning Band',
        'Full Rehearsal',
        'Independent Practice',
        'Sectionals',
        'Advisory',
        'Blank board',
        brand.timeStarter,
      ].entries()) {
        await create(name, name, i === 0);
        if (name === brand.timeStarter) {
          await widget('timer').locator('.clock-now').waitFor();
          assert.equal(await p.locator('.pet:visible').count(), community ? 1 : 6);
        }
        await shot('template-' + i);
        await pause(880);
      }
      await menu();
      await label('Find a board').fill('full');
      assert.equal(await p.locator('.recent .card-open').count(), 1);
      await click('Switch to Full Rehearsal');
      await ready();
      await click('All tools');
      await click('Choose dock tools');
      await label('Show Name picker in dock').uncheck();
      await label('Show Resources in dock').uncheck();
      await shot('library');
      await pause(800);
      await click('Done');
      await button('Name picker').waitFor({ state: 'hidden' });
      await shot('custom');
      await pause(1100);
      // Choosing is done, and the tray is back to every tool.
      await click('Add Name picker');
      await button('Add names').waitFor();
      await p.reload();
      await ready();
      assert.equal(await button('Name picker').count(), 0);
    },
    'under',
  );
  await scenario(
    'paper',
    async () => {
      await click('Whiteboard');
      const white = widget('whiteboard');
      await white.hover();
      await click('Staff');
      await draw();
      const ratio = await proportions();
      const check = async (id) => {
        await sameStaff(ratio, id);
        await shot(id);
        await pause(980);
      };
      await check('original');
      const resize = async (w, h) => {
        await white.hover();
        const handle = await white.locator('.resize').boundingBox(),
          box = await white.boundingBox();
        const x = handle.x + 12,
          y = handle.y + 12;
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x + w - box.width, y + h - box.height, { steps: video ? 36 : 6 });
        await p.mouse.up();
        await p.mouse.move(1, 1);
      };
      await resize(1230, 244);
      await check('wide');
      const canvas = p.locator('.paper canvas');
      const r = await canvas.boundingBox();
      await white.hover();
      await click('Blue pen');
      await p.mouse.move(r.x + 42, r.y + 50);
      await p.mouse.down();
      await p.mouse.move(r.x + 86, r.y + 87, { steps: 8 });
      await p.mouse.up();
      await check('margin');
      await resize(364, 510);
      await check('tall');
      await white.hover();
      await click('Enlarge');
      await p.mouse.move(2, 2);
      await check('enlarged');
      await click('Full screen');
      await check('full');
      await click('Exit full screen');
      await white.hover();
      await click('Restore size');
      await click('Announcement');
      await label('Announcement').fill('Count and clap');
      await click('Arrange');
      await ready();
      await check('arranged');
      await click('Undo Arrange');
      await ready();
      await check('undo');
      const file = await download();
      await p.reload();
      await ready();
      await check('reloaded');
      await load(file);
      await check('imported');
      await p.evaluate(() => (document.documentElement.style.zoom = '1.5'));
      await check('zoomed');
    },
    'sunny',
    1.5,
  );
  await scenario('fold', async () => {
    await create('Beginning Band', 'Concert band');
    await draw();
    const before = await geometry(),
      ratio = await proportions();
    const file = await download();
    await p.setViewportSize({ width: 400, height: 650 });
    await load(file);
    await label('Announcement').fill('From home • concert B♭\nListen for a steady pulse.');
    for (const [width, height, id] of [
      [400, 650, 'cover'],
      [768, 800, 'unfolded'],
      [390, 844, 'home-phone'],
      [1366, 768, 'back'],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(200);
      await verifySurface(p, id);
      await shot(id);
      await pause(1200);
      if (width === 400 || width === 390) {
        await widget('whiteboard').scrollIntoViewIfNeeded();
        await pause(1250);
        assert(Math.abs((await proportions()) - ratio) < 0.065);
        await p.reload();
        await ready();
      }
    }
    assert.deepEqual(await geometry(), before);
    assert((await label('Announcement').innerText()).startsWith('From home'));
    assert(Math.abs((await proportions()) - ratio) < 0.055);
    await switchBoard('Concert band');
    assert(!(await label('Announcement').innerText()).startsWith('From home'));
  });
  const pickBuddy = async (id) => {
    await widget('tuner').hover();
    await widget('tuner').locator('.choose-buddy').click();
    await widget('tuner').locator('.pick[data-id=' + id + ']').click();
  };
  for (const standalone of [false, true])
    await scenario(standalone ? 'practice-buddy' : 'display-buddy', async () => {
      if (!standalone) await click('Tuner');
      await p.evaluate(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          const ac = new AudioContext(),
            osc = ac.createOscillator(),
            gain = ac.createGain(),
            dest = ac.createMediaStreamDestination();
          osc.connect(gain).connect(dest);
          osc.start();
          gain.gain.value = 0;
          await ac.resume();
          window.tone = (hz) => {
            gain.gain.value = hz ? 0.6 : 0;
            if (hz) osc.frequency.value = hz;
          };
          window.track = dest.stream.getAudioTracks()[0];
          return dest.stream;
        };
      });
      const face = p.locator('.tuner-friend .pitch-dog');
      const snap = async (name) => shot((standalone ? 'practice-' : 'display-') + name);
      if (standalone) await p.locator('.tuner-mic').click();
      else await click('Start mic');
      await p.waitForFunction(() => typeof window.tone === 'function');
      const set = async (hz, delay = 850) => {
        await p.evaluate((v) => window.tone(v), hz);
        await p.waitForTimeout(delay);
      };
      await set(0);
      await snap('waiting');
      await set(432);
      await snap('flat');
      if (!standalone) {
        await p.getByText(/cents flat/).waitFor();
        const resize = widget('tuner').locator('.resize');
        await widget('tuner').hover();
        for (let i = 0; i < 9; i++) await resize.press('ArrowLeft');
        for (let i = 0; i < 4; i++) await resize.press('ArrowUp');
        await snap('compact');
        await verifySurface(p, 'compact tuner');
        await click('Enlarge');
      }
      await set(448);
      await snap('sharp');
      for (const hz of [446, 444, 442, 441, 440]) await set(hz, 180);
      await p.locator('.tuner-friend [data-pose=beg]').waitFor();
      await snap('beg');
      await p.locator('.tuner-friend [data-pose=happy]').waitFor();
      await snap('happy');
      await set(0, 1400);
      await snap('lost');
      await set(440, 900);
      await snap('again');
      if (!standalone) {
        // How the panel fits each screen is checked in board-tuner-browser-check.mjs. This ends at the size it began.
        for (const [width, height] of pictures ? [
          [1920, 1080],
          [768, 1024],
          [768, 800],
          [400, 650],
          [360, 780],
          [3840, 2160],
          [1366, 768],
        ] : []) {
          await p.setViewportSize({ width, height });
          await snap(width === 768 ? '768-' + height : String(width));
        }
        const buddy = widget('tuner').locator('.choose-buddy');
        if (await widget('tuner').locator('.pick[data-id=Percy]').count()) {
          await pickBuddy('Percy');
          await snap('percy');
        }
        await pickBuddy('off');
        assert(await face.isHidden());
        assert.equal(await p.evaluate(() => window.track.readyState), 'live');
        await button('Tuner').tap();
        assert(await widget('tuner').isHidden());
        assert.equal(await p.evaluate(() => window.track.readyState), 'ended');
        await button('Tuner').tap();
        await button('Start mic').waitFor();
        await p.reload();
        await ready();
        assert.equal(await buddy.getAttribute('data-id'), 'off');
      }
    }, 'sunny', 1, standalone ? { path: '/tune/' } : {});
  // The words, highlight, band and treat follow one in-tune state, buddy or not.
  await scenario('tuner-limits', async () => {
    await click('Tuner');
    await p.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const ac = new AudioContext(),
          osc = ac.createOscillator(),
          gain = ac.createGain(),
          dest = ac.createMediaStreamDestination();
        osc.connect(gain).connect(dest);
        osc.start();
        gain.gain.value = 0;
        await ac.resume();
        window.cents = (value) => {
          gain.gain.value = value === null ? 0 : 0.6;
          if (value !== null) osc.frequency.value = 440 * 2 ** (value / 1200);
        };
        return dest.stream;
      };
    });
    await click('Start mic');
    await p.waitForFunction(() => typeof window.cents === 'function');
    const hear = async (value, delay = 700) => {
      await p.evaluate((v) => window.cents(v), value);
      await p.waitForTimeout(delay);
    };
    const reading = () => widget('tuner').locator('.pitch-unit').textContent();
    const tuned = () => widget('tuner').locator('.tuner-stage[data-tuned=true]').count();
    const progress = () => widget('tuner').locator('progress').evaluate((bar) => bar.value);
    const limits = { beginner: [18, 25], intermediate: [12, 18], advanced: [8, 12] };
    // Every accuracy with a buddy, and one without.
    for (const [buddy, names] of [['Uno', Object.keys(limits)], ['off', ['beginner']]]) {
      await widget('tuner').hover();
      await pickBuddy(buddy);
      for (const name of names) {
        const [enter, leave] = limits[name];
        await hear(null, 400);
        await widget('tuner').hover();
        await label('Accuracy').selectOption(name);
        // The lit part of the scale is redrawn on the next frame.
        await p.waitForFunction(
          (edge) =>
            Math.max(
              ...[...document.querySelectorAll('.tuner-tick[data-inside]')].map((t) => Math.abs(+t.dataset.cents)),
            ) === edge,
          Math.floor((enter - 1) / 5) * 5,
        );
        const between = (enter + leave) / 2;
        // Arrive from outside: a tone switched on here could pass through the first limit.
        await hear(-leave - 6, 400);
        await hear(-between);
        assert.match(await reading(), /flat/, name + ' has not entered');
        assert.equal(await tuned(), 0);
        if (buddy !== 'off') assert.equal(await progress(), 0);
        if (buddy !== 'off') await shot('limits-' + name + '-outside');
        await hear(0, 500);
        await hear(-between);
        assert.match(await reading(), /in tune/, name + ' stays in');
        assert.equal(await tuned(), 1);
        if (buddy !== 'off') assert((await progress()) > 0);
        if (buddy !== 'off') await shot('limits-' + name + '-inside');
        await hear(leave + 4);
        assert.match(await reading(), /sharp/, name + ' has left');
        assert.equal(await tuned(), 0);
      }
    }
  });
  await scenario('accidentals', async () => {
    await click('Whiteboard');
    await widget('whiteboard').hover();
    await click('Enlarge');
    await click('Staff');
    await click('Musical stamps');
    const r = await p.locator('.paper').boundingBox();
    const space = r.height * 0.12;
    const at = (x, step) => [r.x + r.width * x, r.y + r.height / 2 + step * space / 2];
    await click('Treble clef');
    await p.mouse.click(...at(0.11, 0));
    for (const [i, name] of ['Sharp', 'Flat', 'Natural'].entries()) {
      const x = 0.29 + i * 0.26;
      await click(name);
      assert(await label('Stem direction').isDisabled());
      await p.touchscreen.tap(...at(x, 2 - i));
      await click('Quarter note');
      await p.mouse.click(...at(x + 1.55 * space / r.width, 2 - i));
    }
    await click('Natural');
    await shot('accidentals');
    await click('Eraser');
    await p.mouse.click(...at(0.55, 1));
    const strokes = async () => JSON.parse((await download()).buffer).items[0].data.strokes.map((s) => s.stamp);
    assert.deepEqual(await strokes(), ['treble', 'sharp', 'quarter', 'quarter', 'natural', 'quarter']);
    await click('Undo');
    await p.waitForTimeout(400);
    await p.reload();
    await ready();
    assert.deepEqual(await strokes(), ['treble', 'sharp', 'quarter', 'flat', 'quarter', 'natural', 'quarter']);
    await p.setViewportSize({ width: 360, height: 760 });
    await widget('whiteboard').hover();
    await click('Musical stamps');
    await button('Natural').tap();
    assert.equal(await button('Natural').getAttribute('aria-pressed'), 'true');
    await shot('accidentals-phone');
  });
  await scenario(
    'stamps',
    async () => {
      await click('Whiteboard');
      await widget('whiteboard').hover();
      await click('Enlarge');
      await click('Staff');
      await label('Staff size').selectOption('0.7');
      await label('Staff size').selectOption('0.3');
      const paper = p.locator('.paper');
      const box = await paper.boundingBox(),
        space = box.height * 0.075;
      const at = (x, n) => [box.x + box.width * x, box.y + box.height / 2 + (n * space) / 2];
      const tap = async (x, n) => {
        await p.mouse.click(...at(x, n));
        await pause(300);
      };
      const wipe = async () => {
        await click('Clear drawing');
        await click('Clear');
      };
      await click('Musical stamps');
      await click('Treble clef');
      await p.mouse.move(...at(0.09, 0));
      await shot('preview');
      await p.touchscreen.tap(...at(0.09, 0));
      await click('Quarter note');
      for (const [i, n] of [4, 3, 2, 1, 0, -1, -2, -3, -4].entries()) await tap(0.22 + i * 0.087, n);
      await shot('scale');
      await p.mouse.move(...at(0.8, 3));
      await p.mouse.down();
      await p.keyboard.press('Escape');
      await p.mouse.up();
      await click('Musical stamps');
      await click('Return to pen');
      await click('Shapes and highlighter');
      await click('Highlighter');
      await click('Yellow highlighter');
      const [x, y] = at(0.394, 2);
      await p.mouse.move(x + space, y);
      await p.mouse.down();
      for (let i = 1; i <= 32; i++)
        await p.mouse.move(
          x + space * Math.cos((i * Math.PI) / 16),
          y + space * Math.sin((i * Math.PI) / 16),
        );
      await p.mouse.up();
      await click('Pen');
      await click('Red pen');
      await p.mouse.move(...at(0.37, 6));
      await p.mouse.down();
      await p.mouse.move(...at(0.393, 5));
      await p.mouse.move(...at(0.415, 6));
      await p.mouse.up();
      await click('Close drawing tools');
      await click('Eraser');
      await tap(0.394, 2);
      await click('Undo');
      await click('Redo');
      await click('Musical stamps');
      await click('Half note');
      await tap(0.394, 2);
      await shot('clarinet');
      const annotated = await download();
      const before = JSON.parse(annotated.buffer).items[0].data.strokes;
      assert.equal(before.filter((s) => s.stamp).length, 10);
      assert.equal(before.filter((s) => s.mark === 'highlight').length, 1);
      // The stamps used nowhere else, and a note on ledger lines. End on a note: a clef turns Stem direction off.
      for (const [name, x, n] of [['Bass clef', 0.1, 0], ['C clef', 0.9, 0], ['Quarter note', 0.23, -10]]) {
        await click(name);
        assert.equal(await button(name).getAttribute('aria-pressed'), 'true');
        await tap(x, n);
      }
      await wipe();
      // Either way the stem test starts with a clean sheet and the stamps open. While they are open,
      // the Musical stamps button is hidden, so only the pictures, which put them away, press it again.
      if (pictures) {
        await click('Bass clef');
        await tap(0.1, 0);
        await click('Quarter note');
        for (const [i, n] of [-10, -8, -6, -5, 5, 6, 8, 10].entries()) await tap(0.23 + i * 0.093, n);
        await shot('ledger');
        await wipe();
        await click('Treble clef');
        await tap(0.1, 0);
        await click('C clef');
        for (let i = 0; i < 5; i++) await tap(0.23 + i * 0.13, 4 - 2 * i);
        await click('Bass clef');
        await tap(0.9, 0);
        await shot('clefs');
        await wipe();
        for (const [i, name] of [
          'Treble clef',
          'Bass clef',
          'C clef',
          'Whole note',
          'Half note',
          'Quarter note',
          'Eighth note',
        ].entries()) {
          await click(name);
          await tap(0.09 + i * 0.125, i > 2 ? 2 : 0);
        }
        await shot('reference');
        await wipe();
        await click('Quarter note');
        await tap(0.25, 2);
        await tap(0.5, 2);
        await click('Eighth note');
        await tap(0.75, 2);
        await tap(0.875, 2);
        await click('Return to pen');
        await click('Blue pen');
        // Handwritten count for two quarter notes and a pair of eighths.
        const write = async (x, strokes) => {
          const [left, top] = at(x, 6);
          for (const points of strokes) {
            for (const [i, [dx, dy]] of points.entries()) {
              await p.mouse.move(left + dx * space / 10, top + dy * space / 10);
              if (!i) await p.mouse.down();
            }
            await p.mouse.up();
          }
        };
        await write(0.25, [[[-3, 3], [0, 0], [0, 10]]]);
        await write(0.5, [[[-3, 2], [-1, 0], [2, 0], [3, 2], [3, 4], [-3, 10], [4, 10]]]);
        await write(0.75, [[[-3, 0], [3, 0], [-1, 5], [2, 5], [4, 7], [3, 9], [1, 10], [-3, 9]]]);
        await write(0.875, [[[0, 2], [0, 8]], [[-3, 5], [3, 5]]]);
        await click('Shapes and highlighter');
        await click('Highlighter');
        await click('Yellow highlighter');
        await p.mouse.move(...at(0.715, 2));
        await p.mouse.down();
        await p.mouse.move(...at(0.91, 2));
        await p.mouse.up();
        await click('Close drawing tools');
        await shot('counts');
        await wipe();
        await click('Musical stamps');
      }
      for (const direction of ['up', 'down']) {
        await label('Stem direction').selectOption(direction);
        for (const [i, name] of ['Whole note', 'Half note', 'Quarter note', 'Eighth note'].entries()) {
          await click(name);
          await tap(0.09 + i * 0.11 + (direction === 'down' ? 0.45 : 0), 0);
        }
      }
      await shot('stems');
      await click('Return to pen');
      const file = await download(),
        read = (f) => JSON.parse(f.buffer).items.find((i) => i.data.kind === 'whiteboard').data.strokes;
      assert.equal(read(file).length, 8);
      await load(file);
      await p.reload();
      await ready();
      // A phone and back to a large screen. The strokes are compared with the file below, so resizing may not change them.
      for (const [width, height] of pictures ? [
        [390, 844],
        [400, 650],
        [768, 800],
        [1366, 650],
        [3840, 2160],
        [1920, 1080],
      ] : [[390, 844], [1920, 1080]]) {
        await p.setViewportSize({ width, height });
        await widget('whiteboard').hover();
        await shot('paper-' + width);
      }
      await click('Drawing view');
      await click('Zoom in');
      await click('Pan');
      await button('Pan').press('ArrowRight');
      await shot('paper-pan');
      await click('Fit drawing');
      await click('Close drawing view');
      assert.deepEqual(read(await download()), read(file));
      await click('Clock & timer');
      for (const action of ['Arrange', 'Undo Arrange']) {
        await click(action);
        await ready();
        assert.deepEqual(read(await download()), read(file));
      }
      await load(annotated);
      await ready();
      assert.deepEqual(read(await download()), before);
      await widget('whiteboard').hover();
      await click('Enlarge');
      await shot('restored');
    },
    'under',
  );
  await scenario(
    'shapes',
    async () => {
      await click('Whiteboard');
      const white = widget('whiteboard');
      await white.hover();
      const canvas = white.locator('canvas').first();
      const box = await canvas.boundingBox();
      await click('Staff');
      await click('Shapes and highlighter');
      await click('Rectangle');
      await click('Red pen');
      const stroke = async (x, y, endX, endY) => {
        await p.mouse.move(box.x + x * box.width, box.y + y * box.height);
        await p.mouse.down();
        await p.mouse.move(box.x + endX * box.width, box.y + endY * box.height, { steps: 12 });
        await p.mouse.up();
      };
      await stroke(0.08, 0.17, 0.33, 0.6);
      await button('Ellipse').tap();
      await click('Blue pen');
      await stroke(0.65, 0.62, 0.42, 0.2);
      await click('Arrow');
      await stroke(0.91, 0.15, 0.66, 0.4);
      await click('Highlighter');
      await click('Yellow highlighter');
      await stroke(0.12, 0.45, 0.87, 0.45);
      const opacity = () =>
        canvas.evaluate((c) => c.getContext('2d').getImageData(c.width / 5, c.height * 0.45, 1, 1).data[3]);
      assert(Math.abs((await opacity()) - 107) <= 1);
      await click('Undo');
      assert.equal(await opacity(), 0);
      await click('Redo');
      assert(Math.abs((await opacity()) - 107) <= 1);
      await shot('shapes');
      await click('Pen');
      await click('Black pen');
      await label('Stroke width').selectOption('1');
      await stroke(0.7, 0.65, 0.9, 0.65);
      await click('Close drawing tools');
      await shot('fine');
      const file = await download();
      const strokes = JSON.parse(file.buffer).items[0].data.strokes;
      assert.deepEqual(
        strokes.map((s) => s.mark),
        ['rectangle', 'ellipse', 'arrow', 'highlight', undefined],
      );
      assert.equal(strokes.at(-1).width, 1);
      assert(strokes.slice(0, 3).every((s) => s.points.length === 4));
      await load(file);
      assert(Math.abs((await opacity()) - 107) <= 1);
      await p.setViewportSize({ width: 360, height: 720 });
      await white.hover();
      await click('Shapes and highlighter');
      await shot('compact-tools');
      await p.keyboard.press('Escape');
      assert.equal(await button('Shapes and highlighter').getAttribute('aria-expanded'), 'false');
    },
    'sunny',
    1.5,
  );
  await scenario(
    'drawing',
    async () => {
      await click('Choose a starter');
      await click('Beginning Band');
      await click('Create board');
      await ready();
      const white = widget('whiteboard');
      await white.hover();
      await label('Staff size').selectOption('0.7');
      await label('Staff size').selectOption('0.3');
      await draw('full');
      const original = await proportions();
      await shot('staff');
      await white.hover();
      await click('Drawing view');
      await click('Zoom in');
      await click('Zoom in');
      await click('Pan');
      await shot('zoom');
      const c = p.locator('.paper canvas'),
        r = await c.boundingBox();
      await p.mouse.move(r.x + r.width * 0.75, r.y + r.height * 0.4);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * 0.43, r.y + r.height * 0.55, { steps: 18 });
      await p.mouse.up();
      await shot('panned');
      await pause(800);
      await click('Blue pen');
      await c.tap();
      await click('Undo');
      await click('Redo');
      await click('Undo');
      await click('Pen only');
      await c.tap();
      assert(await button('Redo').isEnabled());
      await click('Fit drawing');
      await click('Close drawing view');
      assert(Math.abs((await proportions()) - original) < 0.05);
      const file = await download();
      await load(file);
      assert(Math.abs((await proportions()) - original) < 0.05);
      await shot('fitted');
    },
    'sunny',
    1.5,
  );
  await scenario(
    'collection',
    async () => {
      const titles = [
        'First period · Clarinets',
        'Second period · Brass',
        'Seventh period · Beginning Horn',
        'Concert day',
        'Jazz ensemble',
        'Symphonic Band',
        'Eighth period · Saxophones and Double Reeds',
        'After-school sectionals',
        'Warm-ups',
        'Practice room',
        'Substitute teacher',
        'Percussion',
        'Flute choir',
        'Woodwinds',
        'Honor Band',
        'Chamber group',
        'Festival rehearsal',
        'Sight reading',
        'Marching band',
        'Winter concert',
      ];
      const data = {
        format: 'tuno.boards',
        version: 1,
        boards: titles.map((name) => ({
          name,
          board: {
            version: 1,
            locked: false,
            cast: [],
            items: [
              {
                box: { x: 0, y: 0, w: 0.5, h: 0.5 },
                data: { kind: 'announcement', text: name, align: 'center', bold: true, italic: false, size: 0 },
              },
            ],
          },
        })),
      };
      await load(
        { name: 'classes.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) },
        true,
      );
      await menu();
      await shot('collection');
      await label('Find a board').fill('Horn');
      await shot('search');
      await click('Switch to ' + titles[2]);
      await ready();
      await click('Name picker');
      await names('First horns,Second horns');
      await click('Pick a name');
      await copy('Horn practice');
      assert(await button('Add names').isVisible());
      await menu();
      await click('Next class');
      await click('Reset for next class');
      await ready();
      // Three reach the board with a name picker. BOARD_CYCLES=200 looks for slow leaks.
      const count = Number(process.env.BOARD_CYCLES || 3);
      const probe = engine === 'chromium' && process.env.BOARD_CYCLES ? await p.context().newCDPSession(p) : null;
      if (probe) await probe.send('Performance.enable');
      await p.evaluate(() => {
        const start = window.setInterval,
          stop = window.clearInterval;
        const live = new Set();
        window.setInterval = (...args) => {
          const id = start(...args);
          live.add(id);
          return id;
        };
        window.clearInterval = (id) => {
          live.delete(id);
          stop(id);
        };
        window.intervalCount = () => live.size;
      });
      for (let i = 0; i < count; i++) {
        const title = titles[i % titles.length];
        await switchBoard(title);
        assert.equal(await label('Announcement').innerText(), title);
        await click('Clock & timer');
        await click('Start', widget('timer'));
        await widget('timer').hover();
        await click('Remove Clock & timer');
        assert.equal(await p.locator('.widget').count(), title === titles[2] ? 2 : 1);
        assert.equal(await p.evaluate(() => window.intervalCount()), 0);
        if (probe && (i % 20 === 19 || i === count - 1)) {
          await probe.send('HeapProfiler.collectGarbage');
          const { metrics } = await probe.send('Performance.getMetrics');
          console.log(
            'Cycle',
            i + 1,
            Object.fromEntries(
              metrics
                .filter((m) => ['JSHeapUsedSize', 'Nodes', 'JSEventListeners'].includes(m.name))
                .map((m) => [m.name, m.value]),
            ),
          );
        }
      }
      await menu();
      await click('Files & backup');
      await click('Back up all boards');
      await shot('backup');
      const file = p.waitForEvent('download');
      await click('Download');
      await file;
      await menu();
      await shot('requested');
      await p.keyboard.press('Escape');
    },
    'under',
  );
  await scenario('conflict', async () => {
    await click('Announcement');
    await label('Announcement').fill('Initial');
    await p.waitForTimeout(450);
    const second = await p.context().newPage();
    await second.goto(p.url());
    const other = second.locator('.message');
    await other.waitFor();
    await other.fill('Keep this newer edit');
    await second.waitForTimeout(500);
    await label('Announcement').fill('Separate tab copy');
    await p.locator('.storage-warning').filter({ hasText: 'Another tab' }).waitFor();
    await shot('conflict');
    await p.reload();
    await p.getByText(/edits were recovered/).waitFor();
    await p.keyboard.press('Escape');
    assert.equal(await label('Announcement').innerText(), 'Keep this newer edit');
    await switchBoard('Recovered · My board');
    assert.equal(await label('Announcement').innerText(), 'Separate tab copy');
    await second.close();
  });
  // Deleting is a promise. Edits another tab still held do not bring the board back.
  await scenario('deleted', async () => {
    await create('Independent Practice', 'Period 1');
    const second = await p.context().newPage();
    await second.goto(p.url());
    const other = second.locator('[data-kind=announcement] .message');
    await other.waitFor();
    await menu();
    await click('Delete Period 1');
    await click('Delete board');
    await ready();
    await other.fill('Late edit');
    await second.locator('.storage-warning').filter({ hasText: 'Another tab' }).waitFor();
    await second.close({ runBeforeUnload: true });
    const records = () => p.evaluate(() => new Promise((done) => {
      indexedDB.open('tuno.board').onsuccess = (e) => {
        const all = e.target.result.transaction('boards').objectStore('boards').getAllKeys();
        all.onsuccess = () => { e.target.result.close(); done(all.result.length); };
      };
    }));
    for (let i = 0; i < 20 && (await records()) < 3; i++) await p.waitForTimeout(100);
    assert.equal(await records(), 3, 'the other tab left its edits behind');
    await p.reload();
    await ready();
    assert.equal(await p.getByText(/edits were recovered/).count(), 0);
    await menu();
    assert.deepEqual(await p.locator('.board-card[data-board]').evaluateAll((n) => n.map((b) => b.ariaLabel)), ['My board']);
    assert.equal(await records(), 2, 'only the catalog and the one board');
  });
  await scenario('quota', async () => {
    await click('Clock & timer');
    await p.waitForTimeout(400);
    await p.evaluate(() => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (key === 'library') throw new DOMException('Full', 'QuotaExceededError');
        return original.call(this, value, key);
      };
    });
    await click('Start');
    await p.locator('.storage-warning').filter({ hasText: 'Storage is full' }).waitFor();
    await menu();
    await shot('quota');
    await p.keyboard.press('Escape');
    await download();
  });
  const blockStorage = async () => {
    await p.addInitScript(() =>
      Object.defineProperty(window, 'indexedDB', {
        get() {
          throw Error('blocked');
        },
      }),
    );
  };
  await scenario('unavailable', async () => {
    await click('Clock & timer');
    await menu();
    await shot('temporary');
    await p.keyboard.press('Escape');
    const file = await download();
    assert(JSON.parse(file.buffer).items.length === 1);
  }, 'sunny', 1, { before: blockStorage });
  await scenario('recovery', async () => {
    // Recreate the exact single-record database from Phase 2.
    const old = {
      version: 1,
      locked: false,
      cast: ['Percy'],
      items: [
        {
          box: { x: 0, y: 0, w: 0.48, h: 0.55 },
          data: {
            kind: 'announcement',
            text: 'Old rehearsal',
            align: 'center',
            bold: true,
            italic: false,
            size: 0,
          },
        },
        {
          box: { x: 0.5, y: 0, w: 0.5, h: 0.55 },
          data: {
            kind: 'whiteboard',
            ink: 0,
            width: 5,
            staff: true,
            strokes: [{ ink: 0, width: 5, points: [100, 600, 5400, 2200] }],
          },
        },
      ],
    };
    await p.goto(new URL('/', host.url).href);
    await p.evaluate(
      (board) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('tuno.board', 1);
          req.onsuccess = () => {
            const t = req.result.transaction('boards', 'readwrite'),
              s = t.objectStore('boards');
            s.clear();
            s.put({ board, time: Date.now() }, 'current');
            t.oncomplete = () => {
              req.result.close();
              resolve();
            };
            t.onabort = () => reject(t.error);
          };
        }),
      old,
    );
    await p.goto(new URL('/board/', host.url).href);
    await ready();
    assert.equal(await label('Announcement').innerText(), 'Old rehearsal');
    const migrated = JSON.parse((await download()).buffer);
    assert(migrated.items[1].data.aspect > 0);
    assert.deepEqual(migrated.items[1].data.strokes, old.items[1].data.strokes);
    await label('Announcement').fill('Unsaved rehearsal');
    await p.reload();
    await ready();
    assert.equal(await label('Announcement').innerText(), 'Unsaved rehearsal');
    await load({
      name: 'Legacy.board.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(old)),
    });
    await menu();
    await click('Rename ' + (await button('Board menu').textContent()));
    await label('Board name').fill('Warm-ups');
    await click('Save name');
    await button('Rename Warm-ups').waitFor();
    await click('Close');
    await ready();
    await click('Name picker');
    await names('Example section, Other section');
    await click('Pick a name');
    await copy('Warm-ups', 'all');
    assert.equal(await button('Board menu').textContent(), 'Warm-ups (2)');
    assert.equal(await p.locator('.pick-status').innerText(), '1 left');
    await copy('Scratch', 'clean');
    assert(await button('Add names').isVisible());
    assert(await button('Undo').isDisabled());
    await menu();
    await click('Delete Scratch');
    await p.getByText('Delete “Scratch”?').waitFor();
    await click('Cancel');
    await p.keyboard.press('Escape');
    assert.equal(await button('Board menu').textContent(), 'Scratch');
    await menu();
    await click('Delete Scratch');
    await click('Delete board');
    await ready();
    assert.equal(await button('Board menu').textContent(), 'Warm-ups (2)');
    const clean = await download(false, true),
      full = await download(true, true);
    assert(!clean.buffer.includes('Example section'));
    assert(full.buffer.includes('Example section'));
    const data = JSON.parse(full.buffer);
    assert.equal(data.boards.length, 3);
    data.boards[1].board.items[0].box.x = -1;
    await menu();
    await p.locator('input[type=file]').setInputFiles({ ...full, buffer: Buffer.from(JSON.stringify(data)) });
    await p.getByText(/Cannot open/).waitFor();
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.recent .card-open').count(), 2);
    await p.keyboard.press('Escape');
    await load(clean, true);
    assert.equal(await button('Board menu').textContent(), 'Warm-ups (2) (2)');
    await menu();
    assert.equal(await p.locator('.recent .card-open').count(), 5);
    await p.keyboard.press('Escape');
    // Throw during the catalog write after staging other writes. The entire
    // transaction should roll back and leave the teaching surface intact.
    await p.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (v, k) {
        if (k === 'library') throw Error('simulated quota');
        return put.call(this, v, k);
      };
    });
    await menu();
    await click('New board');
    await click('Create board');
    await p.getByText(/Could not save or open/).waitFor();
    await shot('interrupted');
    await p.reload();
    await ready();
    await menu();
    assert.equal(await p.locator('.recent .card-open').count(), 5);
    await p.keyboard.press('Escape');
  });
  await scenario('damaged', async () => {
    await create('Sectionals', 'Sectionals');
    await create('Full Rehearsal', 'Afternoon');
    await p.goto(new URL('/', host.url).href);
    await p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('tuno.board', 1);
          req.onsuccess = () => {
            const t = req.result.transaction('boards', 'readwrite'),
              s = t.objectStore('boards');
            const r = s.get('library');
            r.onsuccess = () => s.put({ board: {}, time: Date.now() }, r.result.entries[0].id);
            t.oncomplete = () => {
              req.result.close();
              resolve();
            };
            t.onabort = () => reject(t.error);
          };
        }),
    );
    await p.goto(new URL('/board/', host.url).href);
    await ready();
    assert.equal(await button('Board menu').textContent(), 'Sectionals');
    assert.match(await p.locator('.storage-warning').textContent(), /Afternoon/);
    await shot('damaged');
    await menu();
    await button('Switch to Afternoon').waitFor();
    await p.keyboard.press('Escape');
  });
  await scenario(
    'content',
    async () => {
      await create('Independent Practice', 'Independent practice');
      const fits = async (node) => {
        await ready();
        assert(await node.evaluate((e) => e.scrollHeight <= e.clientHeight && e.scrollWidth <= e.clientWidth),
          'No scrolling for ' + await node.evaluate((e) => e.className || e.placeholder));
      };
      await label('Announcement').fill('');
      await fits(label('Announcement'));
      await click('Add resource');
      await click('QR code');
      const url = 'https://example.org/practice?part=' + 'woodwind'.repeat(54);
      await label('Link').fill(url);
      await label('Title').fill('Practice • long tones');
      await click('Done');
      await fits(widget('qr').locator('.qr-label'));
      const pixels = await widget('qr')
        .locator('canvas')
        .evaluate((c) => ({
          data: [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data],
          w: c.width,
        }));
      assert.equal(jsQR(new Uint8ClampedArray(pixels.data), pixels.w, pixels.w)?.data, url);
      await widget('picker').hover();
      await click('Edit names');
      await label('Names').fill('Bo');
      await click('Save list');
      await click('Pick a name');
      await fits(widget('picker').locator('.picked'));
      await widget('picker').hover();
      await click('Edit names');
      await label('Names').fill('Bass clarinets and contrabassoons');
      await click('Save list');
      await click('Pick a name');
      await label('Announcement').fill(
        'Take a deep breath and play the first four measures with a steady pulse. Listen for matching articulation and release together.',
      );
      const reads = (time) => widget('timer').getByRole('group', { name: time, exact: true }).waitFor();
      await label('Minutes').fill('0');
      await label('Seconds').fill('7');
      await reads('00:07');
      await label('Minutes').fill('71');
      await label('Seconds').fill('3');
      await label('Hours').fill('2');
      await reads('02:11:03');
      await click('Arrange');
      await ready();
      await verifySurface(p, 'long content');
      await shot('long-content');
      const beforeMetro = await otherCards(p, 'metronome');
      await click('Metronome');
      await tempo(7, '7/4');
      assert.equal(await label('Beats per minute').inputValue(), '30');
      await tempo(224, '7/4');
      assert.deepEqual(await otherCards(p, 'metronome'), beforeMetro);
      await verifySurface(p, 'seven beats', { allowOverlap: true });
      await shot('seven');
      await p.setViewportSize({ width: 360, height: 640 });
      await p.waitForTimeout(240);
      await verifySurface(p, 'small content');
      await widget('picker').scrollIntoViewIfNeeded();
      await fits(widget('picker').locator('.picked'));
      await shot('long-name');
    },
    'under',
  );
} finally {
  await browser.close();
  await host.close();
}
