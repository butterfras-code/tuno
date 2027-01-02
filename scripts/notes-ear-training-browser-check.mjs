// Run after build:official. Synthetic capture deliberately hears the reference.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { notesMode } from './notes-setup-helpers.mjs';
import { hostBuild, hostedFolder } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { vocalStarters, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { reviewScreenshot, savesPictures } from './verification-screenshots.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild();
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
const button = name => page.getByRole('button', { name, exact: true });
const counts = page.locator('#practice-counts');
const tones = () => page.evaluate(() => window.tones);
const range = (low, high, instrument) => normalizePreset({ ...vocalStarters[0], id: 'custom-shared', range: [low, high], instrument });
async function start(preset, pace = 'instant', prepare) {
  const auto = { value: { type: 'half', dots: 0 }, bpm: 120, lookahead: true, sound: true };
  await page.goto(await activityUrl(host.url, notesAdapter, { mode: 'practice', ranges: [captureRange(preset, false, true)], pace,
    ...(pace === 'auto' ? { auto } : {}), intro: false, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' }));
  if (prepare) await prepare();
  // Ask the low note first so the echo and syllable assertions have a known target.
  if (preset.id === 'custom-shared') await page.evaluate(() => {
    window.restoreDraw = Math.random;
    Math.random = () => .01;
  });
  await button('Start Practice').click();
  await page.locator('.practice-play:visible').waitFor();
  await page.evaluate(() => {
    if (window.restoreDraw) Math.random = window.restoreDraw;
    delete window.restoreDraw;
    return document.fonts.ready;
  });
}
// Sample at the end of the echo guard, before the next microphone frame or beat.
async function listenThroughTail(hear) {
  await hear.evaluate(button => {
    window.listening = undefined;
    button.addEventListener('click', () => {
      const score = () => document.querySelector('#practice-counts').textContent;
      // A beat that ended just before the click is counted on the app's next 25 ms tick. It is not one that Do let through.
      let before;
      setTimeout(() => { before = score(); }, 100);
      const observer = new MutationObserver(() => {
        if (button.textContent !== 'Hear Do') return;
        observer.disconnect();
        window.listening = { before, after: score(), hold: document.querySelector('.notes-mic-hold')?.value };
      });
      observer.observe(button, { childList: true });
    }, { once: true, capture: true });
  });
  await hear.click();
  return (await page.waitForFunction(() => window.listening)).jsonValue();
}
async function screens(mode) {
  for (const {id, viewport} of viewportProfiles) {
    await page.setViewportSize(viewport);
    if (savesPictures()) await page.waitForTimeout(160);
    else await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    await reviewScreenshot(page, { fullPage: mode === 'setup', path: 'dist/validation/ear-' + engine + '-' + id + '-' + mode + '.png' });
    if (mode === 'setup') {
      await page.locator('.preset-preview-scene .reference-do:visible, .tug-notation .reference-do:visible').waitFor();
      continue;
    }
    const audio = page.locator('.staff-audio button:visible');
    assert.equal(await audio.count(), mode === 'solfege' ? 2 : 1);
    const overlaps = await audio.evaluateAll(buttons => buttons.flatMap(button => {
      const b = button.getBoundingClientRect();
      if (b.width < 47.9 || b.height < 47.9) return [`${button.textContent} is ${b.width}x${b.height}`];
      return [...document.querySelectorAll('.staff-panel > .staff *')].filter(mark => {
        const r = mark.getBoundingClientRect();
        return r.width && r.height && r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom;
      }).map(mark => `${button.textContent} over ${mark.getAttribute('class') ?? mark.tagName}`);
    }));
    assert.deepEqual(overlaps, [], id + ' ' + mode + ' clear of music and feedback');
    const bad = await page.locator('.practice-play > .control-row button:visible, .staff-audio button:visible').evaluateAll(items => items.filter(item => {
      const r = item.getBoundingClientRect();
      return r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1 ||
        !item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }).map(item => item.textContent));
    assert.deepEqual(bad, [], id + ' ' + mode);
  }
}
try {
  await page.addInitScript(() => {
    window.hz = 0;
    window.tones = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.tones.push(this.frequency.value);
      return start.apply(this, args);
    };
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    AnalyserNode.prototype.getFloatTimeDomainData = function (buffer) {
      for (let i = 0; i < buffer.length; i++) buffer[i] = .2 * Math.sin(2 * Math.PI * window.hz * i / this.context.sampleRate);
    };
  });
  await page.goto(new URL('/notes/', host.url).href);
  await notesMode(page, 'Practice');
  const tug = page.locator('#solo-tug');
  if (JSON.parse(readFileSync(new URL('../release.json', hostedFolder()), 'utf8')).chromaticTug) {
    await tug.waitFor();
    await tug.getByLabel('Activity', { exact: true }).selectOption('sing');
    await tug.getByLabel('Answer method', { exact: true }).selectOption('names');
    await button('Hear Do').click();
    assert.equal(Math.round((await tones()).at(-1)), 349);
    await screens('setup');
    await page.setViewportSize({width: 1366, height: 650});
    await tug.getByRole('button', { name: 'Major key' }).click();
    await tug.locator('[data-key=G]').click();
    await button('Hear Do').click();
    assert.equal(Math.round((await tones()).at(-1)), 392, 'Hear the new key before starting');
    await tug.getByLabel('Activity', { exact: true }).selectOption('play');
    assert.equal(await button('Hear Do').count(), 0);
  }
  await start(range('C4', 'C4', 'trumpet-bb'));
  const sounds = button('Sound after answers');
  assert.equal(await sounds.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('c');
  assert.deepEqual(await tones(), []);
  await sounds.click();
  for (const key of ['c', 'c', 'c']) await page.keyboard.press(key);
  assert.deepEqual((await tones()).map(Math.round), [233,233,233]);
  await button('Solfège').click();
  await page.keyboard.press('5'); // C is Sol in F.
  assert.equal((await tones()).length, 4);
  const instrument = async id => {
    await page.getByRole('button', { name: /^Choose instrument/ }).click();
    await page.locator('.instrument-picker [data-instrument="' + id + '"]').click();
  };
  await instrument('piano');
  await button('Answer C 4').click();
  assert.deepEqual((await tones()).map(Math.round), Array(5).fill(233));
  await instrument('trumpet-bb');
  await page.getByText(/Choose two notes with no fingering in common/).waitFor();
  await start(range('C4', 'D4', 'trumpet-bb'));
  await instrument('trumpet-bb');
  const step = page.getByRole('dialog', { name: 'Rest your hand' });
  if (await step.isVisible()) await step.getByRole('button', { name: /^(Skip|Play)$/ }).first().click();
  await page.keyboard.down('j'); await page.keyboard.down('l');
  await page.waitForFunction(() => window.tones.length === 1);
  await button('Open (Space)').click();
  await page.keyboard.up('j'); await page.keyboard.up('l');
  await page.waitForFunction(() => window.tones.length === 2);
  assert.deepEqual((await tones()).map(Math.round), [262,233], 'written D4 then explicit Open C4');
  const miss = async () => {
    const transform = await page.locator('.practice-play .staff .notehead').first().getAttribute('transform');
    const y = Number(/translate\(\S+ ([-\d.]+)\)/.exec(transform)[1]);
    await page.keyboard.press(y === 130 ? 'g' : 'f');
    assert.match(await counts.textContent(), /0 correct . 1 attempts/);
  };
  await start(vocalStarters[0]);
  await miss();
  assert.equal((await tones()).length, 1);
  await start(vocalStarters[0], 'correct');
  assert.equal(await sounds.getAttribute('aria-pressed'), 'true');
  await miss();
  assert.deepEqual(await tones(), []);
  await start(range('F4', 'G4', 'vocal-soprano'), 'instant', async () => {
    await button('Hear Do').click();
    await page.locator('.activity-setup-toolbar:visible .start-split-toggle').click();
    await page.locator('[data-input-tile="mic"]:visible').click();
    assert.equal(await page.locator('.input-mic-panel').getByRole('button', { name: 'Hear Do' }).count(), 0);
    await page.keyboard.press('Escape');
  });
  await button('Start mic').click();
  await button('Stop mic').waitFor();
  const hear = button('Hear Do');
  await hear.click();
  await page.evaluate(() => { window.hz = 349.228; });
  await page.waitForTimeout(500);
  const echo = await listenThroughTail(hear);
  assert.match(echo.after, /0 attempts/);
  assert.equal(echo.hold, 0);
  // Same pitch, no silent frame between the echo tail and the singer.
  await page.waitForFunction(() => document.querySelector('#practice-counts').textContent.includes('1 correct'));
  assert.match(await page.locator('.answer-feedback').first().textContent(), /Do \(F\)!/);
  assert.match(await page.locator('.practice-play .answer-feedback-announcement').first().textContent(), /Do, F!/);
  assert.deepEqual((await tones()).map(Math.round), [349,349,349]);
  await button('Finish').click();
  const result = await page.getByText(/Average response/).first().textContent();
  assert.ok(Number(/Average response ([\d.]+)/.exec(result)[1]) < 1.5, result);
  await start(range('A4', 'Bb4', 'vocal-soprano'));
  await button('Mic').click();
  await button('Start mic').click();
  assert.doesNotMatch(await page.locator('.answer-feedback').first().textContent(), /Mi/);
  await page.evaluate(() => { window.hz = 349.228; });
  await page.waitForFunction(() => document.querySelector('.answer-feedback')?.textContent.includes('That was Mi (A).'));
  assert.deepEqual(await tones(), []);
  await page.evaluate(() => { window.hz = 0; });
  // In F major, B natural is a raised fourth. Letter-only feedback would say Fa.
  await start(normalizePreset({ ...vocalStarters[0], id: 'custom-shared', range: ['B4', 'C5'], accidentals: 'both' }));
  await button('Mic').click();
  await button('Start mic').click();
  await hear.waitFor();
  await page.evaluate(() => { window.hz = 349.228; });
  await page.waitForFunction(() => document.querySelector('.answer-feedback')?.textContent.includes('That was Fi (B).'));
  assert.match(await page.locator('.practice-play .answer-feedback-announcement').first().textContent(), /That was Fi, B\./);
  await start(vocalStarters[0], 'auto');
  await page.waitForFunction(() => !document.querySelector('.staff-counting-in'));
  await page.waitForTimeout(1100);
  await page.keyboard.press('f');
  await page.waitForFunction(() => window.tones.some(hz => hz >= 349 && hz <= 524));
  await screens('names');
  await page.setViewportSize({width: 1366, height: 650});
  await button('Mic').click();
  const auto = await listenThroughTail(hear);
  assert.equal(auto.after, auto.before, 'Auto Every waits during Do and the tail');
  await screens('mic');
  await page.setViewportSize({width: 1366, height: 650});
  await button('Solfège').click();
  const references = async () => (await tones()).filter(hz => Math.round(hz) === 349).length;
  const before = await references();
  await hear.click();
  assert.equal(await references(), before + 1, 'Solfège plays Do without switching to Mic');
  await screens('solfege');
  await start(vocalStarters[0], 'instant', async () => {
    await button('Hear Do').waitFor();
  });
  await start(range('C6', 'C6', 'vocal-soprano'));
  await page.keyboard.press('c');
  await screens('ledger');
  await page.setViewportSize({width: 1366, height: 650});
  await start(range('A4', 'Bb4', 'flute'));
  await button('Mic').click();
  await button('Start mic').click();
  await page.evaluate(() => { window.hz = 349.228; });
  await page.waitForFunction(() => document.querySelector('.answer-feedback')?.textContent.includes('That was A.'));
  assert.deepEqual(errors, []);
  console.log(engine, 'Practice ear training passed');
} finally { await browser.close(); await host.close(); }
