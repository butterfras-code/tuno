// Run against an open Tug build. Chromium needs classic scrollbars and fractional
// display scaling to expose the one-pixel overflow during a held touch.
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { notesMode, expandRange as openRange } from './notes-setup-helpers.mjs';

const touch = process.env.TUNO_BROWSER !== 'firefox';
const browser = touch ? await chromium.launch({
  ignoreDefaultArgs: ['--hide-scrollbars'],
  args: ['--force-device-scale-factor=1.5'],
}) : await firefox.launch();
const host = await tugHost();
try {
  const page = await browser.newPage({
    viewport: { width: 412, height: 690 }, hasTouch: touch, deviceScaleFactor: 1.5,
  });
  await page.goto(host.origin + '/notes/');
  await notesMode(page, 'Practice');
  await openRange(page);
  const dialog = page.locator('.chromatic-tug:modal');
  const pitch = dialog.getByLabel('Starting pitch', { exact: true });
  await dialog.getByLabel('Activity', { exact: true }).selectOption('play');
  await dialog.getByLabel('Part', { exact: true }).selectOption('trumpet-bb');
  await pitch.selectOption('C4');
  assert.equal(await pitch.inputValue(), 'C4');
  await dialog.getByRole('button', { name: '8', exact: true }).click();
  assert.equal(await dialog.getByLabel('Range size', { exact: true }).inputValue(), '8');
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await page.waitForTimeout(400); // Let the handle settle on the octave stop.
  const box = await dialog.locator('.tug-handle').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const client = touch && await page.context().newCDPSession(page);
  const finger = (type, dy = 0) => client.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + dy }],
  });
  const monitor = await dialog.evaluateHandle(d => {
    const score = d.querySelector('.tug-score');
    const layouts = new Set();
    let redraws = 0;
    new MutationObserver(records => { redraws += records.length; }).observe(score, { childList: true });
    function sample() {
      const regions = d.querySelectorAll('.tug-score, .tug-score svg.staff, .tug-yard, .tug-actions button');
      layouts.add([...regions].flatMap(node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height];
      }).join());
      requestAnimationFrame(sample);
    }
    sample();
    return () => ({ redraws, layouts: layouts.size });
  });
  if (touch) await finger('touchStart');
  else { await page.mouse.move(x, y); await page.mouse.down(); }
  let changes = 0, previous = 'C4';
  for (const [dy, expected] of [[16, 'B3'], [20, 'B3'], [34, 'Bb3'], [52, 'A3'], [34, 'Bb3'], [16, 'B3'], [0, 'C4']]) {
    if (previous !== expected) changes++;
    previous = expected;
    if (touch) await finger('touchMove', dy);
    else await page.mouse.move(x, y + dy);
    await page.waitForTimeout(250);
    assert.equal(await pitch.inputValue(), expected);
    assert.deepEqual(await monitor.evaluate(read => read()), { redraws: changes, layouts: 1 }, expected);
  }
  if (touch) await finger('touchEnd');
  else await page.mouse.up();
  await page.waitForTimeout(250);
  assert.deepEqual(await monitor.evaluate(read => read()), { redraws: changes, layouts: 1 });
  console.log('Tug held steady across', changes, 'pitch changes.');
} finally {
  await browser.close();
  await host.close();
}
