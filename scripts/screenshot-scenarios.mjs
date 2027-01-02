import assert from 'node:assert/strict';
import { tooSmallToPair } from '../src/apps/tunotes/engine/multiplayer.ts';
import { adjustHand } from './hand-stage-helpers.mjs';
import { openMethods } from './notes-hand-checks.mjs';
import { choosePreset, startPractice, notesMode, configureMultiplayerNotes, startRound, openRange, openCustom, rangeDialog, setKey, setModifiers } from './notes-setup-helpers.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function fingering(page, instrument, count) {
  await choosePreset(page, instrument === 'violin' ? 'violin-starter' : 'trumpet-bb-starter');
  await startPractice(page);
  await openMethods(page); // Behind Tools on small screens.
  await page.getByRole('button', { name: /^Choose instrument/ }).click();
  await page.getByRole('dialog', { name: 'Choose instrument', exact: true }).locator(`[data-instrument="${instrument}"]`).click();
  const ascending = instrument === 'violin';
  if (ascending) await button(page.locator('.string-fit[open]'), 'Skip').click();
  await page.locator('.warm-up').getByRole('button', { name: 'Skip', exact: true }).click();
  // Use the real control rather than altering CSS for a shot.
  if (!ascending) await adjustHand(page, { side: 'Right' });
  await settle(page);
  const valves = page.locator(ascending ? '.string-stop[data-shift=normal]:visible' : '.fingering-valve:visible');
  assert.equal(await valves.count(), count);
  if (ascending) assert.equal(await page.locator('.string-attack:visible').count(), 4);
  const positions = () => valves.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().y));
  let ys = await positions();
  if (!ascending && ys[0] < ys[1]) { await adjustHand(page, { reverse: true }); await settle(page); ys = await positions(); }
  assert.ok(ys.every((y, i) => !i || (ascending ? y > ys[i - 1] : y < ys[i - 1])), `${instrument}: incorrect finger order`);
  const viewport = page.viewportSize();
  const input = await valves.first().boundingBox();
  assert.ok(input.x >= viewport.width / 2, `${instrument}: input must be on the right`);
  const pads = ascending ? page.locator('.string-stop:visible,.string-attack:visible') : valves;
  for (const valve of await pads.all()) {
    const box = await valve.boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, 'Finger control must fit the screenshot');
    if (!ascending) assert.ok(await valve.locator('kbd').isVisible(), 'Input key must be visible');
  }
}

async function multiplayer(page, format) {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:01Z'));
  await notesMode(page, 'Multi Player');
  await button(page, 'Add player').click();
  await button(page.getByRole('dialog'), 'Save').click();
  await configureMultiplayerNotes(page);
  await page.locator('.multiplayer-view').getByLabel('Duration (seconds)').fill('60');
  await startRound(page, format);
  await page.clock.runFor(100);
  // The genuine small-screen fit warning can cover the pointer target. Use the
  // button's keyboard action and retain the warning in the screenshot.
  await page.getByRole('button', { name: /^(Ready|I’m ready!)$/ }).press('Enter');
  await page.clock.runFor(3200);
  assert.equal(await page.locator('.multiplayer-panel:visible').count(), format === 'Pass and Play' ? 1 : 2);
}

