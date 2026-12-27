/** Ranges saved from Chromatic Tug, and pages from an earlier release on the same device. Not part of the browser suite.
 *   node scripts/tug-releases-rehearsal.mjs <hosted folder of the earlier build>
 * The current build needs Tug open: see `tugHost`. Both are real builds with their own offline copies, at one address.
 * Prints what a student sees in the earlier page. Fails when earlier work or a range is lost. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from './test-browsers.mjs';
import { contentType, hostedFolder, waitForAsync } from './test-host.mjs';

const folders = { older: resolve(process.argv[2]), current: fileURLToPath(hostedFolder()) };
const releases = Object.fromEntries(Object.entries(folders).map(([name, folder]) => [name, JSON.parse(readFileSync(join(folder, '../release.json'), 'utf8'))]));
assert.equal(releases.current.chromaticTug, true, 'Chromatic Tug is closed in the current build.');
const work = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/saved-work-v7.json', import.meta.url), 'utf8'));
work.configuration.remember = true; work.configuration.profileId = work.profiles[0].id;
const parse = raw => ({ presets: raw.state.customPresets, profiles: raw.state.profileIds.map(id => raw.profiles.find(row => row.value.id === id).value) });
const stored = async page => parse(await page.evaluate(async () => {
  const wait = request => new Promise((done, fail) => { request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });
  const db = await wait(indexedDB.open('tunotes-progress', 1)), tx = db.transaction(['meta', 'profiles']);
  const [state, profiles] = await Promise.all([wait(tx.objectStore('meta').get('state')), wait(tx.objectStore('profiles').getAll())]); db.close(); return { state, profiles };
}));
const text = value => JSON.stringify(value);
/** Every earlier range, history entry and score is still there, byte for byte. Rounds add to one entry, so `played` names it. */
function kept(before, after, played = []) {
  for (const row of before.presets) assert.ok(after.presets.some(item => text(item) === text(row)), 'lost or changed: ' + row.name);
  for (const [i, profile] of before.profiles.entries()) {
    const now = after.profiles[i]; assert.equal(now.name, profile.name);
    for (const result of profile.results) assert.ok(now.results.some(item => text(item) === text(result)), 'a score was lost: ' + result.context);
    for (const context of profile.contexts) if (!played.some(id => context.fingerprint.includes(`"${id}"`))) assert.ok(now.contexts.some(item => text(item) === text(context)), 'history was lost: ' + context.fingerprint);
  }
}
async function check(name, type) {
  let serving = 'older', online = true;
  const server = createServer((request, response) => {
    if (!online) { response.destroy(); return; }
    let path = new URL(request.url, 'http://x').pathname; if (path.endsWith('/')) path += 'index.html';
    const file = join(folders[serving], path);
    if (path.includes('..') || !existsSync(file)) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': contentType(path), 'Cache-Control': 'no-cache' }).end(readFileSync(file));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}/notes/`, browser = await type.launch(), seen = {}, viewport = { width: 1366, height: 650 };
  const ready = page => page.locator('.notes-saving-notice[aria-busy="false"]').waitFor({ state: 'attached' });
  const build = page => page.evaluate(() => document.querySelector('meta[name="tunotes-version"]').content);
  const visit = async (context, which) => {
    serving = which; const page = await context.newPage(); page.setDefaultTimeout(20000); page.on('pageerror', error => { seen.errors = [...seen.errors ?? [], error.message]; });
    await page.goto(url); await ready(page); assert.equal(await build(page), releases[which].apps.tunotes.build); return page;
  };
  const fresh = async (data, options = { serviceWorkers: 'block' }) => {
    const context = await browser.newContext({ viewport, ...options });
    await context.addInitScript(data => { localStorage.setItem('tunotes:fingering-tip-dismissed', 'true'); if (data && !localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('tunotes:data:v1', data); } }, data && text(data));
    return context;
  };
  const mode = (page, label) => page.getByRole('navigation', { name: /Notes modes$/ }).getByRole('button', { name: label, exact: true }).click();
  const status = async page => { await mode(page, 'Options'); const box = page.locator('.local-data'); if (!await box.evaluate(node => node.open)) await box.locator('summary').click(); return { status: await page.locator('#storage-status').textContent(), setAside: await page.locator('#unread-data').textContent({ timeout: 500 }).catch(() => ''), profiles: await page.locator('#profile option').allTextContents() }; };
  /** Uses an ordinary range from the older chooser, or keeps the current one, and plays a short round. */
  const play = async page => {
    await mode(page, 'Practice'); await page.getByRole('button', { name: /^(Start Practice|Continue)$/ }).first().click();
    const preview = page.locator('.note-preview').getByRole('button', { name: 'Start Practice', exact: true });
    await page.locator('.practice-play:visible, .note-preview:visible').first().waitFor(); if (await preview.isVisible()) await preview.click();
    await page.locator('.practice-play').waitFor(); const heading = await page.locator('.practice-play h2').first().textContent(); for (const key of ['c', 'd', 'e']) await page.keyboard.press(key);
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await ready(page);
    const done = page.locator('.tug-outro[open]').getByRole('button', { name: 'Done', exact: true }); if (await done.count()) await done.click();
    const again = page.locator('.practice-results:visible').getByRole('button', { name: /Change|setup|settings|Done/i }).first(); if (await again.count()) await again.click(); return heading;
  };
  const tug = page => page.locator('.tug-inline:visible'), press = (page, name) => tug(page).locator(':scope > :not(.tug-naming)').getByRole('button', { name, exact: true }).click();
  const change = async page => { await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' }); await mode(page, 'Practice'); await tug(page).waitFor(); };
  const naming = async (page, value, action) => { const box = page.locator('.tug-naming[open]'); await box.getByLabel('Range name').fill(value); await box.getByRole('button', { name: action, exact: true }).click(); await box.waitFor({ state: 'hidden' }); await ready(page); };
  /** Tug keeps its notes when a round starts. */
  const keep = async page => { await page.locator('.start-split-main:visible').click(); await page.locator('.practice-view:not([data-screen="setup"])').waitFor(); await mode(page, 'Practice'); await page.locator('.practice-view[data-screen="setup"]').waitFor(); await ready(page); };
  /** Makes and saves a range in the current version, and leaves it in use. */
  const save = async (page, start, title) => { await change(page); await press(page, '↻ Reset'); await tug(page).getByLabel('Starting pitch', { exact: true }).selectOption(start); await tug(page).getByLabel('Answer method').selectOption('names'); await press(page, 'Save…'); await naming(page, title, 'Save'); await keep(page); return (await stored(page)).presets.find(row => row.name === title); };
  try {
    // 1. An offline copy of the older release, with work done offline, updates to this version. Then a range is saved.
    let context = await fresh(work, {}), page = await visit(context, 'older');
    await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready');
    await waitForAsync(page, async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state === 'activated');
    online = false; await page.reload(); await ready(page); assert.equal(await build(page), releases.older.apps.tunotes.build, 'the older copy opens offline'); await play(page);
    const before = await stored(page); online = true; serving = 'current'; await page.reload(); await ready(page);
    for (let i = 0; i < 20 && await build(page) !== releases.current.apps.tunotes.build; i++) { await page.waitForTimeout(500); await page.reload(); await ready(page); }
    assert.equal(await build(page), releases.current.apps.tunotes.build, 'the page updated'); kept(before, await stored(page));
    const ranges = [await save(page, 'G#4', 'G♯ study'), await save(page, 'F4', 'F study')]; assert.deepEqual(ranges.map(row => row.collection.version), [2, 1]); await play(page);
    const after = await stored(page); kept(before, after); seen.update = 'all earlier work kept';

    // 2. The same storage in the older page: what the student sees, a round there, and the return.
    await context.close(); const backup = { ...work, customPresets: after.presets, profiles: after.profiles };
    context = await fresh(backup); page = await visit(context, 'current'); const same = await stored(page); assert.deepEqual(same, after); await page.close();
    page = await visit(context, 'older'); seen.olderSays = await status(page); seen.olderPlays = await play(page); await page.close();
    page = await visit(context, 'current'); const back = await stored(page); kept(same, back, [...work.customPresets.map(row => row.id), work.profiles[0].defaultPresetId]); seen.olderRoundKept = back.profiles[0].results.length > same.profiles[0].results.length;
    assert.equal((await status(page)).status, ''); await context.close();

    // 3. A backup with such ranges, imported by the older page.
    context = await fresh(work); page = await visit(context, 'older'); const first = await stored(page); await status(page);
    await page.locator('#import-backup').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text(backup)) }); await page.waitForFunction(() => document.querySelector('#import-preview').textContent); seen.olderImport = await page.locator('#import-preview').textContent();
    const replace = page.getByRole('button', { name: /^Replace / }); if (await replace.isVisible()) { await replace.click(); await ready(page); await page.waitForFunction(() => document.querySelector('#storage-status')?.textContent === 'Changes saved.'); }
    const imported = await stored(page), accepted = imported.presets.length === after.presets.length; await page.close(); page = await visit(context, 'current'); kept(accepted ? after : first, await stored(page)); await context.close();

    // 4. Two tabs take turns: the older one was open first.
    context = await fresh(work); const old = await visit(context, 'older'), start = await stored(old), now = await visit(context, 'current');
    const one = await save(now, 'G#4', 'Turn one'); await play(now); seen.turn = [await play(old), (await status(old)).status];
    let both = await stored(now); kept(start, both, [work.profiles[0].defaultPresetId]); assert.deepEqual(both.presets.find(row => row.id === one.id), one);
    await change(now); await press(now, 'Rename…'); await naming(now, 'Turn two', 'Rename'); await keep(now); await play(old); seen.olderAfterRename = (await status(old)).status; await play(now);
    both = await stored(now); assert.deepEqual(both.presets.filter(row => row.id === one.id), [{ ...one, name: 'Turn two' }]);
    await context.close();

    // 5. The older tab has the very range in use when the newer one renames and deletes it. An ordinary range, which both can play.
    const shared = work.customPresets[0]; context = await fresh({ ...work, profiles: work.profiles.map((profile, i) => i ? profile : { ...profile, defaultPresetId: shared.id }) });
    const using = await visit(context, 'older'); await play(using); const edit = await visit(context, 'current'); await change(edit); await press(edit, 'Rename…'); await naming(edit, 'New name', 'Rename'); await play(using);
    let both2 = await stored(edit); seen.nameAfterOlderTurn = both2.presets.find(row => row.id === shared.id).name;
    await press(edit, 'Rename…'); await edit.locator('.tug-naming[open]').getByRole('button', { name: 'Delete…', exact: true }).click(); await edit.locator('.tug-naming[open]').getByRole('button', { name: 'Delete range', exact: true }).click(); await ready(edit);
    await edit.waitForTimeout(300); assert.equal((await stored(edit)).presets.some(row => row.id === shared.id), false); await play(using);
    both2 = await stored(edit); seen.deletedReturnsFromOlderTab = both2.presets.some(row => row.id === shared.id); seen.olderTabSays = (await status(using)).status;
    kept({ presets: work.customPresets.slice(1), profiles: work.profiles.map(profile => ({ ...profile, results: profile.results.filter(row => JSON.parse(row.context)[0] !== shared.id), contexts: profile.contexts.filter(row => JSON.parse(row.fingerprint)[0] !== shared.id) })) }, both2); await context.close();

    // 6. A guest’s last range.
    context = await fresh(); page = await visit(context, 'current'); await change(page); await press(page, '↻ Reset'); await tug(page).getByLabel('Starting pitch', { exact: true }).selectOption('G#4'); await tug(page).getByLabel('Answer method').selectOption('names'); await keep(page);
    const choice = () => page.evaluate(() => localStorage.getItem('tunotes:class-personal-range')), last = await choice(); await page.close();
    page = await visit(context, 'older'); seen.guestInOlder = await page.locator('#preset-summary').textContent(); assert.equal(await choice(), last); await page.close(); page = await visit(context, 'current'); assert.equal(await choice(), last); assert.match(await page.locator('#preset-summary').textContent(), /G♯ Major/); await context.close();
    console.log(name, releases.older.revision.slice(0, 7), text(seen).replaceAll('","', '",\n  "'));
  } finally { await browser.close(); server.close(); }
}
const only = process.env.TUNO_BROWSER; await Promise.all(Object.entries({ chromium, firefox }).filter(([name]) => !only || name === only).map(([name, type]) => check(name, type)));
