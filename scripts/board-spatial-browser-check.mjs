import { tools } from '../src/board/model.ts';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { verifySurface } from './board-geometry.mjs';
import { closeTray, isTrayAction, openTray, pressInTray, pressTool } from './board-press.mjs';
import { community, names } from './built-brand.mjs';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';

const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await { chromium, firefox }[engine].launch();
const out = process.env.BOARD_CAPTURE || 'dist/validation/spatial-' + engine;
const video = !!process.env.BOARD_VIDEO;
await mkdir(out, { recursive: true });
const button = (p, name) => p.getByRole('button', { name, exact: true });
const widget = (p, kind) => p.locator('[data-kind="' + kind + '"]').first();
const click = (p, name) => (p.keyboard && isTrayAction(name) ? pressInTray(p, name) : button(p, name).click());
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
  await p.locator('.message').fill('Concert B♭ warm-up\nListen across the room.');
  await click(p, 'Clock & timer');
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
      await p.locator('.message').fill('Welcome, beginning band!');
      await click(p, 'Board menu');
      for (const id of ['Trooper', 'Daisy', 'Ollie']) await p.getByRole('checkbox', { name: id, exact: true }).check();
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
      await click(p, 'Clock & timer');
      await click(p, 'Metronome');
      await p.mouse.move(4, 4);
      await shot(p, 'trio');
      await wait(p, 52000);
      for (const k of ['Whiteboard', 'Name picker', 'Resources']) await click(p, k);
      await p.getByLabel('Link', { exact: true }).fill('https://tuno.cc/');
      await click(p, 'Done');
      await p.mouse.move(4, 4);
      assert((await footprints()).length < before.length);
      await verifySurface(p, 'crowded yard');
      await wait(p, 1500);
    });
  if (!community)
    await scenario('dismiss', async (p) => {
      const pet = button(p, 'Uno'), dismiss = button(p, 'Dismiss Uno');
      // Find the X beside the drawing, then tap there with the handles hidden.
      await pet.hover();
      const r = await pet.boundingBox();
      const x = await dismiss.boundingBox();
      assert(x.width >= 44 && x.height >= 44);
      assert(x.x + x.width / 2 < r.x + r.width * 0.9, 'the X hugs the drawing');
      await p.mouse.move(4, 4);
      await p.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2);
      assert.equal(await pet.locator('.uno').getAttribute('data-pose'), 'catch');
      await dismiss.tap();
      assert.equal(await pet.count(), 0);
      await click(p, 'Board menu');
      await p.getByRole('checkbox', { name: 'Uno', exact: true }).check();
      await p.keyboard.press('Escape');
      await click(p, 'Lock layout');
      assert.equal(await dismiss.count(), 0);
      await click(p, 'Unlock layout');
      await button(p, 'Resize Uno').focus();
      await p.keyboard.press('Tab');
      assert(await dismiss.evaluate(n => n === document.activeElement));
      await p.keyboard.press('Enter');
      assert.equal(await pet.count(), 0);
    });
  if (!community)
    await scenario('visitor-super', async (p) => {
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await click(p, 'Board menu');
      await p.getByRole('checkbox', { name: 'Trooper', exact: true }).check();
      await p.keyboard.press('Escape');
      const pet = button(p, 'Trooper'), stage = p.locator('dialog.celebration.super');
      const check = async () => {
        await stage.locator('[data-drawing^="trooper/wiggle"]').waitFor();
        assert.equal(await stage.count(), 1);
        await p.keyboard.press('Escape');
        await stage.waitFor({ state: 'detached' });
      };
      await pet.dblclick();
      await check();
      await click(p, 'Lock layout');
      const { x, y, width, height } = await pet.boundingBox();
      const tap = () => p.touchscreen.tap(x + width / 2, y + height / 2);
      // Observe the first tap in the page, without a browser round trip between taps.
      await pet.evaluate(n => n.addEventListener('click', () => {
        window.firstPose = n.querySelector('.uno').dataset.pose;
      }, { once: true }));
      await tap();
      await tap();
      await check();
      assert.equal(await p.evaluate(() => window.firstPose), 'catch');
      await pet.press('Shift+Enter');
      await check();
      await pet.focus();
      await p.keyboard.press('Tab');
      assert(await button(p, 'Super celebration with Trooper').evaluate(n => n === document.activeElement));
      await p.keyboard.press('Space');
      await check();
    });
  if (!community)
    await scenario('placed', async (p) => {
      // Four tools and four buddies in the middle of the lawn just fit on a board this high. On a shorter one Arrange asks.
      await p.setViewportSize({ width: 1366, height: 792 });
      await click(p, 'Announcement');
      await p.locator('.message').fill('Welcome, beginning band!');
      await click(p, 'Board menu');
      for (const id of ['Trooper', 'Daisy']) await p.getByRole('checkbox', { name: id, exact: true }).check();
      await p.keyboard.press('Escape');
      const pose = (id) => button(p, id).locator('.uno').getAttribute('data-pose');
      const middle = async (id) => {
        // Measure where they end up, not where they are on the way.
        await p.waitForFunction((n) => !n.getAnimations().length, await button(p, id).elementHandle());
        const r = await button(p, id).boundingBox();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, left: r.x, top: r.y };
      };
      const near = (a, b, what) => assert(Math.hypot(a.x - b.x, a.y - b.y) < 3, `${what}: ${JSON.stringify([a, b])}`);
      const clear = async (what, { layered = false } = {}) => {
        const boxes = await p.locator('.pet:visible,.widget:visible').evaluateAll((nodes) => {
          const area = document.querySelector('.board-area').getBoundingClientRect();
          return nodes.map((n) => {
            // Offsets skip a buddy's animation, but Firefox leaves a compact card's zoom out of them.
            if (n.classList.contains('pet')) return [n.offsetLeft, n.offsetTop, n.offsetLeft + n.offsetWidth, n.offsetTop + n.offsetHeight, true];
            const r = n.getBoundingClientRect();
            return [r.left - area.left, r.top - area.top, r.right - area.left, r.bottom - area.top];
          });
        });
        for (const [i, r] of boxes.entries())
          for (const b of boxes.slice(i + 1))
            if (!layered || r[4] || b[4]) assert(!(r[0] < b[2] - 1 && r[2] > b[0] + 1 && r[1] < b[3] - 1 && r[3] > b[1] + 1), what);
      };
      const touch = engine === 'chromium' ? await p.context().newCDPSession(p) : undefined;
      // The same hand, as a mouse or as a finger.
      const hands = {
        mouse: {
          down: async (x, y) => (await p.mouse.move(x, y), p.mouse.down()),
          move: (x, y) => p.mouse.move(x, y),
          up: () => p.mouse.up(),
        },
        ...(touch && {
          finger: Object.fromEntries([['down', 'touchStart'], ['move', 'touchMove'], ['up', 'touchEnd']].map(([name, type]) =>
            [name, (x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: name === 'up' ? [] : [{ x, y }] })])),
        }),
      };
      const carry = async (hand, id, x, y, during) => {
        const from = await middle(id);
        await button(p, id).focus();
        await p.keyboard.press('Tab');
        const grip = await button(p, 'Move ' + id).boundingBox();
        const a = grip.x + grip.width / 2, b = grip.y + grip.height / 2;
        await hand.down(a, b);
        for (let i = 1; i <= 8; i++) await hand.move(a + ((x - from.x) * i) / 8, b + ((y - from.y) * i) / 8);
        await p.waitForTimeout(250);
        await during?.();
        await hand.up();
        await p.waitForTimeout(700);
      };
      await p.waitForTimeout(1000);
      for (const [name, hand] of Object.entries(hands)) {
        // Rubbing immediately anywhere on them is petting: no treat, and they stay where they are.
        for (const id of ['Trooper', 'Daisy']) {
          const at = await middle(id);
          for (const [fx, fy] of [[0, 0.3], [0.2, -0.25]]) {
            const x = at.x + at.w * fx, y = at.y + at.w * fy;
            await hand.down(x, y);
            for (let i = 0; i < 10; i++) {
              await hand.move(x + 25 * Math.sin(i), y);
              await p.waitForTimeout(45);
            }
            await hand.up();
            await p.waitForTimeout(80);
            assert.equal(await pose(id), 'idle', `${name}: rubbing ${id} is not a treat`);
            near(await middle(id), at, `${name}: rubbing ${id} does not move them`);
          }
        }
        // A treat does not put off a hand for long.
        const at = await middle('Trooper');
        await hand.down(at.x, at.y);
        await hand.up();
        await p.waitForTimeout(80);
        assert.equal(await pose('Trooper'), 'catch', name + ': a tap is a treat');
        await p.waitForTimeout(700);
        await hand.down(at.x, at.y);
        await hand.move(at.x + 20, at.y);
        await p.waitForFunction((n) => n.querySelector('.uno').dataset.pose === 'idle', await button(p, 'Trooper').elementHandle(), { timeout: 4000 });
        await p.waitForTimeout(200);
        await hand.up();
        await p.waitForTimeout(100);
        assert.equal(await pose('Trooper'), 'idle', name + ': petting after a treat is not another treat');

        for (const id of ['Trooper', 'Daisy', 'Uno', 'Percy']) {
          const was = await middle(id), way = was.x > 683 ? -1 : 1;
          await hand.down(was.x, was.y);
          await hand.move(was.x + way * 80, was.y);
          await hand.up();
          near(await middle(id), was, name + ': rubbing never moves ' + id);
          assert.notEqual(await pose(id), 'catch');
          await carry(hand, id, was.x + way * 40, was.y, async () =>
            near(await middle(id), { x: was.x + way * 40, y: was.y }, name + ': grip moves ' + id));
          await clear(name + ': grip drag');
        }
        // Dropped on another placed buddy, they take the spot.
        const taken = await middle('Daisy');
        await carry(hand, 'Trooper', taken.x, taken.y);
        near(await middle('Trooper'), taken, name + ': the buddy just dropped keeps the place');
        await clear(name + ': the other steps aside');

        for (const [id, x, y] of [['Uno', 900, 480], ['Trooper', 1150, 300], ['Uno', 300, 520]]) {
          await carry(hand, id, x, y, async () => near(await middle(id), { x, y }, 'carried'));
          near(await middle(id), { x, y }, `${name}: ${id} stays where they are put`);
          assert.notEqual(await pose(id), 'catch', 'a drop is not a treat');
          await clear(name + ' drop');
        }
      }
      await shot(p, 'placed');
      // Tools stay on top and do not move. A buddy dropped on one settles beside it.
      const tools = await geometry(p),
        panel = await widget(p, 'announcement').boundingBox();
      await carry(hands.mouse, 'Uno', panel.x + panel.width - 60, panel.y + panel.height / 2, async () => {
        const { x, y } = await middle('Uno');
        assert(await p.evaluate(([x, y]) => !!document.elementsFromPoint(x, y)[0]?.closest('.widget'), [x, y]), 'tools stay on top');
        await shot(p, 'under-a-tool');
      });
      await clear('beside the tool');
      assert.deepEqual(await geometry(p), tools);
      // Escape puts them back.
      const before = await middle('Uno');
      await carry(hands.mouse, 'Uno', 700, 600, () => p.keyboard.press('Escape'));
      near(await middle('Uno'), before, 'Escape');
      // Arrow keys.
      await carry(hands.mouse, 'Uno', 600, 540);
      const start = await middle('Uno');
      await button(p, 'Uno').focus();
      await p.keyboard.press('ArrowLeft');
      await p.keyboard.press('Shift+ArrowLeft');
      await p.waitForTimeout(300);
      near(await middle('Uno'), { x: start.x - 17, y: start.y }, 'arrow keys');
      // Adding a tool may cover a buddy temporarily. Arrange uses the saved spots.
      const spots = [await middle('Uno'), await middle('Trooper')];
      await click(p, 'Clock & timer');
      await click(p, 'Metronome');
      await click(p, 'Whiteboard');
      // With no gap left a new tool may cover part of another, but never a pinned buddy.
      await clear('new tools', { layered: true });
      assert.equal(await p.locator('.widget:visible').count(), 4);
      await click(p, 'Arrange');
      await p.waitForTimeout(500);
      await p.mouse.move(4, 4);
      assert.equal(await p.locator('dialog[open]').count(), 0, 'Arrange fits without asking');
      await clear('Arrange');
      near(await middle('Uno'), spots[0], 'Arrange leaves room for Uno');
      near(await middle('Trooper'), spots[1], 'Arrange leaves room for Trooper');
      await verifySurface(p, 'arranged around buddies');
      await shot(p, 'arranged-around-buddies');
      // Saved with the board.
      await p.waitForTimeout(400);
      await p.reload();
      await button(p, 'Uno').waitFor();
      await p.waitForTimeout(500);
      near(await middle('Uno'), spots[0], 'saved');
      // A locked layout holds them, and they still get treats.
      await click(p, 'Lock layout');
      assert.equal(await button(p, 'Move Trooper').count(), 0);
      await button(p, 'Trooper').press('ArrowLeft');
      near(await middle('Trooper'), spots[1], 'locked');
      await click(p, 'Unlock layout');
      await button(p, 'Trooper').hover();
      const corner = button(p, 'Resize Trooper');
      assert.equal(await corner.evaluate(n => getComputedStyle(n).pointerEvents), 'auto');
      await corner.press('ArrowLeft');
      const smaller = await middle('Trooper');
      assert(smaller.w < spots[1].w);
      await p.waitForTimeout(450);
      await p.reload();
      await button(p, 'Trooper').waitFor();
      assert.equal((await middle('Trooper')).w, smaller.w);
      // Sent away and asked back, a buddy chooses for themselves.
      await click(p, 'Board menu');
      const uno = p.getByRole('checkbox', { name: 'Uno', exact: true });
      await uno.uncheck();
      await uno.check();
      await p.keyboard.press('Escape');
      await clear('chosen again');
      const phone = await middle('Trooper');
      await p.setViewportSize({ width: 800, height: 500 });
      await p.waitForTimeout(300);
      const beforeChoice = await geometry(p);
      await click(p, 'Arrange');
      const busy = p.locator('.busy-board');
      await busy.getByRole('checkbox', { name: 'Trooper' }).uncheck();
      await button(busy, 'Cancel').click();
      assert.deepEqual(await geometry(p), beforeChoice);
      await click(p, 'Arrange');
      for (const id of ['Trooper', 'Daisy', 'Uno', 'Percy'])
        await busy.getByRole('checkbox', { name: id, exact: true }).uncheck();
      await busy.getByText(/That fits!/).waitFor();
      await button(busy, 'Arrange').click();
      assert.equal(await p.locator('.widget:visible').count(), 4);
      await click(p, 'Undo Arrange');
      assert.deepEqual(await geometry(p), beforeChoice);
      await p.setViewportSize({ width: 1366, height: 792 });
      await click(p, 'Whiteboard');
      await click(p, 'Metronome');
      await click(p, 'Board menu');
      for (const id of ['Daisy', 'Uno', 'Percy'])
        await p.getByRole('checkbox', { name: id, exact: true }).uncheck();
      await p.keyboard.press('Escape');
      await p.setViewportSize({ width: 390, height: 844 });
      await p.waitForTimeout(300);
      await verifySurface(p, 'phone');
      await click(p, 'Arrange');
      await button(busy, 'Unpin everything and arrange').click();
      assert.equal(await p.locator('.widget:visible').count(), 2);
      await button(p, 'Trooper').waitFor();
      await click(p, 'Undo Arrange');
      await verifySurface(p, 'phone after Undo');
      await p.setViewportSize({ width: 1366, height: 792 });
      await p.waitForTimeout(300);
      near(await middle('Trooper'), phone, 'home after a visit to a small screen');
    });
  if (!community)
    await scenario('overview', async (p) => {
      const cast = ['Daisy', 'Trooper', 'Uno', 'Percy', 'Ollie'];
      const spots = Object.fromEntries(cast.map((id, i) => [id, { x: 0.09 + i * 0.204, y: 0.68 + (i % 2) * 0.12 }]));
      const kinds = ['tuner', 'classroom', 'picker', 'metronome', 'announcement', 'timer', 'qr', 'whiteboard'];
      const items = kinds.map((k, i) => ({
        data: tools[k].initial(),
        box: { x: (i % 4) / 4, y: Math.floor(i / 4) / 2, w: 0.24, h: 0.47 },
      }));
      const board = { version: 1, locked: false, cast, spots, items };
      await click(p, 'Board menu');
      await p.locator('input[type=file]').setInputFiles({
        name: 'Period 1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(board)),
      });
      await click(p, 'Import board');
      await p.evaluate(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          const ac = new AudioContext(), dest = ac.createMediaStreamDestination();
          const source = ac.createOscillator();
          source.connect(dest);
          source.start();
          await ac.resume();
          window.testTrack = dest.stream.getAudioTracks()[0];
          return dest.stream;
        };
      });
      await click(p, 'Start mic');
      await button(p, 'Stop mic').waitFor();
      await button(widget(p, 'timer'), 'Start').click();
      await button(widget(p, 'metronome'), 'Start').click();
      for (const [width, height] of [[1366, 626], [390, 844], [400, 650]]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(350);
        const before = await geometry(p);
        await click(p, 'Arrange');
        const dialog = p.locator('.busy-board');
        await dialog.getByRole('checkbox', { name: 'Trooper' }).uncheck();
        await dialog.getByRole('checkbox', { name: 'Metronome' }).uncheck();
        await button(dialog, 'Keep everything').click();
        await p.waitForTimeout(350);
        const bounds = await p.locator('.board-area').boundingBox();
        const rects = await p.locator('.widget:visible,.pet:visible').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().toJSON()));
        assert.equal(rects.length, items.length + cast.length);
        for (const [i, r] of rects.entries()) {
          assert(r.x >= bounds.x - 1 && r.y >= bounds.y - 1 && r.right <= bounds.x + bounds.width + 1 && r.bottom <= bounds.y + bounds.height + 1);
          assert(!rects.slice(i + 1).some(b => b.x < r.right && b.right > r.x && b.y < r.bottom && b.bottom > r.y));
        }
        assert.equal(await p.evaluate(() => window.testTrack.readyState), 'live');
        assert.match(await widget(p, 'timer').textContent(), /Pause/);
        assert.match(await widget(p, 'metronome').textContent(), /Stop/);
        if (width === 1366) {
          assert.equal(await p.locator('.tiny-tool').count(), 0);
          const metro = widget(p, 'metronome');
          await button(metro, 'Stop').click();
          await button(metro, 'Start').click();
          await button(metro, 'Stop').waitFor();
          await metro.hover();
          await button(metro, 'Enlarge').click();
          await click(p, 'Restore size');
          const cells = () => p.locator('.widget:visible,.pet:visible').evaluateAll(nodes =>
            nodes.map(n => n.getBoundingClientRect().toJSON()));
          const laptop = await cells();
          await p.setViewportSize({ width: 390, height: 844 });
          await p.locator('.board-area.stacked').waitFor();
          assert.equal(await p.locator('.tiny-tool').count(), 0);
          assert((await metro.boundingBox()).width > 340);
          await p.setViewportSize({ width, height });
          await p.locator('.board-area.stacked').waitFor({ state: 'detached' });
          await p.waitForTimeout(350);
          assert.deepEqual(await cells(), laptop);
        } else {
          await button(p, 'Enlarge Whiteboard').tap();
          await click(p, 'Restore size');
        }
        await click(p, 'Undo Arrange');
        await p.waitForTimeout(200);
        assert.deepEqual(await geometry(p), before);
      }
      await p.setViewportSize({ width: 1366, height: 626 });
      await p.waitForTimeout(350);
      await click(p, 'Arrange');
      await click(p, 'Keep everything');
      // Reload mounts tools in saved layer order. Compare each named rectangle.
      const overview = () => p.locator('.widget:visible,.pet:visible').evaluateAll(nodes =>
        Object.fromEntries(nodes.map(n => [n.ariaLabel, n.getBoundingClientRect().toJSON()])));
      await p.waitForTimeout(450);
      const saved = await overview();
      await p.reload();
      await widget(p, 'tuner').waitFor();
      await p.waitForTimeout(350);
      assert.deepEqual(await overview(), saved);
      const tuner = widget(p, 'tuner');
      await tuner.hover();
      const start = await tuner.boundingBox();
      await drag(p, tuner.locator('.move'), 45, 30);
      assert((await tuner.boundingBox()).x > start.x + 30);
      await button(tuner, 'Remove Tuner').click();
      await tuner.waitFor({ state: 'detached' });
    });
  if (!community)
    await scenario('more-tools', async p => {
      const scene = () => p.locator('.widget:visible,.pet:visible').evaluateAll(nodes =>
        nodes.map(n => n.getBoundingClientRect().toJSON()));
      for (const [width, height, arrangeBetween] of [[1366, 650], [1920, 1080], [1920, 1080, true]]) {
        await p.setViewportSize({ width, height });
        if (width === 1366) await click(p, 'Choose a starter');
        else {
          await click(p, 'Board menu');
          await click(p, 'New board');
        }
        await click(p, names.timeStarter);
        await click(p, 'Create board');
        await widget(p, 'timer').locator('.clock-now').waitFor();
        await p.waitForTimeout(350);
        const start = await scene();
        const area = await p.locator('.board-area').boundingBox();
        for (const n of [2, 4]) {
          for (const kind of n === 2 ? ['Announcement'] : ['Metronome', 'Whiteboard']) await click(p, kind);
          const before = await scene();
          assert.equal(before.length, n + 6);
          await click(p, 'Arrange');
          const after = await scene();
          assert.equal(after.length, n + 6);
          const used = after.slice(6).reduce((sum, r) => sum + r.width * r.height, 0);
          assert(Math.abs(used / (area.width * area.height) - n / (n + 1)) < 0.06);
          assert(after.slice(0, 6).every(r => r.width >= 60 && r.width === after[0].width));
          await click(p, 'Undo Arrange');
          assert.deepEqual(await scene(), before);
          if (n === 2 && !arrangeBetween) continue; // Add the next tools to the original starter layout.
          await click(p, 'Arrange');
          await click(p, 'Arrange');
          assert.deepEqual(await scene(), after);
        }
        await button(p, 'Resize Uno').press('ArrowLeft');
        const manual = await button(p, 'Uno').boundingBox();
        for (const n of [4, 2]) {
          if (n === 2) {
            await click(p, 'Whiteboard');
            await click(p, 'Metronome');
          }
          await click(p, 'Arrange');
          assert.equal((await scene()).length, n + 6);
          assert.deepEqual(await button(p, 'Uno').boundingBox(), manual);
          const mixed = await scene();
          await click(p, 'Arrange');
          assert.deepEqual(await scene(), mixed);
        }
        await click(p, 'Announcement');
        await click(p, 'Arrange');
        assert.deepEqual(await button(p, 'Uno').boundingBox(), manual);
        assert.equal(await button(p, 'Move Uno').getAttribute('aria-pressed'), 'true');
        await button(p, 'Move Uno').press('Space');
        await click(p, 'Arrange');
        assert.equal((await scene())[1].width, start[1].width);
      }
    });
  if (!community) await scenario('pinned-additions', async p => {
    await p.setViewportSize({ width: 1366, height: 650 });
    const card = (kind, x, y, w, h) => ({ data: tools[kind].initial(), box: { x, y, w, h } });
    const board = {
      version: 1, locked: false, cast: ['Uno', 'Percy'],
      spots: { Uno: { x: 0.065, y: 0.76 }, Percy: { x: 0.925, y: 0.76 } },
      items: [card('announcement', 0, 0, .34, .45), card('timer', .66, 0, .34, .55),
        card('picker', .14, .50, .20, .47), { ...card('metronome', .36, .24, .28, .52), pinned: true }],
    };
    const load = async name => {
      await click(p, 'Board menu');
      await p.locator('input[type=file]').setInputFiles({
        name: name + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(board)),
      });
      await click(p, 'Import board');
      await p.getByRole('button', { name: 'Board menu' }).filter({ hasText: name }).waitFor();
      await widget(p, 'metronome').waitFor();
    };
    const scene = () => p.locator('.widget:visible,.pet:visible').evaluateAll(ns =>
      Object.fromEntries(ns.map(n => [n.dataset.kind || n.ariaLabel, n.getBoundingClientRect().toJSON()])));
    await load('Period 1');
    const start = await scene();
    assert.equal(Object.keys(start).length, 6);
    const bounds = await p.locator('.board-area').boundingBox();
    for (const kind of ['whiteboard', 'tuner', 'classroom', 'ticket', 'qr']) {
      const before = await scene();
      await pressTool(p, tools[kind].name);
      if (kind === 'qr') {
        await click(p, 'QR code');
        await p.getByLabel('Link', { exact: true }).fill('https://tuno.cc/notes/');
        await click(p, 'Done');
      }
      const after = await scene(), r = after[kind];
      assert.deepEqual(after, { ...before, [kind]: r });
      assert(r.left >= bounds.x - 1 && r.top >= bounds.y - 1 &&
        r.right <= bounds.x + bounds.width + 1 && r.bottom <= bounds.y + bounds.height + 1);
      assert.equal(await p.locator('.board-area.stacked').count(), 0);
      assert(await widget(p, kind).locator('.move').isEnabled());
      assert.equal(await widget(p, kind).locator('.widget-head').evaluate(n => n.inert), false);
      for (const fixed of [start.Uno, start.Percy, start.metronome])
        assert(r.right <= fixed.left + 1 || r.left >= fixed.right - 1 || r.bottom <= fixed.top + 1 || r.top >= fixed.bottom - 1);
      if (kind === 'whiteboard') {
        await click(p, 'Arrange');
        const arranged = await scene();
        assert.notDeepEqual(arranged, after);
        for (const key of ['Uno', 'Percy', 'metronome']) assert.deepEqual(arranged[key], start[key]);
        await click(p, 'Undo Arrange');
        assert.deepEqual(await scene(), after);
        await pressTool(p, 'Whiteboard');
        assert.deepEqual(await scene(), start);
        await pressTool(p, 'Whiteboard');
        assert.deepEqual(await scene(), after);
      }
    }
    const full = await scene();
    await click(p, 'Arrange');
    const busy = p.locator('.busy-board');
    if (await busy.count()) await button(busy, 'Keep everything').click();
    await click(p, 'Undo Arrange');
    assert.deepEqual(await scene(), full);
    await p.waitForTimeout(450);
    await p.reload();
    await widget(p, 'qr').waitFor();
    assert.deepEqual(await scene(), full);
    await p.setViewportSize({ width: 1920, height: 1080 });
    await p.waitForTimeout(300);
    assert.equal(Object.keys(await scene()).length, 11);
    await p.setViewportSize({ width: 1366, height: 650 });
    await p.waitForTimeout(300);
    assert.deepEqual(await scene(), full);
    board.items.push({ ...card('whiteboard', 0, 0, .44, .5), auto: true });
    await load('Period 2');
    assert.deepEqual(await scene(), { ...start, whiteboard: full.whiteboard });
    await click(p, 'Board menu');
    await button(p, 'Switch to Period 1').press('Enter');
    await widget(p, 'qr').waitFor();
    assert.deepEqual(await scene(), full);
    await widget(p, 'tuner').locator('.remove').press('Enter');
    const { tuner, ...rest } = full;
    assert.deepEqual(await scene(), rest);
    // A card that clips a pinned buddy leaves the rest of it alone. One that covers it lets it show through.
    board.items = [card('metronome', .36, .24, .28, .52), card('picker', .08, .5, .2, .47)];
    await load('Period 3');
    assert.deepEqual((await scene()).Uno, start.Uno);
    assert.equal(await p.locator('.over-card').count(), 0);
    await p.mouse.move(start.Uno.left + 25, start.Uno.top + 90);
    await button(p, 'Move Uno').click({ trial: true });
    board.items = [card('metronome', .36, .24, .28, .52), card('picker', 0, .5, .2, .47)];
    await load('Period 4');
    assert.deepEqual((await scene()).Uno, start.Uno);
    assert.equal(await p.locator('.over-card').count(), 1);
  });
  for (const setup of ['tool', 'moved', 'legacy']) await scenario('add-' + setup, async p => {
    await p.setViewportSize({ width: 1366, height: 650 });
    if (setup === 'legacy') {
      await click(p, 'Board menu');
      const old = { version: 1, locked: false, cast: ['Uno'], spots: { Uno: { x: 0.5, y: 0.5 } }, items: [] };
      await p.locator('input[type=file]').setInputFiles({
        name: 'Period 1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)),
      });
      await click(p, 'Import board');
      await p.waitForFunction(() => document.querySelector('.visitor .pet-handle[aria-pressed=true]'));
      assert.equal(await button(p, 'Move ' + names.character).getAttribute('aria-pressed'), 'true');
    }
    if (setup === 'moved') {
      await button(p, 'Move ' + names.character).press('ArrowRight');
      if (!community) await button(p, 'Move Percy').press('ArrowLeft');
    }
    await click(p, 'Announcement');
    if (setup === 'tool') {
      await click(p, 'Arrange');
      await button(p, 'Move Announcement with arrow keys').press('Space');
    }
    const saved = async () => {
      await click(p, 'Board menu');
      await click(p, 'Files & backup');
      await click(p, 'Download board');
      const download = p.waitForEvent('download');
      await click(p, 'Download');
      const board = JSON.parse(await readFile(await (await download).path(), 'utf8'));
      await p.keyboard.press('Escape');
      return board;
    };
    const original = await saved();
    const kinds = ['announcement', 'metronome', 'whiteboard', 'timer', 'tuner', 'picker', 'classroom', 'ticket', 'qr'];
    for (const [i, kind] of kinds.entries()) {
      if (i) await pressTool(p, tools[kind].name);
      if (kind === 'qr') {
        await click(p, 'QR code');
        await p.getByLabel('Title', { exact: true }).fill('Period 1');
        await p.getByLabel('Link', { exact: true }).fill('https://tuno.cc/notes/');
        await click(p, 'Done');
      }
      assert.equal(await p.locator('dialog[open]').count(), 0, kind);
      const visible = await p.locator('.widget:visible').evaluateAll(ns => ns.map(n => n.dataset.kind));
      assert.deepEqual(visible.sort(), kinds.slice(0, i + 1).sort());
    }
    const full = await saved();
    assert.deepEqual(full.spots, original.spots);
    assert.deepEqual(full.items.find(i => i.data.kind === 'announcement'), original.items[0]);
  });
  for (const [width, height] of [[390, 844], [400, 650]]) await scenario('phone-pins-' + width, async p => {
    await p.setViewportSize({ width, height });
    if (!community) {
      await click(p, 'Board menu');
      await p.getByRole('checkbox', { name: 'Percy', exact: true }).uncheck();
      await p.keyboard.press('Escape');
    }
    await pressTool(p, 'Announcement');
    await click(p, 'Arrange');
    const pet = button(p, names.character), grip = button(p, 'Move ' + names.character);
    const busy = p.locator('.busy-board'), stack = p.locator('.board-area.stacked');
    const home = await pet.boundingBox();
    await pet.tap();
    await grip.tap();
    await grip.tap();
    assert.equal(await grip.getAttribute('aria-pressed'), 'true');
    await pressTool(p, 'Metronome');
    await stack.waitFor();
    const before = await geometry(p);
    for (const action of ['Cancel', 'Unpin everything and arrange', 'Keep everything']) {
      await click(p, 'Arrange');
      await busy.getByText(/Pins leave too little room/).waitFor();
      await button(busy, action).tap();
      if (action !== 'Cancel') {
        await pet.waitFor();
        assert.equal(await stack.count(), 0);
        assert.equal(await grip.getAttribute('aria-pressed'), 'false');
        assert.equal(await p.locator('.widget:visible').count(), 2);
        await click(p, 'Undo Arrange');
      }
      await stack.waitFor();
      assert.deepEqual(await geometry(p), before);
    }
    await pressTool(p, 'Metronome');
    await pet.waitFor();
    assert.deepEqual(await pet.boundingBox(), home);
    assert.equal(await grip.getAttribute('aria-pressed'), 'true');
    await grip.press('Enter');
    await p.setViewportSize({ width: 1366, height: 650 });
    await p.waitForTimeout(300);
    await pressTool(p, 'Metronome');
    await click(p, 'Arrange');
    const tool = widget(p, 'announcement');
    await tool.locator('.move').press('Space');
    const pinned = await tool.boundingBox();
    await p.setViewportSize({ width, height });
    await stack.waitFor();
    await click(p, 'Arrange');
    await button(busy, 'Unpin everything and arrange').tap();
    await pet.waitFor();
    assert.equal(await tool.locator('.move').getAttribute('aria-pressed'), 'false');
    await click(p, 'Undo Arrange');
    await stack.waitFor();
    await p.setViewportSize({ width: 1366, height: 650 });
    await p.waitForTimeout(300);
    assert.deepEqual(await tool.boundingBox(), pinned);
    assert.equal(await tool.locator('.move').getAttribute('aria-pressed'), 'true');

    // A third tool still needs the scrolling view even without pins.
    await tool.locator('.move').press('Space');
    await grip.press('Enter');
    await p.setViewportSize({ width, height });
    await stack.waitFor();
    await pressTool(p, 'Whiteboard');
    await click(p, 'Arrange');
    assert.equal(await busy.count(), 0);
    assert.equal(await stack.count(), 1);
    assert.equal(await p.locator('.widget:visible').count(), 3);
  });
  await scenario('pin-grips', async p => {
    await click(p, 'Announcement');
    const pet = button(p, names.character), tool = widget(p, 'announcement');
    for (const [thing, grip] of [[tool, tool.locator('.move')], [pet, button(p, 'Move ' + names.character)]]) {
      await thing.hover();
      const state = () => grip.getAttribute('aria-pressed');
      const mark = () => grip.locator('path').last().getAttribute('d');
      const dots = await mark(), start = await thing.boundingBox();
      assert.equal(await state(), 'false');
      await grip.dblclick();
      assert.equal(await state(), 'true');
      assert.notEqual(await mark(), dots);
      assert.deepEqual(await thing.boundingBox(), start);
      assert.match(await grip.getAttribute('aria-description'), /Pinned.*unpin/);
      const r = await grip.boundingBox();
      const tap = () => p.touchscreen.tap(r.x + Math.min(18, r.width / 2), r.y + r.height / 2);
      await tap();
      await tap();
      assert.equal(await state(), 'false');
      assert.equal(await mark(), dots);
      assert.deepEqual(await thing.boundingBox(), start);
      assert.equal(await p.evaluate(() => visualViewport.scale), 1);
      if (!community) assert.notEqual(await pet.locator('.uno').getAttribute('data-pose'), 'catch');
      await tap();
      await p.locator('.board-hint:popover-open').filter({ hasText: 'Double-tap to pin' }).waitFor();
      await thing.hover();
      await grip.click();
      await p.waitForTimeout(520);
      await grip.click();
      assert.equal(await state(), 'false');
      await grip.press('Enter');
      assert.equal(await state(), 'true');
      await grip.press('Space');
      assert.equal(await state(), 'false');
      await grip.press('Enter');
      await grip.click();
      await drag(p, grip, 45, 0);
      assert.equal(await state(), 'true');
      assert.notDeepEqual(await thing.boundingBox(), start);
      await grip.press('Space');
      await grip.press('ArrowLeft');
      assert.equal(await state(), String(thing === pet));
    }
    await click(p, 'Lock layout');
    assert(await tool.locator('.move').isDisabled());
    assert.equal(await button(p, 'Move ' + names.character).count(), 0);
    await click(p, 'Unlock layout');
    assert.equal(await button(p, 'Move ' + names.character).getAttribute('aria-pressed'), 'true');
  });
  await scenario('pins', async p => {
    await p.setViewportSize({ width: 1366, height: 650 });
    if (!community) {
      await click(p, 'Board menu');
      await p.getByRole('checkbox', { name: 'Percy', exact: true }).uncheck();
      await p.keyboard.press('Escape');
    }
    const pet = button(p, names.character), dogPin = button(p, 'Move ' + names.character);
    const tool = widget(p, 'announcement'), toolPin = button(p, 'Move Announcement with arrow keys');
    const state = async () => p.locator('.widget:visible,.pet:visible').evaluateAll(nodes =>
      Object.fromEntries(nodes.map(n => [n.ariaLabel, n.getBoundingClientRect().toJSON()])));
    await click(p, 'Arrange');
    assert((await pet.boundingBox()).height > 440);
    await click(p, 'Undo Arrange');
    await click(p, 'Announcement');
    await click(p, 'Arrange');
    const board = await p.locator('.board-area').boundingBox();
    const half = await state();
    assert(Math.abs(half.Announcement.width / board.width - 0.5) < 0.02);
    assert(Math.abs(half[names.character].height - board.height) < 2);
    await click(p, 'Arrange');
    assert.deepEqual(await state(), half);
    await click(p, 'Metronome');
    await click(p, 'Arrange');
    const thirds = await state();
    for (const key of ['Announcement', 'Metronome'])
      assert(Math.abs(thirds[key].width * thirds[key].height / (board.width * board.height) - 1 / 3) < 0.04);
    assert(Math.abs(thirds[names.character].width / board.width - 1 / 3) < 0.02);
    await dogPin.press('Space');
    assert.equal(await dogPin.getAttribute('aria-pressed'), 'true');
    await click(p, 'Arrange');
    assert.deepEqual((await state())[names.character], thirds[names.character]);
    await click(p, 'Undo Arrange');
    assert.deepEqual(await state(), thirds);
    await dogPin.press('Enter');
    assert.equal(await dogPin.getAttribute('aria-pressed'), 'false');
    await button(p, 'Resize ' + names.character).press('ArrowLeft');
    assert.equal(await dogPin.getAttribute('aria-pressed'), 'true');
    await tool.hover();
    await toolPin.dblclick();
    await tool.locator('.resize').press('ArrowLeft');
    assert.equal(await toolPin.getAttribute('aria-pressed'), 'true');
    await p.waitForTimeout(450);
    const manual = await state();
    await p.reload();
    await tool.waitFor();
    await p.waitForTimeout(300);
    assert.equal(await toolPin.getAttribute('aria-pressed'), 'true');
    assert.equal(await dogPin.getAttribute('aria-pressed'), 'true');
    await click(p, 'Arrange');
    for (const key of ['Announcement', names.character]) assert.deepEqual((await state())[key], manual[key]);
    await click(p, 'Undo Arrange');
    assert.deepEqual(await state(), manual);
    await toolPin.press('Space');
    await tool.locator('.resize').press('ArrowLeft');
    assert.equal(await toolPin.getAttribute('aria-pressed'), 'false');
    // Version 1 boards before pins had only manually saved buddy spots.
    const older = { version: 1, locked: false, cast: ['Uno'], spots: { Uno: { x: 0.85, y: 0.6 } },
      items: [{ data: tools.announcement.initial(), box: { x: 0, y: 0, w: 0.4, h: 0.55 } }] };
    await click(p, 'Board menu');
    await p.locator('input[type=file]').setInputFiles({
      name: 'Period 1.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(older)),
    });
    await click(p, 'Import board');
    await widget(p, 'metronome').waitFor({ state: 'detached' });
    assert.equal(await dogPin.getAttribute('aria-pressed'), 'true');
    assert.equal(await toolPin.getAttribute('aria-pressed'), 'false');
    const oldPet = await pet.boundingBox();
    await toolPin.press('Space');
    const oldTool = await tool.boundingBox();
    await click(p, 'Metronome');
    await click(p, 'Arrange');
    assert.deepEqual(await pet.boundingBox(), oldPet);
    assert.deepEqual(await tool.boundingBox(), oldTool);
    await click(p, 'Undo Arrange');
    // Two overlapping pinned tools require consent. Undo restores both pins.
    const grip = widget(p, 'metronome').locator('.move');
    await widget(p, 'metronome').hover();
    await grip.press('ArrowLeft');
    await grip.press('ArrowUp');
    await button(p, 'Move Metronome with arrow keys').press('Space');
    const crowded = await state();
    for (const action of ['Unpin everything and arrange', 'Keep everything']) {
      await click(p, 'Arrange');
      await p.locator('.busy-board').getByText(/Pins leave too little room/).waitFor();
      await click(p, action);
      assert.equal(await toolPin.getAttribute('aria-pressed'), 'false');
      assert.equal(await dogPin.getAttribute('aria-pressed'), 'false');
      await click(p, 'Undo Arrange');
      assert.deepEqual(await state(), crowded);
      assert.equal(await toolPin.getAttribute('aria-pressed'), 'true');
      assert.equal(await dogPin.getAttribute('aria-pressed'), 'true');
    }
  });
  await scenario('solo', async p => {
    const count = community ? 1 : 6;
    const pet = p.locator('.pet:visible').first();
    const scene = () => p.locator('.widget:visible,.pet:visible').evaluateAll(nodes =>
      nodes.map(n => n.getBoundingClientRect().toJSON()));
    await p.setViewportSize({ width: 1366, height: 650 });
    await click(p, 'Choose a starter');
    await click(p, names.timeStarter);
    await click(p, 'Create board');
    await widget(p, 'timer').locator('.clock-now').waitFor();
    await p.waitForTimeout(350);
    const original = await scene();
    assert.equal(original.length, count + 1);
    await click(p, 'Arrange');
    assert.deepEqual(await scene(), original);
    await button(p, 'Resize ' + names.character).press('ArrowLeft');
    await p.waitForTimeout(400);
    const resized = await pet.boundingBox();
    assert(resized.width < original[0].width);
    await p.reload();
    await pet.waitFor();
    await p.waitForTimeout(300);
    const manual = await scene();
    await click(p, 'Arrange');
    assert.deepEqual(await pet.boundingBox(), resized);
    assert.equal((await scene()).length, count + 1);
    await click(p, 'Undo Arrange');
    assert.deepEqual(await scene(), manual);
    await click(p, 'Board menu');
    await click(p, 'New board');
    await click(p, 'Create board');
    await p.locator('.welcome').waitFor();
    await click(p, 'Announcement');
    const before = await scene();
    await click(p, 'Arrange');
    const arranged = await scene();
    assert.equal(arranged.length, community ? 2 : 3);
    assert.notDeepEqual(arranged, before);
    await click(p, 'Undo Arrange');
    assert.deepEqual(await scene(), before);
    await click(p, 'Arrange');
    await click(p, 'Arrange');
    assert.deepEqual(await scene(), arranged);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(300);
    await click(p, 'Arrange');
    assert.equal((await scene()).length, arranged.length);
    assert.equal(await p.locator('.board-area.stacked').count(), 0);
  });
  await scenario('welcome', async (p) => {
    const hint = p.locator('.welcome');
    const starter = button(p, 'Choose a starter');
    for (const action of ['click', 'tap', 'Space', 'Enter']) {
      await starter.hover();
      await starter.focus();
      await p.keyboard.press('Tab');
      assert(await hint.isVisible());
      if (action === 'click') await starter.click();
      else if (action === 'tap') await starter.tap();
      else await starter.press(action);
      await p.locator('.new-board[open]').waitFor();
      assert(await p.locator('.new-board :focus').count());
      await p.keyboard.press('Escape');
      assert(await button(p, 'Board menu').evaluate(n => n === document.activeElement));
      await hint.waitFor({ state: 'hidden' });
      await p.reload();
      await hint.waitFor();
    }
    await p.mouse.click(30, 100);
    await hint.waitFor({ state: 'hidden' });
    await click(p, 'Announcement');
    await widget(p, 'announcement').hover();
    await click(p, 'Remove Announcement');
    assert(await hint.isHidden());
    await p.setViewportSize({ width: 1366, height: 650 });
    const touch = engine === 'chromium' ? await p.context().newCDPSession(p) : undefined;
    for (const finger of touch ? [false, true] : [false]) {
      await p.emulateMedia({ reducedMotion: finger ? 'reduce' : 'no-preference' });
      await p.reload();
      await hint.waitFor();
      const pet = p.locator('.pet:visible').first();
      const grip = pet.locator('..').locator('.pet-handle').first();
      await pet.focus();
      await p.keyboard.press('Tab');
      const start = await pet.boundingBox(), handle = await grip.boundingBox(), card = await hint.boundingBox();
      const x = handle.x + 22, y = handle.y + 22;
      const dx = Math.round(card.x + card.width / 2 - start.x - start.width / 2);
      const dy = Math.round(card.y + card.height / 2 - start.y - start.height / 2);
      const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      if (finger) await send('touchStart', x, y);
      else {
        await p.mouse.move(x, y);
        await p.mouse.down();
      }
      assert(await hint.evaluate(n => n.inert));
      assert.deepEqual(await pet.boundingBox(), start);
      for (let step = 1; step <= 6; step++) {
        const a = x + dx * step / 6, b = y + dy * step / 6;
        if (finger) await send('touchMove', a, b);
        else await p.mouse.move(a, b);
        assert(await pet.evaluate(n => {
          const r = n.getBoundingClientRect();
          return n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }));
      }
      if (finger) await send('touchEnd');
      else await p.mouse.up();
      await hint.waitFor({ state: 'hidden' });
      await p.waitForTimeout(250);
      const end = await pet.boundingBox();
      assert(Math.hypot(end.x - start.x - dx, end.y - start.y - dy) <= 1, JSON.stringify({ start, end, dx, dy }));
      // A placed buddy also keeps the welcome card away after reopening.
      await p.waitForTimeout(300);
      await p.reload();
      await pet.waitFor();
      assert(await hint.isHidden());
      if (!finger && touch) {
        await click(p, 'Board menu');
        await click(p, 'New board');
        await click(p, 'Create board');
        await hint.waitFor();
      }
    }
  });
  await scenario('alignment', async (p) => {
    await three(p);
    const timer = widget(p, 'timer'),
      metro = widget(p, 'metronome');
    await verifySurface(p, 'three tools');
    const original = await timer.boundingBox();
    await timer.hover();
    await drag(p, timer.locator('.move'), -196, 240);
    // Let go a few pixels off the edge that lines up under its old place.
    const below = original.y + original.height + 12 - (await timer.boundingBox()).y;
    await drag(p, timer.locator('.move'), 193, below - 4, async () => {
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
    // Snapping is always on. Alt skips it for one move.
    await timer.hover();
    await p.keyboard.down('Alt');
    await drag(p, timer.locator('.move'), -4, -4);
    await p.keyboard.up('Alt');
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
    // The metronome covers it. The dock brings it forward.
    await click(p, 'Clock & timer');
    assert.equal(await timer.evaluate((n) => n.style.zIndex), '4');
    await p.mouse.move(4, 4);
    const before = await geometry(p);
    await shot(p, 'before-arrange');
    await click(p, 'Arrange');
    await wait(p, 1100);
    await verifySurface(p, 'Arrange with music');
    const arranged = await geometry(p);
    assert.notDeepEqual(arranged, before);
    await p.mouse.move(4, 4);
    await shot(p, 'arranged');
    await click(p, 'Undo Arrange');
    await wait(p, 1200);
    assert.deepEqual(await geometry(p), before);
    await click(p, 'Arrange');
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
    const tray = await openTray(p);
    assert((await button(tray, 'Arrange').isDisabled()) && (await button(tray, 'Undo Arrange').isDisabled()));
    await closeTray(p);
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
    await p.getByLabel('Link', { exact: true }).fill('https://tuno.cc/notes/');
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
      await verifySurface(p, id, { allowOverlap: id === 'inner' });
      if (id === 'inner') assert.equal(await p.locator('.board-area.stacked').count(), 0);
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
    await click(p, 'All tools');
    await click(p, 'Add another Clock & timer');
    await click(p, 'Tuner');
    assert.deepEqual((await geometry(p)).slice(0, before.length), before);
    await verifySurface(p, 'overflow', { allowOverlap: true });
    await click(p, 'Arrange');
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
      await button(p, 'Clock & timer').tap();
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
      await click(p, 'Lock layout');
      await button(timer, 'Pause').tap();
      await button(timer, 'Resume').waitFor();
      assert.deepEqual(await timer.boundingBox(), after);
    });
} finally {
  await browser.close();
  await host.close();
}
