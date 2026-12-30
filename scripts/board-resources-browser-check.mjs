import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { isTrayAction, pressInTray } from './board-press.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium',
  browser = await { chromium, firefox }[engine].launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 650 }, hasTouch: true });
const p = await ctx.newPage(),
  out = process.env.BOARD_CAPTURE || 'dist/validation/resources-' + engine;
await mkdir(out, { recursive: true });
const button = (name, root = p) => root.getByRole('button', { name, exact: true });
const click = async (name, root) => (!root && isTrayAction(name) ? pressInTray(p, name) : button(name, root).click());
const field = (name) => p.getByLabel(name, { exact: true }).last();
const shot = async (id) => {
  await p.mouse.move(2, 2);
  await p.evaluate(() => document.fonts.ready);
  if (savesPictures()) await p.waitForTimeout(250);
  const options = { path: out + '/' + id + '.png' };
  await (/^fail/i.test(id) ? p.screenshot(options) : reviewScreenshot(p, options));
};
const widgets = p.locator('[data-kind=qr]');
const goto = (theme) => p.goto(new URL('/board/?theme=' + theme, host.url).href);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(6000);
let requests = 0;
const provider = 'https://www.youtube-nocookie.com/**';
const fixture = (route) => {
  requests++;
  return route.fulfill({
    contentType: 'text/html',
    headers: requests === 1 ? { 'X-Frame-Options': 'DENY' } : {},
    body: '<button>Play test clip</button><video muted></video><script>const c=document.createElement("canvas"),v=document.querySelector("video");v.srcObject=c.captureStream();setInterval(()=>c.getContext("2d").fillRect(0,0,100,100),50);document.querySelector("button").onclick=()=>v.play()</script>',
  });
};
await ctx.route(provider, fixture);
try {
  await goto('sunny');
  await click('Resources');
  assert(await field('Link').evaluate((node) => node === document.activeElement));
  await p.keyboard.press('Escape');
  assert.equal(await widgets.count(), 0);
  await click('Resources');
  const paste = async (text) =>
    field('Link').evaluate((node, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);
      // Firefox discards clipboardData passed to the synthetic event constructor.
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });
      node.dispatchEvent(event);
    }, text);
  await paste('https://example.org/ javascript:alert(1)');
  assert.equal(await field('Link').inputValue(), '');
  await paste(' youtu.be/abcdefghijk\nhttp://example.org/music.pdf ');
  assert.equal(await field('Link').inputValue(), 'https://youtu.be/abcdefghijk');
  assert.equal(await button('Embed').getAttribute('aria-pressed'), 'true');
  await field('Collection title').fill('Today’s resources');
  await field('Title').fill('Reference recording');
  await click('2. example.org');
  assert(await button('Embed').isDisabled());
  assert.equal(await field('Link').inputValue(), 'https://example.org/music.pdf');
  await field('Title').fill('Concert music');
  await click('Add link');
  await field('Link').fill(' Example.org/practice ');
  await field('Link').press('Tab');
  assert.equal(await field('Link').inputValue(), 'https://example.org/practice');
  await field('Title').fill('Sight reading');
  await p.locator('summary').getByText('Options', { exact: true }).click();
  await field('Icon').selectOption('Music');
  await button('Move up').press('Enter');
  await click('Duplicate');
  await click('Remove');
  await shot('editor');
  await click('Done');
  assert.equal(await p.locator('.resource-item').count(), 3);
  assert.match(await p.locator('.resource-item').nth(1).innerText(), /Sight reading/);
  await button('More for Concert music').tap();
  await button('QR code').tap();
  await p.locator('dialog canvas').waitFor();
  await shot('qr');
  await p.keyboard.press('Escape');
  assert.equal(await button('Resources').getAttribute('aria-pressed'), null);
  await button('Resources').tap();
  await p.getByRole('dialog', { name: 'New resource' }).waitFor();
  await field('Link').fill('https://docs.google.com/presentation/d/demo/edit');
  await field('Title').fill('Today’s slides');
  await shot('paste');
  await click('Link');
  await p.locator('summary').getByText('Options', { exact: true }).click();
  await field('Description').fill('Start at measure 42');
  await click('Add link');
  await click('Remove');
  assert.equal(await button('Link').getAttribute('aria-pressed'), 'true');
  await click('Done');
  await p.locator('.resource-card').waitFor();
  assert.equal(await widgets.count(), 2);
  const single = widgets.filter({ has: p.locator('.resource-card') });
  await single.hover();
  await button('Add link to this widget', single).press('Enter');
  await p.getByRole('dialog', { name: 'Add to this widget' }).waitFor();
  await field('Link').fill('https://example.org/score.pdf');
  await field('Title').fill('Extra score');
  await shot('add-to-widget');
  await click('Done');
  assert.equal(await widgets.count(), 2);
  assert.equal(await p.locator('.resource-item').count(), 5);
  await click('More for Extra score');
  await click('Edit resource');
  await click('Remove');
  await click('Done');
  await click('More for Reference recording');
  await click('Edit resource');
  await p.locator('summary').getByText('Options', { exact: true }).click();
  await field('Show URL or short text').check();
  await field('Short text').fill('Listen for balance');
  await click('Done');
  await p.getByText('Listen for balance').waitFor();
  assert.equal(await p.locator('.resource-item').count(), 3);
  await click('Board menu');
  await click('Files & backup');
  await click('Download board');
  const download = p.waitForEvent('download');
  await click('Download');
  const file = await (await download).path();
  await click('Board menu');
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'materials.json', mimeType: 'application/json', buffer: await readFile(file) });
  await click('Import board');
  await p.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.resource-item').count(), 3);
  await click('Lock layout');
  await click('Resources');
  assert.equal(await p.locator('[data-kind=qr]:visible').count(), 0);
  await click('Resources');
  assert.equal(await p.locator('[data-kind=qr]:visible').count(), 2);
  await click('Full screen');
  await shot('fullscreen');
  await click('Exit full screen');
  await click('Unlock layout');
  for (const [i, v] of viewportProfiles.entries()) {
    const theme = ['sunny', 'under', 'wonderland', 'classic'][i % 4];
    await p.setViewportSize(v.viewport);
    await goto(theme);
    await p.locator('.resource-card').waitFor();
    assert.equal(await p.locator('.resource-item').count(), 3);
    await shot(v.id + '-' + theme);
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  const slides = widgets.filter({ has: p.locator('.resource-card') });
  await slides.hover();
  await click('Edit resources', slides);
  await click('Embed');
  await field('Title').fill('Reference recording');
  await field('Link').fill('https://youtu.be/abcdefghijk');
  await click('Done');
  assert.equal(requests, 0);
  await Promise.all([p.waitForRequest((r) => r.url().includes('youtube-nocookie')), click('Load embed')]);
  await p.getByRole('link', { name: 'Open resource ↗' }).waitFor();
  await shot('blocked');
  await click('Unload');
  assert.equal(await p.locator('iframe').count(), 0);
  await p.waitForFunction(() => document.querySelector('#offline-status').textContent === 'Offline ready');
  // Firefox's request interception can prevent navigation from the service worker cache.
  await ctx.unroute(provider, fixture);
  await ctx.setOffline(true);
  await p.reload();
  await p.locator('.resource-offline').first().waitFor();
  assert.equal(await p.locator('.resource-item').count(), 3);
  assert(await button('Load embed').isDisabled());
  await shot('offline');
  await ctx.setOffline(false);
  await p.reload();
  await ctx.route(provider, fixture);
  await button('Load embed').waitFor();
  await click('Load embed');
  await p.frameLocator('iframe').locator('video').waitFor({ state: 'attached' });
  const player = p.frames().find((f) => f.url().includes('youtube-nocookie'));
  await player.getByText('Play test clip').click();
  await player.waitForFunction(() => !document.querySelector('video').paused);
  assert.equal(requests, 2);
  await shot('embed');
  await click('Board menu');
  await click('New board');
  await click('Blank board');
  await field('Board name').fill('Second');
  await click('Create board');
  await p.locator('iframe').waitFor({ state: 'detached' });
  assert.equal(p.frames().length, 1);
  const legacy = {
    version: 1,
    locked: false,
    cast: [],
    items: [
      {
        data: { kind: 'qr', label: 'Concert warm-up', url: 'https://example.org/warm-up' },
        box: { x: 0, y: 0, w: 0.36, h: 0.8 },
      },
    ],
  };
  const buffer = Buffer.from(JSON.stringify(legacy, null, 2));
  await writeFile(out + '/legacy.json', buffer);
  await click('Board menu');
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'legacy.json', mimeType: 'application/json', buffer });
  await click('Import board');
  await p.locator('.qr-label').waitFor();
  assert.equal(await p.locator('.qr-label').getAttribute('href'), legacy.items[0].data.url);
  await shot('migrated');
  await click('Board menu');
  await click('Files & backup');
  await click('Download board');
  const migrated = p.waitForEvent('download');
  await click('Download');
  const saved = JSON.parse(await readFile(await (await migrated).path(), 'utf8'));
  assert.equal(saved.items[0].data.mode, 'QR code');
  assert.equal(saved.items[0].data.entries[0].title, legacy.items[0].data.label);
  await writeFile(out + '/migrated.json', JSON.stringify(saved, null, 2));
  assert.deepEqual(errors, []);
  console.log(
    'Collection editing, keyboard order, touch QR, multiple widgets, locked fullscreen, reload, viewport profiles, blocked frame, offline, unload, playing frame disposal, legacy import and JSON round trip passed',
  );
} catch (e) {
  await shot('failure');
  throw e;
} finally {
  await browser.close();
  await host.close();
}
