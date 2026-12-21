import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
const host = await hostBuild(),
  engine = process.env.TUNO_BROWSER || 'chromium',
  browser = await { chromium, firefox }[engine].launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 650 }, hasTouch: true });
const p = await ctx.newPage(),
  out = process.env.BOARD_CAPTURE || 'dist/validation/resources-' + engine;
const button = (name, root = p) => root.getByRole('button', { name, exact: true });
const click = async (name, root) => button(name, root).click();
const field = (name) => p.getByLabel(name, { exact: true }).last();
const shot = async (id) => {
  await p.mouse.move(2, 2);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(250);
  await p.screenshot({ path: out + '/' + id + '.png' });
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
  await button('Add resource').tap();
  await field('Presentation').selectOption('Collection');
  await field('Collection title').fill('Today’s resources');
  const fill = async (title, url, type) => {
    await field('Title').fill(title);
    await field('HTTPS link').fill(url);
    await field('Type').selectOption(type);
  };
  await fill('Reference recording', 'https://youtu.be/abcdefghijk', 'Video');
  await field('Open with').selectOption('Embed');
  await click('Add resource', p.locator('dialog[open]'));
  await fill('Concert music', 'https://example.org/music.pdf', 'PDF');
  await button('Duplicate').last().click();
  await fill('Sight reading', 'https://example.org/practice', 'Music');
  await button('Move up').last().press('Enter');
  await button('Duplicate').last().click();
  await button('Remove').last().click();
  await p.locator('details[open] summary').last().click();
  await shot('editor');
  await click('Save resources');
  assert.equal(await p.locator('.resource-item').count(), 3);
  assert.match(await p.locator('.resource-item').nth(1).innerText(), /Sight reading/);
  await button('QR code for Concert music').tap();
  await p.locator('dialog canvas').waitFor();
  await shot('qr');
  await p.keyboard.press('Escape');
  await click('More tools');
  await click('Add Resources');
  await click('Add resource');
  await fill('Today’s slides', 'https://docs.google.com/presentation/d/demo/edit', 'Slides');
  await field('Description').fill('Start at measure 42');
  await click('Save resources');
  await p.locator('.resource-card').waitFor();
  assert.equal(await widgets.count(), 2);
  await widgets.first().hover();
  await click('Edit resources', widgets.first());
  await field('Presentation').selectOption('QR code');
  await field('Show URL or short text').check();
  await field('Short text').fill('Listen for balance');
  await click('Save resources');
  await p.getByText('Listen for balance').waitFor();
  await widgets.first().hover();
  await click('Edit resources', widgets.first());
  await field('Presentation').selectOption('Collection');
  await click('Save resources');
  assert.equal(await p.locator('.resource-item').count(), 3);
  await click('Board menu');
  await click('Board actions');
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
  await click('Full screen');
  await button('Exit full screen').waitFor();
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
  await field('Presentation').selectOption('Embed');
  await field('Title').fill('Reference recording');
  await field('HTTPS link').fill('https://youtu.be/abcdefghijk');
  await click('Save resources');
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
  await click('Board actions');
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
