/** Ranges with individual note choices, written by a later version: practiced and shared as written, never rewritten by the Custom editor.
 * COLLECTION_SCREENSHOTS=<folder> also saves the screens for review. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { readActivityLink } from '../src/shared/sharing/activity-link.ts';
import { answerName, notesMode, openRange, printedNote, rangeDialog, startPractice, useRange } from './notes-setup-helpers.mjs';
import { readNotesData, waitNotesSaved } from './notes-storage-helpers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.COLLECTION_SCREENSHOTS;
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild(), errors = [];
const { rows, links } = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/collections-v1.json', import.meta.url), 'utf8'));
const both = rows.find(row => row.id === 'both-names');
const saved = { ...emptySnapshot(), customPresets: rows.map(row => row.source) };
saved.configuration.presetId = both.source.id;
// As exported: storage may also hold empty optional fields.
const stored = async page => JSON.parse(JSON.stringify((await readNotesData(page)).customPresets.filter(p => rows.some(row => row.source.id === p.id))));
try {
  await Promise.all(primaryViewports.map(async ({ id, viewport, hasTouch }) => {
    const context = await browser.newContext({ viewport, hasTouch }), page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const shot = async name => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(folder, `${engine}-${id}-${name}.png`) }); } };
    const url = new URL('/notes/', host.url).href;
    await page.addInitScript(data => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tunotes:data:v1', JSON.stringify(data)); sessionStorage.setItem('seeded', '1'); } }, saved);
    await page.goto(url); await notesMode(page, 'Practice');
    assert.match(await page.locator('#preset-summary').textContent(), /^C Major · C4–C5 · Lines and Spaces \(individual notes chosen\) · Treble clef$/);
    await shot('1-setup');

    // A link carries the same notes to another device.
    await page.getByRole('button', { name: 'Share activity', exact: true }).click();
    const share = page.locator('.activity-share-dialog[open]');
    await page.waitForFunction(() => document.querySelector('.activity-share-dialog[open] textarea')?.value);
    await shot('2-share');
    const link = await share.locator('textarea').inputValue(), result = await readActivityLink(link, notesAdapter);
    assert.equal(result.kind, 'loaded'); assert.equal(result.value.ranges[0].pool.join(' '), both.notes);
    // The other student's own unsaved range stays as it was.
    const guest = await browser.newContext({ viewport, hasTouch }), opened = await guest.newPage(), own = { ...both.source, id: 'custom-tug', collection: { ...both.source.collection, include: ['B♭'] } };
    await opened.addInitScript(data => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tunotes:data:v1', JSON.stringify(data)); sessionStorage.setItem('seeded', '1'); } }, { ...emptySnapshot(), customPresets: [own], configuration: { ...emptySnapshot().configuration, presetId: own.id } });
    await opened.goto(url); await waitNotesSaved(opened);
    const mine = () => readNotesData(opened, data => JSON.stringify([data.customPresets, data.configuration.presetId])), before = await mine(); assert.ok(before.includes('B♭'));
    opened.on('pageerror', error => errors.push(error.message));
    await opened.goto(link); await startPractice(opened);
    for (let i = 0; i < 6; i++) { const note = await printedNote(opened); assert.ok(both.notes.split(' ').includes(note), note); await opened.locator('.answers:visible').getByRole('button', { name: answerName(note), exact: true }).first().click(); }
    if (folder) await opened.screenshot({ path: join(folder, `${engine}-${id}-2-opened.png`) });
    await opened.getByRole('button', { name: 'Finish', exact: true }).click(); await opened.goto(url); await waitNotesSaved(opened); assert.equal(await mine(), before);
    await guest.close(); await share.getByRole('button', { name: 'Close', exact: true }).click();

    // Every readable range is offered. The rest are named.
    await openRange(page); const dialog = rangeDialog(page);
    await dialog.getByRole('button', { name: 'My Presets', exact: true }).click();
    assert.equal(await dialog.locator('[data-preset-id]').count(), rows.filter(row => row.opens === true).length);
    assert.equal(await dialog.getByRole('list', { name: 'Saved ranges that can’t be used here', exact: true }).getByRole('listitem').count(), rows.filter(row => row.opens !== true).length);
    await page.keyboard.press('Escape');

    // Practice shows only the chosen notes, and either name of one key is right only for itself.
    await startPractice(page);
    const allowed = both.notes.split(' ');
    for (let i = 0; i < 12; i++) {
      const note = await printedNote(page); assert.ok(allowed.includes(note), note);
      if (i === 0) await shot('3-practice');
      await page.locator('.practice-play .answers').getByRole('button', { name: answerName(note), exact: true }).first().click();
    }
    assert.match(await page.locator('#practice-counts').textContent(), /12/);
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await waitNotesSaved(page);
    assert.deepEqual(await stored(page), saved.customPresets, 'practice rewrites no saved range');

    // The Custom editor says what it leaves out, and starts a separate range.
    await page.reload(); await notesMode(page, 'Practice'); await openRange(page);
    await rangeDialog(page).getByRole('button', { name: 'Custom', exact: true }).click();
    const notice = rangeDialog(page).getByText('This range has individual note choices, which can’t be edited here.', { exact: false });
    await notice.waitFor(); await notice.scrollIntoViewIfNeeded(); await shot('4-custom');
    assert.ok(await rangeDialog(page).evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${id}: no sideways scrolling`);
    await useRange(page); await startPractice(page); await waitNotesSaved(page);
    const after = (await readNotesData(page)).customPresets;
    assert.deepEqual(await stored(page), saved.customPresets);
    assert.ok(after.filter(p => !rows.some(row => row.source.id === p.id)).every(p => !('collection' in p)), 'the editor writes only the existing format');
    await context.close();
  }));
  // Links from a later version.
  for (const { range, app, url } of links) {
    const row = rows.find(item => item.id === range), page = await browser.newPage({ viewport: { width: 1366, height: 650 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL(new URL(url).pathname + new URL(url).search, host.url).href);
    const notice = page.locator('.shared-activity-notice'); await notice.waitFor();
    assert.match(await notice.textContent(), /^Shared activity/, `${range} ${app}`);
    assert.equal(await page.locator('.shared-activity-error').count(), 0);
    if (app === 'tunotes') {
      await startPractice(page);
      for (let i = 0; i < 6; i++) {
        const note = await printedNote(page); assert.ok(row.notes.split(' ').includes(note), `${range}: ${note}`);
        await page.locator('.practice-play .answers').getByRole('button', { name: answerName(note), exact: true }).first().click();
      }
      await waitNotesSaved(page);
      assert.deepEqual((await readNotesData(page)).customPresets, [], 'opening a link saves no range');
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(`${engine}: ranges with individual note choices are practiced and shared as written, and never rewritten, at ${primaryViewports.length} sizes; ${links.length} links from a later version checked.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
