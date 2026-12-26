import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TUNER_ACCURACIES } from '../src/practice/state.ts';
import { createTunerFeedback, isInTune, type FeedbackEvidence } from '../src/practice/feedback.ts';

const [beginner, intermediate, advanced] = TUNER_ACCURACIES;

function fixture(limits: typeof TUNER_ACCURACIES[number] = beginner) {
  const feedback = createTunerFeedback();
  let time = 0;
  let evidence: FeedbackEvidence = { note: 69, cents: 0 };
  let silent = false;
  let result = feedback.update(time, evidence, false, limits);
  return {
    feedback,
    set(value: FeedbackEvidence, silence = false) {
      evidence = value; silent = silence; result = feedback.update(time, evidence, silent, limits); return result;
    },
    advance(ms: number) {
      for (let i = 0; i < ms; i += 10) { time += Math.min(10, ms - i); result = feedback.update(time, evidence, silent, limits); }
      return result;
    },
  };
}
test('patient poses, one catch per note, and happy sit after the reward', () => {
  const f = fixture();
  assert.equal(f.advance(240).pose, 'rest');
  assert.equal(f.advance(10).pose, 'wag');
  assert.equal(f.advance(950).pose, 'beg');
  assert.equal(f.advance(1300).pose, 'catch');
  assert.equal(f.advance(1090).pose, 'catch');
  assert.equal(f.advance(10).pose, 'happy');
  assert.equal(f.advance(5000).reward, 1);
});
test('each preset has its own two limits', () => {
  assert.deepEqual(TUNER_ACCURACIES.map(({ value, label, enterCents, leaveCents }) => [value, label, enterCents, leaveCents]), [
    ['beginner', 'BEG', 18, 25], ['intermediate', 'INT', 12, 18], ['advanced', 'ADV', 8, 12],
  ]);
});
for (const limits of TUNER_ACCURACIES) for (const sign of [-1, 1]) {
  const { value, enterCents, leaveCents } = limits;
  const at = (cents: number): FeedbackEvidence => ({ note: 69, cents: sign * cents });
  const side = sign > 0 ? 'sharp' : 'flat';
  test(`${value} ${side}: at, inside and outside both limits`, () => {
    for (const cents of [enterCents - 0.1, enterCents]) {
      const f = fixture(limits);
      f.set({ note: 70, cents: 0 });
      assert.equal(f.set(at(cents)).inTune, true, `${cents} enters`);
      assert.equal(f.advance(2500).reward, 1);
    }
    // Between the limits a note that has never been in tune is not in tune, and nothing fills.
    for (const cents of [enterCents + 0.1, leaveCents - 0.1, leaveCents, leaveCents + 0.1]) {
      const f = fixture(limits);
      f.set({ note: 70, cents: 0 });
      assert.equal(f.set(at(cents)).inTune, false, `${cents} does not enter`);
      const result = f.advance(5000);
      assert.deepEqual([result.inTune, result.progress, result.pose, result.reward], [false, 0, 'rest', 0]);
    }
    // Once in, the note stays in up to and including the second limit.
    for (const cents of [enterCents + 0.1, leaveCents - 0.1, leaveCents]) {
      const f = fixture(limits);
      f.advance(500);
      assert.equal(f.set(at(cents)).inTune, true, `${cents} stays`);
      assert.equal(f.advance(2000).reward, 1);
    }
    const f = fixture(limits);
    f.advance(500);
    assert.equal(f.set(at(leaveCents + 0.1)).inTune, false);
    assert.equal(f.set(at(leaveCents)).inTune, false, 'coming back needs the first limit again');
    assert.equal(f.set(at(enterCents)).inTune, true);
  });
  test(`${value} ${side}: a slow drift leaves once, at the second limit`, () => {
    const f = fixture(limits);
    let last = 0;
    for (let cents = 0; cents <= 40; cents += 0.5) {
      f.set(at(cents));
      const { inTune, progress } = f.advance(20);
      assert.equal(inTune, cents <= leaveCents, `${cents}`);
      if (inTune) assert.ok(progress > last); else assert.ok(progress <= last);
      last = progress;
    }
    for (let cents = 40; cents >= 0; cents -= 0.5) {
      assert.equal(f.set(at(cents)).inTune, cents <= enterCents, `${cents} returning`);
      f.advance(20);
    }
  });
}
test('a wobble pauses for 220ms, then drains at twice the filling speed', () => {
  const f = fixture();
  f.advance(2000);
  const before = f.advance(0).progress;
  assert.equal(before, 0.8);
  f.set({ note: 69, cents: 30 });
  assert.equal(f.advance(220).progress, before);
  assert.equal(f.advance(0).pose, 'beg');
  // 300 ms past the grace costs 600 ms of the hold.
  const drained = f.advance(300);
  assert.ok(Math.abs(drained.progress - 0.56) < 1e-9);
  assert.equal(drained.pose, 'rest', 'Uno settles when the treat starts to drain');
  f.set({ note: 69, cents: 0 });
  assert.equal(f.advance(10).pose, 'beg', 'and picks up from what is left');
  assert.equal(f.advance(1080).reward, 0);
  assert.equal(f.advance(20).reward, 1);
  // Long enough outside still empties it.
  const g = fixture();
  g.advance(2000);
  g.set({ note: 69, cents: 30 });
  assert.equal(g.advance(1220).progress, 0);
});
test('draining does not depend on the frame rate', () => {
  for (const step of [5, 16, 70, 125]) {
    const f = createTunerFeedback();
    let time = 0;
    for (; time < 2000; time += step) f.update(time, { note: 69, cents: 0 }, false, beginner);
    const full = f.update(time, { note: 69, cents: 0 }, false, beginner).progress;
    const left = time;
    f.update(time, { note: 69, cents: 30 }, false, beginner);
    let result;
    while (time < left + 500) { time += step; result = f.update(time, { note: 69, cents: 30 }, false, beginner); }
    assert.ok(Math.abs(full - result!.progress - 2 * (time - left - 220) / 2500) < 1e-9, `${step}`);
  }
});
/** Pitch follows a sine on one note, read every 70 ms like the microphone. */
function sweep(limits: typeof TUNER_ACCURACIES[number], depth: number, hz: number, ms: number) {
  const f = createTunerFeedback();
  let result = f.update(0, { note: 69, cents: 0 }, false, limits), rewardAt: number | null = null, filling = 0;
  for (let time = 10; time <= ms; time += 10) {
    const cents = depth * Math.sin(2 * Math.PI * hz * Math.floor(time / 70) * 0.07);
    const before = result;
    result = f.update(time, { note: 69, cents }, false, limits);
    if (rewardAt === null && result.progress > before.progress) {
      filling += 10;
      assert.ok(before.inTune && result.inTune, 'only time in tune fills the treat');
    }
    if (result.reward && rewardAt === null) rewardAt = time;
  }
  return { rewardAt, filling };
}
test('vibrato of 20 cents at 5 Hz earns a treat at every preset', () => {
  assert.equal(sweep(beginner, 20, 5, 20_000).rewardAt, 2500, 'Beginner never leaves');
  for (const limits of [intermediate, advanced]) {
    const { rewardAt, filling } = sweep(limits, 20, 5, 20_000);
    assert.ok(rewardAt !== null && rewardAt > 2500, `${limits.value}: ${rewardAt}`);
    assert.equal(filling, 2500, 'still a full 2.5 seconds in tune');
  }
});
test('sliding in and out of tune never wins a treat', () => {
  for (const limits of TUNER_ACCURACIES) for (const hz of [0.1, 0.25, 0.5, 1]) {
    assert.equal(sweep(limits, 49, hz, 120_000).rewardAt, null, `${limits.value} ${hz} Hz`);
  }
  // Half a second in, half a second out loses ground each time.
  const f = fixture();
  for (let i = 0; i < 100; i++) {
    f.set({ note: 69, cents: 0 }); f.advance(500);
    f.set({ note: 69, cents: 30 }); assert.equal(f.advance(500).reward, 0);
  }
});
test('Uno, the treat and the in-tune state agree while filling', () => {
  for (const limits of TUNER_ACCURACIES) {
    const f = fixture(limits);
    let last = f.advance(0);
    for (let i = 0; i < 4000; i++) {
      f.set({ note: 69, cents: 30 * Math.sin(i / 37) * Math.sin(i / 211) });
      const next = f.advance(10);
      if (last.inTune && next.inTune) assert.ok(next.progress > last.progress || next.progress === 1);
      if (!next.inTune) assert.ok(next.progress <= last.progress && next.reward === last.reward);
      last = next;
    }
  }
});
test('a new note starts fresh between the limits', () => {
  const f = fixture();
  assert.equal(f.advance(1500).pose, 'beg');
  assert.equal(f.set({ note: 69, cents: 22 }).inTune, true);
  const changed = f.set({ note: 70, cents: -22 });
  assert.deepEqual([changed.inTune, changed.progress], [false, 0]);
  const entered = f.set({ note: 71, cents: 0 });
  assert.deepEqual([entered.inTune, entered.progress, entered.pose], [true, 0, 'rest']);
});
test('a brief dropout keeps the note in tune; silence past the grace ends the hold', () => {
  const f = fixture();
  f.advance(1000);
  assert.equal(f.set({ note: 69, cents: 22 }).inTune, true);
  assert.equal(f.set(null).inTune, false);
  assert.equal(f.advance(220).progress, 0.4);
  assert.equal(f.set({ note: 69, cents: 22 }).inTune, true);
  f.set(null, true);
  assert.equal(f.advance(230).progress, 0);
  assert.equal(f.advance(0).pose, 'rest');
  assert.equal(f.set({ note: 69, cents: 22 }).inTune, false, 'after silence the first limit applies again');
});
test('samples use the first limit', () => {
  assert.equal(isInTune(18, beginner), true);
  assert.equal(isInTune(-18.1, beginner), false);
  assert.equal(isInTune(-25, beginner, true), true);
});

