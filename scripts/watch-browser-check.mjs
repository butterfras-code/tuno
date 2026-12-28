import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { names, chromaticTug } from './built-brand.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';

if (!chromaticTug) throw Error('Chromatic Tug is closed in this build. Run npm run build:official before checking Watch.');
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const origin = new URL(host.url).origin;
const watch = origin + '/watch/';
const notes = origin + '/notes/';
const { fonts } = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
const sharedFonts = `${origin}/${fonts.path}`;
const errors = [];

// Compare every row and key, including profile history and any unrelated databases.
async function snapshot(page) {
  return page.evaluate(async () => {
    const request = r => new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const databases = {};
    for (const { name, version } of await indexedDB.databases()) {
      const db = await request(indexedDB.open(name));
      const stores = {};
      for (const store of db.objectStoreNames) {
        const rows = db.transaction(store).objectStore(store);
        stores[store] = await Promise.all([request(rows.getAllKeys()), request(rows.getAll())]);
      }
      databases[name] = { version, stores };
      db.close();
    }
    return { databases, local: { ...localStorage }, session: { ...sessionStorage },
      workers: (await navigator.serviceWorker.getRegistrations()).map(r => r.scope).sort() };
  });
}

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(e.message));
  const requests = [];
  page.on('request', r => requests.push(r));
  page.on('websocket', ws => errors.push(ws.url()));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(notes);
  const start = page.getByRole('button', { name: 'Start Practice', exact: true });
  await page.locator('.tug-inline:visible').first().waitFor();
  await start.click();
  await page.locator('.practice-play .staff').waitFor();
  assert.ok(!requests.some(r => r.url().startsWith(watch)));
  await page.getByText('Offline ready', { exact: true }).waitFor({ state: 'attached', timeout: 15000 });
  // Seed the seat on an inert document so the real app cannot reconnect during setup.
  await page.goto(watch + 'notes/');
  assert.equal(await page.locator('#app').innerHTML(), '');
  await page.evaluate(() => {
    localStorage.setItem('tuno.theme.v1', 'under');
    localStorage.setItem('uno234.seat.uno234.room.ABCDEF.student', (Date.now()+60000) + '/fixture');
    sessionStorage.setItem('tuno.class.seat', JSON.stringify({ code:'ABCDEF', role:'student' }));
    sessionStorage.setItem('uno234.room.ABCDEF.student', 'fixture');
  });
  const before = await snapshot(page);
  assert.ok(before.databases['tunotes-progress'].stores.meta[1].length);
  requests.length = 0;
  const began = Date.now();
  await page.goto(watch);
  assert.equal(await page.locator('strong').textContent(), names.tunotes + ' · 1 tap to play');
  const frame = page.frameLocator('iframe.ready');
  const counts = frame.locator('#practice-counts');
  const score = (correct, total) => counts.filter({ hasText: new RegExp('^' + correct + ' correct / ' + total + ' attempts') }).waitFor();
  await page.mouse.move(200,300);
  await score(1,1);
  console.log(engine, '1 tap, first answer at', Date.now()-began, 'ms');
  assert.equal(await frame.locator('#offline-status').isVisible(), false);
  assert.equal(await frame.locator('html').evaluate(() => self.origin), 'null');
  assert.ok(await frame.locator('html').evaluate(() => !indexedDB && !navigator.locks && !navigator.mediaDevices &&
    !window.AudioContext && !window.WebSocket && !window.fetch && !('serviceWorker' in navigator) &&
    !sessionStorage.getItem('tuno.class.seat') && document.documentElement.dataset.theme !== 'under'));
  await score(3,3);
  await score(3,4);
  assert.match(await counts.textContent(), /Streak 0/);
  await score(4,5);
  for (let i=6; i<=11; i++) await score(i-1,i);
  await frame.locator('.answer-feedback').filter({hasText:'A treat for'}).waitFor();
  const rope = frame.locator('.tug-outro[open] .tug-yard svg[aria-label$="pulling the rope"]');
  await rope.waitFor();
  await page.getByRole('link', { name: 'Your turn!', exact: true }).waitFor();
  assert.ok(await rope.isVisible());
  await reviewScreenshot(page, {path:`dist/validation/watch-${engine}/rope.png`});
  const caption = text => page.locator('strong b').filter({ hasText:text }).waitFor({ timeout:9000 });
  await caption('B♭ Trumpet');
  const held = frame.locator('.watch-finger[aria-pressed=true]');
  await held.nth(1).waitFor();
  assert.deepEqual(await held.evaluateAll(nodes => nodes.map(n => n.ariaLabel)), ['Valve 1','Valve 2']);
  await held.first().waitFor({ state:'hidden' });
  await frame.locator('.warm-up-note.is-done').nth(2).waitFor();
  await frame.locator('.warm-up-note.is-done').nth(3).waitFor();
  await caption('Counts');
  const passage = frame.locator('.passage');
  const exercise = await passage.getAttribute('data-exercise-id');
  assert.ok(exercise);
  const rhythm = origin + '/rhythm/';
  for (const link of ['#start','.control--cta']) assert.equal(await page.locator(link).getAttribute('href'), '/rhythm/');
  await frame.locator('.counting-totals').filter({hasText:'100%'}).waitFor({state:'attached', timeout:14000});
  await caption('Perform');
  assert.equal(await passage.getAttribute('data-exercise-id'), exercise);
  // A tap lasts only 145 ms. Observe every animation frame instead of sampling
  // the pad at Playwright’s increasingly spaced locator retries.
  const performanceFrame = page.frame({url:watch + 'rhythm/'});
  await performanceFrame.waitForFunction(() => document.querySelector('.pad[aria-pressed=true]'), null,
    { polling:'raf', timeout:12000 });
  await frame.locator('#performance-results-heading').filter({hasText:'Performance results'}).waitFor({state:'attached',timeout:12000});
  assert.equal(await passage.getAttribute('data-exercise-id'), exercise);
  await caption('Bass · Fixed Do');
  await score(1,1);
  assert.match(await frame.locator('.staff-panel > .staff:visible').getAttribute('aria-label'), /^bass clef, .* line from bottom/);
  await frame.getByRole('button', {name:'Fa', exact:true}).waitFor();
  await reviewScreenshot(page, {path:`dist/validation/watch-${engine}/bass.png`});
  await score(3,4);
  await counts.filter({hasText:'10 correct / 11 attempts'}).waitFor({timeout:15000});
  await rope.waitFor();
  await caption('Piano Challenge');
  await frame.getByRole('button', {name:'Answer F 4', exact:true}).waitFor();
  const stats = frame.locator('#challenge-stats');
  await stats.filter({hasText:'1 / 10 correct'}).waitFor();
  assert.match(await frame.locator('.staff-panel > .staff:visible').getAttribute('aria-label'), /^treble clef, .* space from bottom/);
  await reviewScreenshot(page, {path:`dist/validation/watch-${engine}/piano.png`});
  await stats.filter({hasText:'3 / 10 correct · 0 in a row'}).waitFor();
  await frame.locator('.challenge-outro[open] .outro-said').filter({hasText:/10 of 10.*91%/}).waitFor({timeout:15000});
  await caption('1 tap to play');
  await score(1,1);
  console.log('Second loop answering at', Date.now()-began, 'ms');
  assert.deepEqual(errors, []);
  assert.deepEqual(await snapshot(page), before);
  // The rhythm clip opens the real selector, including its character sheet.
  const sheet = rhythm + 'dig.webp';
  const images = requests.filter(r => r.url() === sheet);
  assert.ok(images.length, 'Watch requested the Dig artwork');
  for (const image of images) {
    assert.equal(image.resourceType(), 'image');
    assert.ok((await image.response())?.ok(), 'The Dig artwork loaded');
  }
  const assets = [notes+'app.js', notes+'app.css', rhythm+'app.js', rhythm+'app.css', sheet, sharedFonts];
  assert.deepEqual(requests.map(r => r.url()).filter(url => !url.startsWith(watch) && !assets.includes(url)), []);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY');

  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{ value:true, configurable:true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await page.locator('iframe').count(), 0);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await score(1,1);
  assert.equal(await frame.locator('#watch-cursor').evaluate(n => getComputedStyle(n).transitionDuration), '0s');
  for (const { id, viewport } of viewportProfiles) {
    await page.setViewportSize(viewport);
    await frame.locator('.practice-play').evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    const targets = frame.locator('.practice-play :is(.staff, .answer):visible');
    assert.deepEqual(await targets.evaluateAll(nodes => {
      if (nodes.length < 8) return ['missing answers'];
      return nodes.filter(n => {
        const r = n.getBoundingClientRect();
        return r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1;
      }).map(n => n.outerHTML.slice(0,100));
    }), [], id);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      Array.from(document.links).every(link => link.offsetHeight >= 44 && link.offsetWidth >= 44)), id);
    await reviewScreenshot(page, {path:`dist/validation/watch-${engine}/${id}.png`});
  }
  assert.deepEqual(errors, []);
  await page.evaluate(() => sessionStorage.clear());
  for (const [action, url] of [['Space',notes],['Enter',notes],['#start',notes],['.control--cta',notes],['Escape',origin+'/'],['[href="/"]',origin+'/']]) {
    await page.goto(watch);
    if (['Space','Enter','Escape'].includes(action)) {
      await page.focus('#start');
      await page.keyboard.press(action);
    } else await page.click(action);
    await page.waitForURL(url);
  }
  assert.deepEqual(errors, []);

  // Simulate a renamed button in every new frame, including each retry.
  await page.addInitScript(() => {
    if (location.pathname !== '/watch/notes/') return;
    new MutationObserver(() => {
      for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Start Practice') b.ariaLabel = 'Changed';
    }).observe(document, { childList:true, subtree:true });
  });
  await page.goto(watch);
  await page.waitForSelector('iframe');
  for (let retry = 0; retry < 3; retry++) {
    await page.waitForEvent('console', { predicate: message => message.text().includes('Autoplay stopped at') });
  }
  await page.waitForTimeout(500);
  assert.equal(errors.length,3,errors.join('\n'));
  assert.ok(errors.every(e => e.includes('button Start Practice')));
  assert.equal(await page.locator('iframe').count(),0);
  await page.getByText('Try ' + names.tunotes).click();
  await page.waitForURL(notes);
  console.log('Watch passed',engine);
} catch (error) {
  console.error(errors);
  await captureFailure(browser,error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
