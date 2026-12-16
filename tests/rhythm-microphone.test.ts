import test from 'node:test';
import assert from 'node:assert/strict';
import { note, score } from '../src/music/measure.ts';
import { planPassage } from '../src/apps/rhythm-walk/timing.ts';
import { meterPolicy } from '../src/apps/rhythm-walk/shared/meter.ts';
import { microphoneReview } from '../src/apps/rhythm-walk/microphone.ts';

test('mic uses written attacks in compound meter, skipping tied continuations and rests', () => {
  const music = score([{ meter: [6, 8], notes: [
    note('quarter', { tieNext: true }), note('eighth'), note('eighth', { kind: 'rest' }),
    note('eighth'), note('eighth'),
  ] }]);
  const plan = planPassage(music.measures, 60, undefined, meterPolicy('6/8').pulse);
  const review = microphoneReview(plan, [
    { time: -1 }, { time: .08 }, { time: .13, suppressed: true }, { time: 1.4 }, { time: 1.74 }, { time: 2.1 },
  ]);
  assert.deepEqual(review.expected.map(n => n.time), [0, 4 / 3, 5 / 3]);
  assert.equal(review.raw.matched, 3);
  assert.equal(review.raw.extra, 0);
});

test('mic reports potential click interference alongside raw matches and unmatched sounds', () => {
  const music = score([{ meter: [2, 4], notes: [note('quarter'), note('quarter')] }]);
  const plan = planPassage(music.measures, 60);
  const review = microphoneReview(plan, [{ time: .08, correlation: .9 }, { time: .5 }]);
  assert.equal(review.clickLike, 1);
  assert.equal(review.raw.matched, 1);
  assert.equal(review.raw.missed, 1);
  assert.equal(review.raw.extra, 1);
  assert.equal(review.raw.ms?.mean, 80);
});

test('fast last subdivision retains a delayed onset beyond the final barline', () => {
  const music = score([{ meter: [2, 4], notes: Array.from({ length: 8 }, () => note('16th')) }]);
  const plan = planPassage(music.measures, 180);
  const hits = plan.notes.map(n => ({ time: n.start + .1 }));
  assert.ok(hits.at(-1)!.time > plan.duration);
  assert.equal(microphoneReview(plan, hits).raw.matched, 8);
});