test('repeated brief pitch wobbles pause progress without erasing the hold or earning time', () => {
  const f = fixture();
  f.advance(1000);
  for (let i = 0; i < 5; i++) {
    const before = f.advance(0).progress;
    f.set({ note: 69, cents: 30 });
    assert.equal(f.advance(220).progress, before);
    f.set({ note: 69, cents: 0 });
    assert.equal(f.advance(0).progress, before);
    assert.equal(f.advance(250).reward, 0);
  }
  assert.equal(f.advance(240).reward, 0);
  assert.equal(f.advance(10).reward, 1);
});

test('stale updates and changing notes cannot carry progress into a treat', () => {
  const f = fixture();
  f.advance(2000);
  assert.equal(f.feedback.update(2300, { note: 69, cents: 0 }, false, beginner).progress, 0);
  assert.equal(f.feedback.update(2400, { note: 71, cents: 0 }, false, beginner).progress, 0);
  assert.equal(f.feedback.update(2500, null, false, beginner).reward, 0);
});
test('silence, sustained out-of-tune input and stable new notes rearm rewards', () => {
  for (const reason of ['silence', 'out', 'note']) {
    const f = fixture();
    assert.equal(f.advance(2500).reward, 1);
    f.advance(1100);
    f.set(reason === 'silence' ? null : { note: reason === 'note' ? 71 : 69, cents: reason === 'out' ? 30 : 0 }, reason === 'silence');
    f.advance(reason === 'silence' ? 500 : reason === 'out' ? 700 : 250);
    f.set({ note: reason === 'note' ? 71 : 69, cents: 0 });
    assert.equal(f.advance(2490).reward, 1, reason);
    assert.equal(f.advance(20).reward, 2, reason);
  }
});
test('uncertain input and short silences cannot earn or rearm a reward', () => {
  const f = fixture();
  f.advance(3600);
  f.set(null, true); f.advance(400);
  f.set({ note: 69, cents: 0 });
  assert.equal(f.advance(3000).reward, 1);
  f.set(null); f.advance(5000);
  f.set({ note: 69, cents: 0 });
  assert.equal(f.advance(3000).reward, 1);
  f.feedback.reset();
  f.set(null);
  assert.equal(f.advance(5000).pose, 'rest');
  assert.equal(f.advance(0).progress, 0);
});
