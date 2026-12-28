/** Saving from Chromatic Tug as a student does it: save, play, reopen, edit, rename, delete, back up, and be told what cannot be sent.
 * Needs a build with Chromatic Tug open: see `tugHost`. TUNO_BROWSER=firefox runs it there.
 * SAVING_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { answerName, applyDraft, notesMode, openData, openTug, printedNote, readyForAnswer } from './notes-setup-helpers.mjs';
import { readNotesData, waitNotesSaved } from './notes-storage-helpers.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.SAVING_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const fixture = async name => JSON.parse(await readFile(new URL(`../tests/fixtures/musical-model/${name}.json`, import.meta.url), 'utf8'));
const { rows } = await fixture('saved-ranges-v2'), work = await fixture('saved-work-v7');
work.customPresets.push(...rows.slice(0, 2).map(row => row.source), { id: 'custom-later', name: 'From later', collection: { version: 9 } });
work.configuration.remember = true; work.configuration.profileId = work.profiles[0].id;
const gSharp = { clef: 'treble', range: ['G#4', 'G#5'], content: 'lines-and-spaces', key: { tonic: { letter: 'G', accidental: 1, octave: 4 }, fifths: 8, mode: 'major' }, accidentals: 'key-only', collection: { version: 2, linked: true, include: [], exclude: [] } };
const host = await tugHost(), browser = await ({ chromium, firefox })[engine].launch(), failed = [];

async function open(view, data) {
  const context = await browser.newContext({ viewport: view.viewport, hasTouch: view.hasTouch, acceptDownloads: true }), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(data => { localStorage.setItem('tunotes:fingering-tip-dismissed', 'true'); if (data && !localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('tunotes:data:v1', data); } }, data && JSON.stringify(data));
  await page.goto(host.origin + '/notes/'); await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' });
  const tug = page.locator('.tug-inline:visible'), naming = page.locator('.tug-naming[open]'), picker = page.locator('.range-picker-dialog[open]');
  const button = name => tug.locator(':scope > :not(.tug-naming)').getByRole('button', { name, exact: true });
  let taken = 0;
  return { page, errors, tug, naming, picker, button, pitch: tug.getByLabel('Starting pitch', { exact: true }), size: tug.getByLabel('Range size'), said: tug.locator('.tug-message'),
    presets: () => readNotesData(page, data => data.customPresets), profile: () => readNotesData(page, data => data.profiles[0]),
    async shot(name) { if (!folder) return; await page.waitForTimeout(700); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${folder}/${engine}-${view.id}-${++taken}-${name}.png` }); },
    async change() { await notesMode(page, 'Practice'); await openTug(page); },
    async choose(start, notes = '8') { await button('↻ Reset').click(); await this.pitch.selectOption(start); await this.size.fill(notes); await this.size.press('Enter'); await tug.getByLabel('Answer method').selectOption('names'); },
    async name(text, action = 'Save') { await naming.getByLabel('Range name').fill(text); await naming.getByRole('button', { name: action, exact: true }).click(); await naming.waitFor({ state: 'hidden' }); await waitNotesSaved(page); },
    async mine(name) { await tug.locator('.tug-presets').click(); await picker.getByRole('button', { name: 'My Presets', exact: true }).click(); if (name) { await picker.getByRole('button', { name: new RegExp('^' + name) }).click(); await picker.getByRole('button', { name: 'Keep this range', exact: true }).click(); await picker.waitFor({ state: 'hidden' }); } },
    /** Plays from setup and answers some notes, wrongly when asked. */
    async play(count, wrong = 0) {
      await page.locator('.start-split-main:visible').click(); const preview = page.locator('.note-preview').getByRole('button', { name: 'Start Practice', exact: true });
      await page.locator('.practice-view[data-screen="playing"], .practice-view[data-screen="intro"]').waitFor(); if (await preview.isVisible()) await preview.click();
      await page.locator('.practice-view[data-screen="playing"]').waitFor();
      for (let i = 0; i < count; i++) {
        await readyForAnswer(page); const right = answerName(await printedNote(page));
        const answers = page.locator('.practice-view .answer:visible, .notes-dock .answer:visible'), names = await answers.evaluateAll(all => all.map(node => node.getAttribute('aria-label') ?? node.textContent));
        const at = names.findIndex(name => i < wrong ? name !== right && !name.includes(right) : name === right);
        assert.ok(at >= 0, `${right} in ${names}`); await answers.nth(at).click();
        await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`/ ${n} attempts`), i + 1);
      }
      await page.getByRole('button', { name: 'Finish', exact: true }).click(); await page.locator('.tug-outro[open]').waitFor(); await waitNotesSaved(page);
    } };
}
/** Nothing reaches past the screen, and every button in the row is whole. */
const fits = async (at, node) => assert.deepEqual(await at.page.locator(node).evaluate(box => {
  const rect = box.getBoundingClientRect(), bad = rect.left < -1 || rect.right > innerWidth + 1 || box.matches(':modal') && (rect.top < -1 || rect.bottom > innerHeight + 1) ? ['the dialog'] : [];
  // On a phone the setup's staff reaches into the page margin. The page itself must not scroll.
  const wide = box.matches(':modal') ? box : document.documentElement;
  if (wide.scrollWidth > wide.clientWidth + 1) bad.push('sideways scrolling');
  return [...bad, ...[...box.querySelectorAll('.tug-actions button, .tug-naming-actions button, .tug-naming input')].filter(item => item.offsetParent && item.getClientRects().length).filter(item => { const b = item.getBoundingClientRect(); return b.left < rect.left - 1 || b.right > rect.right + 1 || b.height < 43.5 || item.scrollWidth > item.clientWidth + 1; }).map(item => item.textContent)];
}), [], node);

