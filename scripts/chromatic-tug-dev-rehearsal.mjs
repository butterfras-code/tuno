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
  await button('Increase pitch').click();
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'F#4');
  assert.equal(await notes(), 'F♯4 G♯4 A♯4 B4 C♯5 D♯5 E♯5 F♯5');
  await button('⇄ G♭').click();
  assert.equal(await notes(), 'G♭4 A♭4 B♭4 C♭5 D♭5 E♭5 F5 G♭5');
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'Gb4');
  await tug.getByLabel('Starting pitch', { exact: true }).selectOption('F4');
  await button('5').click();
  await button('Link starting pitch and key').click();
  await button('Major key').click();
  await tug.locator('[data-key=Db]').click();
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'F4');
  await button('Edit notes').click();
  await tug.locator('.tug-grid').getByText('D♮', { exact: true }).waitFor();
  await button('Done').click();
  await button('Link starting pitch and key').click();
  const handle = tug.locator('.tug-handle');
  await button('Edit notes').click();
  for (const row of ['All sharps', 'All flats', 'All naturals']) {
    await button(row).click();
    assert.notEqual(await notes(), five);
    await button(row).click();
    assert.equal(await button(row).getAttribute('aria-pressed'), 'false');
    if (row === 'All flats') assert.doesNotMatch(await notes(), /♭/);
    if (row === 'All naturals') assert.equal(await notes(), 'B♭4');
    await button('Use notes in key').click();
    assert.equal(await notes(), five);
  }
  await button('F♯').click();
  assert.equal(await handle.isEnabled(), true);
  assert.ok(await tug.locator('.tug-yard.edited').isVisible());
  assert.ok(await button('Practice →').isDisabled());
  await handle.press('ArrowRight');
  assert.match(await notes(), /F♯4/);
  await handle.press('ArrowLeft');
  await button('F♯').click();
  assert.equal(await notes(), five);
  await button('Done').click();
  await page.waitForTimeout(350);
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
  const size = tug.getByLabel('Range size'),
    pitch = tug.getByLabel('Starting pitch', { exact: true });
  await size.click();
  await tug.locator('.tug-sizes').getByText('12', { exact: true }).click();
  assert.equal(await size.inputValue(), '12');
  await size.fill('29');
  await size.press('Enter');
  assert.equal(await handle.textContent(), '29');
  assert.equal(await tug.locator('.tug-marks button').last().textContent(), '32');
  await size.fill('14');
  await size.press('Enter');
  assert.equal(await size.inputValue(), '14');
  await size.fill('17');
  await size.press('Escape');
  assert.equal(await size.inputValue(), '14');
  await button('On notes').click();
  const moving = await tug.locator('.tug-flight').count();
  assert.equal(moving, 2);
  await button('Key signature').click();
  await button('On notes').click();
  await tug.locator('.tug-flight').first().waitFor({ state: 'detached' });
  assert.equal(await tug.locator('.queue-note text').count(), 14);
  await button('Key signature').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button('On notes').click();
  assert.equal(await tug.locator('.tug-flight').count(), 0);
  const wheel = async (node, delta) => {
    await node.hover();
    await page.mouse.wheel(0, delta);
    await page.waitForTimeout(65);
  };
  await wheel(size, -5);
  assert.equal(await size.inputValue(), '14');
  await wheel(size, -36);
  assert.equal(await size.inputValue(), '15');
  const end = tug.locator('.queue-note[data-wheel=size]');
  const endX = async () => (await end.boundingBox()).x;
  const before = await endX();
  await wheel(end, -90);
  assert.equal(await size.inputValue(), '16');
  assert.ok(Math.abs((await endX()) - before) < 4);
  assert.equal(await tug.locator('line.continuation').count(), 1);
  await page.mouse.wheel(0, 90);
  await page.waitForTimeout(80);
  assert.equal(await size.inputValue(), '15');
  await wheel(handle, 90);
  assert.equal(await size.inputValue(), '14');
  await wheel(pitch, -90);
  assert.equal(await pitch.inputValue(), 'F#4');
  await wheel(tug.locator('.queue-note[data-wheel=pitch]'), 90);
  assert.equal(await pitch.inputValue(), 'F4');
  await wheel(button('Major key'), -90);
  assert.equal(await pitch.inputValue(), 'C4');
  await button('↶ Undo').click();
  assert.equal(await pitch.inputValue(), 'F4');
  await button('↻ Reset').click();
  assert.equal(await notes(), five);
  const rope = tug.locator('.rope > path').first();
  const official = await tug.getByRole('img', { name: 'Percy pulling the rope' }).count();
  if (official) {
    for (const count of [3, 22]) {
      await size.fill(String(count));
      await size.press('Enter');
      // Compare the painted endpoint to the bite in the independently transformed portrait.
      const distance = await tug.locator('.tug-yard').evaluate((yard) => {
        const path = yard.querySelector('.rope > path'),
          portrait = yard.querySelector('.head > g');
        const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
        const bite = new DOMPoint(328, 189).matrixTransform(portrait.getScreenCTM());
        return Math.hypot(end.x - bite.x, end.y - bite.y);
      });
      assert.ok(distance < 2, 'The rope must reach Percy’s jaw at size ' + count);
      const fixed = await rope.getAttribute('d');
      await page.waitForTimeout(130);
      assert.equal(await rope.getAttribute('d'), fixed);
    }
    await button('↻ Reset').click();
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const tail = tug.locator('[id$="-tail"]');
  if (official) {
    assert.equal(await tail.count(), 1);
    const transform = await tail.getAttribute('transform');
    await page.waitForTimeout(250);
    assert.notEqual(await tail.getAttribute('transform'), transform);
  }
  const gesture = async (dx, dy, cancel = false) => {
    await page.waitForTimeout(300);
    const box = await handle.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    if (cancel) await handle.dispatchEvent('pointercancel', { pointerId: 1 });
    await page.mouse.up();
  };
  await gesture(74, 4);
  if (official) {
    const released = await rope.getAttribute('d');
    await page.waitForTimeout(155);
    assert.notEqual(await rope.getAttribute('d'), released);
  }
  assert.equal(await size.inputValue(), '8');
  assert.equal(await pitch.inputValue(), 'F4');
  await gesture(0, -22);
  assert.equal(await pitch.inputValue(), 'F#4');
  await gesture(74, 0, true);
  assert.equal(await size.inputValue(), '8');
  await button('↻ Reset').click();
  await button('Practice →').click();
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
  assert.equal(await tug.getByLabel('Answer method', { exact: true }).inputValue(), 'movable-do');
  await tug.locator('.tug-presets').click();
  await picker.getByRole('button', { name: 'Back to voices' }).click();
  await picker.getByRole('button', { name: 'Back to range options' }).click();
  await picker.getByRole('button', { name: 'Clef', exact: true }).click();
  await picker.getByRole('button', { name: 'Treble', exact: true }).click();
  await picker.locator('[data-preset-id="treble-lines"]').click();
  await picker.getByRole('button', { name: 'Keep this range', exact: true }).click();
  const disjoint = await notes();
  await button('Labels').click();
  await button('Apply').click();
  await openRange(page);
  assert.equal(await notes(), disjoint);
  assert.equal(await handle.isVisible(), false);
  await button('↻ Reset').click();
  const activity = tug.getByLabel('Activity', { exact: true }),
    part = tug.getByLabel('Part', { exact: true }),
    method = tug.getByLabel('Answer method', { exact: true });
  await activity.selectOption('play');
  await part.selectOption('tuba');
  assert.equal(await notes(), 'B♭1 C2 D2 E♭2 F2');
  assert.equal(await method.inputValue(), 'tuba-3');
  await activity.selectOption('read');
  await part.selectOption('alto');
  await pitch.selectOption('B2');
  await button('Increase pitch').click();
  assert.equal(await pitch.inputValue(), 'C3');
  await button('↻ Reset').click();
  await button('Edit notes').click();
  await button('F♯').click();
  await method.selectOption('names');
  await button('Apply').click();
  await page.reload();
  await notesMode(page, 'Practice');
  await openRange(page);
  assert.equal(await notes(), 'F4 F♯4 G4 A4 B♭4 C5');
  assert.ok(await tug.locator('.tug-yard.edited').isVisible());
  for (const [start, answer] of [
    ['Gb4', 'C♭'],
    ['F#4', 'E♯'],
  ]) {
    await button('↻ Reset').click();
    await button('8').click();
    await pitch.selectOption(start);
    await method.selectOption('names');
    await button('Practice →').click();
    await page
      .locator('.answer[aria-label="' + answer + '"]:enabled')
      .first()
      .waitFor();
    await page.reload();
    await notesMode(page, 'Practice');
    await openRange(page);
    assert.equal(await pitch.inputValue(), start);
    assert.equal((await notes()).split(' ').length, 8);
  }
  await button('↻ Reset').click();
  await button('22').click();
  await button('Edit notes').click();
  await button('F♯').click();
  const shown = await tug.locator('.queue-note').evaluateAll((list) => list.map((n) => n.dataset.pitch));
  assert.deepEqual(shown, ['F4', 'F♯4', 'G4', 'A4', 'B♭4', 'C5', 'D5', 'E5', 'F5', 'F♯5', 'F♯7']);
  assert.equal((await notes()).split(' ').length, 26);
  await button('Use notes in key').click();
  assert.equal(await tug.locator('.tug-yard.edited').count(), 0);
  await button('Done').click();
  await button('5').click();
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(400);
  const touchBox = await handle.boundingBox();
  const point = { x: touchBox.x + touchBox.width / 2, y: touchBox.y + touchBox.height / 2 };
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: point.x + 40, y: point.y - 20 }],
  });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await pitch.inputValue(), 'F#4');
  assert.ok(Number(await size.inputValue()) > 5);
  await button('Cancel').click();
  await tug.waitFor({ state: 'hidden' });
  await openRange(page);
  assert.equal(await size.inputValue(), '8');
  await page.keyboard.press('Escape');
  await tug.waitFor({ state: 'hidden' });
  const closedRope = page.locator('.chromatic-tug .rope > path').first();
  const stopped = await closedRope.getAttribute('d');
  await page.waitForTimeout(160);
  assert.equal(await closedRope.getAttribute('d'), stopped);
  assert.deepEqual(errors, []);
  console.log('Chromatic Tug practice checks passed.');
} finally {
  await browser.close();
}
