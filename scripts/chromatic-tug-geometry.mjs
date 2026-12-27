// Needs a build with Chromatic Tug open: see `tugHost`. Measure the actual SVGs in viewport coordinates.
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { notesMode, expandRange as openRange } from './notes-setup-helpers.mjs';

const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch(), host = await tugHost();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(3500);
  // Track listener identity across mounts without counting the application's own listeners.
  await page.addInitScript(() => {
    const visible = new Set(), motion = new Set();
    for (const [method, operation] of [['addEventListener', 'add'], ['removeEventListener', 'delete']]) {
      const original = EventTarget.prototype[method];
      EventTarget.prototype[method] = function(type, fn, options) {
        if (this === document && type === 'visibilitychange') visible[operation](fn);
        if (this instanceof MediaQueryList && type === 'change' && this.media.includes('reduced-motion'))
          motion[operation](fn);
        return original.call(this, type, fn, options);
      };
    }
    window.listenerCounts = () => [visible.size, motion.size];
  });
  await page.goto(host.origin + '/notes/?theme=sunny');
  await notesMode(page, 'Practice');
  const dialog = page.locator('.chromatic-tug:modal');
  const button = name => dialog.getByRole('button', { name, exact: true });
  const field = name => dialog.getByLabel(name, { exact: true });
  const handle = dialog.locator('.tug-handle');
  const open = async () => { await openRange(page); await handle.waitFor(); };
  const close = async name => { await button(name).click(); await dialog.waitFor({state:'hidden'}); };
  async function geometry(n) {
    assert.equal(await field('Range size').inputValue(), String(n));
    assert.equal(await handle.locator('text').textContent(), String(n));
    assert.equal(await button(String(n)).getAttribute('aria-pressed'), 'true');
    await page.waitForFunction(() => {
      const yard = document.querySelector('.chromatic-tug:modal .tug-yard');
      const center = selector => {
        const box = yard.querySelector(selector).getBoundingClientRect();
        return box.left + box.width / 2;
      };
      return Math.abs(center('.tug-handle') - center('.tug-marks [aria-pressed=true]')) < 1;
    });
    const distances = await dialog.evaluate(d => {
      const path = d.querySelector('.rope > path');
      const point = at => path.getPointAtLength(at).matrixTransform(path.getScreenCTM());
      const anchor = (selector, x, y) => new DOMPoint(x,y).matrixTransform(d.querySelector(selector).getScreenCTM());
      const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
      // Percy bites at the end of the short braid inside his portrait.
      return [distance(point(0), anchor('.tug-handle svg > g', -28, 0)),
        distance(point(path.getTotalLength()), anchor('.head > g', 328, 189))];
    });
    assert.ok(distances[0] < 1.5 && distances[1] < 3, 'Knot and mouth errors in px ' + distances);
  }
  await open();
  await button('↻ Reset').click();
  await button('8').click();
  await geometry(8);
  await close('Apply');
  await open();
  await geometry(8);
  await close('Cancel');
  await page.reload();
  await notesMode(page, 'Practice');
  await open();
  await button('22').click();
  await geometry(22);
  await close('Cancel');
  await open();
  await geometry(8);
  await button('5').click();
  await geometry(5);
  await close('Cancel');
  await open();
  // A pull is one undo step, including when it is the first edit after opening.
  for (const dy of [0, -36]) {
    const box = await handle.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const scroll = await dialog.evaluate(node => node.scrollTop);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 78, y + dy, { steps: 5 });
    await page.mouse.up();
    await geometry(5);
    assert.equal(await dialog.evaluate(node => node.scrollTop), scroll);
    assert.ok(await button('↶ Undo').isEnabled(), 'First pull enables Undo');
    await button('↶ Undo').click();
    await geometry(8);
  }
  const mounted = await page.evaluate(() => window.listenerCounts());
  for (const n of [12, 15, 5]) {
    await close('Cancel');
    assert.deepEqual(await page.evaluate(() => window.listenerCounts()), mounted, "The same live editor stays mounted inline");
    await open();
    await geometry(8);
    assert.deepEqual(await page.evaluate(() => window.listenerCounts()), mounted);
    await button(String(n)).click();
    await geometry(n);
  }
  // Count actual writes to the outline in each display frame after repeated opens.
  const writes = await dialog.locator('.rope > path').first().evaluate(async path => {
    let count = 0;
    const observer = new MutationObserver(records => { count += records.length; });
    observer.observe(path, {attributes:true, attributeFilter:['d']});
    const frames = [];
    for (let i = 0; i < 16; ++i) {
      await new Promise(requestAnimationFrame);
      frames.push(count);
      count = 0;
    }
    observer.disconnect();
    return frames;
  });
  assert.equal(Math.max(...writes), 1, 'One running scene after repeated opens');
  await handle.press('ArrowRight');
  assert.equal(await field('Range size').inputValue(), '6');
  await handle.hover();
  await page.mouse.wheel(0, 90);
  await page.waitForFunction(() => document.querySelector('.tug-handle text').textContent === '5');
  await geometry(5);
  await field('Activity').selectOption('play');
  await field('Part').selectOption('trumpet-bb');
  await button('15').click();
  await geometry(15);
  await field('Activity').selectOption('read');
  await field('Part').selectOption('alto');
  await button('5').click();
  await geometry(5);
  await button('Last range').click();
  await geometry(8);
  await button('↻ Reset').click();
  await geometry(5);
  await button('↶ Undo').click();
  await geometry(8);
  await dialog.locator('.tug-presets').click();
  await page.locator('.range-picker-dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await dialog.locator('.tug-presets:focus').waitFor();
  await button('12').click();
  await geometry(12);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await close('Cancel');
  await open();
  await geometry(8);
  await button('Edit notes').tap();
  const color = async expected => {
    assert.equal(await dialog.locator('.tug-yard.edited').count(), Number(expected));
  };
  const start = field('Starting pitch');
  await color(false);
  await button('F♯').tap();
  await color(true);
  await start.selectOption('G4');
  await color(false);
  await button('F♮').tap();
  await color(true);
  await button('F♮').tap();
  await color(false);
  await start.selectOption('F4');
  await color(true);
  await button('Use notes in key').tap();
  await color(false);
  await button('B♮').tap();
  await color(true);
  await button('Use notes in key').tap();
  await button('G').tap();
  await color(false);
  await button('Use notes in key').tap();
  await start.selectOption('Db4');
  await color(false);
  await start.selectOption('F4');
  await button('D♯').tap();
  await color(true);
  await button('5').tap();
  await color(false);
  await button('8').tap();
  await color(true);
  await button('Use notes in key').tap();
  await button('Done').tap();
  for (const theme of ['under', 'wonderland', 'sunny']) {
    await page.evaluate(newValue => window.dispatchEvent(new StorageEvent('storage', {
      key: 'tuno.theme.v1', newValue,
    })), theme);
    await page.waitForFunction(id => document.documentElement.dataset.theme === id, theme);
    await geometry(8);
  }
  await field('Answer method').selectOption('names');
  async function checkFit() {
    const layout = await dialog.evaluate(d => {
      const box = selector => d.querySelector(selector).getBoundingClientRect();
      const grip = box('.tug-handle'), footer = box('.tug-actions'), yard = box('.tug-yard');
      return {
        overflow: d.scrollHeight - d.clientHeight,
        clear: grip.bottom <= Math.min(innerHeight, yard.bottom, footer.top < yard.top ? innerHeight : footer.top),
      };
    });
    assert.ok(layout.overflow <= 1 && layout.clear, JSON.stringify({ ...page.viewportSize(), ...layout }));
  }
  for (const [width,height] of [[1366,768],[1366,650],[1280,720],[1024,768],[390,844],[844,390],[740,360]]) {
    await page.setViewportSize({width,height});
    await button('22').tap();
    await geometry(22);
    await checkFit();
    await button('Edit notes').tap();
    await button('F♯').tap();
    await color(true);
    await geometry(22);
    await checkFit();
    const pitches = await dialog.locator('.queue-note').evaluateAll(notes => notes.map(n => n.dataset.pitch));
    assert.equal(pitches.at(-1), 'F♯7');
    assert.ok(pitches.length >= 8 && pitches.length < 26);
    for (const target of [button('F♯'), handle, button('Apply')]) await target.tap({trial:true});
    await button('Use notes in key').tap();
    await button('Done').tap();
    await geometry(22);
    await button('8').tap();
    await geometry(8);
    console.log(width, height, pitches.length, 'displayed notes, both layouts passed');
  }
  assert.deepEqual(errors, []);
  console.log('Tug geometry, lifecycle and chromatic feedback passed.');
} finally {
  await browser.close(); await host.close();
}
