// Run against the local development build only.
import assert from 'node:assert/strict';
import { chromium } from './test-browsers.mjs';
import { openRange, notesMode } from './notes-setup-helpers.mjs';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(4500);
  await page.goto('http://127.0.0.1:5173/notes/?tug');
  await notesMode(page, 'Practice');
  await openRange(page);
  const tug = page.locator('.chromatic-tug[open]');
  const picker = page.locator('.range-picker-dialog[open]');
  const button = (name) => tug.getByRole('button', { name, exact: true });
  const notes = () => tug.locator('.staff').getAttribute('aria-label');
  const five = 'F4 G4 A4 B♭4 C5';
  assert.equal(await notes(), five);
  for (const cancel of [true, false]) {
    await tug.locator('.tug-presets').click();
    await picker.getByText('Soprano presets', { exact: true }).waitFor();
    await picker.getByRole('button', { name: 'Custom', exact: true }).click();
    for (let i = 0; i < 3; i++) await picker.getByRole('button', { name: 'Highest note: move up' }).click();
    if (cancel) await page.keyboard.press('Escape');
    else await picker.getByRole('button', { name: 'Accept', exact: true }).click();
    await tug.locator('.tug-presets:focus').waitFor();
    assert.equal(await notes(), cancel ? five : five + ' D5 E5 F5');
  }
  await button('Apply').click();
  await openRange(page);
  assert.equal(await notes(), five + ' D5 E5 F5');
  await button('5').click();
  await button('Increase pitch').click();
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'F#4');
  // G-flat's fourth degree (C-flat) is unavailable on the production answer layout.
  await tug.getByLabel('Range size').fill('3');
  await tug.getByLabel('Range size').press('Tab');
  await tug.getByLabel('Major key').selectOption('Gb');
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'Gb4');
  await tug.getByLabel('Starting pitch', { exact: true }).selectOption('F4');
  await button('5').click();
  await button('Link starting pitch and key').click();
  await tug.getByLabel('Major key').selectOption('Db');
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'F4');
  await button('Edit notes').click();
  await tug.locator('.tug-grid').getByText('D♮', { exact: true }).waitFor();
  await button('Edit notes').click();
  await button('Link starting pitch and key').click();
  const handle = tug.locator('.tug-handle');
  await button('Edit notes').click();
  for (const row of ['All sharps', 'All flats', 'All naturals']) {
    await button(row).click();
    assert.notEqual(await notes(), five);
    await button(row).click();
    assert.equal(await notes(), five);
  }
  await button('Edit notes').click();
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 75, y - 36, { steps: 4 });
  await page.mouse.up();
  assert.ok((await notes()).startsWith('G4 '));
  assert.equal((await notes()).split(' ').length, 8);
  await tug.getByLabel('Starting pitch', { exact: true }).selectOption('F4');
  await button('15').click();
  assert.ok((await notes()).endsWith('F6'));
  await handle.press('ArrowRight');
  assert.equal(await tug.locator('.queue-note').count(), 9);
  await button('22').click();
  assert.ok((await notes()).endsWith('F7'));
  await button('5').click();
  await button('Practice').click();
  await page
    .getByText(/F major · Movable Do/)
    .first()
    .waitFor();
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')).pool.join(' ')),
    five,
  );
  await page.reload();
  await notesMode(page, 'Practice');
  await openRange(page);
  assert.equal(await notes(), five);
  assert.equal(await tug.getByLabel('Part', { exact: true }).inputValue(), 'vocal-soprano');
  assert.equal(await tug.getByLabel('Answer method', { exact: true }).inputValue(), 'movable');
  await button('All ranges').click();
  await picker.getByRole('button', { name: 'Clef', exact: true }).click();
  await picker.getByRole('button', { name: 'Treble', exact: true }).click();
  await picker.locator('[data-preset-id="treble-lines"]').click();
  await picker.getByRole('button', { name: 'Keep this range', exact: true }).click();
  const disjoint = await notes();
  await button('On notes').click();
  await button('Apply').click();
  await openRange(page);
  assert.equal(await notes(), disjoint);
  assert.equal(await handle.isVisible(), false);
  await page.keyboard.press('Escape');
  assert.deepEqual(errors, []);
  console.log('Chromatic Tug practice checks passed.');
} finally {
  await browser.close();
}
