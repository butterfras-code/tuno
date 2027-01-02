import test from 'node:test';
import assert from 'node:assert/strict';
import { createClickFilter } from '../src/shared/audio/attacks/clicks.ts';
import { Detector, chirp } from '../src/shared/audio/attacks/signal.ts';

const rate = 48000, beat = .75, interval = 100, delay = .09;
const clicks = Array.from({ length: 12 }, (_, i) => ({ time: (i - 4) * beat, countIn: i < 4 }));

/** What the microphone hears: room noise, every click through a speaker with one echo, and the claps. */
function take(claps: number[], { heard = clicks, loud = 1, knock = false, ring = 0, unsteady = 0 } = {}) {
  const lead = 1.5 + 4 * beat, room = new Float32Array(Math.round(rate * (lead + 8 * beat + .5)));
  let seed = 25;
  const noise = () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
  for (let i = 0; i < room.length; i++) room[i] = .004 * noise();
  const add = (sound: Float32Array, time: number, level: number) => {
    const at = Math.round((time + lead) * rate);
    sound.forEach((x, i) => { room[at + i] = room[at + i]! + x * level; });
  };
  const sweep = chirp(rate);
  for (const { time } of heard) { add(sweep, time + delay, loud); add(sweep, time + delay + .045, loud * .8);
    // Reflections that are new each time, as when the tablet moves in your hands.
    for (let i = 0; i < 6; i++) add(sweep, time + delay + .001 + .006 * (noise() + .5), loud * unsteady * 2 * noise()); }
  for (const time of claps) add(Float32Array.from({ length: rate * .02 }, (_, i) => .5 * Math.exp(-250 * i / rate)
    * (knock ? Math.sin(2 * Math.PI * 700 * i / rate) : noise())), time, 1);
  // A lively room keeps each clap ringing under the click that follows.
  if (ring) for (const time of claps) add(Float32Array.from({ length: rate * .3 }, (_, i) => ring * Math.exp(-12 * i / rate) * noise()), time, 1);
  const filter = createClickFilter(heard, interval), live: number[] = [];
  const detector = new Detector(rate, { sensitivity: 65, intervalMs: interval });
  for (let i = 0; i < room.length; i += 128) detector.push(room.subarray(i, i + 128), i, (event, samples) => {
    const x = filter.hear({ event: { ...event, time: event.time - lead }, samples, rate });
    if (!x.click && !x.suppressed && x.time > -.18) live.push(x.time);
  });
  const all = filter.review();
  return { live, delay: filter.delay(), clicks: all.filter(x => x.click).length,
    claps: all.filter(x => !x.click && !x.suppressed && x.time > -.18).map(x => x.time) };
}
function same(actual: number[], expected: number[]) {
  assert.equal(actual.length, expected.length, `${actual.map(t => t.toFixed(3))} for ${expected.map(t => t.toFixed(3))}`);
  actual.forEach((t, i) => assert.ok(Math.abs(t - expected[i]!) < .004));
}

test('a silent student is never credited with the metronome, not even with its echo', () => {
  for (const loud of [.2, 1, 3]) {
    const result = take([], { loud });
    same(result.claps, []); same(result.live, []);
    assert.ok(result.clicks >= clicks.length);
    assert.ok(Math.abs(result.delay! - delay) < .003);
  }
});

test('clicks that sound a little different each time are still clicks', () => {
  for (const loud of [.3, 1]) {
    same(take([], { loud, unsteady: .6 }).claps, []);
    const claps = [-.03, 4 * beat - .02];
    same(take(claps, { loud, unsteady: .6 }).claps, claps);
  }
});

test('whole notes: one clap each, with the clicks between them left out', () => {
  const claps = [.02, 4 * beat + .03];
  const result = take(claps);
  same(result.claps, claps); same(result.live, claps);
});

test('claps before, on top of and soon after a heard click still count', () => {
  const claps = [-.03, -.008, .004, .05, .07, .2].map((away, i) => (i + 1) * beat + delay + away);
  const { claps: counted } = take(claps);
  assert.equal(counted.length, claps.length);
  counted.forEach((t, i) => assert.ok(Math.abs(t - claps[i]!) < .01));
});

test('a click under the ring of the last clap is still a click, and a new clap there still counts', () => {
  const claps = [0, 2, 4, 6, 7].map(i => i * beat + delay - .12);
  for (const loud of [.5, .7, 1]) same(take(claps, { ring: .4, loud }).claps, claps);
  const again = [beat - .1, beat + delay + .002];
  assert.equal(take(again, { ring: .1 }).claps.length, 2);
});

test('clapping along with the count-in teaches nothing wrong', () => {
  const claps = [0, 1, 2, 3, 4].map(i => i * beat + .2 + i * .004);
  const along = [-4, -3, -2, -1].map((i, n) => i * beat + .2 + n * .005);
  same(take([...along, ...claps]).claps, claps);
});

test('knocks that all sound alike are not mistaken for clicks, with or without a metronome', () => {
  const knocks = Array.from({ length: 8 }, (_, i) => i * beat + .2 + [0, .011, .004, .017, .008, .002, .014, .006][i]!);
  same(take(knocks, { knock: true }).claps, knocks);
  same(take(knocks, { knock: true, heard: clicks.filter(c => c.countIn) }).claps, knocks);
});
