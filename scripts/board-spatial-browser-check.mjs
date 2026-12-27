import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { verifySurface } from './board-geometry.mjs';
import { community } from './built-brand.mjs';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';

const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await { chromium, firefox }[engine].launch();
const out = process.env.BOARD_CAPTURE || 'dist/validation/spatial-' + engine;
const video = !!process.env.BOARD_VIDEO;
await mkdir(out, { recursive: true });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const widget = (p, kind) => p.locator('[data-kind="' + kind + '"]').first();
const click = (p, name) => button(p, name).click();
const wait = (p, n) => p.waitForTimeout(video ? n : 70);
const shot = async (p, id) => {
  await p.evaluate(() => document.fonts.ready);
  if (savesPictures()) await p.waitForTimeout(180);
  await reviewScreenshot(p, { path: out + '/' + id + '.png' });
};
const geometry = (p) =>
  p
    .locator('.widget')
    .evaluateAll((ns) => ns.map((n) => [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight]));
const menu = async (p, name) => {
  await click(p, 'Board menu');
  await wait(p, 550);
  await click(p, name);
  await wait(p, 800);
};
async function scenario(title, run) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(title)) return;
  const viewport = { width: 1366, height: 768 },
    ctx = await browser.newContext({
      viewport,
      hasTouch: true,
      ...(video ? { recordVideo: { dir: out, size: viewport } } : {}),
    });
  const p = await ctx.newPage(),
    errors = [];
  p.setDefaultTimeout(5500);
  p.on('pageerror', (e) => errors.push(e.message));
  try {
    await p.goto(new URL('/board/?theme=sunny', host.url).href);
    await p.locator('.welcome').waitFor();
    await run(p);
    assert.deepEqual(errors, []);
    console.log(engine, title, 'passed');
  } finally {
    await ctx.close();
    if (video) {
      await p.video().saveAs(out + '/' + title + '.webm');
      await p.video().delete();
    }
  }
}
async function rhythm(p) {
  await click(p, 'Whiteboard');
  await widget(p, 'whiteboard').hover();
  await click(p, 'Staff');
  const r = await p.locator('.paper canvas').boundingBox();
  for (const [x, y] of [
    [0.17, 0.74],
    [0.36, 0.62],
    [0.55, 0.5],
    [0.75, 0.38],
  ]) {
    const path = [
      [x, y],
      [x + 0.01, y - 0.034],
      [x + 0.04, y - 0.03],
      [x + 0.034, y + 0.01],
      [x, y + 0.02],
      [x + 0.034, y - 0.02],
      [x + 0.034, y - 0.28],
    ];
    for (const [i, point] of path.entries()) {
      await p.mouse.move(r.x + point[0] * r.width, r.y + point[1] * r.height);
      if (!i) await p.mouse.down();
      if (video) await p.waitForTimeout(32);
    }
    await p.mouse.up();
  }
}
async function three(p) {
  await click(p, 'Announcement');
  await p.locator('textarea').fill('Concert B♭ warm-up\nListen across the room.');
  await click(p, 'Timer');
  await button(widget(p, 'timer'), 'Start').tap();
  await click(p, 'Metronome');
  await button(widget(p, 'metronome'), 'Start').tap();
  await button(p, 'Stop').waitFor();
}
async function drag(p, target, dx, dy, inspect) {
  await target.hover();
  const r = await target.boundingBox();
  const x = r.x + Math.min(r.width / 2, 18),
    y = r.y + r.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  const count = video ? 28 : 5;
  for (let i = 1; i <= count; i++) {
    await p.mouse.move(x + (dx * i) / count, y + (dy * i) / count);
    if (video) await p.waitForTimeout(20);
  }
  await p.waitForTimeout(75);
  await inspect?.();
  await wait(p, 670);
  await p.mouse.up();
  await wait(p, 360);
}
try {
  if (!community)
    await scenario('visitors', async (p) => {
      await click(p, 'Announcement');
      await p.locator('textarea').fill('Welcome, beginning band!');
      await menu(p, 'Characters');
      for (const id of ['Trooper', 'Daisy', 'Ollie']) await p.getByLabel(id, { exact: true }).check();
      await p.keyboard.press('Escape');
      await p.keyboard.press('Escape');
      await p.mouse.move(3, 3);
      await verifySurface(p, 'one panel');
      const footprints = async () =>
        p.locator('.pet:visible').evaluateAll((nodes) =>
          nodes.map((n) => {
            const box = n.getBoundingClientRect();
            return [box.x, box.y, box.right, box.bottom];
          }),
        );
      const before = await footprints();
      assert.equal(before.length, 5);
      for (const [i, r] of before.entries())
        for (const b of before.slice(i + 1)) assert(!(r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]));
      await shot(p, 'visitors');
      await button(p, 'Percy').tap();
      await p.waitForTimeout(640);
      await shot(p, 'percy');
      assert.equal(await button(p, 'Percy').locator('.uno').getAttribute('data-pose'), 'catch');
      await wait(p, 12000);
      await click(p, 'Timer');
      await click(p, 'Metronome');
      await p.mouse.move(4, 4);
      await shot(p, 'trio');
      await wait(p, 52000);
      for (const k of ['Whiteboard', 'Name picker', 'Resources']) await click(p, k);
      await p.getByLabel('HTTPS link').fill('https://tuno.cc/');
      await click(p, 'Done');
      await p.mouse.move(4, 4);
      assert((await footprints()).length < before.length);
      await verifySurface(p, 'crowded yard');
      await wait(p, 1500);
    });
  await scenario('alignment', async (p) => {
    await three(p);
    const timer = widget(p, 'timer'),
      metro = widget(p, 'metronome');
    await verifySurface(p, 'three tools');
    const original = await timer.boundingBox();
    await timer.hover();
    await drag(p, timer.locator('.move'), -196, 240);
    await drag(p, timer.locator('.move'), 193, 42, async () => {
      await p.locator('.guide.vertical').waitFor();
      await shot(p, 'alignment');
    });
    const aligned = await timer.boundingBox();
    assert(Math.abs(original.x - aligned.x) < 1);
    assert(Math.abs(aligned.y - original.y - original.height - 12) < 1);
    await timer.hover();
    await drag(p, timer.locator('.resize'), (await metro.boundingBox()).width - aligned.width - 2, 29);
    assert(Math.abs((await timer.boundingBox()).width - (await metro.boundingBox()).width) < 1);
    assert.equal(await p.locator('.guide:visible').count(), 0);
    await click(p, 'Board menu');
    await p.getByText('Board options', { exact: true }).click();
    await p.getByLabel('Snap to edges and centers').uncheck();
    await p.keyboard.press('Escape');
    await timer.hover();
    await drag(p, timer.locator('.move'), -4, -4);
    assert(Math.abs((await timer.boundingBox()).x - original.x + 4) < 1);
    await button(p, 'Pause').waitFor();
    await button(p, 'Stop').waitFor();
  });
  await scenario('arrange', async (p) => {
    await three(p);
    await rhythm(p);
    const timer = widget(p, 'timer'),
      metro = widget(p, 'metronome');
    await timer.hover();
    await drag(p, timer.locator('.move'), -210, 120);
    await metro.hover();
    await drag(p, metro.locator('.move'), -300, 140);
    assert.equal(await metro.evaluate((n) => n.style.zIndex), '4');
    await click(p, 'Board menu');
    await p.getByText('Bring forward', { exact: true }).click();
    await click(p.locator('.stack'), 'Timer');
    assert.equal(await timer.evaluate((n) => n.style.zIndex), '4');
    await p.mouse.move(4, 4);
    const before = await geometry(p);
    await shot(p, 'before-arrange');
    await click(p, 'Arrange widgets');
    await wait(p, 1100);
    await verifySurface(p, 'Arrange with music');
    const arranged = await geometry(p);
    assert.notDeepEqual(arranged, before);
    await p.mouse.move(4, 4);
    await shot(p, 'arranged');
    await click(p, 'Undo widget arrangement');
    await wait(p, 1200);
    assert.deepEqual(await geometry(p), before);
    await menu(p, 'Arrange');
    assert.deepEqual(await geometry(p), arranged);
    await button(p, 'Stop').waitFor();
    await button(p, 'Pause').waitFor();
    assert(
      await p.locator('.paper canvas').evaluate((n) =>
        n
          .getContext('2d')
          .getImageData(0, 0, n.width, n.height)
          .data.some((x) => x > 0),
      ),
    );
    await click(p, 'Lock layout');
    await click(p, 'Board menu');
    assert((await button(p, 'Arrange').isDisabled()) && (await button(p, 'Undo Arrange').isDisabled()));
    await p.keyboard.press('Escape');
    await p.getByLabel('Beats per minute').fill('112');
    await p.getByLabel('Beats per minute').press('Enter');
    assert.equal(await p.getByLabel('Beats per minute').inputValue(), '112');
    await p.getByRole('textbox', { name: 'Announcement' }).fill('Play the last phrase together.');
    await p.locator('.paper canvas').tap();
    await button(p, 'Pause').tap();
    await button(p, 'Stop').tap();
    assert.deepEqual(await geometry(p), arranged);
    await click(p, 'Unlock layout');
  });
  await scenario('responsive', async (p) => {
    await three(p);
    await rhythm(p);
    await click(p, 'Resources');
    await click(p, 'QR code');
    await p.getByLabel('Title', { exact: true }).fill('Practice tracks');
    await p.getByLabel('HTTPS link').fill('https://tuno.cc/notes/');
    await click(p, 'Done');
    await click(p, 'Name picker');
    await click(p, 'Add names');
    await p.getByLabel('Names', { exact: true }).fill('Flutes, Clarinets, Horns');
    await click(p, 'Save list');
    await click(p, 'Pick a name');
    await p.mouse.move(4, 4);
    const before = await geometry(p);
    await verifySurface(p, 'six tools');
    await wait(p, 1300);
    for (const [width, height, id] of [
      [1024, 768, 'landscape-tablet'],
      [400, 650, 'cover'],
      [768, 800, 'inner'],
      [390, 844, 'phone'],
      [1366, 768, 'back'],
    ]) {
      await p.setViewportSize({ width, height });
      await shot(p, id);
      await verifySurface(p, id);
      await wait(p, 950);
      if (width === 400 || width === 390) {
        for (const n of await p.locator('.widget').all()) {
          await n.scrollIntoViewIfNeeded();
          assert(
            await n.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }),
          );
          await wait(p, 340);
        }
        await click(p, 'More tools');
        await click(p, 'Add Metronome');
        await button(p, 'Stop').tap();
        await button(widget(p, 'metronome'), 'Start').tap();
        await button(p, 'Stop').waitFor();
        await shot(p, 'phone-music');
        await wait(p, 650);
      }
    }
    assert.deepEqual(await geometry(p), before);
    await button(p, 'Pause').waitFor();
    await button(p, 'Stop').waitFor();
    await click(p, 'More tools');
    await click(p, 'Add Timer');
    await click(p, 'Tuner');
    await verifySurface(p, 'overflow');
    await menu(p, 'Arrange');
    await verifySurface(p, 'eight tools');
    await shot(p, 'eight');
    const saved = await geometry(p);
    await p.setViewportSize({ width: 400, height: 650 });
    await p.waitForTimeout(320);
    await p.reload();
    await button(p, 'Pause').waitFor();
    await verifySurface(p, 'phone reload');
    await p.setViewportSize({ width: 1366, height: 768 });
    await p.waitForTimeout(260);
    assert.deepEqual((await geometry(p)).sort(), saved.sort());
  });
  if (engine === 'chromium')
    await scenario('touch', async (p) => {
      const dev = await p.context().newCDPSession(p);
      await button(p, 'Timer').tap();
      const timer = widget(p, 'timer');
      const frame = await timer.boundingBox();
      await p.touchscreen.tap(frame.x + 24, frame.y + 15);
      const move = async (node, dx, dy) => {
        const r = await node.boundingBox();
        const x = r.x + 14,
          y = r.y + 16;
        const gesture = (type, k) =>
          dev.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * k, y: y + dy * k }],
          });
        await gesture('touchStart', 0);
        for (let i = 1; i <= 6; i++) await gesture('touchMove', i / 6);
        await gesture('touchEnd', 1);
      };
      await move(timer.locator('.move'), 180, 91);
      await move(timer.locator('.resize'), 100, 52);
      const after = await timer.boundingBox();
      assert(Math.abs(after.x - frame.x - 180) < 1 && Math.abs(after.width - frame.width - 100) < 1);
      await button(timer, 'Start').tap();
      await button(p, 'Lock layout').tap();
      await button(timer, 'Pause').tap();
      await button(timer, 'Resume').waitFor();
      assert.deepEqual(await timer.boundingBox(), after);
    });
} finally {
  await browser.close();
  await host.close();
}
