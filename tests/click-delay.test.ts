import test from 'node:test';
import assert from 'node:assert/strict';
import { listenFor, measureDelay } from '../src/shared/audio/attacks/delay.ts';
import { chirp } from '../src/shared/audio/attacks/signal.ts';

/** What follows each click: room noise, a clap near the beat, and the click with an echo unless headphones are on. */
function sounds(count: number, rate: number, { delay = .149, level = .03, claps = true } = {}) {
  let seed = 41;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
  return Array.from({ length: count }, (_, n) => {
    const sound = Float32Array.from({ length: Math.round(rate * listenFor) }, () => .006 * noise());
    const add = (wave: Float32Array, time: number, by: number) => wave.forEach((x, i) => {
      const at = Math.round(time * rate) + i;
      if (at < sound.length) sound[at] = sound[at]! + x * by;
    });
    const moved = delay + .002 * noise();
    add(chirp(rate), moved, level); add(chirp(rate), moved + .06, level);
    if (claps && n % 2) add(Float32Array.from({ length: rate * .03 }, (_, i) => noise() * Math.exp(-150 * i / rate)), .12 + .08 * noise(), 1);
    return sound;
  });
}

for (const rate of [44100, 48000]) test(`quiet clicks show the delay at ${rate} Hz, never their echo`, () => {
  for (const delay of [.03, .149, .32]) for (const count of [4, 12]) {
    const found = measureDelay(sounds(count, rate, { delay, claps: count > 4 }), rate);
    assert.ok(Math.abs(found! - delay) <= .004, `${found} for ${delay}`);
  }
});

test('no clicks, no delay: headphones, or too few to tell', () => {
  for (const count of [4, 8, 12]) assert.equal(measureDelay(sounds(count, 48000, { level: 0 }), 48000), undefined);
  assert.equal(measureDelay(sounds(2, 48000), 48000), undefined);
  assert.equal(measureDelay([], 48000), undefined);
});
