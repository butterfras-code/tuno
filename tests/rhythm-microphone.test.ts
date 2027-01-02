import test from 'node:test';
import assert from 'node:assert/strict';
import { note, score } from '../src/music/measure.ts';
import { planPassage } from '../src/apps/rhythm-walk/timing.ts';
import { meterPolicy } from '../src/apps/rhythm-walk/shared/meter.ts';
import { Capture } from '../src/apps/rhythm-walk/capture.ts';
import { exercises } from '../src/apps/rhythm-walk/fixtures.ts';
import { assessAttempt } from '../src/apps/rhythm-walk/assessment.ts';
import { estimateOffset } from '../src/apps/rhythm-walk/offset.ts';
import { capturedHolds } from '../src/apps/rhythm-walk/evidence.ts';
import { microphoneAttempt, microphoneReview } from '../src/apps/rhythm-walk/microphone.ts';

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

test('mic warns about click-like sounds only when they count as extra claps', () => {
  const music = score([{ meter: [2, 4], notes: [note('quarter'), note('quarter')] }]);
  const plan = planPassage(music.measures, 60);
  const review = microphoneReview(plan, [{ time: .08, correlation: .9 }, { time: .5, correlation: .9 }, { time: 1, click: true }]);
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

function clap(capture: Capture, times: number[]) {
  const candidates = times.map(time => ({ time }));
  return microphoneAttempt(capture, {
    ...microphoneReview(capture.plan, candidates), candidates, windowMs: 180, units: 'seconds',
    settings: { sensitivity: 65, intervalMs: 100, processing: false },
    audio: { sampleRate: 48000, baseLatency: .01, outputLatency: .03, outputTimestamp: null,
      track: { sampleRate: null, sampleSize: null, channelCount: null, echoCancellation: null,
        noiseSuppression: null, autoGainControl: null, latency: null } },
  });
}

test('mic and pad Tap assess the same attacks, including a missed note and a clap in a rest', () => {
  const exercise = exercises.find(x => x.id === 'mixed')!;
  const mic = new Capture(exercise, 60, true);
  const times = mic.plan.notes.map(n => n.start + .07);
  times.splice(2, 1);
  times.push(5.5);
  times.sort((a, b) => a - b);
  const record = clap(mic, times);
  const result = assessAttempt(record);
  assert.equal(result.hold, null);
  assert.ok(result.restIntrusions.some(r => r.attack));
  assert.ok(result.missing && result.extra);
  for (const source of ['keyboard', 'pointer']) {
    const pad = new Capture(exercise, 60, true);
    for (const time of times) {
      pad.input('down', source, time, time * 1000);
      pad.input('up', source, time + .05, time * 1000 + 50);
    }
    const tap = assessAttempt(pad.advance(pad.plan.captureEnd)!);
    assert.deepEqual([result.rhythm, result.tempo, result.steadiness, result.missing, result.extra],
      [tap.rhythm, tap.tempo, tap.steadiness, tap.missing, tap.extra]);
  }
});

test('mic preserves early attacks, ignores pad calibration and never estimates a pointer offset', () => {
  const capture = new Capture(exercises[0]!, 80, false);
  const times = capture.plan.notes.map(n => n.start - .05);
  const record = clap(capture, times);
  const holds = capturedHolds(record, { version: 1, method: 'tap', seconds: .1, input: 'pointer', samples: 8, spread: 0 });
  assert.deepEqual(holds.filter(h => !h.countIn).map(h => h.down), times);
  assert.equal(estimateOffset(record).ok, false);
  assert.equal(assessAttempt(record).matchedNotes, times.length);
  assert.equal(assessAttempt(clap(new Capture(exercises[0]!, 80, false), [])).capturedAttacks, 0);
});

test('compound timing can lose rhythm credit even with a full raw match count', () => {
  const music = score(Array.from({ length: 2 }, () => ({
    meter: [6, 8] as const, notes: Array.from({ length: 6 }, () => note('eighth')),
  })));
  const capture = new Capture({ id: 'compound', label: '', description: '', score: music }, 80, false);
  const record = clap(capture, capture.plan.notes.map((n, i) => n.start + (i === 7 ? .16 : .02)));
  assert.equal(record.microphone!.raw.matched, 12);
  const result = assessAttempt(record);
  assert.equal(result.matchedNotes, 12);
  assert.ok(result.rhythm !== null && result.rhythm < 100);
});

test('a delay measured from the clicks comes off the claps, so a late tablet can still be graded', () => {
  const capture = new Capture(exercises.find(x => x.id === 'quarters') ?? exercises[0]!, 80, true);
  const candidates = capture.plan.notes.map((n, i) => ({ time: n.start + .184 + (i % 2 ? .02 : -.02) }));
  const review = microphoneReview(capture.plan, candidates, .184);
  assert.equal(review.raw.matched, candidates.length);
  assert.ok(review.raw.ms!.largest < 21);
  const graded = assessAttempt(clap(capture, review.detected.map(x => x.time)));
  assert.equal(graded.missing, 0);
  assert.ok(graded.rhythm! > 95);
});
