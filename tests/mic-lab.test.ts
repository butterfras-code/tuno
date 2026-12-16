import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Detector, chirp } from '../src/shared/audio/attacks/signal.ts';
import type { Observed } from '../src/shared/audio/attacks/signal.ts';
import { calibrate, evaluate, pattern } from '../src/labs/mic/analysis.ts';
import { schedule } from '../src/labs/mic/audio.ts';
import { trial } from '../src/labs/mic/report.ts';

const settings = { bpm: 80, measures: 4, processing: false, sound: 'Continuous', output: 'Speakers',
  visual: true, manualMs: 0, windowMs: 180, intervalMs: 100, sensitivity: 65 };
const events = (...times: number[]) => times.map(time => ({ time }));

test('written quarters and count-in use the same clock under each sound policy', () => {
  const plan = schedule('Performance', settings, 0);
  assert.equal(plan.start - plan.first, 3);
  assert.equal(plan.expected.length, 16);
  assert.equal(plan.end - plan.start, 12);
  assert.equal(plan.clicks.length, 20);
  for (const [sound, count] of [['Count-in only', 4], ['Off', 0]] as const) {
    const quiet = schedule('Performance', { ...settings, sound }, 0);
    assert.deepEqual(quiet.expected, plan.expected);
    assert.equal(quiet.clicks.length, count);
  }
});

test('missing and closely spaced extra attacks realign without losing later beats', () => {
  const result = evaluate(events(1, 2, 3, 4), events(1.08, 2.94, 3.08, 4.07), 75, 180);
  assert.deepEqual(result.extras, [1]);
  assert.deepEqual(result.beats.map(b => b?.index), [0, undefined, 2, 3]);
  assert.equal(result.missed, 1);
  assert.ok(Math.abs(result.ms!.absoluteMean - 5) < 1e-6);
  assert.equal(evaluate(events(1), [], 0, 100).ms, null);
  assert.equal(evaluate([{ time: 1, rest: true }], events(1), 0, 50).extra, 1);
});

function synthetic(rate: number, taps: number[], clicks: number[]) {
  const detector = new Detector(rate, settings);
  const samples = new Float32Array(rate * 9);
  let seed = 25;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
  for (let i = 0; i < samples.length; i++) samples[i] = .004 * noise();
  for (const time of clicks) samples.set(chirp(rate), Math.round(time * rate));
  for (const time of taps) {
    const start = Math.round(time * rate);
    for (let i = 0; i < .015 * rate; i++) samples[start + i] = noise() * Math.exp(-250 * i / rate);
  }
  const hits: Observed[] = [];
  for (let i = 0; i < samples.length; i += 128)
    detector.push(samples.subarray(i, i + 128), i, x => hits.push(x));
  return hits;
}

for (const rate of [44100, 48000]) {
  test(`noisy attacks at ${rate} Hz preserve sample timing and refractory evidence`, () => {
    const times = [1.123, 1.198, 1.25, 2.4, 3.07];
    const hits = synthetic(rate, times, []);
    assert.equal(hits.length, times.length);
    hits.forEach((h, i) => {
      assert.ok(Math.abs(h.time - times[i]!) <= .0021);
      assert.ok(h.correlation! < .55);
      assert.equal(h.suppressed, i === 1);
    });
  });
  test(`known sweep through simulated variable latency at ${rate} Hz`, () => {
    const plan = schedule('Calibration', settings, 0);
    const delays = [.076, .08, .081, .16, .079, .08, .08];
    const hits = synthetic(rate, [7.1], delays.map((delay, i) => plan.clicks[i]! + delay));
    const c = calibrate(plan.clicks, hits);
    assert.equal(c.amplitudeHits, 8);
    assert.equal(c.detected, 7);
    assert.equal(c.outliers, 1);
    assert.ok(Math.abs(c.offsetMs! - 80) < 2);
    assert.equal(calibrate(plan.clicks, []).offsetMs, null);
    assert.equal(calibrate(plan.clicks, hits.slice(0, 2)).offsetMs, null);
  });
}

test('bleed stays visible even exactly on target and calibration never rewrites raw times', () => {
  const plan = schedule('Silence', { ...settings, measures: 1 }, 0);
  const hits = synthetic(48000, [], plan.clicks.map(x => x + .09));
  const original = structuredClone(hits);
  const c = calibrate(plan.clicks, hits);
  const result = trial('Silence', settings, { sampleRate: 48000, baseLatency: 0, outputLatency: .01,
    outputTimestamp: null, track: { sampleRate: null, sampleSize: null, channelCount: null,
      echoCancellation: null, noiseSuppression: null, autoGainControl: null, latency: null } }, plan, hits, [], c);
  assert.equal(result.interference.falsePositives, 4);
  assert.equal(result.interference.hypotheticalMatchedLoss, 4);
  assert.ok(result.raw.ms!.mean > 87);
  assert.ok(result.adjusted!.ms!.absoluteMean < 2);
  assert.deepEqual(hits, original);
});

test('a clap after click bleed is visible even when debounce rejects it', () => {
  const plan = schedule('Performance', settings, 0);
  const time = plan.start + .08;
  const hits = synthetic(48000, [time + .075], [time]);
  const result = trial('Performance', settings, { sampleRate: 48000, baseLatency: 0, outputLatency: .01,
    outputTimestamp: null, track: { sampleRate: null, sampleSize: null, channelCount: null,
      echoCancellation: null, noiseSuppression: null, autoGainControl: null, latency: null } }, plan, hits, [], null);
  assert.equal(result.interference.possibleMasking, 1);
  assert.equal(result.detected.length, 1);
  assert.equal(result.adjusted, null);
  assert.equal(result.candidates.length, 2);
});

test('clapping exercise keeps rests silent and matches offbeat eighths', () => {
  const figures = pattern(4, 'example');
  const plan = schedule('Performance', { ...settings, figures }, 0);
  const positions = plan.expected.map(e => Math.round((e.time - plan.start) / .375));
  assert.deepEqual(positions, [0, 2, 3, 4, 8, 9, 10, 12, 13, 14, 16, 20, 21, 22, 24, 25, 26, 27, 28]);
  assert.equal(plan.end - plan.start, 12);
  assert.equal(evaluate(plan.expected, plan.expected, 0, 180).matched, 19);
});
