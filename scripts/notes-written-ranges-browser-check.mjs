import { applyDraft, answerName, notesMode, openRange, printedNote, rangeDialog, startPractice, useRange } from './notes-setup-helpers.mjs';
/** Saved ranges in version 2, such as G♯ major: opened and practiced as written, named where they cannot be played, shared without rewriting saved work.
 * WRITTEN_SCREENSHOTS=<folder> also saves the screens for review. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readActivityLink } from '../src/shared/sharing/activity-link.ts';
import { notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { readNotesData, waitNotesSaved } from './notes-storage-helpers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.WRITTEN_SCREENSHOTS;
const { rows, history } = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/saved-ranges-v2.json', import.meta.url), 'utf8'));
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild(), errors = [];
const study = rows.find(row => row.id === 'choices'), later = { ...study.source, id: 'custom-later', name: 'Later study', collection: { version: 3 } }, plain = { ...study.source, id: 'custom-plain', name: 'Plain C', range: ['C4', 'C5'], key: { tonic: { letter: 'C', accidental: 0, octave: 4 }, fifths: 0, mode: 'major' }, collection: undefined };
const customPresets = JSON.parse(JSON.stringify([rows[0].source, later, ...rows.slice(1).map(row => row.source), plain]));
const saved = { ...emptySnapshot(), customPresets, profiles: [{ id: 'seat-1', name: 'Seat 1', results: [history.result], contexts: [history.context], defaultPresetId: study.source.id }] };
Object.assign(saved.configuration, { presetId: study.source.id, showKeySignature: true });
const open = async (options, data, path = '/notes/') => {
  const context = await browser.newContext(options), page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(data => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tunotes:data:v1', JSON.stringify(data)); sessionStorage.setItem('seeded', '1'); } }, data);
  await page.goto(new URL(path, host.url).href); return page;
};
const untouched = async (page, label, wait = true) => {
  const data = JSON.parse(JSON.stringify(await readNotesData(page, undefined, { wait })));
  assert.deepEqual(data.customPresets.filter(p => customPresets.some(q => q.id === p.id)), customPresets, `${label}: ranges`);
  assert.deepEqual([data.profiles[0].contexts, data.profiles[0].results], [[history.context], [history.result]], `${label}: history`); return data;
};
const round = async (page, notes, count) => {
  for (let i = 0; i < count; i++) {
    const note = await printedNote(page); assert.ok(notes.includes(note), note);
    await page.locator('.practice-play .answers').getByRole('button', { name: answerName(note), exact: true }).first().click();
  }
  assert.match(await page.locator('#practice-counts').textContent(), new RegExp(String(count)));
};
try {
  await Promise.all(primaryViewports.map(async ({ id, viewport, hasTouch }) => {
    const page = await open({ viewport, hasTouch }, saved);
    const shot = async name => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(folder, `${engine}-${id}-${name}.png`) }); } };
    await notesMode(page, 'Practice');
    assert.match(await page.locator('#preset-summary').textContent(), /^G♯ Major · G♯3–G♯4 · Lines and Spaces \(individual notes chosen\) · Treble clef$/);
    await shot('1-setup');

    await page.getByRole('button', { name: 'Share activity', exact: true }).click();
    const share = page.locator('.activity-share-dialog[open]');
    await page.waitForFunction(() => document.querySelector('.activity-share-dialog[open] textarea')?.value);
    const link = await readActivityLink(await share.locator('textarea').inputValue(), notesAdapter);
    assert.equal(link.kind, 'loaded');
    assert.equal(link.value.ranges[0].pool.join(' '), study.notes);
    await share.getByRole('button', { name: 'Close', exact: true }).click();

    await startPractice(page); await shot('2-practice'); await round(page, study.notes.split(' '), 12);
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await untouched(page, 'after practice');

    // Custom names the change and starts a separate range.
    await page.reload(); await notesMode(page, 'Practice'); await openRange(page);
    await rangeDialog(page).getByRole('button', { name: 'Custom', exact: true }).click();
    const notice = rangeDialog(page).getByText('Custom can’t edit G♯ major yet. It starts a new range in A♭ major, without individual note choices. The saved range stays.', { exact: true });
    await notice.waitFor(); await notice.scrollIntoViewIfNeeded(); await shot('3-custom');
    assert.ok(await rangeDialog(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${id}: no sideways scrolling`);

    // My Presets offers every one of them. The later format is named.
    await rangeDialog(page).getByRole('button', { name: 'Back to range options', exact: true }).click();
    await rangeDialog(page).getByRole('button', { name: 'My Presets', exact: true }).click();
    assert.equal(await rangeDialog(page).locator('[data-preset-id]').count(), rows.length + 1);
    assert.deepEqual(await rangeDialog(page).locator('.range-picker-unread li').allTextContents(), ['“Later study” needs a newer version of tuNotes.']);
    await shot('4-my-presets');
    await rangeDialog(page).locator('[data-preset-id="custom-a-sharp"]').click(); await rangeDialog(page).getByRole('button', { name: 'Keep this range', exact: true }).click(); await applyDraft(page);
    assert.match(await page.locator('#preset-summary').textContent(), /^A♯ Major · A♯3–G𝄪4 /);
    await startPractice(page); await round(page, rows.find(row => row.id === 'a-sharp').notes.split(' '), 6); await page.getByRole('button', { name: 'Finish', exact: true }).click();
    assert.equal((await untouched(page, 'after another range')).configuration.presetId, await page.locator('.tug-inline').count() ? 'custom-a-sharp' : study.source.id, 'only builds that can record version 2 remember the new choice');

    await page.reload(); await notesMode(page, 'Practice'); await openRange(page); await rangeDialog(page).getByRole('button', { name: 'Custom', exact: true }).click();
    await useRange(page); await startPractice(page); await waitNotesSaved(page);
    const data = JSON.parse(JSON.stringify((await readNotesData(page)).customPresets));
    assert.deepEqual(data.filter(p => customPresets.some(q => q.id === p.id)), customPresets); assert.ok(data.every(p => customPresets.some(q => q.id === p.id) || !p.collection), 'Custom writes only the existing format');
    await page.context().close();
  }));

  // Screens that know ordinary keys only say so, play a stand-in and keep the choice.
  const reason = `“${study.source.name}” can be played in Practice and Challenge, not here yet.`, options = { viewport: { width: 1366, height: 650 } };
  await Promise.all(['memory', 'yard-guard'].map(async game => {
    const page = await open(options, saved, `/notes/?game=${game}`), notice = page.locator(`#${game}-preset-stand-in`);
    await notice.waitFor({ state: 'attached' }); assert.equal(await notice.textContent(), `${reason} Using Treble — Lines + Spaces for now.`, game);
    await untouched(page, game, false);
    if (folder) await page.screenshot({ path: join(folder, `${engine}-${game}.png`) });
    await page.context().close();
  }));
  const worksheet = await open(options, saved, '/resources/worksheets/'); await worksheet.getByRole('button', { name: 'Choose notes', exact: true }).first().click();
  await rangeDialog(worksheet).getByRole('button', { name: 'My Presets', exact: true }).click();
  assert.equal(await rangeDialog(worksheet).locator('[data-preset-id]').count(), 1); assert.ok((await rangeDialog(worksheet).locator('.range-picker-unread li').allTextContents()).includes(reason));
  // Local multiplayer starts a profile with such a default on the first range.
  const together = structuredClone(saved); Object.assign(together.configuration, { remember: true, profileId: 'seat-1' });
  const players = await open(options, together); await notesMode(players, 'Multi Player'); await players.locator('.multiplayer-setup').waitFor(); await untouched(players, 'multiplayer');

  assert.deepEqual(errors, []);
  console.log(`${engine}: ${rows.length} version 2 ranges opened, practiced as written, named elsewhere, shared without rewriting saved work, at ${primaryViewports.length} sizes`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