const jobs = Object.fromEntries([
  ...primaryViewports.map(view => [`student-${view.id}`, async () => {
    const at = await open(view, work), { page, tug, naming, picker, button, said } = at, before = await at.presets(), others = async () => (await at.presets()).filter(row => before.some(old => old.id === row.id));
    // Save: a name is needed, and the stored row is the one form.
    await at.change(); await at.choose('G#4'); assert.equal(await button('Save…').isVisible(), true); await fits(at, '.tug-inline:visible');
    await button('Save…').click(); assert.equal(await naming.getByLabel('Range name').inputValue(), 'G♯4–G♯5 · G♯ major'); await fits(at, '.tug-naming[open]'); await at.shot('save');
    await naming.getByLabel('Range name').fill('  '); await naming.getByRole('button', { name: 'Save', exact: true }).click(); assert.equal(await naming.getByRole('alert').textContent(), 'Enter a name.'); assert.deepEqual(await at.presets(), before);
    await at.name('G♯ study'); await said.getByText('Saved “G♯ study” in My Presets.').waitFor(); await fits(at, '.tug-inline:visible'); await at.shot('saved');
    let row = (await at.presets()).find(item => item.name === 'G♯ study'); const { id, name, instrument, ...form } = row; assert.deepEqual(form, gSharp); assert.deepEqual(await others(), before);
    // Practice is recorded under that range, and the short run from the result screen stays temporary.
    await at.play(12, 8); await fits(at, '.tug-outro[open]'); await at.shot('result');
    const own = value => JSON.parse(value)[0] === id; let profile = await at.profile();
    assert.deepEqual(profile.results.filter(item => own(item.context)).map(item => [item.attempts, item.interrupted, JSON.parse(item.context)[1]]), [[12, false, 2]]); assert.equal(profile.contexts.filter(item => own(item.fingerprint)).length, 1);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    // It cannot be sent, and says so.
    await page.getByRole('button', { name: 'Share activity', exact: true }).click(); await page.getByText('These notes can’t be shared yet. Choose a range without double sharps or flats.').first().waitFor(); await at.shot('share-refused-doubles'); await page.keyboard.press('Escape');
    // It comes back after a reload, from My Presets. An edit is another range until it is saved, and Undo returns to the saved one.
    await page.reload(); await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' }); await at.change(); await at.mine(); await at.shot('my-presets');
    assert.equal(await picker.getByRole('button', { name: /^G♯ study/ }).count(), 1); assert.equal(await picker.locator('.range-picker-unread li').count(), 1); await page.keyboard.press('Escape'); await at.mine('G♯ study');
    assert.equal(await button('Rename…').isVisible(), true); await button('Edit notes').click(); await tug.locator('.tug-grid').getByRole('button', { name: 'F double sharp', exact: true }).click(); assert.equal(await button('Save…').isVisible(), true); await at.shot('edit');
    await button('Done').click(); await button('↶ Undo').click(); assert.equal(await button('Rename…').isVisible(), true);
    await at.choose('F4', '5'); await button('Save…').click(); await at.name('F study'); row = (await at.presets()).find(item => item.name === 'F study'); assert.equal(row.collection.version, 1);
    assert.deepEqual((await at.presets()).find(item => item.id === id), { id, name, ...form, ...(instrument ? { instrument } : {}) }, 'the first range is as it was');
    // A range without doubles is shared whole.
    await applyDraft(page); await page.getByRole('button', { name: 'Share activity', exact: true }).click(); await page.waitForFunction(() => document.querySelector('.activity-share-dialog[open] textarea')?.value); await at.shot('share-choices'); await page.keyboard.press('Escape');
    // Trying a range out makes no preset.
    await at.change(); await at.choose('A4', '3'); await at.play(4); await page.getByRole('button', { name: 'Done', exact: true }).click(); await at.change(); await at.mine();
    assert.deepEqual((await picker.locator('[data-preset-id]').evaluateAll(all => all.map(node => node.dataset.presetId))).filter(item => item.startsWith('custom-tug')), []); await page.keyboard.press('Escape');
    // Rename, then delete with its history. Everything else stays.
    await at.mine('G♯ study'); await button('Rename…').click(); await at.shot('rename'); await at.name('Tall scale', 'Rename'); await said.getByText('Renamed to “Tall scale”.').waitFor(); assert.equal((await at.presets()).find(item => item.id === id).name, 'Tall scale');
    await button('Rename…').click(); await naming.getByRole('button', { name: 'Delete…', exact: true }).click(); await naming.getByText(/^Delete “Tall scale”\?/).waitFor(); await fits(at, '.tug-naming[open]'); await at.shot('delete');
    await naming.getByRole('button', { name: 'Keep range', exact: true }).click(); assert.equal((await at.presets()).some(item => item.id === id), true);
    const count = (await at.profile()).results.length; await button('Rename…').click(); await naming.getByRole('button', { name: 'Delete…', exact: true }).click(); await naming.getByRole('button', { name: 'Delete range', exact: true }).click(); await said.getByText('Deleted “Tall scale”.').waitFor();
    profile = await at.profile(); assert.equal(profile.results.length, count - 1); assert.equal(profile.results.some(item => own(item.context)), false); assert.equal((await at.presets()).some(item => item.id === id), false); assert.deepEqual(await others(), before);
    assert.equal(await button('Save…').isVisible(), true, 'the notes stay on screen, unsaved'); assert.deepEqual(at.errors, []); await page.context().close();
  }]),
  ['guest', async () => { // The last range returns without a profile, saved or not, and a Challenge and a backup work.
    const at = await open(viewportProfiles.find(item => item.id === 'chromebook')), { page, tug, button } = at;
    await at.change(); await at.choose('G#4'); await applyDraft(page); await page.reload(); await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' }); await at.change();
    assert.equal(await at.pitch.inputValue(), 'G#4'); assert.equal(await button('Save…').isVisible(), true); await button('Save…').click(); await at.name('Mine'); await applyDraft(page);
    await page.reload(); await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' }); await at.change(); assert.equal(await button('Rename…').isVisible(), true, 'the saved range itself returns');
    await openData(page); await page.getByRole('button', { name: 'Add profile', exact: true }).click(); await waitNotesSaved(page);
    await at.change(); await at.mine('Mine'); await applyDraft(page); await notesMode(page, 'Challenge'); await page.getByRole('button', { name: 'Start Challenge', exact: true }).click(); await page.getByRole('button', { name: 'Ready', exact: true }).click();
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await page.locator('.practice-view[data-screen="results"]').waitFor(); await waitNotesSaved(page);
    const { results } = await at.profile(); assert.equal(results.length, 1); assert.equal(JSON.parse(results[0].context)[6], 'challenge');
    await openData(page); const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup', exact: true }).click()]), path = await file.path(), before = await readNotesData(page);
    page.on('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: /^Delete all / }).click(); await waitNotesSaved(page); await page.locator('.chromatic-tug:not(.tug-outro)').waitFor({ state: 'attached' }); assert.deepEqual(await at.presets(), []);
    await openData(page); await page.locator('#import-backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: await readFile(path) }); await page.getByRole('button', { name: /^Replace / }).click();
    await page.waitForFunction(() => /saved|imported/.test(document.querySelector('#import-preview')?.textContent ?? '') || document.querySelector('#storage-status')?.textContent === 'Changes saved.'); assert.deepEqual(await readNotesData(page), before);
    assert.deepEqual(at.errors, []); await page.context().close();
  }],
  ['interrupted', async () => { // Storage stops working: the student is told, and the stored work stays.
    const at = await open(viewportProfiles.find(item => item.id === 'phone'), work), { page, button, said } = at, before = await readNotesData(page);
    await at.change(); await at.choose('G#4'); await page.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); }; });
    await button('Save…').click(); await at.naming.getByLabel('Range name').fill('Lost'); await at.naming.getByRole('button', { name: 'Save', exact: true }).click(); await said.getByText('Progress couldn’t be saved on this device.', { exact: false }).waitFor(); await at.shot('not-saved');
    await page.reload(); assert.deepEqual(await readNotesData(page), before); await page.context().close();
  }],
]);
const queue = Object.entries(jobs).filter(([name]) => name.startsWith(process.env.SAVING_ONLY ?? ''));
const run = async () => { for (let job; job = queue.shift();) await job[1]().catch(error => { failed.push(job[0]); console.error(`✖ ${job[0]}\n${error.message.slice(0, 600)}\n${error.stack.split('\n').filter(line => line.includes('rehearsal.mjs')).slice(0, 2).join('\n')}`); }); };
try { await Promise.all(Array.from({ length: 3 }, run)); assert.deepEqual(failed, []); console.log(`${engine}: saving from Chromatic Tug passed at the four primary sizes.`); }
finally { await browser.close(); await host.close(); }
