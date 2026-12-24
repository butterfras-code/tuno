/** Theoretical keys in Chromatic Tug: defaults, deliberate respelling, undo, linking, note edits, and Practice without saving.
 * Run against the local development build only: npm run dev:official. TUNO_BROWSER=firefox runs it there.
 * KEYS_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { openRange, notesMode } from './notes-setup-helpers.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.KEYS_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const browser = await ({ chromium, firefox })[engine].launch();
const symbols = text => text.replaceAll(' double sharp', '𝄪').replaceAll(' double flat', '𝄫').replaceAll(' sharp', '♯').replaceAll(' flat', '♭');
async function rehearse(id, viewport, hasTouch) {
  const page = await (await browser.newContext({ viewport, hasTouch })).newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message)); page.setDefaultTimeout(8000);
  const saved = () => page.evaluate(() => JSON.stringify(localStorage));
  await page.goto('http://127.0.0.1:5173/notes/?tug'); await notesMode(page, 'Practice'); await openRange(page);
  const tug = page.locator('.chromatic-tug[open]'), button = name => tug.getByRole('button', { name, exact: true });
  const pitch = tug.getByLabel('Starting pitch', { exact: true }), size = tug.getByLabel('Range size'), key = button('Major key');
  const notes = async () => symbols(await tug.locator('.staff').getAttribute('aria-label')).replace(/ (?=\d)/g, '').replaceAll(', ', ' ');
  const signs = () => tug.locator('.staff').evaluate(svg => [svg.querySelectorAll('.key-accidental').length, svg.querySelectorAll('.note-accidental').length]);
  const shot = async name => { if (folder) { await page.waitForTimeout(1500); await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: `${folder}/${engine}-${id}-${name}.png` }); } };

  // An ordinary range is saved first. Nothing below may replace it.
  await pitch.selectOption('G4'); await size.fill('8'); await size.press('Enter');
  await tug.getByLabel('Answer method').selectOption('names'); await button('Apply').click(); await tug.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => localStorage.getItem('tunotes:class-personal-range')?.includes('G4'));
  const before = await saved();
  await openRange(page);
  await button('Increase pitch').click();
  assert.equal(await key.innerText(), 'A♭ major', 'moving up from G major prefers the ordinary key');
  assert.equal(await notes(), 'A♭4 B♭4 C5 D♭5 E♭5 F5 G5 A♭5'); await shot('1-a-flat');
  await button('⇄ G♯').click();
  assert.equal(await key.innerText(), 'G♯ major');
  assert.equal(await notes(), 'G♯4 A♯4 B♯4 C♯5 D♯5 E♯5 F𝄪5 G♯5'); assert.deepEqual(await signs(), [7, 0]);
  assert.match(await tug.locator('.tug-message').innerText(), /can’t be saved or shared/); await shot('2-g-sharp-signature');
  await button('On notes').click(); await page.waitForTimeout(1400);
  assert.deepEqual(await signs(), [0, 8], 'every note has its own sign'); await shot('3-g-sharp-on-notes');
  await button('Key signature').click(); await page.waitForTimeout(1400);

  // Size and Undo keep the chosen spelling. Moving on does not.
  await size.fill('5'); await size.press('Enter'); assert.equal(await notes(), 'G♯4 A♯4 B♯4 C♯5 D♯5');
  await button('↶ Undo').click(); assert.equal(await notes(), 'G♯4 A♯4 B♯4 C♯5 D♯5 E♯5 F𝄪5 G♯5');
  await button('Increase pitch').click(); assert.equal(await key.innerText(), 'A major');
  await button('Decrease pitch').click(); assert.equal(await key.innerText(), 'A♭ major');
  await button('⇄ G♯').click(); await button('Decrease key').click(); assert.equal(await key.innerText(), 'C♯ major');
  await button('↶ Undo').click(); assert.equal(await key.innerText(), 'G♯ major');
  await button('Increase key').click(); assert.equal(await key.innerText(), 'G♯ major', 'the keys stop here');
  await key.click(); assert.equal(await tug.locator('.tug-keys button').count(), 15); assert.equal(await tug.locator('.tug-keys [aria-pressed=true]').count(), 0);
  await page.keyboard.press('Escape');

  // Unlinked, the signature stays G♯ major. Linked again, the key follows the start.
  const link = button('Link starting pitch and key');
  await link.click(); await pitch.selectOption('A4'); assert.equal(await key.innerText(), 'G♯ major'); assert.match(await notes(), /^A4 B♯4 C♯5/);
  await link.click(); assert.equal(await key.innerText(), 'A major');
  for (const [start, scale] of [['D#4', 'D♯4 E♯4 F𝄪4 G♯4 A♯4 B♯4 C𝄪5 D♯5'], ['A#4', 'A♯4 B♯4 C𝄪5 D♯5 E♯5 F𝄪5 G𝄪5 A♯5']]) {
    await pitch.selectOption(start); assert.equal(await notes(), scale); assert.deepEqual(await signs(), [7, 0]); await shot('4-' + start.slice(0, 1).toLowerCase() + '-sharp-signature');
  }

  // Note edits: the double row is there only when the key needs it, and follows a respelling.
  await pitch.selectOption('G#4'); await button('Edit notes').click();
  const doubles = tug.locator('.tug-grid').getByRole('button', { name: /double/ });
  assert.deepEqual(await doubles.evaluateAll(all => all.map(node => node.getAttribute('aria-label'))), ['F double sharp']); await shot('5-g-sharp-edit');
  await doubles.click(); assert.equal(await notes(), 'G♯4 A♯4 B♯4 C♯5 D♯5 E♯5 G♯5');
  await button('⇄ A♭').click(); assert.equal(await notes(), 'A♭4 B♭4 C5 D♭5 E♭5 F5 A♭5'); assert.equal(await doubles.count(), 0);
  await button('⇄ G♯').click(); await button('Use notes in key').click(); assert.match(await notes(), /F𝄪5 G♯5$/); await button('Done').click();

  // Custom opens the ordinary key with the same sounds. Leaving it changes nothing.
  await tug.locator('.tug-presets').click();
  const picker = page.locator('.range-picker-dialog[open]');
  await picker.getByRole('button', { name: 'Custom', exact: true }).click(); await picker.getByText(/individual note choices/).first().waitFor();
  await page.keyboard.press('Escape'); await tug.locator('.tug-presets:focus').waitFor(); assert.equal(await key.innerText(), 'G♯ major');

  // Practice works, and the saved range, history and settings stay as they were.
  await button('Practice →').click(); await page.locator('.practice-play .staff').first().waitFor();
  assert.match(await page.locator('.practice-play h2').first().innerText(), /G♯ major/);
  assert.equal(await page.locator('.practice-play .staff .key-accidental').count(), 7); await shot('6-practice');
  await page.locator('.practice-play details.practice-help summary').click();
  assert.match(await page.locator('.keyboard-help').last().innerText(), /Shift \+ ↑ \+ letter = 𝄪/); await page.locator('.practice-play details.practice-help summary').click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click(); await page.getByRole('heading', { name: 'Practice results' }).waitFor();
  await page.getByRole('button', { name: 'Edit setup', exact: true }).click(); await shot('7-setup');
  assert.equal(await page.getByRole('button', { name: 'Share activity' }).isVisible(), false, 'ranges with note choices have no share button');
  assert.equal(await saved(), before, 'nothing about the range reached storage');
  await page.reload(); await notesMode(page, 'Practice'); await openRange(page);
  assert.equal(await key.innerText(), 'G major', 'the saved range is still there');
  assert.deepEqual(errors, []); await page.context().close();
}
try {
  await Promise.all([rehearse('chromebook', { width: 1366, height: 650 }, false), rehearse('phone', { width: 390, height: 844 }, true)]);
  console.log(`${engine}: theoretical keys rehearsed in Chromatic Tug on a Chromebook and a phone`);
} finally { await browser.close(); }
