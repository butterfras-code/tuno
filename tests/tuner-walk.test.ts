import assert from 'node:assert/strict';
import test from 'node:test';
import { createWalk, SAMPLE } from '../src/ui/tuner/trail.ts';

const FRAME = 1000 / 60;
type Heard = { cents: number | null; note?: string; tuned?: boolean };
/** Plays one sound for a while and returns how far the buddy walked in each frame. */
function play(walk: ReturnType<typeof createWalk>, ms: number, { cents, note = 'A4', tuned = cents !== null }: Heard, calm = false) {
  const covered: number[] = [];
  for (let at = 0; at < ms; at += FRAME) { const from = walk.t; walk.hear(FRAME, cents, cents === null ? '' : note, tuned, calm); covered.push(walk.t - from); }
  return covered;
}

test('a note held in tune hurries the buddy, easing in all the way', () => {
  const walk = createWalk();
  play(walk, 800, { cents: 1 });
  const early = walk.pace; play(walk, 1200, { cents: 1 });
  const middle = walk.pace; play(walk, 2500, { cents: 1 });
  assert.ok(early < 1.25 && middle > 1.5 && walk.pace > 2.3, `${early}, ${middle}, ${walk.pace}`);
  assert.ok(play(walk, 5000, { cents: 1 }).every(step => step <= 2.5 * FRAME + 1e-6), 'and no faster');
});
// The sharpest change is a stop from full pace, which sheds a tenth of it in each frame.
test('the pace never jumps, whatever the sound does', () => {
  const walk = createWalk(), covered = [
    ...play(walk, 400, { cents: null }), ...play(walk, 4500, { cents: 0 }), ...play(walk, 120, { cents: null }),
    ...play(walk, 900, { cents: 30, note: 'B4', tuned: false }), ...play(walk, 4500, { cents: 0, note: 'B4' }), ...play(walk, 900, { cents: null }), ...play(walk, 500, { cents: 0 })];
  covered.slice(1).forEach((step, i) => assert.ok(Math.abs(step - covered[i]!) < .26 * FRAME, `frame ${i}: ${covered[i]} to ${step}`));
});
test('out of tune is an ordinary walk, and a new note starts one again', () => {
  const walk = createWalk();
  play(walk, 5000, { cents: 30, tuned: false }); assert.ok(Math.abs(walk.pace - 1) < .01);
  play(walk, 4500, { cents: 0 }); assert.ok(walk.pace > 2.3);
  play(walk, 700, { cents: 0, note: 'B4' }); assert.ok(walk.pace < 1.1, 'a new note');
  play(walk, 4500, { cents: 0, note: 'B4' }); play(walk, 1800, { cents: 30, note: 'B4', tuned: false });
  assert.ok(walk.pace < 1.1, 'drifting out');
});
test('silence stops the walk, and a short gap does not', () => {
  const walk = createWalk();
  assert.ok(play(walk, 2000, { cents: null }).every(step => step === 0), 'nobody sets off before the first note');
  play(walk, 1000, { cents: 0 });
  assert.ok(play(walk, 200, { cents: null }).every(step => step > .9 * FRAME), 'a tongued note');
  play(walk, 1200, { cents: null });
  assert.equal(walk.pace, 0);
  const past = structuredClone(walk.past);
  play(walk, 5000, { cents: null });
  assert.deepEqual(walk.past, past, 'the last notes stay up');
});
test('hurrying adds new ground evenly and leaves the old trace alone', () => {
  const walk = createWalk();
  play(walk, 1000, { cents: 10 });
  const before = structuredClone(walk.past.slice(-3));
  play(walk, 1500, { cents: 0 });
  for (const old of before) assert.deepEqual(walk.past.find(p => p.t === old.t), old);
  for (let slow = 0; slow < 30; slow++) walk.hear(100, 0, 'A4', true);
  walk.past.slice(1).forEach((p, i) => assert.equal(p.t - walk.past[i]!.t, SAMPLE));
  assert.ok(walk.t - walk.past.at(-1)!.t < SAMPLE, 'slow frames keep up too');
});
test('with reduced motion the pace never builds', () => {
  const walk = createWalk();
  play(walk, 6000, { cents: 0 }, true);
  assert.ok(walk.pace <= 1);
});
