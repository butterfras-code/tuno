/** What an older release does with a version 2 saved range. Not part of the browser suite: it builds that release first.
 *   npm run build:official && node scripts/saved-range-releases-rehearsal.mjs [commit, default 82e9a5a]
 * The older page gets the student's storage exactly as this version left it, at the same address. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from './test-browsers.mjs';
import { contentType } from './test-host.mjs';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';

const root = fileURLToPath(new URL('..', import.meta.url)), git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 30 });
const sha = git('rev-parse', '--verify', (process.argv[2] ?? '82e9a5a') + '^{commit}').toString().trim();
const work = mkdtempSync(join(tmpdir(), `tuno-${sha.slice(0, 7)}-`));
execFileSync('tar', ['x', '-C', work], { input: git('archive', sha) });
if (readFileSync(join(root, 'package-lock.json')).equals(readFileSync(join(work, 'package-lock.json')))) symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'));
else execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: work });
execFileSync('npm', ['run', 'build:official'], { cwd: work });
const folders = { older: join(work, 'dist/hosted'), current: join(root, 'dist/hosted') };

const { rows, history } = JSON.parse(readFileSync(join(root, 'tests/fixtures/musical-model/saved-ranges-v2.json'), 'utf8'));
const old = JSON.parse(readFileSync(join(root, 'tests/fixtures/musical-model/saved-work-v7.json'), 'utf8'));
const mixed = structuredClone(old); mixed.customPresets.splice(1, 0, ...rows.map(row => row.source)); mixed.profiles[0].contexts.push(history.context); mixed.profiles[0].results.push(history.result);
/** Every stored byte that matters: the database and the earlier single record. */
const stored = page => page.evaluate(async () => {
  const wait = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const db = await wait(indexedDB.open('tunotes-progress', 1)), tx = db.transaction(['meta', 'profiles']);
  const [state, profiles] = await Promise.all([wait(tx.objectStore('meta').get('state')), wait(tx.objectStore('profiles').getAll())]);
  db.close(); return JSON.stringify({ state, profiles, first: localStorage.getItem('tunotes:data:v1') });
});
async function check(name, type) {
  let serving = 'current';
  const server = createServer((request, response) => {
    let path = new URL(request.url, 'http://x').pathname; if (path.endsWith('/')) path += 'index.html';
    const file = join(folders[serving], path);
    if (path.includes('..') || !existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': contentType(path), 'Cache-Control': 'no-store' }).end(readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/notes/`, browser = await type.launch(), seen = {};
  const visit = async (which, data) => {
    serving = which;
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 650 } }), page = await context.newPage(); page.setDefaultTimeout(15000);
    if (data) await page.addInitScript(data => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('tunotes:data:v1', data); } }, JSON.stringify(data));
    await page.goto(url); await ready(page); return page;
  };
  const ready = page => page.locator('.notes-saving-notice[aria-busy="false"]').waitFor({ state: 'attached' });
  const mode = (page, name) => page.getByRole('navigation', { name: /Notes modes$/ }).getByRole('button', { name, exact: true }).click();
  const data = async page => { await mode(page, 'Options'); const box = page.locator('.local-data'); if (!await box.evaluate(node => node.open)) await box.locator('summary').click(); return { status: await page.locator('#storage-status').textContent(), profiles: await page.locator('#profile option').allTextContents() }; };
  const play = async page => {
    await mode(page, 'Practice'); await page.getByRole('button', { name: /^(Start Practice|Continue)$/ }).first().click();
    const preview = page.locator('.note-preview').getByRole('button', { name: 'Start Practice', exact: true });
    await page.locator('.practice-play:visible, .note-preview:visible').first().waitFor(); if (await preview.isVisible()) await preview.click();
    await page.locator('.practice-play').waitFor(); for (const key of ['c', 'd', 'e']) await page.keyboard.press(key);
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await ready(page);
  };
  try {
    // 1. This version stores the records. The older page then opens the same storage, plays, reloads.
    const page = await visit('current', mixed), before = await stored(page);
    assert.equal(JSON.parse(before).state.customPresets.filter(p => p.collection?.version === 2).length, rows.length);
    serving = 'older'; await page.reload(); await ready(page); Object.assign(seen, { opened: await data(page) });
    await play(page); await page.reload(); await ready(page);
    const after = await stored(page), ranges = text => JSON.stringify(JSON.parse(text).state.customPresets), records = text => JSON.parse(text).profiles.flatMap(row => row.value.contexts).filter(c => c.fingerprint === history.context.fingerprint);
    seen.unchanged = after === before;
    assert.equal(ranges(after), ranges(before), 'the ranges'); assert.deepEqual(records(after), [history.context], 'the history');
    serving = 'current'; await page.reload(); await ready(page); const back = await data(page);
    assert.equal(back.status, ''); assert.equal(back.profiles.length, mixed.profiles.length); await page.context().close();

    // 2. An older tab is already open when a newer tab stores a record.
    const tab = await visit('older', old); serving = 'current';
    const newer = await tab.context().newPage(); await newer.goto(url); await ready(newer);
    await newer.evaluate(async ranges => {
      const db = await new Promise(resolve => { const r = indexedDB.open('tunotes-progress', 1); r.onsuccess = () => resolve(r.result); }), tx = db.transaction('meta', 'readwrite'), store = tx.objectStore('meta');
      await new Promise((resolve, reject) => { const get = store.get('state'); get.onsuccess = () => { get.result.customPresets.push(...ranges); store.put(get.result, 'state'); }; tx.oncomplete = resolve; tx.onerror = reject; }); db.close();
    }, rows.map(row => row.source));
    const during = await stored(newer); serving = 'older'; await play(tab); seen.openTab = (await data(tab)).status;
    assert.equal(ranges(await stored(newer)), ranges(during), 'an open older tab'); await tab.context().close();

    // 3. A backup with such records.
    const importer = await visit('older', old), kept = await stored(importer); await data(importer);
    await importer.locator('#import-backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mixed)) });
    await importer.waitForFunction(() => document.querySelector('#import-preview').textContent);
    seen.import = await importer.locator('#import-preview').textContent(); assert.equal(await stored(importer), kept, 'no import without a confirmation');
    console.log(name, sha.slice(0, 7), JSON.stringify(seen, null, 1));
  } finally { await browser.close(); server.close(); }
}
await Promise.all([['chromium', chromium], ['firefox', firefox]].map(([name, type]) => check(name, type)));
console.log(`${sha.slice(0, 7)} kept every version 2 record. This version then opened them all.`);
