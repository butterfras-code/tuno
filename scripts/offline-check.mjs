import { captureFailure } from './verification-screenshots.mjs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from './test-browsers.mjs';
import { deployUpdate, waitForAsync } from './test-host.mjs';

const root = new URL('../dist/hosted/tune/', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const version = /name="tuno-version" content="([^"]+)"/.exec(html)[1];
let revision = version;
let failCss = false;
let online = true;
const resources = new Map(await Promise.all((await readdir(root, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).map(async (entry) => {
  const filename = join(entry.parentPath, entry.name);
  const name = relative(fileURLToPath(root), filename).split(sep).join('/');
  return [name, await readFile(filename)];
})));
const fonts = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8')).fonts.path;
const fontSheet = await readFile(new URL('../dist/hosted/' + fonts, import.meta.url));
const server = createServer((request, response) => {
  if (!online) { response.destroy(); return; }
  if (request.url === '/' + fonts) { response.writeHead(200, { 'Content-Type': 'text/css', 'Cache-Control': 'no-cache' }).end(fontSheet); return; }
  // Cloudflare Pages canonicalizes index.html before the worker caches it.
  if (request.url === '/tune/index.html') {
    response.writeHead(308, { Location: '/tune/' }).end();
    return;
  }
  const name = request.url === '/tune/' ? 'index.html' : request.url.replace('/tune/', '').replace(revision, version);
  if (!resources.has(name)) { response.writeHead(404).end(); return; }
  if (failCss && name === 'app.css') { response.writeHead(503).end(); return; }
  response.writeHead(200, { 'Content-Type': name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css' : name.endsWith('.png') ? 'image/png' : name.endsWith('.webmanifest') ? 'application/manifest+json' : 'text/html', 'Cache-Control': 'no-cache' });
  let contents = name.endsWith('.png') ? resources.get(name) : resources.get(name).toString().replaceAll(version, revision);
  if (name === 'sw.js') {
    const digest = (text) => createHash('sha256').update(text).digest('base64');
    for (const [file, data] of resources) {
      if (file === 'sw.js' || file.endsWith('.png')) continue;
      contents = contents.replace(digest(data), digest(data.toString().replaceAll(version, revision)));
    }
  }
  response.end(contents);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
  const url = `http://127.0.0.1:${server.address().port}/tune/`;
  const context = await browser.newContext();
  let page = await context.newPage();
  await page.goto(url);
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  for (let refresh = 0; refresh < 3; refresh++) {
    await page.reload();
    await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  }
  await page.evaluate(() => caches.open('tuno:unrelated-scope:keep'));
  await page.getByRole('button', { name: 'Play tone', exact: true }).click();
  await page.getByRole('button', { name: 'Stop tone', exact: true }).waitFor();

  // Deploying a new version refreshes the offline cache silently without
  // interrupting active audio, and serves the live version immediately on load.
  await deployUpdate(page, () => { revision = 'test-update-0002'; });
  await waitForAsync(page, async () => {
    const keys = await caches.keys();
    return keys.some(key => key.endsWith('test-update-0002'));
  });
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  assert.equal(await page.getByRole('button', { name: 'Stop tone', exact: true }).isVisible(), true, 'Silent worker update does not interrupt active audio');
  assert.equal(await page.locator('meta[name="tuno-version"]').getAttribute('content'), version, 'Open tab keeps its current document until reloaded');

  const other = await context.newPage();
  await other.goto(url);
  assert.equal(await other.locator('meta[name="tuno-version"]').getAttribute('content'), revision, 'Online visits immediately receive the live version even with another tab open');
  await other.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await page.locator('button', { hasText: 'Stop all audio' }).evaluate((button) => button.click());
  await page.close();
  await other.close();

  // Offline reopening uses the verified precached bundle for the latest build.
  online = false;
  await context.setOffline(true);
  page = await context.newPage();
  await page.goto(url);
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  assert.equal(await page.locator('meta[name="tuno-version"]').getAttribute('content'), revision);
  await page.reload();
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  assert.ok((await page.evaluate(() => caches.keys())).includes('tuno:unrelated-scope:keep'));
  await page.evaluate(async () => {
    const keys = await caches.keys();
    const key = keys.find((key) => key.endsWith('test-update-0002'));
    await (await caches.open(key)).delete(new URL('app.js', location.href).href);
    dispatchEvent(new Event('offline'));
  });
  await page.getByText('Offline preparation incomplete · Reopen online to retry', { exact: true }).waitFor();
  online = true;
  await context.setOffline(false);
  await page.reload();
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await context.close();

  failCss = true;
  const failed = await browser.newContext();
  const brokenPage = await failed.newPage();
  await brokenPage.goto(url);
  await brokenPage.getByText('Offline preparation failed · Reopen online to retry', { exact: true }).waitFor();
  assert.equal(await brokenPage.getByText('Offline ready', { exact: true }).count(), 0);
  assert.equal((await brokenPage.evaluate(() => caches.keys())).length, 0, 'Failed installation must discard its partial cache');
  await failed.close();
  console.log('Hosted offline: network-first live loads, silent background cache update without interrupting playback, offline fallback with redirected HTML, scope isolation, missing-cache repair, and failed installation cleanup passed.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
