import { note, score } from './score-test-support.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Capture } from '../src/apps/rhythm-walk/capture.ts';
import type { AttemptRecord } from '../src/apps/rhythm-walk/capture.ts';
import { exercises } from '../src/apps/rhythm-walk/fixtures.ts';
import { assessAttempt, attackWindows } from '../src/apps/rhythm-walk/assessment.ts';
import { estimateOffset, readOffset } from '../src/apps/rhythm-walk/offset.ts';
import type { TimingOffset } from '../src/apps/rhythm-walk/offset.ts';
import { judgeTake } from '../src/apps/rhythm-walk/take-offset.ts';
import type { VisitTiming } from '../src/apps/rhythm-walk/take-offset.ts';
import { musicalFeedback, successfulTake, timingAdjustment, unalignedTake } from '../src/apps/rhythm-walk/results.ts';
import { createClockFollower, inputAudioTime } from '../src/apps/rhythm-walk/timing.ts';
import { Transport } from '../src/apps/rhythm-walk/transport.ts';
import type { PlayStyle } from '../src/apps/rhythm-walk/play-policy.ts';

const music = (id: string, meter: readonly [4 | 6, 4 | 8], ...bars: string[][]) => ({ id, label: '', description: '', score: score(bars.map(notes => ({ meter, notes: notes.map(n => note(n as 'quarter')) })) as never) });
const quarters = exercises[0]!;
const seven = music('seven', [4, 4], ['half', 'half'], ['quarter', 'quarter', 'quarter', 'eighth', 'eighth']);
const five = music('five', [4, 4], ['half', 'half'], ['quarter', 'quarter', 'half']);
const four = music('four', [4, 4], ['half', 'half'], ['half', 'half']);
const compound = music('compound', [6, 8], ['quarter', 'eighth', 'quarter', 'eighth'], ['quarter', 'eighth', 'quarter', 'eighth']);
const saved = (seconds: number, method: 'estimated' | 'tap' = 'estimated'): TimingOffset => ({ version: 1, seconds, input: 'pointer', method, samples: 8, spread: .02 });
const visit = (offset?: TimingOffset): VisitTiming => offset ? { saved: offset, recent: [offset] } : { recent: [] };
const wobble = [.012, -.018, .02, -.006, .015, -.02, .004, -.011];
/** A steady player hears the clicks late, so every press and release arrives `delay` later. */
function take(exercise: typeof quarters, delay: number, options: { bpm?: number; style?: PlayStyle; offset?: TimingOffset; at?: (start: number, i: number) => number | null } = {}) {
  const { bpm = 80, style = 'hold', offset, at = (start: number) => start } = options;
  const c = new Capture(exercise, bpm, true, undefined, offset, style);
  c.plan.notes.forEach((n, i) => {
    const played = at(n.start, i);
    if (played === null) return;
    const down = played + delay + wobble[i % wobble.length]!;
    c.input('down', 'pointer:1', down, down * 1000);
    c.input('up', 'pointer:1', down + (style === 'tap' ? .08 : (n.end - n.start) * .85), 0);
  });
  return c.advance(c.plan.captureEnd)!;
}
const rawEvents = (r: AttemptRecord) => structuredClone(r.events);

