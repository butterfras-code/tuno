/** Saved work that this version cannot read: the student is told, can practice, and nothing is lost or renamed.
 * UNREAD_SCREENSHOTS=<folder> also saves the screens for review. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { captureFailure } from './verification-screenshots.mjs';
import { readNotesData, waitNotesSaved } from './notes-storage-helpers.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { choosePreset, notesMode, openData, openRange, rangeDialog, startPractice } from './notes-setup-helpers.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { names } from '../src/shared/brand/names.ts';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.UNREAD_SCREENSHOTS;
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild(), errors = [];
const saved = JSON.parse(readFileSync(new URL('../tests/fixtures/musical-model/saved-work-v7.json', import.meta.url), 'utf8'));
// The name proves that saved text is shown as text.
const newer = { id: 'custom-current', name: 'F𝄪 study <img src=x onerror=alert(1)>', clef: 'treble', range: ['F##4', 'C5'], futureRule: { scale: 'melodic-minor' } };
saved.customPresets.splice(2, 0, newer);
saved.profiles[0].defaultPresetId = saved.configuration.presetId = newer.id;
saved.profiles[0].contexts.splice(1, 0, { ...saved.profiles[0].contexts[0], fingerprint: saved.profiles[0].contexts[0].fingerprint.replace('F4', 'F𝄪4') });
const sentence = `“${newer.name}” needs a newer version of ${names.tunotes}.`;
const untouched = async (page, label) => {
  const data = await readNotesData(page);
  assert.deepEqual(data.customPresets.find(p => p.id === newer.id), newer, `${label}: the range`);
  assert.deepEqual(data.profiles[0].contexts.find(c => c.fingerprint.includes('𝄪')), saved.profiles[0].contexts[1], `${label}: the history`);
  return data;
};
try {
  await Promise.all(primaryViewports.map(async ({ id, viewport, hasTouch }) => {
    const context = await browser.newContext({ viewport, hasTouch }), page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message)); page.on('dialog', dialog => { errors.push(`dialog: ${dialog.message()}`); void dialog.dismiss(); });
    const shot = name => folder && page.screenshot({ path: join(folder, `${engine}-${id}-${name}.png`) });
    const url = new URL('/notes/', host.url).href;
    await page.addInitScript(data => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tunotes:data:v1', JSON.stringify(data)); sessionStorage.setItem('seeded', '1'); } }, saved);
    await page.goto(url); await notesMode(page, 'Practice');

    const notice = page.locator('#preset-stand-in');
    assert.equal(await notice.textContent(), `${sentence} Using Treble — Lines + Spaces for now.`);
    await notice.scrollIntoViewIfNeeded(); await page.evaluate(() => document.fonts.ready); await shot('1-setup');
    const box = await notice.boundingBox(); assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width, `${id}: the message fits`);

    await openRange(page); await rangeDialog(page).getByRole('button', { name: 'My Presets', exact: true }).click();
    const list = rangeDialog(page).getByRole('list', { name: 'Saved ranges that can’t be used here', exact: true });
    assert.deepEqual(await list.getByRole('listitem').allTextContents(), [sentence]);
    assert.equal(await list.getByRole('button').count(), 0, 'it cannot be started');
    assert.equal(await rangeDialog(page).locator('[data-preset-id]').count(), 5, 'every other saved range is offered');
    assert.equal(await page.locator('img[src="x"]').count(), 0);
    await list.scrollIntoViewIfNeeded(); await shot('2-my-presets');
    assert.ok(await rangeDialog(page).evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1), `${id}: no sideways scrolling`);
    await page.keyboard.press('Escape');

    // Playing on the stand-in range does not replace the saved choice.
    await startPractice(page); await page.keyboard.press('e');
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await waitNotesSaved(page);
    let data = await untouched(page, 'after practice');
    assert.equal(data.configuration.presetId, newer.id); assert.equal(data.profiles[0].defaultPresetId, newer.id);

    await page.reload(); await openData(page);
    const kept = page.locator('#unread-data');
    assert.equal(await kept.textContent(), `${sentence} 1 practice record can’t be opened here. Nothing was removed. Backups include it.`);
    assert.equal(await page.locator('#storage-status').textContent(), '', 'saving works');
    assert.match(await page.locator('.local-data .preset-name, #profile-preset').first().textContent(), /F𝄪 study/);
    await kept.scrollIntoViewIfNeeded(); await shot('3-backups');

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup', exact: true }).click()]);
    const backup = readFileSync(await download.path());
    assert.deepEqual(JSON.parse(backup).customPresets.find(p => p.id === newer.id), newer);
    await page.locator('#import-backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
    const preview = page.locator('#import-preview'); await preview.filter({ hasText: 'Replace all current' }).waitFor();
    assert.ok((await preview.textContent()).includes(`${sentence} 1 practice record can’t be opened here. It will be kept.`));
    await preview.scrollIntoViewIfNeeded(); await shot('4-import');
    await page.getByRole('button', { name: `Replace ${names.tunotes} data`, exact: true }).click(); await page.locator('#import-preview').filter({ hasText: 'Changes saved.' }).waitFor();
    await untouched(page, 'after import');

    // An explicit choice replaces the saved choice, and the message goes away.
    await choosePreset(page, 'bass-spaces'); assert.equal(await notice.isVisible(), false);
    await startPractice(page); data = await untouched(page, 'after choosing another range');
    assert.equal(data.configuration.presetId, 'bass-spaces');
    await context.close();
  }));
  assert.deepEqual(errors, []);
  console.log(`${engine}: unreadable saved work is named, kept through practice, reload, export and import, and never replaces a choice, at ${primaryViewports.length} sizes.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
