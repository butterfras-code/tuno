// The first offline copy finishes while the page is reloading. The new page asked the network before
// the worker was active, and arrived after the worker had claimed its pages, so nothing controls it.
import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild, waitForAsync } from './test-host.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const origin = new URL(host.url).origin;
const browser = await ({ chromium, firefox })[engine].launch();
const navigating = request => request.headers['sec-fetch-mode'] === 'navigate';
const signal = () => { let done; const promise = new Promise(resolve => { done = resolve; }); return { promise, done }; };
const status = page => page.locator('#offline-status');

/** Reload `route` so that its worker activates between the request for the new page and its arrival. */
async function finishDuringReload(route, whileReloading = async () => {}) {
  const context = await browser.newContext(), page = await context.newPage();
  page.setDefaultTimeout(15000);
  const watcher = await context.newPage();
  await watcher.goto(origin + '/404.html');
  await watcher.evaluate(route => { window.route = route; }, route);
  const saving = signal(), reloading = signal(), arrival = signal();
  let first = true;
  host.setGate(request => {
    const path = new URL(request.url, origin).pathname;
    if (path === route && navigating(request)) {
      if (first) { first = false; return; }
      reloading.done();
      return arrival.promise;
    }
    // The worker saves with fetch; the page loads the same file as a script.
    if (path.endsWith('/app.js') && request.headers['sec-fetch-dest'] !== 'script') return saving.promise;
    if (path === '/manifest.webmanifest' && request.headers['sec-fetch-dest'] === 'empty') return saving.promise;
  });
  try {
    await page.goto(origin + route);
    await waitForAsync(watcher, async () => (await navigator.serviceWorker.getRegistration(window.route))?.installing);
    assert.equal(await status(page).textContent(), 'Preparing offline use…', route + ' is still saving');
    const reload = page.reload();
    await reloading.promise;
    saving.done();
    await waitForAsync(watcher, async () => (await navigator.serviceWorker.getRegistration(window.route))?.active?.state === 'activated');
    await whileReloading(watcher);
    arrival.done();
    await reload;
    return { context, page };
  } finally {
    saving.done(); arrival.done(); host.setGate(undefined);
  }
}

try {
  for (const route of ['/tune/', '/notes/', '/rhythm/', '/', '/tempo/']) {
    const { context, page } = await finishDuringReload(route);
    await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready').catch(async () => {
      assert.fail(`${route}: the message stayed at “${await status(page).textContent()}” (${await page.evaluate(async () => `worker ${(await navigator.serviceWorker.getRegistration())?.active?.state}, page ${navigator.serviceWorker.controller ? 'controlled' : 'not controlled'}`)})`);
    });
    // Offline ready covers the open page too, not only the next visit.
    assert.ok(await page.evaluate(() => navigator.serviceWorker.controller), route + ' is served by the saved copy');
    host.setAvailable(false); await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready');
    host.setAvailable(true); await context.close();
  }

  // An active worker alone proves nothing: a copy with a file missing must not be called ready.
  const lost = await finishDuringReload('/tune/', async watcher => {
    await watcher.evaluate(async () => {
      const name = (await caches.keys()).find(key => key.includes('/tune/:'));
      if (!await (await caches.open(name)).delete('/tune/app.css')) throw Error('Nothing was removed');
    });
    host.files.set('tune/app.css', Buffer.from('/* does not match the saved build */'));
  });
  await lost.page.waitForFunction(() => /incomplete/.test(document.querySelector('#offline-status')?.textContent));
  await lost.context.close();
  console.log(`${engine}: the offline message settles when the first save ends during a reload.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
