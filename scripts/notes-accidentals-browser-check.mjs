/** Printed signs, spoken descriptions and readouts name the same written note.
 * ACCIDENTAL_SCREENSHOTS=<folder> also saves the screens for review. */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { printedAccidentals, spokenSign } from '../src/music/accidentals.ts';
import { chromatic, keySignature, parsePitch, spokenPitch, spokenSpelling } from '../src/apps/tunotes/domain/notation.ts';
import { noteFrequency } from '../src/music/pitch.ts';
import { resolveSharedPreset, captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange, yardAdapter } from '../src/apps/tunotes/yard-sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.ACCIDENTAL_SCREENSHOTS;
const browser = await ({ chromium, firefox })[engine].launch(), host = await hostBuild(), errors = [];
const source = (key, range, extra = {}) => ({ id: 'custom-shared', name: `${range.join('–')} ${key}`, clef: 'treble', range, content: 'lines-and-spaces', key: keySignature(key), accidentals: 'key-only', ...extra });
const chromaticRange = resolveSharedPreset(source('G', ['F4', 'A4'], { accidentals: 'both', exactRange: true }));
const practice = (preset, signature = true, intro = false) => activityUrl(host.url, notesAdapter, { mode: 'practice', ranges: [captureRange(preset, false, signature)], pace: 'instant', intro, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' });
const drawn = { 'M -4 -17': 'sharp', 'M -5 -22': 'flat', 'M -5 -19': 'natural' };
const sign = path => path ? drawn[path.slice(0, 8)] : undefined;
const plain = label => parsePitch(label.replace('♯', '#').replace('♭', 'b'));
try {
  await Promise.all(primaryViewports.map(async ({ id, viewport, hasTouch }) => {
    const context = await browser.newContext({ viewport, hasTouch, reducedMotion: 'reduce' }), page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const shot = async name => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(folder, `${engine}-${id}-${name}.png`) }); } };

    // Meet your notes: every step says the note it teaches.
    await page.goto(await practice(chromaticRange, true, true));
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
    const intro = page.locator('.note-preview'), staff = intro.locator('.preview-staff');
    await intro.getByRole('button', { name: 'Next', exact: true }).waitFor();
    for (let i = 0; i < 4; i++) {
      const name = spokenSpelling(plain(await staff.locator('.preview-note').getAttribute('data-label') + '4'));
      assert.ok((await staff.getAttribute('aria-label')).startsWith(`${name}: treble clef, G major, `));
      if (i) assert.match(await intro.locator('> [role="status"]').textContent(), new RegExp(`^${name}, ${i + 1} of `));
      if (i < 3) await intro.getByRole('button', { name: 'Next', exact: true }).click();
    }
    await intro.getByRole('button', { name: 'Start Practice', exact: true }).click();

    // Practice: the description has the printed sign and not the answer.
    const prompt = page.locator('.practice-play .staff').first(); await prompt.waitFor();
    const words = { sharp: ' sharp', flat: ' flat', natural: '' };
    for (let i = 0; i < 10; i++) {
      const { label, mark, y } = await prompt.evaluate(svg => ({ label: svg.getAttribute('aria-label'), mark: svg.querySelector('.note-accidental')?.getAttribute('d'), y: Number(/translate\(\S+ (\S+)\)/.exec(svg.querySelector('.notehead').getAttribute('transform'))[1]) }));
      const printed = sign(mark), letter = 'EFGAB'[Math.round((140 - y) / 10)];
      assert.equal(/, (\w+) before the note/.exec(label)?.[1], printed, label);
      if (i === 0) await shot('practice');
      await page.locator('.practice-play .answers').getByRole('button', { name: letter + (printed ? words[printed] : letter === 'F' ? ' sharp' : ''), exact: true }).first().click();
    }
    assert.match(await page.locator('#practice-counts').textContent(), /10 correct \/ 10 attempts/);

    // Yard Guard: a queue reads correctly alone or carried, and each piano key has every name it answers to.
    await page.goto(await activityUrl(host.url, yardAdapter, { expansionModel: 'yard-v1', input: 'piano', timerMode: 'endless', muted: true, range: captureYardRange(chromaticRange, 'piano', false, true) }));
    await page.getByRole('button', { name: 'Start game', exact: true }).click();
    const queue = page.locator('.staff-queue'); await queue.waitFor();
    let naturals = 0;
    for (let round = 0; round < 12 || !naturals && round < 80; round++) {
      const notes = await queue.locator('.queue-note').evaluateAll(nodes => nodes.map(node => ({ pitch: node.dataset.pitch, mark: node.querySelector('.note-accidental')?.getAttribute('d') })));
      const pitches = notes.map(note => plain(note.pitch)), expected = printedAccidentals(pitches, 1, 'prompts').map(value => value === undefined ? undefined : spokenSign(value));
      assert.deepEqual(notes.map(note => sign(note.mark)), expected, notes.map(note => note.pitch).join(' '));
      naturals += expected.filter((value, i) => value === 'natural' && pitches[i].letter === 'G').length;
      if (round === 0) await shot('yard-queue');
      const sound = chromatic(pitches[0]) % 12;
      const label = { 5: 'F 4', 6: 'F sharp or G flat', 7: 'G 4', 8: 'G sharp or A flat', 9: 'A 4' }[sound];
      await page.locator('.keyboard-answers').getByRole('button', { name: `Answer ${label}`, exact: true }).click();
      await page.waitForFunction(front => document.querySelector('.staff-queue [data-index="0"]')?.getAttribute('data-pitch') !== front, notes[0].pitch, { timeout: 5000 }).catch(() => {});
    }
    assert.ok(naturals > 0, 'G returns after G♭ or G♯ with a natural');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${id}: no sideways scrolling`);
    await context.close();
  }));

  // Microphone: the readout follows the key on the page.
  const page = await browser.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.hz = 0;
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    AnalyserNode.prototype.getFloatTimeDomainData = function (buffer) { for (let i = 0; i < buffer.length; i++) buffer[i] = window.hz ? .2 * Math.sin(2 * Math.PI * window.hz * i / this.context.sampleRate) : 0; };
  });
  for (const [key, sounds] of [['Db', { 61: 'D♭4', 66: 'G♭4' }], ['A', { 61: 'C♯4', 68: 'G♯4' }], ['F#', { 65: 'E♯4', 66: 'F♯4' }]]) {
    await page.goto(await practice(resolveSharedPreset(source(key, ['C4', 'C5']))));
    await page.getByRole('button', { name: 'Start Practice', exact: true }).click();
    await page.getByRole('button', { name: 'Mic', exact: true }).click(); await page.getByRole('button', { name: 'Start mic', exact: true }).click();
    for (const [sound, name] of Object.entries(sounds)) {
      await page.evaluate(hz => { window.hz = hz; }, noteFrequency(Number(sound)));
      await page.waitForFunction(name => document.querySelector('.notes-mic-pitch').textContent.startsWith(name + ' '), name, { timeout: 5000 });
      assert.equal(await page.locator('.notes-mic-pitch').getAttribute('title'), `Written pitch · sounding ${name}`, spokenPitch(plain(name)));
    }
  }
  assert.deepEqual(errors, []);
  console.log(`${engine}: signs, descriptions and readouts agree in Meet Your Notes, Practice, Yard Guard and microphone input at ${primaryViewports.length} sizes`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