test('a stored offset 200 ms wrong left good playing unscored; the take now measures its own delay', () => {
  for (const [stored, actual] of [[.32, .12], [.12, .32]] as const) for (const style of ['tap', 'hold'] as const) {
    const record = take(seven, actual, { offset: saved(stored), style }), before = rawEvents(record);
    assert.equal(assessAttempt(record).rhythm, null, 'the reported failure');
    const judged = judgeTake(record, visit(saved(stored)));
    assert.equal(judged.source, 'updated');
    assert.equal(judged.assessment.rhythm, 100);
    assert.ok(successfulTake(judged.record, judged.assessment));
    assert.ok(Math.abs(judged.visit.saved!.seconds - actual) < .02);
    assert.deepEqual(readOffset(JSON.stringify(judged.visit.saved)), judged.visit.saved, 'an older app version can still read what is saved');
    assert.deepEqual(judged.record.events, before, 'received times and note lengths are untouched');
    assert.deepEqual(assessAttempt(judged.record), judged.assessment, 'the saved record replays to the same result');
  }
});
test('one visit keeps scoring while the delay moves by 100 to 200 ms, from 40 to 180 BPM and in 6/8', () => {
  for (const exercise of [quarters, seven, compound]) for (const bpm of [40, 60, 80, 120, 150, 180]) {
    let state = visit();
    for (const [delay, style] of [[.12, 'tap'], [.22, 'hold'], [.06, 'hold'], [.2, 'hold'], [.1, 'hold']] as const) {
      const judged = judgeTake(take(exercise, delay, { bpm, style, ...(state.saved ? { offset: state.saved } : {}) }), state);
      state = judged.visit;
      assert.ok((judged.assessment.rhythm ?? 0) >= 90, `${exercise.id} ${bpm} BPM ${delay * 1000} ms: ${judged.assessment.rhythm} ${judged.assessment.reason}`);
    }
  }
});
test('a take the stored offset explains is scored exactly as before, however late the player is', () => {
  const offset = saved(.1);
  for (const late of [-.14, -.05, 0, .05, .14]) {
    const record = take(quarters, .1 + late, { offset }), judged = judgeTake(record, visit(offset));
    assert.equal(judged.source, 'saved');
    assert.equal(judged.record, record);
    assert.deepEqual(judged.assessment, assessAttempt(record));
    assert.equal(judged.visit.saved, offset, 'and the saved offset stays');
  }
});
test('wrong, missing, extra, rushed, dragged and uneven playing gain nothing from a second look', () => {
  const offset = saved(.1);
  const faults: Record<string, (start: number, i: number) => number | null> = {
    missing: (s, i) => i === 3 ? null : s, rushed: s => s * .85, dragged: s => s * 1.12,
    uneven: (s, i) => s + (i % 2 ? .11 : -.11), wrong: (_, i) => [0, .4, .75, 1.6, 2.9, 3.3, 4.9, 5.1][i]!,
  };
  for (const [name, at] of Object.entries(faults)) {
    const record = take(quarters, .1, { offset, at }), judged = judgeTake(record, visit(offset));
    assert.deepEqual(judged.assessment, assessAttempt(record), name);
  }
  // The same faults on a phone whose delay moved are found, not forgiven.
  const moved = judgeTake(take(quarters, .3, { offset, at: faults.missing! }), visit(offset));
  assert.equal(moved.assessment.missing, 1);
  for (const name of ['uneven', 'wrong']) assert.ok((judgeTake(take(quarters, .3, { offset, at: faults[name]! }), visit(offset)).assessment.rhythm ?? 0) < 60, name);
});
test('a correction that pushes a played first note into the count-in is measured again', () => {
  const offset = saved(.32), record = take(quarters, .185, { offset, at: (s, i) => i ? s : s - .06 });
  assert.equal(assessAttempt(record).missing, 1, 'the student played it');
  const judged = judgeTake(record, visit(offset));
  assert.equal(judged.assessment.missing, 0);
  assert.ok(judged.assessment.rhythm! > 95);
});
test('four and five complete, even notes explain their own delay without setting it for later takes', () => {
  for (const exercise of [four, five]) for (const style of ['tap', 'hold'] as const) {
    const record = take(exercise, .2, { style });
    assert.equal(assessAttempt(record).rhythm, null, 'the reported failure');
    const judged = judgeTake(record, visit());
    assert.equal(judged.source, 'take');
    assert.equal(judged.assessment.rhythm, 100);
    assert.equal(judged.visit.saved, undefined);
  }
});
test('too little evidence stays unscored: a gap, an extra, loose timing, an early take or three notes', () => {
  const loose = [.07, -.07, .07, -.07, .07];
  for (const [name, record] of Object.entries({
    gap: take(five, .2, { at: (s, i) => i === 2 ? null : s }),
    loose: take(five, .2, { at: (s, i) => s + loose[i]! }),
    early: take(five, -.2),
  })) {
    const judged = judgeTake(record, visit());
    assert.notEqual(judged.source, 'take', name);
    assert.equal(judged.record.timingOffset, undefined, name);
  }
  // What the visit already knows can still explain an incomplete short take, and its gap still counts.
  const known = judgeTake(take(five, .2, { offset: saved(-.05), at: (s, i) => i === 2 ? null : s }), { saved: saved(-.05), recent: [saved(-.05), saved(.21)] });
  assert.equal(known.source, 'recent');
  assert.equal(known.assessment.missing, 1);
  assert.equal(known.visit.saved!.seconds, -.05);
});
test('a jump over 250 ms needs two takes that agree, so playing off the beat is not accepted at once', () => {
  const offset = saved(.05), late = take(quarters, .36, { offset });
  const first = judgeTake(late, visit(offset));
  assert.equal(first.source, 'unmatched');
  assert.equal(first.visit.saved, offset);
  const second = judgeTake(late, first.visit);
  assert.equal(second.source, 'updated');
  assert.equal(second.assessment.rhythm, 100);
  const between = judgeTake(take(quarters, .05, { offset }), first.visit);
  assert.equal(judgeTake(late, { saved: offset, recent: between.visit.recent }).source, 'unmatched');
});
test('a tap-along calibration is never replaced, only set aside for a take it cannot explain', () => {
  const manual = saved(.32, 'tap'), judged = judgeTake(take(quarters, .12, { offset: manual }), visit(manual));
  assert.equal(judged.source, 'take');
  assert.equal(judged.assessment.rhythm, 100);
  assert.equal(judged.visit.saved, manual);
});
test('automatic estimation off, microphones, interruptions and silence are left alone', () => {
  const offset = saved(.32), record = take(quarters, .12, { offset });
  assert.equal(judgeTake(record, visit(offset), false).assessment.rhythm, null);
  for (const left of [{ ...record, status: 'interrupted' as const }, { ...record, microphone: {} as never }, take(quarters, 0, { offset, at: () => null })]) {
    const judged = judgeTake(left, visit(offset));
    assert.equal(judged.source, 'saved');
    assert.equal(judged.visit.saved, offset);
  }
});
test('P12: report the shift used for scoring, including reuse, only for the matching input', () => {
  const raw = take(quarters, .22, { style: 'tap' });
  assert.equal(assessAttempt(raw).rhythm, null);
  const { record, assessment } = judgeTake(raw, visit());
  assert.equal(assessment.rhythm, 100);
  assert.equal(successfulTake(record, assessment), true);
  assert.equal(timingAdjustment(record, assessment), 'Your taps were steady but a little late, so we lined them up with the beat before scoring.');
  assert.equal(timingAdjustment(record, { ...assessment, steadiness: null }), 'Your taps were a little late, so we lined them up with the beat before scoring.');
  assert.equal(timingAdjustment(record, { ...assessment, steadiness: 15 }), 'Your taps were a little late, so we lined them up with the beat before scoring.');
  for (const [offset, expected] of [
    [saved(.2), 'Your notes were steady but a little late, so we lined them up with the beat before scoring.'],
    [saved(-.08), 'Your notes were steady but a little early, so we lined them up with the beat before scoring.'],
    [saved(0), null],
    [{ ...saved(.2), input: 'keyboard' }, null],
  ] as const) {
    const replay = take(quarters, offset.input === 'pointer' ? offset.seconds : 0, { offset });
    const result = assessAttempt(replay);
    assert.equal(result.rhythm, 100);
    assert.equal(timingAdjustment(replay, result), expected);
  }
});

