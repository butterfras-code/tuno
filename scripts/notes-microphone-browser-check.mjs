import { practiceResult, choosePreset, startPractice, setPacing } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const name = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[name].launch();
const host = await hostBuild();
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.micTest = { hz: 0, streams: [], deny: false, glitches: [], lastFrame: -Infinity, silentSince: 0, silentMs: 0 };
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.micTest.deny) throw new DOMException('Denied', 'NotAllowedError');
      const context = new AudioContext();
      const stream = context.createMediaStreamDestination().stream;
      window.micTest.streams.push(stream);
      return stream;
    };
    AnalyserNode.prototype.getFloatTimeDomainData = function(buffer) {
      window.micTest.captureContext = this.context;
      const hz = window.micTest.glitches.length ? window.micTest.glitches.shift() : window.micTest.hz;
      // How long the app has listened to silence without a gap over 200 ms, its limit for a release.
      const now = performance.now(), test = window.micTest;
      if (hz !== 0 || now - test.lastFrame > 180) test.silentSince = now;
      test.lastFrame = now;
      test.silentMs = now - test.silentSince;
      let noise = 12345;
      for (let i = 0; i < buffer.length; i++) {
        noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
        buffer[i] = hz === -1 ? .2 * (noise / 2 ** 31 - 1) : hz ? .2 * Math.sin(2 * Math.PI * hz * i / this.context.sampleRate) : 0;
      }
    };
  });
  await page.goto(new URL('/notes/', host.url).href);
  await page.evaluate(() => localStorage.setItem('tunotes:mic-transposition', '21'));
  await page.reload();
  const select = page.getByLabel('Microphone transposition');
  // The app confirms a release after 250 ms of silence it has actually heard.
  const release = async () => {
    await page.evaluate(() => { window.micTest.hz = 0; window.micTest.silentMs = 0; window.micTest.silentSince = performance.now(); });
    await page.waitForFunction(() => window.micTest.silentMs >= 400);
  };
  const editSetup = async () => {
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await practiceResult(page, 'Edit setup').click();
  };
  for (const [instrument, offset] of [
    ['trumpet-bb', 2], ['clarinet-bb', 2], ['alto-sax', 9], ['horn-f', 7],
    ['double-bass', 12], ['flute', 0], ['oboe', 0], ['bassoon', 0],
    ['keyboards', 0], ['trombone', 0], ['euphonium', 0], ['tuba', 0],
    ['violin', 0], ['viola', 0], ['cello', 0],
  ]) {
    await choosePreset(page, `${instrument}-starter`);
    await startPractice(page);
    await page.getByRole('button', { name: 'Mic', exact: true }).click();
    assert.equal(await select.inputValue(), String(offset), `${instrument}: preset overrides saved manual transposition`);
    assert.equal(await page.evaluate(() => window.micTest.streams.length), 0, 'preselection does not start the mic');
    assert.equal(await page.evaluate(() => localStorage.getItem('tunotes:mic-transposition')), '21', 'automatic defaults preserve the saved manual preference');
    await editSetup();
  }
  await choosePreset(page, 'treble-lines-and-spaces');
  await startPractice(page);
  await page.getByRole('button', { name: 'Mic', exact: true }).click();
  assert.equal(await select.inputValue(), '21', 'a preset without an instrument restores the manual preference');
  await editSetup();
  await choosePreset(page, 'trumpet-bb-starter');
  await setPacing(page, 'Normal'); await startPractice(page);
  await page.getByRole('button', { name: 'Mic', exact: true }).click();
  const attempts = async () => Number((await page.locator('#practice-counts').textContent()).match(/\/ (\d+) attempts/)[1]);
  assert.equal(await select.inputValue(), '2', 'trumpet needs no manual setup');
  await page.getByRole('button', { name: 'Start mic', exact: true }).click();
  await page.evaluate(() => { window.micTest.hz = 233.08188; }); // B♭3 -> written C4.
  await page.waitForFunction(() => /\/ 1 attempts/.test(document.querySelector('#practice-counts').textContent));
  assert.match(await page.locator('.notes-mic-pitch').textContent(), /C4/);
  await page.waitForTimeout(1100); assert.equal(await attempts(), 1, 'sustained note submits once across feedback and the next prompt');
  await page.getByText('Note counted — change note or release to play again.', { exact: true }).waitFor();
  for (const [label, frames] of [['brief silence', [0, 0]], ['unreliable input', [-1]], ['pitch wobble', [261.62557]], ['octave glitch', [466.16376]]]) {
    await page.evaluate(frames => { window.micTest.glitches = frames; }, frames);
    await page.waitForFunction(() => window.micTest.glitches.length === 0);
    await page.waitForTimeout(550);
    assert.equal(await attempts(), 1, `${label} cannot rearm the held note`);
  }
  await page.evaluate(() => { window.micTest.hz = -1; });
  await page.waitForTimeout(450);
  assert.equal(await page.locator('.notes-mic-pitch').textContent(), '—', 'audible noise supplies unreliable rather than pitch evidence');
  await page.evaluate(() => { window.micTest.hz = 233.08188; });
  await page.waitForTimeout(550);
  assert.equal(await attempts(), 1, 'sustained unreliable input cannot prove release');
  await release();
  await page.evaluate(() => { window.micTest.hz = 233.08188; });
  await page.waitForFunction(() => /\/ 2 attempts/.test(document.querySelector('#practice-counts').textContent));
  await page.waitForTimeout(1000);
  assert.equal(await attempts(), 2, 'confirmed release allows the repeated note once');
  for (const [hz, expected] of [[261.62557, 3], [233.08188, 4]]) {
    await page.evaluate(hz => { window.micTest.hz = hz; }, hz);
    await page.waitForFunction(n => Number(document.querySelector('#practice-counts').textContent.match(/\/ (\d+) attempts/)[1]) === n, expected);
    await page.waitForTimeout(1000);
    assert.equal(await attempts(), expected, 'legato pitch change counts once and does not repeat');
  }
  for (const [offset, hz] of [[7,174.61412],[9,155.56349],[12,130.81278],[14,116.54094],[21,77.78175],[0,261.62557]]) {
    const before = await attempts();
    await page.evaluate(() => { window.micTest.hz = 0; });
    await select.selectOption(String(offset));
    await page.evaluate(hz => { window.micTest.hz = hz; }, hz);
    await page.waitForFunction(n => Number(document.querySelector('#practice-counts').textContent.match(/\/ (\d+) attempts/)[1]) === n, before + 1);
    assert.match(await page.locator('.notes-mic-pitch').textContent(), /C4/);
    assert.equal(await select.inputValue(), String(offset), 'prompt updates preserve a manual override');
  }
  const beforeViewports = await attempts();
  await select.selectOption('14');
  await page.evaluate(() => { window.micTest.hz = 116.54094; });
  await page.waitForFunction(n => Number(document.querySelector('#practice-counts').textContent.match(/\/ (\d+) attempts/)[1]) === n, beforeViewports + 1);
  await page.waitForTimeout(1000);
  await page.getByText('Note counted — change note or release to play again.', { exact: true }).waitFor();
  await mkdir('dist/validation', { recursive: true });
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.waitForTimeout(100);
    assert.equal(await page.getByRole('button', {name:'Stop mic', exact:true}).count(), 1, `${profile.id}: rotation preserves microphone`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, profile.id);
    const bounds = await page.locator('.notes-mic').boundingBox();
    assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= profile.viewport.width + 1 && bounds.y + bounds.height <= profile.viewport.height + 1, `${profile.id}: input fits viewport`);
    await reviewScreenshot(page, { path: `dist/validation/notes-mic-${name}-${profile.id}.png` });
  }
  await page.setViewportSize({width:1366,height:650});
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  assert.equal(await page.evaluate(() => window.micTest.streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), true);
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  assert.equal(await select.inputValue(), '14', 'pause and resume preserve the manual override');
  await page.getByRole('button', { name: 'Start mic', exact: true }).click();
  await page.getByRole('button', { name: 'Note Names', exact: true }).click();
  assert.equal(await page.evaluate(() => window.micTest.streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), true);
  await page.getByRole('button', { name: 'Mic', exact: true }).click();
  assert.equal(await select.inputValue(), '14', 'switching answer methods preserves the manual override');
  await page.evaluate(() => { window.micTest.deny = true; });
  await page.getByRole('button', { name: 'Start mic', exact: true }).click();
  await page.getByText('Microphone permission denied.', {exact:false}).waitFor();
  await page.evaluate(() => { window.micTest.deny = false; window.micTest.hz = 0; });
  await page.getByRole('button', { name: 'Start mic', exact: true }).click();
  await page.getByRole('button', { name: 'Stop mic', exact: true }).waitFor();
  await page.evaluate(() => window.micTest.captureContext.suspend());
  await page.getByText('Audio interrupted. Start mic to resume.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.micTest.streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), true, 'interruption releases capture tracks');
  await page.getByRole('button', { name: 'Start mic', exact: true }).click();
  await page.getByRole('button', { name: 'Stop mic', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  assert.equal(await page.evaluate(() => window.micTest.streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), true, 'finishing disposes capture');

  // Pre-configure input from the split-Start popover and carry a live mic into Challenge Ready -> Go! without scoring early.
  await practiceResult(page, 'Edit setup').click();
  await page.getByRole('navigation', { name: 'tuNotes modes' }).getByRole('button', { name: 'Challenge', exact: true }).click();
  const splitToggle = page.locator('.activity-setup-toolbar:visible .start-split-toggle');
  await splitToggle.click();
  const inputDialog = page.getByRole('dialog', { name: 'Answer with', exact: true });
  await inputDialog.waitFor();
  assert.equal(await inputDialog.locator('[data-input-tile]').count(), 4, 'popover shows Names, Solfège, Fingering, and Mic tiles');
  await inputDialog.locator('[data-input-tile="names"]').click();
  assert.match(await inputDialog.locator('.input-popover-note:visible').textContent(), /↑.*♯.*↓.*♭.*→.*♮/, 'Names hint documents real arrow-key shortcuts');
  await inputDialog.locator('[data-input-tile="instrument"]').click();
  const instruments = await inputDialog.locator('.input-inst-option:visible').evaluateAll(options => options.map(option => option.dataset.instrument));
  assert.deepEqual(instruments.sort(), [
    'cello', 'double-bass', 'euphonium-3', 'euphonium-4', 'horn-f', 'piano',
    'trombone', 'trumpet-bb', 'tuba-3', 'tuba-4', 'viola', 'violin',
  ], 'Challenge shows every instrument choice, including trombone');
  await inputDialog.locator('[data-input-tile="mic"]').click();
  const setupSelect = inputDialog.getByLabel('Transposition', { exact: true });
  await setupSelect.selectOption('2');
  const streamsBeforeArm = await page.evaluate(() => window.micTest.streams.length);
  await page.evaluate(() => { window.micTest.hz = 233.08188; }); // B♭3 -> written C4 for B♭ transposition
  await inputDialog.getByRole('button', { name: 'Start mic', exact: true }).click();
  await inputDialog.getByRole('button', { name: 'Stop mic', exact: true }).waitFor();
  await page.waitForFunction(() => /C4/.test(document.querySelector('.input-mic-pitch')?.textContent ?? ''));
  await reviewScreenshot(page, { path: `dist/validation/notes-setup-input-popover-${name}.png` });
  await page.keyboard.press('Escape');
  assert.equal(await splitToggle.evaluate(el => el.classList.contains('is-live')), true, 'closed split trigger stays badged live');
  await page.getByRole('button', { name: 'Start Challenge', exact: true }).click();
  await page.locator('#challenge-status').filter({ hasText: /Ready/ }).waitFor();
  assert.equal(await page.evaluate(() => window.micTest.streams.length), streamsBeforeArm + 1, 'Challenge Ready reuses the live mic stream from Setup');
  assert.equal(await page.getByRole('button', { name: 'Stop mic', exact: true }).isVisible(), true, 'live mic controls are visible on Challenge Ready');
  await page.waitForTimeout(450);
  assert.match(await page.locator('#practice-counts').textContent(), /\/ 0 attempts/, 'sustained pitch during Challenge Ready never scores');
  await reviewScreenshot(page, { path: `dist/validation/notes-challenge-ready-mic-${name}.png` });
  await page.getByRole('button', { name: 'Ready', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.challenge-scene')?.dataset.phase === 'playing', { timeout: 6000 });
  await page.waitForTimeout(450);
  assert.match(await page.locator('#practice-counts').textContent(), /\/ 0 attempts/, 'a note held across Go! does not accidentally grade');
  await release();
  await page.evaluate(() => { window.micTest.hz = 233.08188; });
  await page.waitForFunction(() => /\/ 1 attempts/.test(document.querySelector('#practice-counts')?.textContent ?? ''));
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  assert.equal(await page.evaluate(() => window.micTest.streams.every(s => s.getTracks().every(t => t.readyState === 'ended'))), true, 'finishing Challenge disposes capture');
  assert.deepEqual(errors, []);
  await writeFile(`dist/validation/notes-mic-${name}.json`, JSON.stringify({ browser: browser.version(), profiles: viewportProfiles.map(p => p.id), results: ['Every instrument preset preselects its transposition without starting the mic', 'Manual overrides and saved fallback are preserved', 'All transpositions preserve written C4', '300 ms hold and sustained-note latch across prompt changes', 'Brief silence, unreliable input, pitch wobbles and octave glitches cannot rearm held notes', 'Confirmed quiet release allows a fresh repeated note', 'Stable legato pitch changes submit once', 'Pause and mode change stop tracks', 'Permission denial and audio interruption recover on explicit retry', 'Finishing disposes capture', 'Setup split-Start popover pre-configures Names/Fingering/Mic with real options and carries a live mic through Challenge Ready and countdown without scoring across Go!', 'All primary and secondary viewports fit with counted-note guidance'], errors },null,2));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
