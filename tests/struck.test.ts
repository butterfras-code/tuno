import test from 'node:test';
import assert from 'node:assert/strict';
import { CLICK_PEAKS, struckSamples } from '../src/shared/audio/struck.ts';
import type { ClickRole, StruckSound } from '../src/shared/audio/struck.ts';

const sounds: StruckSound[] = ['click', 'wood', 'drum'], roles: ClickRole[] = ['accent', 'beat', 'part'];
const energy = (data: Float32Array) => data.reduce((sum, value) => sum + value * value, 0);

/** The strongest repeat of the waveform, from 0 (noise) to 1 (a steady note). */
function pitch(data: Float32Array) {
  let best = 0, crossed = false;
  for (let lag = 6; lag < Math.min(data.length * 0.6, 400); lag++) {
    let match = 0;
    for (let i = lag; i < data.length; i++) match += data[i]! * data[i - lag]!;
    if (match < 0) crossed = true;
    if (crossed) best = Math.max(best, match / energy(data));
  }
  return best;
}
/** Share of the energy in third-octave steps from 150 Hz, in decibels. */
function color(data: Float32Array, rate: number) {
  const bands = Array.from({ length: 21 }, (_, band) => {
    let sum = 0;
    for (const step of [0, 1 / 9, 2 / 9]) {
      const angle = 2 * Math.PI * 150 * 2 ** (band / 3 + step) / rate;
      let real = 0, imaginary = 0;
      data.forEach((value, i) => { real += value * Math.cos(angle * i); imaginary += value * Math.sin(angle * i); });
      sum += (real ** 2 + imaginary ** 2) * 2 ** (band / 3);
    }
    return sum;
  });
  const total = bands.reduce((sum, value) => sum + value, 0);
  return bands.map(value => 10 * Math.log10(value / total + 0.0001));
}
const distance = (one: number[], two: number[]) => Math.sqrt(one.reduce((sum, value, band) => sum + (value - two[band]!) ** 2, 0) / one.length);

for (const rate of [44100, 48000]) {
  test(`struck sounds keep the beat balance and end in silence at ${rate} Hz`, () => {
    for (const sound of sounds) {
      const made = roles.map(role => struckSamples(sound, role, rate));
      made.forEach((data, index) => {
        const peak = data.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
        assert.ok(data.every(Number.isFinite));
        assert.ok(Math.abs(peak / CLICK_PEAKS[roles[index]!] - 0.995) < 0.0001, `${sound} ${roles[index]}: ${peak}`);
        assert.ok(data[0] === 0, 'starts from silence');
        assert.ok(Math.abs(data.at(-1)!) < 0.01, 'no cut-off at the end');
        assert.ok(data.length <= Math.ceil(rate * 0.061), 'fits the metronome bank');
      });
      const [accent, beat, part] = made.map(data => 10 * Math.log10(energy(data)));
      assert.ok(accent! - beat! > 2.5 && beat! - part! > 4, `${sound}: ${accent}, ${beat}, ${part} dB`);
      assert.deepEqual(struckSamples(sound, 'beat', rate), made[1], 'every beat sounds the same');
    }
  });

  test(`struck sounds suggest no note and stay distinct at ${rate} Hz`, () => {
    for (const sound of sounds) for (const role of roles) {
      const strength = pitch(struckSamples(sound, role, rate));
      assert.ok(strength < 0.6, `${sound} ${role}: ${strength}`);
    }
    for (const [i, a] of sounds.entries()) for (const b of sounds.slice(i + 1)) {
      const one = color(struckSamples(a, 'beat', rate), rate), two = color(struckSamples(b, 'beat', rate), rate);
      const apart = distance(one, two);
      assert.ok(apart > 8, `${a} and ${b}: ${apart.toFixed(1)} dB`);
    }
  });

  test(`accents, beats and subdivisions are different strokes at ${rate} Hz`, () => {
    for (const sound of sounds) {
      const [accent, beat, part] = roles.map(role => color(struckSamples(sound, role, rate), rate));
      for (const [name, one, two] of [['accent and beat', accent!, beat!], ['beat and part', beat!, part!], ['accent and part', accent!, part!]] as const) {
        const apart = distance(one, two);
        assert.ok(apart > 2.5, `${sound} ${name}: ${apart.toFixed(1)} dB`);
      }
    }
  });
}
