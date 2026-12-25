import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { printedNote } from './notes-setup-helpers.mjs';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';
import { chromatic, parsePitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { fingerprint, presets } from '../src/apps/tunotes/domain/presets.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { parseFingering } from '../src/shared/input/fingering-code.ts';

// Each part can run alone: node scripts/notes-playability-browser-check.mjs strings
const only = process.argv[2];
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const output = `dist/validation/playability-${engine}`;
await mkdir(output, { recursive: true });
const errors = [];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const attempts = page => page.evaluate(() => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]));
const correct = page => page.evaluate(() => Number(/^(\d+) correct/.exec(document.querySelector('#practice-counts').textContent)[1]));
const midi = label => chromatic(parsePitch(label.replace('♯', '#').replace('♭', 'b')));

/** A returning student whose notes are all mastered with fingerings, so 20 right answers add the next one. */
function returning(preset, chart, expansionCount = 0) {
  const data = emptySnapshot();
  data.configuration = { ...data.configuration, remember: true, profileId: 'learner', presetId: preset.id };
  const notes = Object.fromEntries(preset.pool.map(pitch => [pitchLabel(pitch), Array.from({ length: 5 }, () => ({
    pitch, answer: { kind: 'fingering', code: chart.pitches[chromatic(pitch)][0] }, correct: true, responseMs: 900, activity: 'practice', preset: preset.id,
  }))]));
  data.profiles = [{ id: 'learner', name: 'Learner', adaptive: true, defaultPresetId: preset.id, results: [],
    contexts: [{ fingerprint: fingerprint(preset, true), version: 1, updated: 1, notes, learning: { algorithmVersion: 1, expansionCount } }] }];
  return data;
}
async function open(storage, viewport = { width: 1366, height: 650 }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(entries => { for (const [key, value] of Object.entries(entries)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value); }, storage);
  await page.goto(new URL('/notes/', host.url).href);
  return page;
}
async function begin(page) {
  await page.locator('#notes-practice .start-split-main').click();
  await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();
}
/** Short screens keep the input choices behind Tools. */
async function changeInput(page, name) {
  if (!await button(page, name).isVisible()) await button(page, 'Tools').click();
  await button(page, name).click();
}
async function strings() {
  for (const [instrument, added] of [['violin', 'B4'], ['cello', 'B3']]) {
    const preset = presets.find(p => p.id === instrument + '-starter'), chart = fingeringFor(instrument);
    const page = await open({ 'tunotes:data:v1': JSON.stringify(returning(preset, chart)),
      'tunotes:input-method': 'instrument', 'tunotes:input-instrument': instrument, 'tunotes:fingering-tip-dismissed': 'true' });
    await begin(page);
    const entry = page.locator('.practice-play .note-entry');
    assert.equal(await entry.getAttribute('data-input-method'), 'fingering', `${instrument} starts with its fingerings`);
    const keys = Object.fromEntries(chart.fingers.map(f => [f.position, f.key]));
    while (await attempts(page) < 20) {
      const before = await attempts(page);
      const { fingers } = parseFingering(chart.pitches[midi(await printedNote(page))][0]);
      const held = Object.keys(keys).filter(position => fingers[position].length).map(position => keys[position]);
      if (!held.length) await page.keyboard.press('Space');
      for (const key of held) await page.keyboard.down(key);
      await page.waitForFunction(n => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]) > n, before);
      if (await attempts(page) === 20) await reviewScreenshot(page, { path: `${output}/${instrument}-after-20.png` });
      for (const key of held) await page.keyboard.up(key);
    }
    assert.equal(await correct(page), await attempts(page));
    assert.equal(await entry.getAttribute('data-input-method'), 'fingering', `${instrument} keeps its fingerings after a note is added`);
    assert.match(await page.locator('.answer-feedback').textContent(), new RegExp(`added a higher ${added[0]}!`));
    await page.context().close();
  }
  // Progress saved while the piano keys were showing holds C♯4. Changing to Violin during the round still works.
  const preset = presets.find(p => p.id === 'violin-starter');
  const page = await open({ 'tunotes:data:v1': JSON.stringify(returning(preset, fingeringFor('violin'), 1)),
    'tunotes:input-method': 'names', 'tunotes:input-instrument': 'violin', 'tunotes:fingering-tip-dismissed': 'true' });
  await begin(page);
  await changeInput(page, 'Choose instrument: Violin');
  const violin = page.getByRole('dialog', { name: 'Choose instrument', exact: true }).locator('[data-instrument="violin"]');
  assert.equal(await violin.isEnabled(), true, 'Violin stays available with C♯4 in the saved range');
  await violin.click();
  assert.equal(await page.locator('.practice-play .note-entry').getAttribute('data-input-method'), 'fingering');
  assert.notEqual(await printedNote(page), 'C♯4');
  await page.context().close();
}
try {
  for (const [name, run] of Object.entries({ strings })) if (!only || only === name) { await run(); console.log(name, 'passed'); }
  assert.deepEqual(errors, []);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
