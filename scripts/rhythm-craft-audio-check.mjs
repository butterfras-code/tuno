import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium, firefox } from './test-browsers.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { hostBuild } from './test-host.mjs';

const bundle = await build({ stdin: { resolveDir: process.cwd(), contents: `
import { scheduleCraftPlayback, TONE_SOUNDS } from './src/apps/rhythm-craft/playback.ts';
window.renderCraftAudio = async () => {
  const results = [];
  for (const {value: sound} of TONE_SOUNDS) {
    const context = new OfflineAudioContext(1, 48000 * 3, 48000);
    const attacks = ['p', 'f', 'f', 'f'].map((dynamic, i) => ({
      start: [i, 4], duration: [1, 4], segments: [{start: [i, 4], duration: [1, 4], dynamic}],
      articulation: i === 2 ? 'accent' : i === 3 ? 'staccato' : undefined, staccato: i === 3,
    }));
    scheduleCraftPlayback(context, {attacks, length: [5, 4]}, '4/4', 120, sound, 0.05);
    const buffer = await context.startRendering(), data = buffer.getChannelData(0);
    const rms = (start, end) => {
      let sum = 0; const a = Math.floor(start * 48000), b = Math.floor(end * 48000);
      for (let i = a; i < b; i++) sum += data[i] ** 2;
      return Math.sqrt(sum / (b - a));
    };
    // Project a click-free sustained sine window onto the two octave pitches.
    // An integer number of F3 cycles keeps the two measurements independent.
    const f3 = 440 * 2 ** ((53 - 69) / 12);
    const amplitude = frequency => {
      const a = Math.floor(.15 * 48000), b = a + Math.round(20 / f3 * 48000);
      let real = 0, imaginary = 0;
      for (let i = a; i < b; i++) {
        const phase = 2 * Math.PI * frequency * i / 48000;
        real += data[i] * Math.cos(phase); imaginary += data[i] * Math.sin(phase);
      }
      return 2 * Math.hypot(real, imaginary) / (b - a);
    };
    results.push({sound, octaves: [amplitude(f3), amplitude(f3 * 2)], quiet: rms(.15,.3), loud: rms(.65,.8), accent: rms(1.06,1.08),
      sustain: rms(1.25,1.4), short: rms(1.6,1.7), gap: rms(1.85,2.02), rest: rms(2.1,2.4)});
  }
  return results;
};
window.renderCraftClick = async (meter, length, stop) => {
  const context = new OfflineAudioContext(1, 48000 * 3, 48000);
  const playback = scheduleCraftPlayback(context, {attacks: [], length}, meter, 120, 'sine', .05);
  if (stop) playback.stop();
  const buffer = await context.startRendering(), data = buffer.getChannelData(0);
  const rms = (start, end) => {
    const a = Math.floor(start * 48000), b = Math.floor(end * 48000);
    let sum = 0;
    for (let i = a; i < b; i++) sum += data[i] ** 2;
    return Math.sqrt(sum / (b - a));
  };
  return {beats: [0,1,2,3,4,5].map(i => rms(.055 + i * .5, .075 + i * .5)),
    between: rms(.3,.4), duration: playback.duration};
};` }, bundle: true, write: false, format: 'iife' });
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium, firefox})[engine].launch();
const host = await hostBuild();
try {
  const page = await browser.newPage();
  await page.goto(host.url);
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const results = await page.evaluate(() => window.renderCraftAudio());
  for (const result of results) {
    assert.ok(result.quiet > 0.005, `${result.sound}: audible p`);
    assert.ok(result.loud > result.quiet * 3, `${result.sound}: distinguishable dynamics`);
    assert.ok(result.accent > result.sustain * 2.5, `${result.sound}: stronger accent attack`);
    assert.ok(result.short > 0.01, `${result.sound}: audible staccato onset`);
    assert.equal(result.gap, 0, `${result.sound}: staccato releases early`);
    assert.equal(result.rest, 0, `${result.sound}: silence after notes`);
  }
  const sine = results.find(result => result.sound === 'sine');
  assert.ok(sine.octaves.every(level => Math.abs(level - .055 / 2) < .001), 'F3 and F4 are both present at equal, half-level gain');
  assert.ok(Math.abs(sine.octaves[0] / sine.octaves[1] - 1) < .01, 'Octave levels are balanced');
  for (const [meter, length, beatCount] of [['2/4', [1,1], 4], ['3/4', [3,2], 6], ['4/4', [1,1], 4], ['6/8', [3,2], 4]]) {
    const result = await page.evaluate(args => window.renderCraftClick(...args), [meter, length]);
    assert.equal(result.duration, beatCount * .5, `${meter}: click shares grouped tempo`);
    assert.ok(result.beats.slice(0, beatCount).every(level => level > .005), `${meter}: click continues through empty slots`);
    assert.equal(result.between, 0, `${meter}: no extra offbeat clicks`);
    assert.ok(result.beats[0] > result.beats[1] * 1.3, `${meter}: audible downbeat`);
    if (meter === '6/8') assert.ok(result.beats[2] > result.beats[1] * 1.3, '6/8: two pulses per bar');
    if (beatCount < 6) assert.equal(result.beats[beatCount], 0, `${meter}: no click after the passage`);
  }
  const stopped = await page.evaluate(() => window.renderCraftClick('4/4', [1,1], true));
  assert.ok(stopped.beats.every(level => level === 0), 'Stop cancels queued clicks');
  console.log(`${engine}: balanced F3/F4 octaves, grouped beat clicks and cancellation passed; all ${results.length} tUno tones passed rendered Rhythm Craft dynamics, accent, staccato and silence checks.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