const scenario = (id, title, route, setup = async () => {}, extra = {}) => ({ id, title, route, setup, ...extra });
export const screenshotScenarios = [
  scenario('tuner', 'Tuner — synthetic A4 input', '/tune/', async page => {
    // Same Web Audio fixture as the browser checks: no real microphone or speakers.
    await page.evaluate(() => {
      const audio = new AudioContext();
      const source = audio.createOscillator();
      const gain = audio.createGain();
      const destination = audio.createMediaStreamDestination();
      source.frequency.value = 440; gain.gain.value = 0.2;
      source.connect(gain).connect(destination); source.start();
      navigator.mediaDevices.getUserMedia = async () => { await audio.resume(); return destination.stream; };
    });
    await button(page, 'Start listening').first().click();
    await page.waitForFunction(() => document.querySelector('.pitch-note')?.textContent === 'A4');
  }),
  scenario('metronome', 'Metronome — 4/4 at 100 BPM', '/tempo/', async page => {
    await page.getByLabel('Accent', { exact: true }).selectOption('4/4');
    await page.getByLabel('Tempo (BPM)', { exact: true }).fill('100');
    await page.getByLabel('Tempo (BPM)', { exact: true }).press('Enter');
  }),
  scenario('tone', 'Reference tone keyboard', '/tone/'),
  scenario('notes-single', 'tuNotes — single-player practice', '/notes/', async page => {
    await choosePreset(page, 'treble-lines-and-spaces');
    await startPractice(page);
  }),
  scenario('notes-pass-and-play', 'tuNotes — Pass and Play', '/notes/', page => multiplayer(page, 'Pass and Play')),
  scenario('notes-side-by-side', 'tuNotes — Side by Side', '/notes/', page => multiplayer(page, 'Side by Side'), {
    matches: ({ viewport }) => !tooSmallToPair(viewport.width, viewport.height),
  }),
  scenario('notes-head-to-head', 'tuNotes — Head to Head', '/notes/', page => multiplayer(page, 'Head to Head')),
  scenario('trumpet', 'Trumpet — valves 1, 2, 3 bottom to top; input on right', '/notes/', page => fingering(page, 'trumpet-bb', 3), {
    matches: profile => profile.id === 'phone-landscape',
  }),
  scenario('violin', 'Violin — hold a finger and tap a string', '/notes/', page => fingering(page, 'violin', 4), {
    matches: profile => profile.hasTouch && profile.viewport.height > profile.viewport.width,
  }),
  scenario('uno234-counts', 'Uno234 — counting input', '/rhythm/', async page => {
    await page.locator('#rhythm-dig .dig-start').click(); // Phones name the level here, such as "Start Uno2".
    await button(page, 'Counts').click();
    const cells = page.locator('[data-count-id]');
    await cells.first().click();
    await page.keyboard.press('1');
  }),
  scenario('uno234-performance', 'Uno234 — Perform with written counts', '/rhythm/', async page => {
    await page.locator('#rhythm-dig .dig-start').click(); // Phones name the level here, such as "Start Uno2".
    await page.locator('[data-count-id]').first().click();
    await page.keyboard.press('1');
    await button(page, 'Perform').click();
    await page.getByRole('checkbox', { name: 'Show written counts during performance', exact: true }).check();
    await button(page, 'Performance pad').waitFor();
  }),
  scenario('uno234-settings', 'Uno234 — settings', '/rhythm/', async page => {
    await page.locator('#rhythm-dig .dig-start').click(); // Phones name the level here, such as "Start Uno2".
    await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    await page.locator('#settings-view').waitFor({ state: 'visible' });
  }),
  scenario('notes-settings', 'tuNotes — options and settings', '/notes/', page => notesMode(page, 'Options')),
  scenario('notes-presets', 'tuNotes — preset chooser', '/notes/', page => openRange(page)),
  scenario('notes-configurator-range', 'tuNotes — custom note range', '/notes/', page => openCustom(page)),
  scenario('notes-configurator-options', 'tuNotes — key, spellings and clefs', '/notes/', async page => {
    await openCustom(page);
    await setKey(page, 'G');
    await setModifiers(page, ['key', 'flat', 'sharp']);
    await rangeDialog(page).getByRole('group', { name: 'Practice clefs', exact: true }).scrollIntoViewIfNeeded();
  }),
  scenario('uno234-dig', 'Uno234 — digging to a level', '/rhythm/', async page => {
    await button(page, 'Dig to Uno3').press('Enter');
    await page.locator('.dig-said').filter({ hasText: 'dug down' }).waitFor();
  }),
  scenario('uno234-dig-custom', 'Uno234 — a custom mix', '/rhythm/', async page => {
    await button(page, 'Ties').press('Enter');
    await page.locator('.dig-undo').waitFor();
  }),
  scenario('uno234-dig-groups', 'Uno234 — Custom, grouped by kind', '/rhythm/', async page => {
    await button(page, 'Custom').click();
    await button(page, 'Syncopation').press('Enter');
    await page.locator('.dig-undo').waitFor();
  }),
  scenario('uno234-dig-uil', 'Uno234 — UIL layers', '/rhythm/', async page => {
    await button(page, 'UIL').click();
    await button(page, 'Dig to UIL III').press('Enter');
    await page.locator('.dig-said').filter({ hasText: 'dug down' }).waitFor();
  }),
];