test('only shifts beyond the full-credit attack window warrant a timing message', () => {
  for (const bpm of [80, 150]) {
    const base = take(quarters, 0, { bpm, style: 'tap' });
    const result = assessAttempt(base);
    const { full } = attackWindows(result.performedBeat!, result.policy);
    for (const sign of [-1, 1]) for (const delta of [-.001, 0, .001]) {
      const seconds = sign * (full + delta);
      const record = take(quarters, seconds, { bpm, style: 'tap', offset: saved(seconds) });
      assert.equal(Boolean(timingAdjustment(record, result)), delta > 0, `${bpm} BPM, ${seconds}s`);
    }
  }
});

test('P04/P12: rushed and irregular takes get a musical retry without a diagnosis', () => {
  const patterns = [
    (start: number) => start * .5,
    (_: number, i: number) => [0, .19, .66, .82, 1.18, 1.67, 1.86, 2.28][i]!,
  ];
  for (const at of patterns) {
    const { record, assessment } = judgeTake(take(quarters, .1, { style: 'tap', at }), visit());
    assert.ok(unalignedTake(record, assessment));
    assert.equal(musicalFeedback(record, assessment).suggestion, 'Listen to the count-in. Try again with that beat.');
    assert.equal(successfulTake(record, assessment), false);
  }
});

