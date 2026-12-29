import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { printedNote } from './notes-setup-helpers.mjs';
import { readNotesData } from './notes-storage-helpers.mjs';
import { noteFrequency } from '../src/music/pitch.ts';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';
import { chromatic, parsePitch, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { fingerprint, presets } from '../src/apps/tunotes/domain/presets.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { placementKey, stringKeys } from '../src/shared/input/string-input.ts';
import { stringStop } from '../src/shared/input/fingering-code.ts';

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

/** A returning student whose notes are all mastered with fingerings, or by microphone without a chart, so 20 right answers add the next one. */
function returning(preset, chart, expansionCount = 0, pool = preset.pool) {
  const data = emptySnapshot();
  data.configuration = { ...data.configuration, remember: true, profileId: 'learner', presetId: preset.id };
  const notes = Object.fromEntries(pool.map(pitch => [pitchLabel(pitch), Array.from({ length: 5 }, () => ({
    pitch, answer: chart ? { kind: 'fingering', code: chart.pitches[chromatic(pitch)][0] } : { kind: 'keyboard', note: chromatic(pitch), matchOctave: true }, correct: true, responseMs: 900, activity: 'practice', preset: preset.id,
  }))]));
  data.profiles = [{ id: 'learner', name: 'Learner', adaptive: true, defaultPresetId: preset.id, results: [],
    contexts: [{ fingerprint: fingerprint(preset, true), version: 1, updated: 1, notes, learning: { algorithmVersion: 1, expansionCount } }] }];
  return data;
}
async function open(storage, viewport = { width: 1366, height: 650 }, path = '/notes/') {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.sound = 0;
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    AnalyserNode.prototype.getFloatTimeDomainData = function(buffer) {
      for (let i = 0; i < buffer.length; i++) buffer[i] = window.sound && .2 * Math.sin(2 * Math.PI * window.sound * i / this.context.sampleRate);
    };
  });
  await page.addInitScript(entries => { for (const [key, value] of Object.entries(entries)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value); }, storage);
  await page.goto(new URL(path, host.url).href);
  return page;
}
async function begin(page) {
  await page.locator('#notes-practice .start-split-main').click();
  await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click();
  await page.locator('.practice-view[data-screen="playing"] .practice-play').waitFor();
}
/** Short screens keep the input choices behind Tools, once the first layout has settled. */
async function changeInput(page, name) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  if (!await button(page, name).isVisible()) await button(page, 'Tools').click();
  await button(page, name).click();
}
async function strings() {
  for (const [instrument, added] of [['violin', 'C♯4'], ['cello', 'C♯3']]) {
    const preset = presets.find(p => p.id === instrument + '-starter'), chart = fingeringFor(instrument);
    const page = await open({ 'tunotes:data:v1': JSON.stringify(returning(preset, chart)),
      'tunotes:input-method': 'instrument', 'tunotes:input-instrument': instrument, 'tunotes:fingering-tip-dismissed': 'true' });
    await begin(page);
    const entry = page.locator('.practice-play .note-entry');
    assert.equal(await entry.getAttribute('data-input-method'), 'fingering', `${instrument} starts with its fingerings`);
    while (await attempts(page) < 20) {
      const before = await attempts(page);
      const { string, placement } = stringStop(chart.pitches[midi(await printedNote(page))][0]);
      const held = placement === '0' ? [] : [placementKey(placement)];
      for (const key of held) await page.keyboard.down(key);
      await page.keyboard.press(stringKeys[chart.strings.indexOf(string)]);
      await page.waitForFunction(n => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]) > n, before);
      if (await attempts(page) === 20) await reviewScreenshot(page, { path: `${output}/${instrument}-after-20.png` });
      for (const key of held) await page.keyboard.up(key);
    }
    assert.equal(await correct(page), await attempts(page));
    assert.equal(await entry.getAttribute('data-input-method'), 'fingering', `${instrument} keeps its fingerings after a note is added`);
    assert.match(await page.locator('.answer-feedback').textContent(), new RegExp(`added a lower ${added.slice(0,-1)}!`));
    await page.context().close();
  }
  // Progress saved while the piano keys were showing holds C♯4. Changing to Violin during the round still works.
  const preset = presets.find(p => p.id === 'violin-starter');
  const page = await open({ 'tunotes:data:v1': JSON.stringify(returning(preset, fingeringFor('violin'), 1)),
    'tunotes:input-method': 'names', 'tunotes:input-instrument': 'violin', 'tunotes:fingering-tip-dismissed': 'true' });
  await begin(page);
  const pending = await printedNote(page);
  await changeInput(page, 'Choose instrument: Violin');
  const violin = page.getByRole('dialog', { name: 'Choose instrument', exact: true }).locator('[data-instrument="violin"]');
  assert.equal(await violin.isEnabled(), true, 'Violin stays available with C♯4 in the saved range');
  await violin.click();
  assert.equal(await page.locator('.practice-play .note-entry').getAttribute('data-input-method'), 'fingering');
  assert.equal(await printedNote(page), pending, 'the newly playable question survives the switch');
  const chart = fingeringFor('violin');
  const { string, placement } = stringStop(chart.pitches[midi(pending)][0]);
  if (placement !== '0') await page.keyboard.down(placementKey(placement));
  await page.keyboard.press(stringKeys[chart.strings.indexOf(string)]);
  await page.waitForFunction(() => document.querySelector('#practice-counts').textContent.startsWith('1 correct'));
  if (placement !== '0') await page.keyboard.up(placementKey(placement));
  await page.context().close();
}
/** Sounds one MIDI note, or silence, into the microphone. */
const sound = (page, note) => page.evaluate(hz => { window.sound = hz; }, note === undefined ? 0 : noteFrequency(note));
const guest = (id, more = {}) => {
  const data = emptySnapshot(); data.configuration = { ...data.configuration, presetId: id };
  return { 'tunotes:data:v1': JSON.stringify(data), 'tunotes:input-method': 'mic', 'tunotes:mic-transposition': '21', ...more };
};
async function mallets() {
  await Promise.all([practiceMallets(), growingMallets(), unoSaysMallets(), relayMallets()]);
}
async function practiceMallets() {
  const page = await open(guest('keyboards-starter'));
  await begin(page);
  await button(page, 'Start mic').click(); await button(page, 'Stop mic').waitFor();
  let count = 0;
  const play = async note => {
    await sound(page); await page.waitForTimeout(400);
    await sound(page, note);
    await page.waitForFunction(n => document.querySelector('#practice-counts').textContent.includes(`/ ${n} attempts`), ++count);
  };
  let right = 0;
  for (const [instrument, rise] of [['marimba', 0], ['xylophone', 12], ['bells', 24]]) {
    const asked = await printedNote(page);
    await play(midi(asked) + rise);
    assert.equal(await correct(page), ++right, `${instrument}: ${asked} sounds ${rise} semitones higher`);
  }
  await play(midi(await printedNote(page)) + 24 + 1);
  assert.equal(await correct(page), right, 'the bar next to it is still wrong');
  await play(midi(await printedNote(page)) - 12);
  assert.equal(await correct(page), right, 'an octave below the staff is still wrong');
  assert.equal(await page.getByLabel('Microphone transposition').inputValue(), '0');
  assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:mic-transposition')), '21', 'the saved transposition is untouched');
  await page.context().close();
}
/** Bells reach the top of the microphone before they reach the top of the range. */
async function growingMallets() {
  const preset = presets.find(p => p.id === 'keyboards-starter');
  const page = await open({ 'tunotes:data:v1': JSON.stringify(returning(preset, undefined, 1, [parsePitch('B3'), ...preset.pool])), 'tunotes:input-method': 'mic' });
  await begin(page);
  await button(page, 'Start mic').click(); await button(page, 'Stop mic').waitFor();
  while (await attempts(page) < 20) {
    const before = await attempts(page);
    await sound(page, midi(await printedNote(page)) + 24);
    await page.waitForFunction(n => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]) > n, before);
  }
  assert.equal(await correct(page), 20);
  assert.match(await page.locator('.answer-feedback').textContent(), /added a lower A!/, 'A4 on bells is too high for the microphone, so A3 comes first');
  await button(page, 'Finish').click();
  const saved = await readNotesData(page, data => data.profiles[0].contexts[0].notes);
  for (const [label, records] of Object.entries(saved)) for (const record of records) assert.equal(record.answer.note, midi(label), 'history holds the written note');
  await page.context().close();
}
async function unoSaysMallets() {
  const page = await open(guest('keyboards-starter'), undefined, '/notes/?game=memory');
  await button(page, 'Start game').click();
  const phase = name => page.locator(`.memory-view[data-phase="${name}"]`).waitFor();
  await phase('watch');
  const asked = await printedNote(page, '.memory-staff .staff');
  await phase('response'); await sound(page, midi(asked) + 24); await phase('complete');
  await page.context().close();
}
async function relayMallets() {
  const page = await open({}, undefined, '/notes/?game=hot-dog');
  await button(page, 'Choose Notes for all').click();
  const notes = page.getByRole('dialog', { name: 'Choose Notes for All' });
  await notes.getByRole('combobox', { name: 'Instrument', exact: true }).selectOption('keyboards');
  await button(notes, 'Use notes').click();
  await button(page, 'Input method: Note Names').click();
  const input = page.getByRole('dialog', { name: 'Answer with' });
  await input.locator('[data-input-tile="mic"]').click(); await button(input, 'Close input options').click();
  await button(page, 'Start Relay').click();
  await page.locator('.relay-staff .notehead').waitFor();
  await sound(page, midi(await printedNote(page, '.relay-staff .staff')) + 24);
  await page.getByRole('heading', { name: /^Pass to / }).waitFor();
  assert.equal(await page.locator('.relay-result:visible').count(), 0);
  await page.context().close();
}
const low = 'Some of these notes are too low for the mic to hear.';
const gap = root => root.locator('.mic-gap:visible');
async function lowNotes() {
  await Promise.all([offered(), lowViewports(), growingTuba(), unoSaysLow(), relayLow()]);
}
/** The words appear only for notes the microphone misses, before the round and during it, with an answer that works. */
async function offered() {
  for (const [id, text, action, method] of [
    ['tuba-two-octaves', low, 'Answer with fingerings', 'fingering'],
    ['double-bass-starter-e', low], // Only B2 sounds inside the mic range.
    ['double-bass-starter-a', low, 'Answer with fingerings', 'fingering'],
    ['keyboards-one-octave', 'If you play bells, some of these notes are too high for the mic to hear.', 'Answer with note names', 'names'],
    ['tuba-one-octave'], ['double-bass-starter-g'], ['keyboards-starter'], ['flute-two-octaves'],
  ]) {
    const page = await open(guest(id, { 'tunotes:fingering-tip-dismissed': 'true' }));
    await page.locator('#notes-practice .start-split-toggle').click();
    const input = page.getByRole('dialog', { name: 'Answer with', exact: true });
    await input.locator('[data-input-tile="mic"]').click();
    assert.equal(await gap(input).count(), text ? 1 : 0, id);
    if (text) assert.equal(await gap(input).locator('p').textContent(), text);
    await reviewScreenshot(page, { path: `${output}/${id}-setup.png` });
    await button(input, 'Close input options').click();
    if (id === 'double-bass-starter-e') {
      await page.locator('#notes-practice .start-split-main').click();
      await page.getByText('Choose at least two different pitches for microphone play.').waitFor();
      assert.equal(await page.locator('.practice-play:visible').count(), 0);
      await page.context().close();
      continue;
    }
    await begin(page);
    const play = page.locator('.practice-play');
    assert.equal(await gap(play).count(), text ? 1 : 0, `${id} in play`);
    if (text) {
      await button(play, action).click();
      assert.equal(await play.locator('.note-entry').getAttribute('data-input-method'), method);
      assert.equal(await gap(page).count(), 0);
    }
    await page.context().close();
  }
}
async function lowViewports() {
  const page = await open(guest('tuba-two-octaves'));
  await begin(page);
  const action = button(page, 'Answer with fingerings');
  for (const state of ['idle', 'live']) {
    if (state === 'live') { await button(page, 'Start mic').click(); await button(page, 'Stop mic').waitFor(); }
    for (const profile of viewportProfiles) {
      await page.setViewportSize(profile.viewport); await page.waitForTimeout(100);
      const about = `${profile.id} ${state}`;
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, about);
      await reviewScreenshot(page, { path: `${output}/low-${state}-${profile.id}.png` });
      // The card clips what does not fit, so ask what a finger would really touch.
      for (const part of [action, gap(page).locator('p')]) assert.ok(await part.evaluate(node => {
        const box = node.getBoundingClientRect();
        return [box.top + 4, box.bottom - 4].every(y => node.contains(document.elementFromPoint(box.x + box.width / 2, y)));
      }), `${about}: the notice is not cut off`);
      assert.ok((await action.boundingBox()).height >= 43.5, `${about}: touch target`);
    }
  }
  await page.context().close();
}
/** Adaptive on the microphone adds the next note it can hear. E1 is too low, so G3 comes first. */
async function growingTuba() {
  const preset = presets.find(p => p.id === 'tuba-one-octave');
  const plan = [parsePitch('A1'), parsePitch('C3')];
  const page = await open({ 'tunotes:data:v1': JSON.stringify(returning(preset, undefined, 2, [...plan, ...preset.pool])), 'tunotes:input-method': 'mic' });
  await begin(page);
  assert.equal(await gap(page).count(), 0, 'the notes left to ask are all heard');
  await button(page, 'Start mic').click(); await button(page, 'Stop mic').waitFor();
  while (await attempts(page) < 20) {
    const before = await attempts(page), asked = await printedNote(page);
    assert.notEqual(asked, 'A1');
    await sound(page, midi(asked));
    await page.waitForFunction(n => Number(/\/ (\d+) attempts/.exec(document.querySelector('#practice-counts').textContent)[1]) > n, before);
  }
  assert.match(await page.locator('.answer-feedback').textContent(), /added a higher D!/);
  await page.context().close();
}
async function unoSaysLow() {
  const page = await open(guest('tuba-two-octaves'), { width: 390, height: 844 }, '/notes/?game=memory');
  assert.equal(await gap(page).locator('p').textContent(), low);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await reviewScreenshot(page, { path: `${output}/uno-says-low.png` });
  await button(page, 'Answer with fingerings').click();
  assert.equal(await gap(page).count(), 0);
  await page.getByRole('button', { name: /^Input method: B♭ Tuba/ }).waitFor();
  await page.context().close();
}
async function relayLow() {
  const page = await open(guest('tuba-two-octaves'), { width: 390, height: 844 }, '/notes/?game=hot-dog');
  await button(page, 'Choose Notes for all').click();
  const notes = page.getByRole('dialog', { name: 'Choose Notes for All' });
  await notes.getByRole('combobox', { name: 'Instrument', exact: true }).selectOption('double-bass');
  await button(notes, 'Use notes').click();
  await page.locator('.start-split-toggle').click();
  const input = page.getByRole('dialog', { name: 'Answer with' });
  await input.locator('[data-input-tile="mic"]').click();
  assert.equal(await gap(page).count(), 0, 'the double bass Big 5 on D is heard, whatever transposition another activity saved');
  await page.context().close();
}
try {
  for (const [name, run] of Object.entries({ strings, mallets, lowNotes })) if (!only || only === name) { await run(); console.log(name, 'passed'); }
  assert.deepEqual(errors, []);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
