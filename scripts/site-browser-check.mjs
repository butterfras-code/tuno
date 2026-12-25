import { captureFailure } from './verification-screenshots.mjs';
import { addSharedFonts } from './shared-fonts.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild, waitForAsync } from './test-host.mjs';

const host = await hostBuild();
const origin = new URL(host.url).origin;
const release = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
try {
  const redirect = await fetch(origin, { redirect: 'manual' });
  assert.equal(redirect.status, 200);

  assert.equal((await fetch(origin + '/tune/missing.js')).status, 404);
  assert.equal((await fetch(origin + '/notes/missing.js')).status, 404);
  const context = await browser.newContext();
  const page = await context.newPage();
  const failures = [];
  page.on('response', (response) => { if (response.status() >= 400) failures.push(response.url()); });
  await page.goto(origin);
  await page.locator('.launcher-card[href="/notes/"]').click();
  assert.equal(page.url(), origin + '/notes/');
  await page.goto(host.url);
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await page.reload();
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller.scriptURL), origin + '/tune/sw.js');
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/tune/');
  assert.equal(manifest.scope, '/');
  // The launcher's worker installs beside the tuner's, so tuner readiness says nothing about it.
  await waitForAsync(page, async () => (await navigator.serviceWorker.getRegistration('/'))?.active);
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/')).active.scriptURL), origin + '/suite-sw.js');
  await page.goto(origin + '/notes/');
  assert.equal(await page.locator('h1').textContent(), 'tuNotes');
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await page.reload();
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller.scriptURL), origin + '/notes/sw.js');
  await page.goto(host.url);
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  host.setAvailable(false);
  await context.setOffline(true);
  await page.reload();
  await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await page.getByRole('button', { name: 'Play tone', exact: true }).click();
  await page.getByRole('button', { name: 'Stop tone', exact: true }).waitFor();
  assert.deepEqual(failures, []);
  await context.close();
  host.setAvailable(true);

  // Recreate the previous root deployment with the unchanged production worker
  // algorithm and correctly hashed resources, then deploy the new site in place.
  const current = new Map(host.files);
  const legacy = Object.fromEntries([...current].filter(([name]) => name.startsWith('tune/') && name !== 'tune/sw.js').map(([name, data]) => [name.slice(5), data]));
  legacy['app.js'] = Buffer.from(legacy['app.js'].toString().replaceAll('/suite-sw.js', '/sw.js'));
  legacy['manifest.webmanifest'] = Buffer.from(JSON.stringify({ ...manifest, id: './', start_url: './', scope: './', icons: manifest.icons.map((icon) => ({ ...icon, src: icon.src.replace('/tune/', './') })) }));
  const integrity = Object.fromEntries(['index.html', ...Object.keys(legacy).filter((name) => name !== 'index.html')].map((name) => [name, legacy[name]]).map(([name, data]) => [name, 'sha256-' + createHash('sha256').update(data).digest('base64')]));
  const template = await readFile(new URL('../src/distribution/service-worker.js', import.meta.url), 'utf8');
  host.files.set('_redirects', Buffer.from(''));
  for (const [name, data] of Object.entries(legacy)) host.files.set(name, data);
  host.files.set('sw.js', Buffer.from((await addSharedFonts(template, '')).replaceAll('__APP_ID__', 'tuno').replace('__EXCLUDED_PATHS__', '[]').replace('__BUILD_VERSION__', release.apps.tuno.build).replace('__RESOURCE_INTEGRITY__', JSON.stringify(integrity))));
  const old = await browser.newContext();
  const first = await old.newPage();
  await first.goto(origin);
  await first.waitForFunction(() => !!navigator.serviceWorker.controller);
  await first.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await first.getByRole('button', { name: 'Play tone', exact: true }).waitFor();
  const second = await old.newPage();
  await second.goto(origin);
  await first.evaluate(async () => {
    localStorage.setItem('migration-preference', 'keep');
    await caches.open('sibling:keep');
  });
  host.setAvailable(false);
  await old.setOffline(true);
  await first.reload();
  await first.getByRole('button', { name: 'Play tone', exact: true }).click();
  await first.getByRole('button', { name: 'Stop tone', exact: true }).waitFor();
  // Deploy before reconnecting. Both tabs check for updates as soon as they are online, and
  // a check that fetched the old worker would absorb the one below.
  host.files.clear();
  for (const [name, data] of current) host.files.set(name, data);
  // Slow the retired worker's cleanup, as a busy computer can, so the next page registers
  // the replacement root worker while the retired one is still activating.
  host.files.set('sw.js', Buffer.concat([Buffer.from(`const keys = caches.keys.bind(caches);
    caches.keys = async () => { await new Promise(resolve => setTimeout(resolve, 2000)); return keys(); };\n`), current.get('sw.js')]));
  host.setAvailable(true);
  await old.setOffline(false);
  await first.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await waitForAsync(first, async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  assert.equal(await first.getByRole('button', { name: 'Stop tone', exact: true }).isVisible(), true);
  await first.close();
  assert.equal(await second.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()).waiting), true);
  // A sibling tab opened before retirement is also an old root-worker client.
  const observer = await old.newPage();
  await observer.goto(origin + '/notes/');
  await second.close();
  // The legacy worker can control the notes tab until it closes too.
  await observer.close();
  const probe = await old.newPage();
  // The new tune worker claims this client; await retirement explicitly because
  // navigation can race the old worker's activation.
  await probe.goto(origin + '/tune/');
  await probe.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await probe.evaluate(async () => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (registration?.active?.state === 'activated' && registration.active.scriptURL.endsWith('/suite-sw.js')) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Replacement suite worker did not finish activation');
  });
  assert.equal(await probe.evaluate(() => localStorage.getItem('migration-preference')), 'keep');
  const keys = await probe.evaluate(() => caches.keys());
  assert.ok(keys.includes('sibling:keep'));
  assert.ok(!keys.some((key) => key.startsWith(`tuno:${origin}/:`)));
  assert.ok(keys.some((key) => key.startsWith(`tuno:${origin}/tune/:`)));
  await probe.goto(origin);
  assert.equal(probe.url(), origin + '/');
  await probe.goto(origin + '/notes/');
  // Reload a prepared app, not one whose first installation is still under way.
  await probe.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await probe.reload();
  await probe.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  assert.equal(await probe.evaluate(() => navigator.serviceWorker.controller.scriptURL), origin + '/notes/sw.js');
  await probe.goto(host.url);
  await probe.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  host.setAvailable(false);
  await old.setOffline(true);
  await probe.reload();
  await probe.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  await old.close();
  console.log('Site routing, manifest identity, sibling isolation, offline playback, and deferred legacy root-worker retirement passed.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
