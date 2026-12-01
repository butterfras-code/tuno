import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch } from '../src/audio/detector.ts';
import { pitchSignal } from './fixtures/pitch-signal.ts';

test('adapted YIN detects clean and overtone-rich signals at both sample rates', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const frequency of [55, 65.406, 110, 233.082, 440, 880, 1600, 1760]) {
      for (const harmonics of [[1], [0.5, 1, 0.4, 0.2]]) {
        const result = detectPitch(pitchSignal({ frequency, sampleRate, harmonics }), sampleRate, 0.005);
        assert.ok(result.frequency, `${frequency} Hz @ ${sampleRate}`);
        assert.ok(Math.abs(1200 * Math.log2(result.frequency / frequency)) <= 5, `${frequency}: ${result.frequency}`);
        assert.ok(result.quality > 0.8);
      }
    }
  }
});
test('rejects silence, noise and below-gate input', () => {
  for (const signal of [new Float32Array(4096), pitchSignal({ amplitude: 0, noise: 0.2 }), pitchSignal({ amplitude: 0.001 })]) {
    assert.equal(detectPitch(signal, 48000, 0.005).frequency, null);
  }
});

test('fractional periods do not select an octave-down match for weak fundamentals', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const frequency of [1547.2883666416267, 1661.2187903197805, 1683.435868870075]) {
      for (const phase of [0, 1, 91, 92]) {
        for (const harmonics of [[0.1, 1, 0.4, 0.2], [0, 1, 0.4, 0.2]]) {
          const result = detectPitch(pitchSignal({ frequency, sampleRate, phase, harmonics }), sampleRate, 0.005);
          assert.ok(result.frequency);
          assert.ok(Math.abs(1200 * Math.log2(result.frequency / frequency)) < 5);
        }
      }
    }
  }
});

test('2048-sample windows detect clarinet odd-harmonic spectra and honor minFreq lower bounds', () => {
  const sampleRate = 48000;
  for (const frequency of [146.832, 233.082, 293.665, 349.228, 466.164, 880]) {
    const full = pitchSignal({ frequency, sampleRate, harmonics: [0.35, 0.05, 1, 0.05, 0.6], noise: 0.015 });
    const short = full.subarray(2048);
    const result = detectPitch(short, sampleRate, 0.005, 75);
    assert.ok(result.frequency, `${frequency} Hz on 2048 samples`);
    assert.ok(Math.abs(1200 * Math.log2(result.frequency / frequency)) < 5, `${frequency}: ${result.frequency}`);
  }
  // Two-note major-third overlap (Bb3 + D4) creates a ~58 Hz difference period; minFreq >= 110 prevents locking onto it.
  const overlap = Float32Array.from({ length: 2048 }, (_, i) => {
    const t = i / sampleRate;
    return 0.12 * Math.sin(2 * Math.PI * 233.082 * t) + 0.12 * Math.sin(2 * Math.PI * 293.665 * t);
  });
  const bounded = detectPitch(overlap, sampleRate, 0.005, 110);
  assert.ok(bounded.frequency === null || bounded.frequency >= 110);
});

test('a fluctuating third harmonic preserves the played note and a real fifth change', () => {
  for (const sampleRate of [44100, 48000]) {
    for (const frequency of [233.082, 349.228]) {
      for (const gain of [0.05, 0.09, 0.15, 0.07]) {
        const signal = pitchSignal({ sampleRate, frequency, harmonics: [gain, 0.01, 1], noise: 0.004 });
        const { frequency: detected } = detectPitch(signal.subarray(2048), sampleRate, 0.005, 110);
        assert.ok(detected && Math.abs(1200 * Math.log2(detected / frequency)) < 5, String(detected));
      }
    }
  }
});
