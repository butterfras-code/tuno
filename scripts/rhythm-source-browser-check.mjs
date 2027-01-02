import { toFeedback } from './dig-ending.mjs';
import { captureFailure } from './verification-screenshots.mjs';
/** Cross-browser completed capture checks; not a physical latency/device test.
 * Uses the local build; optional COUNT_WRITING_URL overrides the hosted fixture. */
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
const host = process.env.COUNT_WRITING_URL ? null : await hostBuild();
const url = process.env.COUNT_WRITING_URL || new URL('/prototypes/rhythm-walk/', host.url).href;
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const output = `dist/validation/rhythm-source-${engine}`;
await mkdir(output, { recursive: true });
const report = { engine, attempts: [], physicalDevice: false, screenReader: false };

// Taps go through real browser input, so a busy computer can send some of them late,
// and the app is right to refuse those. Tap again only when the tap times recorded in
// the page show that this script was unsteady. Refusing steady taps is an app fault.
const steadyRange = 0.05;
async function tapAlong(page, input, pad) {
 const previous = await page.evaluate(() => sessionStorage.getItem('tuno.rhythm-walk.timing.v1'));
 for (let attempt = 1; ; attempt++) {
  await pad.waitFor();
  assert.ok(await page.locator('.performance-surface .pad').isDisabled(), 'Calibration locks practice');
  await page.waitForFunction(() => window.audioStarts.length >= 16);
  await pad.evaluate((node, type) => {
   window.calibrationStarts = window.audioStarts.slice(-16);
   window.tapTimes = [];
   window.recordTap ??= event => window.tapTimes.push(window.audioClock.currentTime - (performance.now() - event.timeStamp) / 1000);
   node.addEventListener(type, window.recordTap);
  }, input === 'keyboard' ? 'keydown' : 'pointerdown');
  // Touch / mouse also covers a stalled audio clock: the clicks fall 300 ms behind real
  // time after the sixth measured beat, and taps that stay with the clicks must still count.
  if (input === 'pointer') await page.evaluate(() => {
   const clock = window.audioClock, slipAt = window.calibrationStarts[9] + 0.4;
   const native = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime').get;
   Object.defineProperty(clock, 'currentTime', { configurable: true, get() {
    const time = native.call(this);
    return time < slipAt ? time : Math.max(slipAt, time - 0.3);
   } });
  });

  // Use the scheduled audio beats so pointer capture and keyboard focus go through the browser.
  // Four warm-up clicks precede the twelve measured taps.
  const bounds = await pad.boundingBox();
  assert.ok(bounds);
  for (let beat = 4; beat < 16; beat++) {
   await page.waitForFunction(i => window.audioClock.currentTime >= window.calibrationStarts[i] + 0.12, beat);
   if (input === 'keyboard') await page.keyboard.press('Space');
   else await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  }
  await pad.waitFor({ state: 'hidden' });
  const { saved, offsets } = await page.evaluate(() => ({
   saved: sessionStorage.getItem('tuno.rhythm-walk.timing.v1'),
   offsets: window.tapTimes.map((time, i) => time - window.calibrationStarts[i + 4]),
  }));
  if (JSON.parse(saved)?.method === 'tap') return;
  const range = Math.max(...offsets) - Math.min(...offsets);
  const taps = offsets.map(offset => Math.round(offset * 1000)).join(', ');
  assert.ok(range > steadyRange, `The app refused steady ${input} taps (ms after each click): ${taps}`);
  assert.equal(saved, previous, 'Refused taps keep the previous offset');
  assert.ok(attempt < 3, `This computer is too busy to tap steadily (ms after each click): ${taps}`);
  console.log(`Unsteady ${input} taps sent by this script; tapping again (ms after each click): ${taps}`);
  await page.getByRole('button', { name: 'Tap-along calibration', exact: true }).click();
 }
}

