import { holdCelebrations, otherCards, verifySurface } from './board-geometry.mjs';
import { isTrayAction, openTray, closeTray, pressInTray } from './board-press.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import jsQR from 'jsqr';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { community, names } from './built-brand.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium';
const out = process.env.BOARD_CAPTURE || 'dist/validation/board-' + engine;
await mkdir(out, { recursive: true });
const browser = await { chromium, firefox }[engine].launch();
const base = new URL(host.url).origin;
const errors = [];
const button = (p, name) => p.getByRole('button', { name, exact: true });
const click = async (p, name) => {
  if (p.keyboard && isTrayAction(name)) return pressInTray(p, name);
  await button(p, name).click();
  if (process.env.BOARD_VIDEO) await new Promise((resolve) => setTimeout(resolve, 350));
};
const widget = (p, k) => p.locator('[data-kind="' + k + '"]');
const url = base + '/board/?theme=sunny';
const shot = async (p, name) => {
  await p.evaluate(() => document.fonts.ready);
  if (savesPictures()) await p.waitForTimeout(180);
  await reviewScreenshot(p, { path: out + '/' + name + '.png' });
};
async function page(context) {
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
}
async function download(p, include) {
  await click(p, 'Board menu');
  await click(p, 'Files & backup');
  await click(p, 'Download board');
  if (include) await p.getByText('Include name lists and picks').check();
  const result = p.waitForEvent('download');
  await click(p, 'Download');
  return readFile(await (await result).path());
}
async function upload(p, buffer) {
  await click(p, 'Board menu');
  await p.locator('input[type=file]').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer });
}
try {
  const viewport = { width: 1366, height: 768 };
  const ctx = await browser.newContext({
    viewport,
    hasTouch: true,
    ...(process.env.BOARD_VIDEO ? { recordVideo: { dir: out, size: viewport } } : {}),
  });
  const p = await page(ctx);
  await p.goto(base + '/?theme=sunny');
  const shortcut = p.locator('.shell-choices').getByRole('link', { name: names.board + ' · Classroom Display' });
  await shortcut.press('Enter');
  await p.waitForURL('**/board/');
  assert.equal(await p.title(), names.board + ' — Classroom Display');
  await p.goto(url);
  await p.locator('.welcome').waitFor();
  await shot(p, 'empty');
  if (!community) {
    await click(p, 'Board menu');
    for (const id of ['Trooper', 'Daisy', 'Ollie', 'Squirrels']) await p.getByRole('checkbox', { name: id, exact: true }).check();
    await p.keyboard.press('Escape');
    for (const id of ['Trooper', 'Daisy', 'Squirrels'])
      assert.equal(await button(p, id).locator('.uno').getAttribute('data-pose'), 'idle', id + ' is alive on arrival');
    const pair = button(p, 'Squirrels');
    assert.equal(await pair.locator('[data-squirrel]').count(), 2);
    await pair.tap();
    await pair.locator('svg[data-pair-act=highFive] .treat').waitFor();
    await button(p, 'Percy').tap();
    await p.waitForTimeout(780);
    await shot(p, 'friends');
    // Trooper leans into a hand that presses on him. Passing over him does nothing, and a quick tap is a treat.
    const trooper = button(p, 'Trooper');
    const pose = () => trooper.locator('.uno').getAttribute('data-pose');
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(await pose(), 'idle');
    await p.waitForTimeout(1000);
    const skull = await trooper.locator('[id$="-skull"]').first().boundingBox();
    const [x, y] = [skull.x + skull.width / 2, skull.y + skull.height * 0.3];
    await p.mouse.move(x, y);
    // Being petted shuts his eyes for about 400 ms. A blink of his own takes about 120. He moves at most 120 ms a frame, however slow the page.
    const shut = await trooper.locator('[id$="-catchlight-near"]').first().evaluate(async (first) => {
      const id = first.id, start = performance.now();
      let last = start, run = 0, longest = 0;
      while (last - start < 900) {
        const now = await new Promise(requestAnimationFrame);
        run = document.getElementById(id).getAttribute('opacity') === '1' ? 0 : run + Math.min(120, Math.max(0, now - last));
        longest = Math.max(longest, run);
        last = Math.max(last, now);
      }
      return longest;
    });
    assert(shut < 300, 'he does not mind the pointer: ' + shut);
    await p.mouse.down();
    // A full yard can take longer to draw than the gesture lasts. Observe while
    // the hand is moving, before Trooper opens his eyes again.
    const eye = await trooper.locator('[id$="-catchlight-near"]').first().elementHandle();
    await Promise.all([
      p.waitForFunction((n) => n.getAttribute('opacity') === '0', eye, { timeout: 3000 }),
      (async () => {
        for (let i = 0; i < 24; i++) await p.mouse.move(x + 8 * Math.sin(i), y + 2 * Math.cos(i), { steps: 3 });
      })(),
    ]);
    await shot(p, 'petting');
    await p.mouse.up();
    await p.waitForTimeout(100);
    assert.equal(await pose(), 'idle', 'petting is not a treat');
    await p.mouse.click(x, y);
    assert.equal(await pose(), 'catch', 'a tap is a treat');
    // Daisy holds out for a second, then leans in. A quick tap is a treat for her too, and she goes back to her minute.
    const daisy = button(p, 'Daisy');
    const hers = () => daisy.locator('.uno').getAttribute('data-pose');
    // How far everything above her planted feet has tipped.
    const leaning = () => daisy.locator('[id$="body"]').first().evaluate((n) => Math.abs(n.parentElement.transform.baseVal.consolidate().matrix.c));
    await daisy.click();
    assert.equal(await hers(), 'catch', 'a tap is a treat for Daisy');
    await p.waitForFunction((n) => n.querySelector('.uno').dataset.pose === 'idle', await daisy.elementHandle(), { timeout: 8000 });
    await p.waitForTimeout(1200);
    const face = await daisy.locator('[id$="-jaw"]').first().boundingBox();
    const [fx, fy] = [face.x + face.width / 2, face.y - face.height / 2];
    await p.mouse.move(fx, fy);
    await p.waitForTimeout(400);
    assert.equal(await leaning(), 0, 'she does not mind the pointer');
    await p.mouse.down();
    await p.waitForTimeout(500);
    assert.equal(await leaning(), 0, 'she holds out at first');
    await p.waitForTimeout(1900);
    assert.ok((await leaning()) > 0.08, 'then she leans in');
    await shot(p, 'petting-daisy');
    await p.mouse.up();
    assert.equal(await hers(), 'idle', 'petting is not a treat');
    await p.waitForTimeout(1800);
    assert.equal(await leaning(), 0, 'and sits up again');
  }
  await click(p, 'Announcement');
  await widget(p, 'announcement').locator('.message').fill('Get out your instrument, pencil, and page 42.');
  const announcement = widget(p, 'announcement');
  await announcement.hover();
  await announcement.locator('.message').press('Control+a');
  await click(announcement, 'Italic');
  assert.equal(await announcement.locator('.message i').innerText(), 'Get out your instrument, pencil, and page 42.');
  await click(announcement, 'Italic');
  assert.equal(await announcement.locator('.message i').count(), 0);
  await announcement.getByLabel('Text size').selectOption('24');
  await announcement.getByLabel('Text size').selectOption('0');
  // One letter grows until the panel's width stops it. A width that does not divide by three once froze the page.
  for (const width of [480, 481, 482]) {
    const message = announcement.locator('.message');
    await message.fill('');
    await announcement
      .locator('.widget-body')
      .evaluate((n, w) => (n.style.cssText = `flex:none;width:${w}px;height:400px`), width);
    await message.press('H');
    await p.waitForFunction((n) => parseFloat(n.style.fontSize) > 150, await message.elementHandle());
  }
  await announcement.locator('.widget-body').evaluate((n) => n.removeAttribute('style'));
  await announcement.locator('.message').fill('Get out your instrument, pencil, and page 42.');
  assert.equal(await p.locator('dialog[open]').count(), 0);
  await click(p, 'Clock & timer');
  await click(widget(p, 'timer'), 'Start');
  await click(p, 'Metronome');
  await click(widget(p, 'metronome'), 'Start');
  await button(p, 'Stop').waitFor();
  // One metronome is enough. The tray offers a second timer and no second metronome.
  const tray = await openTray(p);
  assert.equal(await button(tray, 'Add another Clock & timer').count(), 1);
  assert.equal(await button(tray, 'Add another Metronome').count(), 0);
  await closeTray(p);
  await click(p, 'Whiteboard');
  await widget(p, 'whiteboard').hover();
  await click(p, 'Staff');
  const canvas = p.locator('.paper canvas'),
    box = await canvas.boundingBox();
  const line = async (points) => {
    for (const [i, [x, y]] of points.entries()) {
      await p.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: i ? 3 : 1 });
      if (!i) await p.mouse.down();
    }
    await p.mouse.up();
  };
  for (const [x, y] of [
    [0.16, 0.74],
    [0.35, 0.62],
    [0.51, 0.5],
    [0.76, 0.38],
  ]) {
    await line([
      [x, y],
      [x + 0.015, y - 0.04],
      [x + 0.035, y - 0.035],
      [x + 0.035, y],
      [x + 0.012, y + 0.032],
      [x, y + 0.02],
      [x + 0.032, y - 0.02],
      [x + 0.035, y - 0.29],
    ]);
  }
  await line([
    [0.385, 0.33],
    [0.545, 0.21],
  ]);
  await click(p, 'Undo');
  await click(p, 'Redo');
  await click(p, 'Name picker');
  await click(p, 'Add names');
  await p.getByLabel('Names', { exact: true }).fill('Flutes, Trombones, Clarinets, Horns');
  assert.equal(await p.locator('dialog[open]').count(), 0);
  await click(p, 'Preview lines');
  await click(p, 'Save list');
  await widget(p, 'picker').hover();
  assert(await p.getByLabel('Names', { exact: true }).isHidden());
  await click(p, 'Edit names');
  await p.keyboard.press('Escape');
  await click(p, 'Pick a name');
  await click(p, 'Resources');
  await click(p, 'QR code');
  await p.getByLabel('Title', { exact: true }).fill('Today’s warm-up');
  const link = 'https://tuno.cc/notes/';
  await p.getByLabel('Link', { exact: true }).fill('tuno.cc/notes/');
  await click(p, 'Done');
  await widget(p, 'metronome').hover();
  await p.getByLabel('Meter', { exact: true }).selectOption('3/4');
  await p.getByLabel('Clicks per beat').selectOption('2');
  await click(p, 'Click sound and volume');
  await click(p, 'Click sound and volume');
  await click(p, 'Accent beat 1');
  await click(p, 'Accent beat 3');
  await button(p, 'Stop').waitFor();
  await announcement.hover();
  await button(announcement, 'Bold').hover();
  await p.locator('.board-hint').filter({ hasText: 'Bold' }).waitFor();
  await shot(p, 'inline');
  await click(p, 'Lock layout');
  await p.mouse.move(4, 4);
  const quiet = await announcement.locator('.widget-head').elementHandle();
  await p.waitForFunction((n) => getComputedStyle(n).opacity === '0', quiet); // It fades out.
  await shot(p, 'rehearsal');
  await verifySurface(p, 'six locked tools');
  const qr = widget(p, 'qr');
  await qr.hover();
  await click(qr, 'Enlarge');
  const decoded = await qr.locator('canvas').evaluate((c) => {
    const { width: w, height: h } = c.getBoundingClientRect(),
      size = Math.floor(Math.min(w, h, 360));
    const copy = document.createElement('canvas');
    copy.width = copy.height = size;
    const ctx = copy.getContext('2d');
    ctx.drawImage(c, 0, 0, size, size);
    return { size, pixels: Array.from(ctx.getImageData(0, 0, size, size).data) };
  });
  assert.equal(jsQR(new Uint8ClampedArray(decoded.pixels), decoded.size, decoded.size)?.data, link);
  await click(qr, 'Restore size');
  await holdCelebrations(p);
  await click(p, 'Celebrate');
  await p.waitForTimeout(process.env.BOARD_VIDEO ? 640 : 990);
  await shot(p, 'celebration');
  if (process.env.BOARD_VIDEO) await p.waitForTimeout(950);
  await click(p, 'Dismiss celebration');
  await p.locator('.celebration').waitFor({ state: 'detached' });
  await button(p, 'Pause').waitFor();
  await button(p, 'Stop').waitFor();
  await click(p, 'Full screen');
  assert(await p.locator('header').first().isVisible());
  assert(await button(p, 'Clock & timer').isVisible());
  await p.mouse.move(4, 4);
  await shot(p, 'fullscreen');
  await click(p, 'Exit full screen');
  assert(await button(p, 'Clock & timer').isVisible());
  await click(p, 'Unlock layout');
  await click(p, 'All tools');
  await click(p, 'Add another Clock & timer');
  assert.equal(await widget(p, 'timer').count(), 2);
  const clean = await download(p, false),
    full = await download(p, true);
  assert(!clean.includes('Trombones') && full.includes('Trombones'));
  await p.reload();
  await button(p, 'Pause').waitFor();
  assert.equal(await button(p, 'Stop').count(), 0);
  await p.waitForFunction(() => document.querySelector('#offline-status').textContent === 'Offline ready');
  await ctx.setOffline(true);
  await p.reload();
  await button(p, 'Pause').waitFor();
  await click(widget(p, 'metronome'), 'Start');
  await button(p, 'Stop').waitFor();
  await ctx.close();
  console.log('Rehearsal, QR decode, celebration, two timers, both exports, refresh and offline audio passed');
  const display = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const q = await page(display);
  await q.goto(base + '/board/?theme=under');
  for (const buffer of [clean, full]) {
    await upload(q, buffer);
    await click(q, 'Import board');
    await q.locator('dialog[open]').waitFor({ state: 'detached' });
    assert.equal(await q.locator('.widget').count(), 7);
    assert.equal(await button(q, 'Add names').count(), Number(buffer === clean));
  }
  await upload(q, Buffer.from('{"version":1}'));
  await q.getByText(/Cannot open/).waitFor();
  await q.keyboard.press('Escape');
  await q.keyboard.press('Escape');
  assert.equal(await q.locator('.widget').count(), 7);
  await click(q, 'Board menu');
  await click(q, 'Next class');
  await click(q, 'Reset for next class');
  assert.equal(await q.locator('.picked').innerText(), 'Who’s next?');
  assert.equal(await button(q, 'Undo').isDisabled(), true);
  // Denial must be deterministic, even if the host has an available microphone.
  await q.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
  // This imported board already has overlapping cards. Adding the tuner
  // must leave the seven existing cards exactly as they were.
  const beforeTuner = await otherCards(q, 'tuner');
  assert.equal(beforeTuner.length, 7);
  await click(q, 'Tuner');
  await click(q, 'Start mic');
  await q.getByText(/Microphone permission denied/).waitFor();
  await q.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ac = new AudioContext(),
        source = ac.createOscillator(),
        dest = ac.createMediaStreamDestination();
      source.frequency.value = 440;
      source.connect(dest);
      source.start();
      await ac.resume();
      window.testTrack = dest.stream.getAudioTracks()[0];
      return dest.stream;
    };
  });
  await click(q, 'Start mic');
  await q.locator('.pitch-note').filter({ hasText: 'A4' }).waitFor();
  await widget(q, 'tuner').hover();
  await q.getByLabel('Transposition').selectOption('2');
  assert.equal(await q.locator('dialog[open]').count(), 0);
  await q.locator('.pitch-note').filter({ hasText: 'B4' }).waitFor();
  await shot(q, 'listening');
  assert.deepEqual(await otherCards(q, 'tuner'), beforeTuner);
  await verifySurface(q, 'synthetic mic', { allowOverlap: true });
  await click(q, 'Stop mic');
  assert.equal(await q.evaluate(() => window.testTrack.readyState), 'ended');
  await click(q, 'Celebrate');
  await shot(q, 'reduced');
  await q.locator('.celebration').waitFor({ state: 'detached' });
  for (const { id, viewport } of [...viewportProfiles, { id: 'panel', viewport: { width: 3840, height: 2160 } }]) {
    await q.setViewportSize(viewport);
    await shot(q, id);
    await verifySurface(q, id, { allowOverlap: true });
  }
  await q.setViewportSize({ width: 1366, height: 768 });
  await q.evaluate(() => (document.documentElement.style.zoom = '2'));
  await shot(q, 'zoom');
  await verifySurface(q, 'zoom', { allowOverlap: true });
  await q.evaluate(() => (document.documentElement.style.zoom = '1'));
  await q.addInitScript(() => {
    const now = Date.now;
    Date.now = () => now() + 3600000;
  });
  await q.reload();
  await click(q, 'Continue');
  await display.close();
  const demo = await browser.newContext({ viewport, hasTouch: true });
  const a = await page(demo);
  await a.goto(base + '/board/?theme=wonderland');
  await button(a, 'Clock & timer').tap();
  const timer = widget(a, 'timer'),
    move = timer.locator('.move'),
    resize = timer.locator('.resize');
  const drag = async (node, dx, dy) => {
    const b = await node.boundingBox();
    await a.mouse.move(b.x + 10, b.y + 10);
    await a.mouse.down();
    await a.mouse.move(b.x + 10 + dx, b.y + 10 + dy, { steps: 6 });
    await a.mouse.up();
  };
  const initial = await timer.boundingBox();
  await timer.locator('.pair').last().tap();
  assert(await a.getByLabel('Seconds', { exact: true }).evaluate((n) => n === document.activeElement));
  await a.keyboard.press('Escape');
  await button(a, 'Add 1 minute').tap();
  await timer.getByRole('group', { name: '03:00', exact: true }).waitFor();
  await button(a, 'Remove 1 minute').tap();
  await timer.getByRole('group', { name: '02:00', exact: true }).waitFor();
  await timer.getByLabel('Alarm sound').selectOption('Chime');
  assert.equal(await timer.getByLabel('Alarm sound').inputValue(), 'Chime');
  await timer.getByLabel('Alarm sound').selectOption('Silent');
  await drag(move, 130, 70);
  await drag(resize, 75, 50);
  const moved = await timer.boundingBox();
  assert.equal(Math.round(moved.x - initial.x), 130);
  assert.equal(Math.round(moved.width - initial.width), 75);
  await move.press('ArrowDown');
  await resize.press('ArrowRight');
  const edited = await timer.boundingBox();
  assert.equal(Math.round(edited.y - moved.y), 16);
  assert.equal(Math.round(edited.width - moved.width), 16);
  await click(a, 'Enlarge');
  await click(a, 'Restore size');
  assert.deepEqual(await timer.boundingBox(), edited);
  await click(a, 'Lock layout');
  await drag(move, 20, 30);
  assert.deepEqual(await timer.boundingBox(), edited);
  // A locked layout still takes a new time, in place.
  await a.getByLabel('Minutes', { exact: true }).fill('0');
  assert.equal(await a.locator('dialog[open]').count(), 0);
  assert(await button(a, 'Start').isDisabled());
  await a.keyboard.press('Escape');
  await timer.getByRole('group', { name: '02:00', exact: true }).waitFor();
  await a.getByLabel('Minutes', { exact: true }).fill('0');
  await a.getByLabel('Seconds', { exact: true }).fill('1');
  await click(a, 'Start');
  await a.getByRole('dialog', { name: 'Time’s up!' }).waitFor();
  await click(a, 'Dismiss');
  await timer.getByText('Time’s up!').waitFor();
  await timer.hover();
  await a.getByLabel('Timer mode').selectOption('up');
  await click(a, 'Start');
  await a.getByText('00:01', { exact: true }).waitFor();
  await click(a, 'Pause');
  await click(a, 'Resume');
  await click(a, 'Reset');
  await click(a, 'Unlock layout');
  await a.keyboard.press('Tab');
  await move.focus();
  await a.keyboard.press('Tab');
  assert.equal(await a.getByLabel('Timer mode').evaluate((n) => n === document.activeElement), true);
  await a.waitForFunction(() => getComputedStyle(document.querySelector('.widget-head')).opacity === '1');
  await timer.hover();
  await click(a, 'Remove Clock & timer');
  await click(a, 'Whiteboard');
  const paper = a.locator('.paper canvas');
  await paper.tap();
  await click(a, 'Undo');
  await click(a, 'Redo');
  const pixels = () =>
    paper.evaluate((c) =>
      c
        .getContext('2d')
        .getImageData(0, 0, c.width, c.height)
        .data.some((v) => v > 0),
    );
  assert(await pixels());
  await a.reload();
  await paper.waitFor();
  await a.waitForTimeout(150);
  assert(await pixels());
  // A first touch on the quiet header reveals actions without running one.
  await a.mouse.move(4, 4);
  await a.waitForFunction(() => getComputedStyle(document.querySelector('.widget-head')).opacity === '0');
  const head = await widget(a, 'whiteboard').locator('.widget-head').boundingBox();
  await a.touchscreen.tap(head.x + head.width - 22, head.y + 18);
  assert.equal(await a.locator('dialog[open]').count(), 0);
  await button(a, 'Eraser').tap();
  await paper.tap();
  assert(!(await pixels()));
  await click(a, 'Undo');
  assert(await pixels());
  await click(a, 'Clear drawing');
  await click(a, 'Cancel');
  assert(await pixels());
  await demo.close();
  const blocked = await browser.newContext();
  await blocked.addInitScript(() =>
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw Error('blocked');
      },
    }),
  );
  const r = await page(blocked);
  await r.goto(url);
  await r.getByText(/saving unavailable/).waitFor();
  await click(r, 'Clock & timer');
  await click(r, 'Start');
  await button(r, 'Pause').waitFor();
  await blocked.close();
  assert.deepEqual(errors, []);
  console.log(
    'Both imports, bad file, next class, denied and synthetic mic, reduced motion, profiles, long absence and unavailable storage passed',
  );
} finally {
  await browser.close();
  await host.close();
}
