import assert from 'node:assert/strict';
import test from 'node:test';
import { createStance, createWalk, SAMPLE } from '../src/ui/tuner/trail.ts';

const FRAME = 1000 / 60;
type Heard = { cents: number | null; note?: string; tuned?: boolean };
/** Plays one sound for a while and returns how much ground the buddy covered in each frame. */
function play(walk: ReturnType<typeof createWalk>, ms: number, { cents, note = 'A4', tuned = cents !== null }: Heard, calm = false) {
  const covered: number[] = [];
  for (let at = 0; at < ms; at += FRAME) { const from = walk.ground; walk.hear(FRAME, cents, cents === null ? '' : note, tuned, calm); covered.push(walk.ground - from); }
  return covered;
}

test('a note held in tune hurries the buddy, easing in all the way', () => {
  const walk = createWalk();
  play(walk, 800, { cents: 1 });
  const early = walk.pace; play(walk, 1200, { cents: 1 });
  const middle = walk.pace; play(walk, 2500, { cents: 1 });
  assert.ok(early < 1.4 && middle > 2 && walk.pace > 4.3, `${early}, ${middle}, ${walk.pace}`);
  const top = play(walk, 5000, { cents: 1 });
  assert.ok(top.every(step => step <= 4.5 * FRAME + 1e-6), 'and no faster');
});
// The sharpest change is a stop from full pace, which sheds a tenth of it in each frame.
test('the pace never jumps, whatever the sound does', () => {
  const walk = createWalk(), covered = [
    ...play(walk, 400, { cents: null }), ...play(walk, 4500, { cents: 0 }), ...play(walk, 120, { cents: null }),
    ...play(walk, 900, { cents: 30, note: 'B4', tuned: false }), ...play(walk, 4500, { cents: 0, note: 'B4' }), ...play(walk, 900, { cents: null }), ...play(walk, 500, { cents: 0 })];
  covered.slice(1).forEach((step, i) => assert.ok(Math.abs(step - covered[i]!) < .46 * FRAME, `frame ${i}: ${covered[i]} to ${step}`));
});
test('the pitch history runs at one rate, however fast the buddy goes', () => {
  for (const calm of [false, true]) {
    const walk = createWalk();
    for (const [ms, sound] of [[1500, { cents: 30, tuned: false }], [5000, { cents: 0 }], [200, { cents: null }], [3000, { cents: 0, note: 'B4' }]] as const) {
      const from = walk.t; let passed = 0;
      for (; passed < ms; passed += FRAME) walk.hear(FRAME, sound.cents, 'note' in sound ? sound.note : 'A4', !('tuned' in sound) && sound.cents !== null, calm);
      assert.ok(Math.abs(walk.t - from - passed) < 1e-6, `${ms} ms of playing took ${walk.t - from} of the history`);
    }
  }
});
test('the feet go quicker with the pace, but less than the ground does', () => {
  const walk = createWalk();
  play(walk, 6000, { cents: 0 });
  const { ground, feet } = walk; play(walk, 1000, { cents: 0 });
  assert.ok(walk.feet - feet > 2000 && walk.feet - feet < 3500 && walk.ground - ground > 4300, `${walk.feet - feet} of ${walk.ground - ground}`);
});
test('out of tune is an ordinary walk, and a new note starts one again', () => {
  const walk = createWalk();
  play(walk, 5000, { cents: 30, tuned: false }); assert.ok(Math.abs(walk.pace - 1) < .01);
  play(walk, 4500, { cents: 0 }); assert.ok(walk.pace > 4.3);
  play(walk, 1000, { cents: 30, note: 'B4', tuned: false }); assert.ok(walk.pace < 1.1, 'a new note');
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
  const { t } = walk;
  const past = structuredClone(walk.past);
  play(walk, 5000, { cents: null });
  assert.deepEqual(walk.past, past, 'the last notes stay up');
  assert.equal(walk.t, t, 'and stand still');
});
test('hurrying leaves the old trace alone and samples the pitch evenly', () => {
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

/** Holds one reading for a while and returns where the buddy stood in each frame. */
function stand(stance: ReturnType<typeof createStance>, ms: number, cents: number | null, { aim = 0, live = true } = {}) {
  const places: number[] = [];
  for (let at = 0; at < ms; at += FRAME) places.push(stance.hear(FRAME, cents, aim, live));
  return places;
}
test('in silence the buddy stays at the last note, and walks over to the next', () => {
  const stance = createStance();
  stand(stance, 1000, 40);
  assert.ok(stand(stance, 1000, null).every(place => Math.abs(place - 40) < .01));
  const over = stand(stance, 1000, 10);
  assert.ok(over[0]! > 30 && Math.abs(over.at(-1)! - 10) < .01, `${over[0]} to ${over.at(-1)}`);
  over.slice(1).forEach((place, i) => assert.ok(place <= over[i]!, 'without turning back'));
  assert.equal(Math.round(stand(stance, 1, -20)[0]!), -20, 'and is then the reading itself');
});
test('a dropped reading is not a new note, and a short note is still reached', () => {
  const stance = createStance();
  stand(stance, 1000, 40); stand(stance, 200, null);
  assert.ok(Math.abs(stand(stance, 1, 10)[0]! - 10) < .1, 'the buddy is the reading as soon as it is back');
  stand(stance, 1000, null); stand(stance, 60, 40);
  assert.ok(Math.abs(stand(stance, 1000, null).at(-1)! - 40) < .1, 'the buddy finishes the way in silence');
});
test('a wavering start never sends the buddy away from the reading or past the target', () => {
  for (const [aim, stood] of [[0, 45], [0, -45], [15, 45], [-15, -45]] as const) for (const ms of [FRAME, 35, 70, 140]) {
    const stance = createStance(), side = Math.sign(stood - aim);
    stand(stance, 1500, stood, { aim });
    let from = stand(stance, 500, null, { aim }).at(-1)!;
    for (const cents of [-45 * side, aim, -45 * side, aim, aim, aim, aim, aim, aim]) for (const place of stand(stance, ms, cents, { aim })) {
      const name = `target ${aim}, stood ${stood}, ${ms.toFixed()} ms: ${from} to ${place} at ${cents}`;
      assert.ok(Math.abs(place - cents) <= Math.abs(from - cents) + 1e-9, `away: ${name}`);
      assert.ok((place - aim) * (cents - aim) >= 0, `other side: ${name}`);
      from = place;
    }
  }
});
test('a fresh start of the microphone puts the buddy back at the target', () => {
  const stance = createStance();
  stand(stance, 1000, 40); stand(stance, 1, null, { live: false });
  assert.equal(stand(stance, 1, null)[0], 0);
  assert.equal(stand(stance, 1, null, { aim: -14 })[0], -14, 'wherever that is moved before the first note');
});
test('a note in tune is never shown sharp or flat, even in slow frames', () => {
  for (const [aim, cents] of [[0, .1], [5, 5], [5, 6]] as const) for (const ms of [FRAME, 100, 500]) {
    const stance = createStance();
    stand(stance, 1000, 45, { aim }); stand(stance, 900, null, { aim });
    assert.equal(stance.hear(ms, cents, aim, true, true), cents, `target ${aim}, ${ms.toFixed()} ms`);
  }
});
test('a microphone restarted between two frames, or after a typed note, starts at the target', () => {
  const stance = createStance();
  stand(stance, 1000, 40); stand(stance, 500, null); stance.fresh();
  assert.equal(stand(stance, 1, null)[0], 0, 'stopped and started within one frame');
  assert.equal(stand(stance, 1, -37, { live: false })[0], -37, 'a typed note');
  assert.equal(stand(stance, 1, null)[0], 0, 'then a silent microphone');
});