async function checkCalibration(page, input) {
 const button = name => page.getByRole('button', { name, exact: true });
 const dialog = page.getByRole('dialog', { name: 'Timing setup' });
 const storageKey = 'tuno.rhythm-walk.timing.v1';
 const readSaved = () => page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), storageKey);
 await button('Perform').click();
 await button('Calibrate').click();
 await dialog.getByLabel('Calibration input').selectOption(input);
 await button('Tap-along calibration').click();
 const pad = button('Calibration pad');
 await tapAlong(page, input, pad);
 const saved = await readSaved();
 assert.equal(saved?.method, 'tap');
 assert.equal(saved.input, input);
 assert.ok(saved.seconds > 0.04 && saved.seconds < 0.3, `Saved the delayed ${input} taps: ${saved.seconds}s`);
 await page.reload();
 await button('Calibrate').click();
 assert.equal(await dialog.getByLabel('Calibration input').inputValue(), input);
 assert.match(await dialog.textContent(), /Tap-along timing offset:.*Saved for this session/);
 assert.deepEqual(await readSaved(), saved);

 await button('Tap-along calibration').click();
 await pad.waitFor();
 await button('Cancel calibration').click();
 await pad.waitFor({ state: 'hidden' });
 assert.match(await dialog.textContent(), /Calibration cancelled/);
 assert.deepEqual(await readSaved(), saved, 'Cancelling retains the previously measured offset');
 await button('Close timing setup').click();
 assert.ok(await button('Performance pad').isEnabled(), 'Practice unlocks after cancellation');
 return input;
}
try {
 for (const style of ['tap', 'hold']) {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
   const original = AudioContext.prototype.createOscillator;
   window.audioStarts = [];
   AudioContext.prototype.createOscillator = function () {
    window.audioClock = this; const osc = original.call(this), start = osc.start.bind(osc);
    osc.start = time => { window.audioStarts.push(time); start(time); }; return osc;
   };
   const originalURL = URL.createObjectURL;
   URL.createObjectURL = blob => { window.evidence = blob.text().then(JSON.parse); return originalURL(blob); };
   document.addEventListener('click', e => { if (e.target instanceof HTMLAnchorElement && e.target.download) e.preventDefault(); }, true);
  });
  await page.goto(`${url}?fixture=quarters`);
  const counts = page.locator('[data-count-id]');
  const labels = await counts.evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-label')));
  assert.ok(labels.length && labels.every(label => /^Measure \d+, beat \d+, empty$/.test(label) && !/\([1-6e&a+]\)/.test(label)));
  await writeFile(`${output}/${style}-empty-accessibility.yml`, await counts.first().ariaSnapshot());
  await counts.first().focus(); await page.keyboard.press('1');
  assert.equal(await counts.first().textContent(), '1');
  await writeFile(`${output}/${style}-accessibility.yml`, await counts.first().ariaSnapshot());
  await page.getByRole('button', { name: 'Perform', exact: true }).click();
  await page.getByRole('group', { name: 'How to play', exact: true }).getByRole('button', { name: style === 'hold' ? 'Tap + Hold' : 'Tap', exact: true }).click();
  await page.getByLabel('Tempo (quarter-note BPM)', { exact: true }).fill('120');
  await page.getByLabel('Metronome during exercise', { exact: true }).check();
  await page.getByRole('button', { name: 'Performance pad', exact: true }).click();
  await page.waitForFunction(() => window.audioStarts.length >= 4);
  // Wait on the real audio clock; synthetic DOM keyboard edges avoid IPC scheduling jitter.
  await page.evaluate(async style => {
   const sleep = ms => new Promise(r => setTimeout(r, ms));
   const wait = async time => { while (audioClock.currentTime < time) await sleep(2); };
   const start = audioStarts[0] + 2, pad = document.querySelector('.pad');
   for (let i = 0; i < 8; i++) {
    await wait(start + i * .5);
    pad.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    await wait(start + i * .5 + (style === 'hold' ? .45 : .05));
    pad.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
   }
  }, style);
  await page.locator('.performance-results').waitFor({ state: 'attached' });
  await toFeedback(page);
  const result = await page.locator('.performance-results').textContent();
  assert.equal(await page.locator('.performance-results details').count(), 0, 'input area has no duplicate numerical review');
  assert.equal(await page.locator('.performance-setup .setting-hint').count(), 0, 'instructions live in Practice help');
  assert.equal(await page.locator('.timing-evidence').isVisible(), false, 'diagnostic evidence is not displayed');
  assert.equal(await page.locator('.timing-timeline').count(), 2, 'the graph retains performance evidence');
  assert.equal(await page.locator('#feedback-panel').evaluate(n => n === document.activeElement), true);
  // Diagnostics remain available to automation without exposing them in the input area.
  await page.locator('.timing-evidence button').evaluate(button => button.click());
  const record = await page.evaluate(() => window.evidence);
  assert.equal(record.assessment.matchedNotes, 8);
  assert.equal(record.assessment.missing, 0); assert.equal(record.assessment.extra, 0);
  if (style === 'hold') assert.equal(record.assessment.hold, 100);
  else assert.equal(record.assessment.hold, null);
  assert.equal(record.status, 'completed'); assert.equal(record.playStyle, style);
  assert.equal(record.exercise.score.measures.length, 2);
  assert.equal(record.exercise.measures, undefined);
  assert.deepEqual(errors, []);
  await page.getByRole('button', { name: 'Counts', exact: true }).click();
  assert.equal(await counts.first().textContent(), '1');
  assert.equal(await page.locator('.performance-results').textContent(), result);
  await page.getByRole('button', { name: 'Perform', exact: true }).click();
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('heading', { name: 'Interrupted attempt' }).waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Next exercise', exact: true }).click();
  assert.equal(await page.locator('.performance-results').count(), 0);
  await page.reload();
  assert.equal(await page.getByRole('button', { name: 'Perform', exact: true }).getAttribute('aria-pressed'), 'true', 'reload restores Perform');
  await page.getByRole('button', { name: 'Counts', exact: true }).click();
  await page.reload();
  assert.equal(await page.getByRole('button', { name: 'Counts', exact: true }).getAttribute('aria-pressed'), 'true', 'reload restores Counts');
  const calibrationInput = await checkCalibration(page, style === 'tap' ? 'keyboard' : 'pointer');
  assert.deepEqual(errors, []);
  report.attempts.push({ style, result, status: record.status, calibrationInput });
  await context.close();
 }
 report.passed = true;
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2)); await browser.close(); await host?.close(); }
