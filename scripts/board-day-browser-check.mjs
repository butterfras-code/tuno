import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { shard } from './shard.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { holdCelebrations, verifySurface } from './board-geometry.mjs';
import jsQR from 'jsqr';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';

const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium',
  browser = await { chromium, firefox }[engine].launch();
const out = process.env.BOARD_CAPTURE || 'dist/validation/day-' + engine,
  video = !!process.env.BOARD_VIDEO;
await mkdir(out, { recursive: true });
const size = { width: 1366, height: 768 };
const { mine } = shard();
let p;
const button = (name, scope = p) => scope.getByRole('button', { name, exact: true });
const label = (name) =>
  name === 'Announcement' ? widget('announcement').locator('textarea') : p.getByLabel(name, { exact: true });
const widget = (k) => p.locator('[data-kind="' + k + '"]');
const pause = (ms) => p.waitForTimeout(video ? ms : 65);
async function click(name, scope) {
  await button(name, scope).click();
  await pause(370);
}
const shot = async (id) => {
  await p.evaluate(() => document.fonts.ready);
  if (savesPictures()) await p.waitForTimeout(220);
  const options = { path: out + '/' + id + '.png' };
  await (/^fail/i.test(id) ? p.screenshot(options) : reviewScreenshot(p, options));
};
const menu = () => click('Board menu');
async function ready() {
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  await p.locator('main:not([inert]) .dock').waitFor();
  await p.waitForTimeout(115);
}
async function scenario(id, run, theme = 'sunny', dpr = 1) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) return;
  if (!mine()) return;
  const ctx = await browser.newContext({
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
    await p.goto(new URL('/board/?theme=' + theme, host.url).href);
    await ready();
    await run();
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (e) {
    await shot('failed-' + id);
    throw e;
  } finally {
    await ctx.close();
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
  await menu();
  await click('Board actions');
  await click('Duplicate');
  await label('Board name').fill(name);
  await label('Copy options').selectOption(mode);
  await shot('copy-' + mode);
  await pause(750);
  await click('Create copy');
  await ready();
}
async function download(include = false, all = false) {
  await menu();
  await click('Board actions');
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
async function draw() {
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
  await menu();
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
    await button('Exit full screen').waitFor();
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
    await click('Timer');
    const timer = widget('timer');
    await timer.hover();
    const sound = label('Alarm sound');
    assert.equal(await sound.inputValue(), 'Silent');
    await label('Timer mode').selectOption('alarm');
    await label('Alarm time').fill('09:10');
    await p.getByText('Tomorrow · Silent').waitFor();
    await label('Alarm time').fill('10:25');
    await sound.selectOption('Bells');
    await p.waitForFunction(() => window.notes === 4);
    await shot('set');
    await click('Set alarm');
    await p.getByText('02:00', { exact: true }).waitFor();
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
    await click('Timer');
    await click('Timer');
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
    assert.equal(await label('Alarm time').inputValue(), '10:25');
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
    await click('Resources');
    const link = label('HTTPS link');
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
    await click('Timer');
    const timer = widget('timer');
    await timer.hover();
    await label('Timer mode').selectOption('alarm');
    await label('Alarm time').fill('10:25');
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
    await label('Alarm time').fill('10:30');
    await click('Set alarm');
    await trip(60000);
    await p.getByText(/^Alarm at 10:30.* · Chime if on screen$/).waitFor();
    await quiet();

    // Leaving a ringing alarm acknowledges it.
    await later(300000);
    await button('Stop alarm').waitFor();
    await leave();
    await alert.waitFor({ state: 'detached' });
    await back();
    await quiet();

    // Cancelled alarms show nothing. Silent ones show their screen without a sound.
    await label('Alarm time').fill('10:40');
    await click('Set alarm');
    await click('Cancel alarm');
    await trip(1200000);
    await quiet();
    await label('Alarm time').fill('11:00');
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
    await label('Alarm time').fill('14:15');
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
    await click('More tools');
    await click('Add Timer');
    await ready();
    const second = widget('timer').nth(1);
    await second.hover();
    await second.getByLabel('Timer mode').selectOption('alarm');
    const now = await p.evaluate(() => new Date(Date.now() + 60000).toTimeString().slice(0, 5));
    await second.getByLabel('Alarm time').fill(now);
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
  await scenario('alarm-late', async () => {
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
    await p.reload();
    await ready();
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
    // Long enough for a sound to start or repeat. It repeats on the page's clock; a first one waits on the real one.
    const silence = async () => {
      await p.waitForTimeout(150);
      await p.clock.runFor(1600);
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
        for (const part of [alert, alert.locator('.alarm-titles'), alert.getByRole('button')]) {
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
      await timer.getByLabel('Alarm time').fill(pad(due.getHours()) + ':' + pad(due.getMinutes()));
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
    await click('Timer');
    await click('More tools');
    await click('Add Timer');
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
      assert(title.y + title.height <= dog.y + dog.height * 0.2 && dog.height > 40, id + ' title clear of the act');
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
    await button('Exit full screen').waitFor();
    await holdCelebrations(p);
    for (const name of ['Celebrate', super_]) {
      await click(name);
      await p.waitForTimeout(500);
      await fits('full screen ' + name);
      await shot('fullscreen-' + (name === super_ ? 'super' : 'standard'));
      await click('Dismiss celebration');
      await gone();
      assert(await button('Exit full screen').isVisible());
    }
    await click('Exit full screen');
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
    assert.equal(await stored(), kept);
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
    await draw();
    assert(await size.isDisabled());
    await click('Timer');
    await click('Start', widget('timer'));
    await click('More tools');
    await click('Add Timer');
    await white.hover();
    await shot('dock-on');
    await click('Lock layout');
    await button('Timer').tap();
    assert.equal(await p.locator('[data-kind=timer]:visible').count(), 0);
    await button('Timer').tap();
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
    await button('Lock layout').tap();
    await button('Collapse tools').tap();
    await button('Full screen').tap();
    await button('Exit full screen').waitFor();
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
    await button('Exit full screen').tap();
    await button('Show tools').tap();
    await button('Unlock layout').tap();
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
    assert((await label('Announcement').inputValue()).startsWith('Horns'));
    assert.equal(await p.locator('.pick-status').innerText(), '2 left');
    await shot('horn');
    await pause(900);
    await switchBoard(clarinet);
    assert.equal(await p.locator('.picked').innerText(), picked);
    assert.equal(await label('Announcement').inputValue(), text);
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
        'Blank board',
      ].entries()) {
        await create(name, name, i === 0);
        await shot('template-' + i);
        await pause(880);
      }
      await menu();
      await label('Find a board').fill('full');
      assert.equal(await p.locator('.recent button').count(), 1);
      await click('Switch to Full Rehearsal');
      await ready();
      await click('More tools');
      await label('Show Name picker in dock').uncheck();
      await label('Show Resources in dock').uncheck();
      await shot('library');
      await pause(800);
      await click('Done');
      await button('Name picker').waitFor({ state: 'hidden' });
      await shot('custom');
      await pause(1100);
      await click('More tools');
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
        assert(Math.abs((await proportions()) - ratio) < 0.055, id + ' staff changed');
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
      await menu();
      await click('Arrange');
      await ready();
      await check('arranged');
      await menu();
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
    assert((await label('Announcement').inputValue()).startsWith('From home'));
    assert(Math.abs((await proportions()) - ratio) < 0.055);
    await switchBoard('Concert band');
    assert(!(await label('Announcement').inputValue()).startsWith('From home'));
  });
  const pickBuddy = async (id) => {
    await widget('tuner').hover();
    await widget('tuner').locator('.choose-buddy').click();
    await widget('tuner').locator('.pick[data-id=' + id + ']').click();
  };
  for (const standalone of [false, true])
    await scenario(standalone ? 'practice-buddy' : 'display-buddy', async () => {
      if (standalone) await p.goto(new URL('/tune/?theme=sunny', host.url).href);
      else await click('Tuner');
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
        for (const [width, height] of [
          [1920, 1080],
          [768, 1024],
          [768, 800],
          [400, 650],
          [360, 780],
          [3840, 2160],
          [1366, 768],
        ]) {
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
    });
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
    for (const buddy of ['Uno', 'off']) {
      await widget('tuner').hover();
      await pickBuddy(buddy);
      for (const [name, [enter, leave]] of Object.entries(limits)) {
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
      await wipe();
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
      for (const [width, height] of [
        [390, 844],
        [400, 650],
        [768, 800],
        [1366, 650],
        [3840, 2160],
        [1920, 1080],
      ]) {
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
      await click('Timer');
      for (const action of ['Arrange', 'Undo Arrange']) {
        await menu();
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
      await draw();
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
      const count = Number(process.env.BOARD_CYCLES || 8);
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
        assert.equal(await label('Announcement').inputValue(), title);
        await click('Timer');
        await click('Start', widget('timer'));
        await widget('timer').hover();
        await click('Remove Timer');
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
    const other = second.locator('textarea');
    await other.waitFor();
    await other.fill('Keep this newer edit');
    await second.waitForTimeout(500);
    await label('Announcement').fill('Separate tab copy');
    await p.locator('.storage-warning').filter({ hasText: 'Another tab' }).waitFor();
    await shot('conflict');
    await p.reload();
    await p.getByText(/edits were recovered/).waitFor();
    await p.keyboard.press('Escape');
    assert.equal(await label('Announcement').inputValue(), 'Keep this newer edit');
    await switchBoard('Recovered · My board');
    assert.equal(await label('Announcement').inputValue(), 'Separate tab copy');
    await second.close();
  });
  await scenario('quota', async () => {
    await click('Timer');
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
  await scenario('unavailable', async () => {
    await p.addInitScript(() =>
      Object.defineProperty(window, 'indexedDB', {
        get() {
          throw Error('blocked');
        },
      }),
    );
    await p.reload();
    await ready();
    await click('Timer');
    await menu();
    await shot('temporary');
    await p.keyboard.press('Escape');
    const file = await download();
    assert(JSON.parse(file.buffer).items.length === 1);
  });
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
    assert.equal(await label('Announcement').inputValue(), 'Old rehearsal');
    const migrated = JSON.parse((await download()).buffer);
    assert(migrated.items[1].data.aspect > 0);
    assert.deepEqual(migrated.items[1].data.strokes, old.items[1].data.strokes);
    await label('Announcement').fill('Unsaved rehearsal');
    await p.reload();
    await ready();
    assert.equal(await label('Announcement').inputValue(), 'Unsaved rehearsal');
    await load({
      name: 'Legacy.board.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(old)),
    });
    await menu();
    await click('Board actions');
    await click('Rename board');
    await label('Board name').fill('Warm-ups');
    await click('Rename');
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
    await click('Board actions');
    await click('Delete current board');
    await click('Cancel');
    await p.keyboard.press('Escape');
    assert.equal(await button('Board menu').textContent(), 'Scratch');
    await menu();
    await click('Board actions');
    await click('Delete current board');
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
    assert.equal(await p.locator('.recent button').count(), 2);
    await p.keyboard.press('Escape');
    await load(clean, true);
    assert.equal(await button('Board menu').textContent(), 'Warm-ups (2) (2)');
    await menu();
    assert.equal(await p.locator('.recent button').count(), 5);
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
    assert.equal(await p.locator('.recent button').count(), 5);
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
      await click('Add resource');
      await click('QR code');
      const url = 'https://example.org/practice?part=' + 'woodwind'.repeat(54);
      await label('HTTPS link').fill(url);
      await label('Title').fill('Practice • long tones');
      await click('Done');
      const pixels = await widget('qr')
        .locator('canvas')
        .evaluate((c) => ({
          data: [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data],
          w: c.width,
        }));
      assert.equal(jsQR(new Uint8ClampedArray(pixels.data), pixels.w, pixels.w)?.data, url);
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
      await menu();
      await click('Arrange');
      await ready();
      await verifySurface(p, 'long content');
      await shot('long-content');
      await click('Metronome');
      await tempo(7, '7/4');
      assert.equal(await label('Beats per minute').inputValue(), '30');
      await tempo(224, '7/4');
      await verifySurface(p, 'seven beats');
      await shot('seven');
      await p.setViewportSize({ width: 360, height: 640 });
      await p.waitForTimeout(240);
      await verifySurface(p, 'small content');
      await widget('picker').scrollIntoViewIfNeeded();
      await shot('long-name');
    },
    'under',
  );
} finally {
  await browser.close();
  await host.close();
}