test('the unscored message describes the sound, not the student, and suits each way to play', () => {
  const at = (start: number) => start * .5;
  const say = (style: PlayStyle) => { const r = take(quarters, .1, { style, at }), a = assessAttempt(r); assert.ok(unalignedTake(r, a)); return musicalFeedback(r, a); };
  assert.match(say('tap').summary, /your taps with the sound/);
  assert.match(say('hold').summary, /your notes with the sound/);
  for (const style of ['tap', 'hold'] as const) assert.doesNotMatch(Object.values(say(style)).join(' '), /one tap for each/);
  const record = { ...take(quarters, .1, { style: 'tap', at }), microphone: {} as never };
  assert.deepEqual(musicalFeedback(record, assessAttempt(record)), { summary: 'We couldn’t clearly assess this attempt.', suggestion: 'Try again with one clap for each note.' });
});
test('clocks: an early stall taught a wrong offset; following the audio clock keeps presses on the clicks', () => {
  // Audio stops for 200 ms during the count-in. Presses stay 120 ms behind the clicks that are heard.
  const stallAt = .5, stall = .2;
  const wall = (audio: number) => (audio + (audio > stallAt ? stall : 0)) * 1000;
  const audioAt = (ms: number) => ms / 1000 <= stallAt ? ms / 1000 : Math.max(stallAt, ms / 1000 - stall);
  function play(follow: boolean) {
    const c = new Capture(quarters, 80, true), start = .12 + c.plan.countIn;
    const clocks = createClockFollower({ performanceMs: 0, audioSeconds: 0 });
    let ms = 0;
    c.plan.notes.forEach((n, i) => {
      const press = wall(start + n.start + .12 + wobble[i]!);
      if (follow) for (; ms < press; ms += 20) clocks.read({ performanceMs: ms, audioSeconds: audioAt(ms) });
      const down = inputAudioTime(press, clocks.anchor()) - start;
      c.input('down', 'pointer:1', down, press); c.input('up', 'pointer:1', down + .6, 0);
    });
    if (follow) assert.ok(clocks.slips() > 0);
    return estimateOffset(c.advance(c.plan.captureEnd)!);
  }
  const fixed = play(false), followed = play(true);
  assert.ok(fixed.ok && Math.abs(fixed.offset.seconds - .32) < .02, 'the stall was stored as delay');
  assert.ok(followed.ok && Math.abs(followed.offset.seconds - .12) <= .06);
});
test('clocks: an audio clock that moves in 30 or 85 ms jumps keeps one pairing', () => {
  for (const jump of [.03, .085]) {
    const read = (ms: number) => ({ performanceMs: ms, audioSeconds: Math.floor(ms / 1000 / jump) * jump });
    const clocks = createClockFollower(read(3 * jump * 1000 + .01));
    for (let ms = 300; ms < 8000; ms += 20) clocks.read(read(ms));
    assert.equal(clocks.slips(), 0, `${jump * 1000} ms`);
  }
});
test('clocks: a slip during a hold leaves the note as long as it was pressed', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let ms = 0, audio = 0;
  t.mock.method(performance, 'now', () => ms);
  const quiet = (known: object): never => new Proxy(known, { get: (o, key) => key in o ? Reflect.get(o, key) : () => quiet({}), set: () => true }) as never;
  const node = () => quiet({ frequency: quiet({}), gain: quiet({}) });
  const context = quiet({ state: 'running', sampleRate: 48000, baseLatency: 0, outputLatency: 0, destination: node(), get currentTime() { return audio; }, createOscillator: node, createGain: node, createWaveShaper: node });
  const capture = new Capture(quarters, 80, false, undefined, undefined, 'hold');
  const transport = new Transport(context, capture, () => {}, () => {});
  const pass = (seconds: number, stalled = false) => { for (let i = 0; i < Math.round(seconds * 50); i++) { ms += 20; if (!stalled) audio += .02; t.mock.timers.tick(20); } };
  pass(capture.plan.countIn + .12);
  transport.input('down', 'keyboard', ms);
  const pressedAt = ms;
  pass(.2); pass(.2, true); pass(.3);
  transport.input('up', 'keyboard', ms);
  const record = transport.capture.interrupt('done', 1);
  assert.ok(record.clock!.slips! > 0, 'the clocks were paired again');
  const [down, up] = record.events;
  assert.ok(Math.abs(up!.time - down!.time - (ms - pressedAt) / 1000) < 1e-9);
  transport.dispose();
});
