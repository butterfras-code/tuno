// Needs a build with Chromatic Tug open: see `tugHost`. Chromium only: it uses its touch protocol.
import assert from 'node:assert/strict';
import { chromium } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { expandRange as openRange, notesMode } from './notes-setup-helpers.mjs';

const browser = await chromium.launch(), host = await tugHost();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(4500);
  await page.goto(host.origin + '/notes/');
  await notesMode(page, 'Practice');
  await openRange(page);
  const tug = page.locator('.chromatic-tug:modal');
  const picker = page.locator('.range-picker-dialog[open]');
  const button = (name) => tug.getByRole('button', { name, exact: true });
  // The staff is described in words: “F sharp 4, G 4”.
  const notes = async () => (await tug.locator('.staff').getAttribute('aria-label')).replaceAll(', ', '|').replaceAll(' sharp ', '♯').replaceAll(' flat ', '♭').replaceAll(' ', '').replaceAll('|', ' ');
  const buddy = tug.getByRole('button', { name: /^(Percy|Pip), / });
  const five = 'F4 G4 A4 B♭4 C5';
  await button('↻ Reset').click();
  assert.equal(await notes(), five);
  await button('Major key').click();
  await tug.locator('[data-key=Cb]').click();
  assert.match(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), /^Cb/);
  assert.match(await notes(), /C♭. D♭. E♭. F♭. G♭./);
  assert.ok(await button('Apply').isEnabled());
  await button('↶ Undo').click();
  assert.equal(await notes(), five);
  const link = button('Link starting pitch and key');
  assert.ok(
    await link.evaluate((button) => {
      const text = document.createRange();
      text.selectNodeContents(button.firstChild);
      return text.getBoundingClientRect().bottom <= button.querySelector('svg').getBoundingClientRect().top + 2;
    }),
    'The link icon sits below “in”.',
  );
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
  assert.ok(await button('Apply').isEnabled());
  await tug.getByLabel('Range size').fill('3');
  await tug.getByLabel('Range size').press('Enter');
  assert.equal(await notes(), 'G♭4 A♭4 B♭4');
  await button('⇄ F♯').click();
  assert.equal(await notes(), 'F♯4 G♯4 A♯4');
  await button('⇄ G♭').click();
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'Gb4');
  await tug.getByLabel('Starting pitch', { exact: true }).selectOption('F4');
  await button('5').click();
  await link.click();
  await button('Major key').click();
  await tug.locator('[data-key=Db]').click();
  assert.equal(await tug.getByLabel('Starting pitch', { exact: true }).inputValue(), 'F4');
  await button('Edit notes').click();
  await tug.locator('.tug-grid').getByText('D♮', { exact: true }).waitFor();
  await button('Done').click();
  await link.click();
  const handle = tug.locator('.tug-handle');
  await button('Edit notes').click();
  for (const row of ['All sharps', 'All flats', 'All naturals']) {
    await button(row).click();
    if (row === 'All naturals') assert.notEqual(await notes(), five);
    else assert.match(await notes(), row === 'All sharps' ? /B♯4/ : /F♭4.*C♭5/);
    await button(row).click();
    assert.equal(await button(row).getAttribute('aria-pressed'), 'false');
    assert.equal(await notes(), five);
    assert.equal(await tug.locator('.tug-yard.edited').count(), 0);
    await button('Use notes in key').click();
    assert.equal(await notes(), five);
  }
  await button('All sharps').click();
  await button('All flats').click();
  await button('All sharps').click();
  assert.equal(await button('All flats').getAttribute('aria-pressed'), 'true');
  assert.match(await notes(), /F♭4.*C♭5/);
  await button('↶ Undo').click();
  assert.equal(await button('All sharps').getAttribute('aria-pressed'), 'true');
  await button('↻ Reset').click();
  assert.equal(await notes(), five);
  await button('F♯').click();
  await button('All sharps').click();
  await button('All sharps').click();
  assert.equal(await notes(), 'F4 F♯4 G4 A4 B♭4 C5');
  assert.equal(await handle.isEnabled(), true);
  assert.ok(await tug.locator('.tug-yard.edited').isVisible());
  const band = tug.locator('.tug-spectrum path').first();
  const start = await band.evaluate((path) => getComputedStyle(path).strokeDashoffset);
  await page.waitForFunction(
    (initial) => getComputedStyle(document.querySelector('.tug-spectrum path')).strokeDashoffset !== initial,
    start,
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await band.evaluate((path) => path.getAnimations().length), 0);
  assert.equal(await tug.locator('.tug-spectrum').evaluate((g) => getComputedStyle(g).opacity), '1');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.ok(await button('Practice →').isDisabled());
  await buddy.click();
  assert.equal(await notes(), 'F4 F♯4 G4 A4 B♭4 C5 D5 E5 F5 F♯5');
  await button('↶ Undo').click();
  assert.equal(await notes(), 'F4 F♯4 G4 A4 B♭4 C5');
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
  // Tapping the buddy advances through the visible stops. No wrapping at the end.
  for (const next of [8, 12, 15, 22, 22]) {
    await buddy.click();
    assert.equal(await size.inputValue(), String(next));
    assert.equal(await pitch.inputValue(), 'F4');
  }
  await button('↶ Undo').click();
  assert.equal(await size.inputValue(), '15');
  await size.fill('9');
  await size.press('Enter');
  await buddy.press('Enter');
  assert.equal(await size.inputValue(), '12');
  await buddy.press('Space');
  assert.equal(await size.inputValue(), '15');
  await button('5').click();
  await size.click();
  await tug.locator('.tug-sizes').getByText('12', { exact: true }).click();
  assert.equal(await size.inputValue(), '12');
  await size.fill('29');
  await size.press('Enter');
  assert.equal(await handle.locator('text').textContent(), '29');
  assert.equal(await tug.locator('.tug-marks button').last().textContent(), '32');
  await buddy.click();
  assert.equal(await size.inputValue(), '32');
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
  await wheel(pitch, 90);
  await wheel(tug.locator('.queue-note[data-wheel=pitch]'), 90);
  assert.equal(await pitch.inputValue(), 'E4');
  await wheel(pitch, -90);
  assert.equal(await pitch.inputValue(), 'F4');
  await wheel(button('Major key'), -90);
  assert.equal(await pitch.inputValue(), 'C4');
  await button('↶ Undo').click();
  assert.equal(await pitch.inputValue(), 'F4');
  await button('↻ Reset').click();
  assert.equal(await notes(), five);
  const rope = tug.locator('.rope > path').first();
  const checkKnot = async () => {
    const distance = await tug.locator('.tug-yard').evaluate((yard) => {
      const path = yard.querySelector('.rope > path'),
        grip = yard.querySelector('.tug-handle svg > g');
      const end = path.getPointAtLength(0).matrixTransform(path.getScreenCTM());
      const knot = new DOMPoint(-28, 0).matrixTransform(grip.getScreenCTM());
      return Math.hypot(end.x - knot.x, end.y - knot.y);
    });
    assert.ok(distance < 1, 'The braid must meet the knot throughout a pull.');
  };
  // The hand should move between musical steps, even with reduced motion.
  const rest = await handle.boundingBox();
  const grabX = rest.x + rest.width / 2,
    grabY = rest.y + rest.height / 2;
  await page.mouse.move(grabX, grabY);
  await page.mouse.down();
  await page.mouse.move(grabX + 8, grabY - 9);
  const held = await handle.boundingBox();
  assert.ok(Math.abs(held.x - rest.x - 8) < 1 && Math.abs(held.y - rest.y + 9) < 1);
  assert.equal(await notes(), five);
  await checkKnot();
  await page.mouse.move(grabX + 95, grabY - 60);
  assert.ok((await handle.boundingBox()).y < rest.y - 48);
  await checkKnot();
  await page.mouse.move(grabX, grabY);
  await page.mouse.up();
  assert.equal(await notes(), five);
  const official = await tug.getByRole('img', { name: 'Percy pulling the rope' }).count();
  if (official) {
    for (const count of [3, 22]) {
      await size.fill(String(count));
      await size.press('Enter');
      // Compare the painted endpoint to the bite in the independently transformed portrait.
      const distances = await tug.locator('.tug-yard').evaluate((yard) => {
        const path = yard.querySelector('.rope > path'),
          portrait = yard.querySelector('.head > g'),
          collar = portrait.querySelector('[id$="-collar"]');
        const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
        const bite = new DOMPoint(328, 189).matrixTransform(portrait.getScreenCTM());
        const throat = new DOMPoint(208, 254).matrixTransform(portrait.getScreenCTM());
        const band = new DOMPoint(0, 0).matrixTransform(collar.getScreenCTM());
        return {
          bite: Math.hypot(end.x - bite.x, end.y - bite.y),
          throat: Math.hypot(throat.x - band.x, throat.y - band.y),
          // In portrait coordinates the near ear meets the neck at x ≈ 96.
          rearEdge: 208 + collar.getBBox().x,
        };
      });
      assert.ok(distances.bite < 2, 'The rope must reach Percy’s jaw at size ' + count);
      assert.ok(distances.rearEdge >= 90, 'The collar must stay off Percy’s back');
      assert.ok(distances.throat < 0.1, 'The collar must follow Percy’s throat at size ' + count);
      await checkKnot();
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
    const idle = await handle.locator('svg').getAttribute('style');
    const transform = await tail.getAttribute('transform');
    await page.waitForTimeout(250);
    assert.notEqual(await tail.getAttribute('transform'), transform);
    assert.notEqual(await handle.locator('svg').getAttribute('style'), idle);
    await checkKnot();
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
  // A disjoint reading preset cannot keep Movable Do. Require an explicit answer change.
  const retained = tug.getByLabel('Answer method', { exact: true });
  assert.equal(await retained.inputValue(), 'movable-do');
  assert.ok(await button('Apply').isDisabled());
  await retained.selectOption('names');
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
    ['Ab4', 'B flat'],
    ['D4', 'F sharp'],
    // E♯, B♯ and C♭ share other buttons (B08). notes-contextual-answers-browser-check.mjs covers them.
    ['F#4', 'A sharp'],
    ['C#4', 'F sharp'],
    ['Gb4', 'D flat'],
  ]) {
    await button('↻ Reset').click();
    await button('8').click();
    await pitch.selectOption(start);
    await method.selectOption('names');
    await button('Practice →').click();
    await page
      .locator(`.answer[aria-label^="${answer}"]:enabled`)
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
  const client = await page.context().newCDPSession(page);
  const dogBox = await buddy.boundingBox();
  const dogPoint = { x: dogBox.x + dogBox.width * 0.8, y: dogBox.y + dogBox.height / 2 };
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [dogPoint] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await size.inputValue(), '8');
  await button('5').click();
  await page.waitForTimeout(400);
  const touchBox = await handle.boundingBox();
  const point = { x: touchBox.x + touchBox.width / 2, y: touchBox.y + touchBox.height / 2 };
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
  await page.setViewportSize({ width: 360, height: 640 });
  await openRange(page);
  await activity.selectOption('play');
  await part.selectOption('trumpet-bb');
  await pitch.selectOption('Ab3');
  await size.fill('13');
  await size.press('Enter');
  const flat = 'A♭3 B♭3 C4 D♭4 E♭4 F4 G4 A♭4 B♭4 C5 D♭5 E♭5 F5';
  assert.equal(await notes(), flat);
  await button('⇄ G♯').click();
  assert.equal(await notes(), 'G♯3 A♯3 B♯3 C♯4 D♯4 E♯4 Fdouble♯4 G♯4 A♯4 B♯4 C♯5 D♯5 E♯5');
  assert.equal(await tug.locator('.staff .key-accidental').count(), 7);
  assert.equal(await tug.locator('.tug-message').isVisible(), false);
  assert.ok(await button('Practice →').isEnabled());
  await button('⇄ A♭').click();
  assert.equal(await notes(), flat);
  await button('On notes').click();
  assert.equal(await tug.locator('.staff .key-accidental').count(), 0);
  await button('Key signature').click();
  const layout = () => tug.evaluate((node) => [
    node.scrollTop, node.scrollHeight, node.querySelector('.tug-yard').getBoundingClientRect().top,
  ]);
  const prior = await layout();
  await button('Major key').click();
  await tug.locator('.tug-keys').waitFor();
  assert.deepEqual(await layout(), prior);
  await page.keyboard.press('Escape');
  await tug.locator('.tug-keys').waitFor({ state: 'hidden' });
  assert.deepEqual(await layout(), prior);
  assert.equal(await link.innerText(), 'Key');
  const steps = await tug.locator('.tug-step').evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().top));
  assert.equal(new Set(steps).size, 1);
  assert.ok(await tug.evaluate((node) => node.scrollWidth === node.clientWidth && node.scrollHeight === node.clientHeight));
  await button('Edit notes').click();
  await button('B♭').click();
  assert.equal(await notes(), flat.replaceAll(/B♭\d /g, ''));
  await button('Use notes in key').click();
  await button('Done').click();
  await page.setViewportSize({ width: 844, height: 390 });
  await tug.locator('.tug-handle').waitFor();
  assert.ok(await tug.evaluate((node) => {
    const staff = node.querySelector('.tug-paper').getBoundingClientRect();
    const yard = node.querySelector('.tug-yard').getBoundingClientRect();
    return staff.right <= yard.left + 1 && yard.bottom <= innerHeight && node.scrollHeight === node.clientHeight;
  }));
  await button('Apply').click();
  assert.equal(await page.locator('.tug-inline .staff').getAttribute('aria-label'), 'A flat 3, B flat 3, C 4, D flat 4, E flat 4, F 4, G 4, A flat 4, B flat 4, C 5, D flat 5, E flat 5, F 5');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')));
  assert.equal(saved.source.name, 'A♭3–F5 · A♭ major');
  assert.equal(saved.showKeySignature, true);
  assert.equal(saved.pool.join(' '), flat);
  await page.reload();
  await notesMode(page, 'Practice');
  await openRange(page);
  assert.equal(await notes(), flat);
  assert.equal(await method.inputValue(), 'trumpet-bb');
  await button('Cancel').click();
  await tug.waitFor({ state: 'hidden' });
  await notesMode(page, 'Options');
  await page.waitForTimeout(160);
  const closedRope = page.locator('.chromatic-tug .rope > path').first();
  const stopped = await closedRope.getAttribute('d');
  await page.waitForTimeout(160);
  assert.equal(await closedRope.getAttribute('d'), stopped);
  await notesMode(page, 'Practice');
  await page.setViewportSize({ width: 1366, height: 768 });
  await openRange(page);
  await button('↻ Reset').click();
  await button('8').click();
  await button('Edit notes').click();
  await button('F♯').click();
  await method.selectOption('names');
  const edited = 'F4 F♯4 G4 A4 B♭4 C5 D5 E5 F5 F♯5';
  assert.equal(await notes(), edited);
  assert.equal(await size.inputValue(), '8');
  assert.equal(await tug.locator('.tug-stats strong').innerText(), '10 notes selected');
  assert.ok(await tug.evaluate((node) => node.clientHeight === node.scrollHeight));
  await button('Apply').click();
  const verifyApplied = async () => {
    await page.locator('.tug-inline .tug-top strong').filter({hasText:'F4–F♯5 · F major'}).waitFor();
    const range = await page.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')));
    assert.equal(range.source.name, 'F4–F♯5 · F major');
    assert.deepEqual(range.source.range, ['F4', 'F5']);
    assert.equal(range.pool.join(' '), edited);
    assert.match(await page.locator('.tug-inline .staff').getAttribute('aria-label'), /^F 4, .*F sharp 5$/);
  };
  await verifyApplied();
  await page.reload();
  await notesMode(page, 'Practice');
  await verifyApplied();
  await openRange(page);
  assert.equal(await notes(), edited);
  assert.equal(await size.inputValue(), '8');
  await button('Edit notes').click();
  await button('All naturals').click();
  await button('Apply').click();
  await page.reload();
  await notesMode(page, 'Practice');
  await openRange(page);
  await button('Edit notes').click();
  assert.equal(await button('All naturals').getAttribute('aria-pressed'), 'true');
  await button('All naturals').click();
  assert.equal(await notes(), edited);
  await gesture(74, -36);
  assert.equal(await size.inputValue(), '11');
  assert.equal(await pitch.inputValue(), 'G4');
  assert.equal(await button('F♯').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  console.log('Chromatic Tug practice checks passed.');
} finally {
  await browser.close(); await host.close();
}
