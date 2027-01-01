import { note, score } from './score-test-support.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Capture } from '../src/apps/rhythm-walk/capture.ts';
import { assessAttempt } from '../src/apps/rhythm-walk/assessment.ts';
import { largestOffset } from '../src/apps/rhythm-walk/offset.ts';
import type { TimingOffset } from '../src/apps/rhythm-walk/offset.ts';
import { judgeTake, possibleDelay } from '../src/apps/rhythm-walk/take-offset.ts';
import type { VisitTiming } from '../src/apps/rhythm-walk/take-offset.ts';
import type { PlayStyle } from '../src/apps/rhythm-walk/play-policy.ts';

const music = (id: string, meter: readonly [4 | 6, 4 | 8], ...bars: string[][]) => ({ id, label: '', description: '', score: score(bars.map(notes => ({ meter, notes: notes.map(n =>
  n.startsWith('rest:') ? note(n.slice(5) as 'quarter', { kind: 'rest' }) : n.endsWith('.') ? note(n.slice(0, -1) as 'quarter', { dots: 1 }) : note(n as 'quarter')) })) as never) });
const four = music('four', [4, 4], ['half', 'half'], ['half', 'half']);
const five = music('five', [4, 4], ['half', 'half'], ['quarter', 'quarter', 'half']);
const compoundFour = music('6/8 four', [6, 8], ['quarter.', 'quarter.'], ['quarter.', 'quarter.']);
const compoundFive = music('6/8 five', [6, 8], ['quarter', 'eighth', 'quarter.'], ['quarter.', 'quarter.']);
const six = music('six', [4, 4], ['quarter', 'quarter', 'half'], ['quarter', 'quarter', 'half']);
const compoundLong = music('6/8 long', [6, 8], ['quarter', 'eighth', 'quarter', 'eighth'], ['quarter', 'eighth', 'quarter.']);
const long = music('long', [4, 4], ['quarter', 'quarter', 'eighth', 'eighth', 'quarter'], ['quarter', 'quarter', 'half'], ['quarter', 'eighth', 'eighth', 'half']);
const finalRest = music('final rest', [4, 4], ['half', 'half'], ['quarter', 'quarter', 'rest:half']);
const shortEnding = music('sixteenth ending', [4, 4], ['quarter', 'quarter', 'half'], ['quarter', 'quarter', 'quarter', 'eighth.', '16th']);
type Music = typeof four;
const saved = (seconds: number): TimingOffset => ({ version: 1, seconds, input: 'pointer', method: 'estimated', samples: 8, spread: .02 });
type Action = readonly [time: number, action: 'down' | 'up', source?: string];
interface Options { bpm?: number; style?: PlayStyle; offset?: TimingOffset | undefined; automatic?: boolean; recent?: TimingOffset[]; skip?: number;
  /** The last release, in seconds from the written end of the last note. Null keeps holding. */
  release?: number | null; after?: readonly Action[]; stop?: number }
/** Play as the app does: a 20 ms clock and presses in time order. Times are what the student hears plus `delay`. */
function play(exercise: Music, delay: number, options: Options = {}) {
  const { bpm = 80, style = 'hold', offset, automatic = true, release = 0, after = [], skip } = options;
  const capture = new Capture(exercise, bpm, true, undefined, offset, style);
  const visit: VisitTiming = { ...(offset ? { saved: offset } : {}), recent: options.recent ?? (offset ? [offset] : []) };
  if (automatic) capture.allowLateSound(record => possibleDelay(record, visit));
  const { notes, captureEnd, duration } = capture.plan, last = notes.length - 1;
  const inputs: Action[] = notes.flatMap((n, i): Action[] => i === skip ? [] : [[n.start + delay, 'down'],
    ...(i < last ? [[n.start + (n.end - n.start) * .85 + delay, 'up'] as const] : release === null ? [] : [[n.end + release + delay, 'up'] as const])]);
  inputs.push(...after.map(([time, action, source]): Action => [duration + time + delay, action, source]));
  inputs.sort((a, b) => a[0] - b[0]);
  let time = 0;
  for (let tick = 0; ; tick++) {
    time = tick * .02;
    while (inputs.length && inputs[0]![0] <= time) { const [at, action, source = 'pointer:1'] = inputs.shift()!; capture.input(action, source, at, at * 1000); }
    if (options.stop !== undefined && time >= duration + options.stop) capture.interrupt('Stopped by learner', time);
    if (capture.advance(time)) break;
  }
  const judged = judgeTake(capture.advance(time)!, visit, automatic);
  assert.deepEqual(assessAttempt(judged.record), judged.assessment, 'the judged record replays to the same result');
  assert.deepEqual(judgeTake(judged.record, visit, false).assessment, judged.assessment, 'and judging it again keeps it');
  return { ...judged, hold: judged.assessment.hold, rhythm: judged.assessment.rhythm, wait: Math.round((time - captureEnd) * 1000), usual: captureEnd };
}
const tick = 21;

test('a last note held to its end scores 100 whatever delay is corrected, and with every saved offset', () => {
  for (const exercise of [four, five, compoundFour, compoundFive, six, compoundLong, long]) for (const bpm of exercise.score.measures.length > 2 ? [80] : [40, 80, 120]) for (const delay of [0, .29, .3, .35]) {
    for (const [name, offset] of [['none', undefined], ['matching', delay], ['too small', delay - .2], ['too large', delay + .05]] as const) {
      if (offset !== undefined && (offset < 0 || offset > .4)) continue;
      const context = `${exercise.id} ${bpm} BPM ${delay * 1000} ms ${name}`;
      const known = offset === undefined ? undefined : saved(offset);
      const result = play(exercise, delay, { bpm, offset: known });
      // In these short compound exercises a late attack could belong to the next pulse.
      // Decide from the fixture, never from the correction the scorer chose.
      const compound = exercise === compoundFour || exercise === compoundFive;
      if (compound && !known && (bpm === 120 && delay >= .29 || bpm === 80 && delay === .35)) {
        assert.equal(result.record.timingOffset, undefined, context);
        assert.ok(result.rhythm === null || result.rhythm < 100, context);
        continue;
      }
      assert.equal(result.rhythm, 100, context);
      assert.equal(result.hold, 100, context);
      if (name === 'none') assert.equal(play(exercise, delay, { bpm, style: 'tap' }).rhythm, 100, context);
    }
  }
});
test('the reported take: five notes, no saved offset, 350 ms late', () => {
  const late = play(five, .35), known = play(five, .35, { offset: saved(.35) });
  assert.equal(late.source, 'take');
  assert.deepEqual([late.rhythm, late.hold, known.rhythm, known.hold], [100, 100, 100, 100]);
  assert.ok(late.wait <= 50 + tick, 'only until the release');
});
test('a visit measurement and a larger one-take correction also keep the last release', () => {
  // Three quarters of a second between beats: 200 ms too small is measured again, 400 ms is the search limit.
  for (const [exercise, delay, offset] of [[long, .4, .2], [six, .4, .2], [five, .34, .02]] as const) {
    const result = play(exercise, delay, { offset: saved(offset), bpm: 60, ...(exercise === five ? { recent: [saved(.34), saved(offset)] } : {}) });
    assert.notEqual(result.source, 'saved');
    assert.deepEqual([result.rhythm, result.hold], [100, 100], exercise.id);
  }
  // Five notes with one left out cannot measure themselves, so an earlier measurement explains them.
  const recent = play(five, .34, { offset: saved(.02), recent: [saved(.02), saved(.34)], skip: 2 });
  assert.equal(recent.source, 'recent');
  assert.equal(recent.hold, 100);
  assert.equal(recent.assessment.missing, 1);
});
test('just past the limit a short rhythm is still not measured, and nothing waits', () => {
  for (const exercise of [four, five]) for (const delay of [.351, .37, .5]) {
    const result = play(exercise, delay);
    assert.equal(result.record.timingOffset, undefined);
    assert.ok(result.wait < tick);
  }
  const beyond = play(long, largestOffset + .01);
  assert.equal(beyond.record.timingOffset?.seconds === undefined || beyond.record.timingOffset.seconds <= largestOffset, true);
});
test('the ending is scored exactly as if the visit had already known the delay, up to the exact cutoff', () => {
  const cutoff = .3; // Release grace after the corrected written end.
  for (const exercise of [five, six]) for (const delay of [.2, .3, .35]) for (const release of [-1, -.3, 0, .1, .2, cutoff - .001, cutoff, cutoff + .05, null]) {
    const late = play(exercise, delay, { release }), known = play(exercise, delay, { release, offset: saved(delay) });
    const context = `${exercise.id} ${delay} ${release}`;
    assert.ok(Math.abs(late.hold! - known.hold!) < 1e-6, `${context}: ${late.hold} ${known.hold}`);
    assert.equal(late.rhythm, known.rhythm, context);
    const { up } = late.assessment.matches.at(-1)!.duration!.elapsed === null ? { up: false } : { up: true };
    assert.equal(up, release !== null && release < cutoff - 1e-9, context);
  }
});
test('short, missing and overlong last holds are still marked', () => {
  const ending = (options: Options) => play(five, .35, options).assessment.matches.at(-1)!.holdCredit!;
  assert.equal(ending({ release: 0 }), 1);
  assert.equal(ending({ release: -1.3 }), 0, 'a tap on a half note');
  assert.ok(ending({ release: -.8 }) < 1);
  assert.ok(ending({ release: .25 }) < 1, 'held too long');
  assert.equal(ending({ release: null }), 0);
  assert.equal(play(five, .35, { skip: 4, release: null }).assessment.missing ?? 'unscored', 'unscored');
});
test('a final rest ends the take on time, and a hold through it is still marked', () => {
  for (const delay of [0, .3, .35]) {
    const quiet = play(finalRest, delay);
    assert.deepEqual([quiet.rhythm, quiet.hold, quiet.wait < tick], [100, 100, true]);
    const held = play(finalRest, delay, { release: null }), known = play(finalRest, delay, { release: null, ...(delay ? { offset: saved(delay) } : {}) });
    assert.equal(held.assessment.matches.at(-1)!.holdCredit, 0);
    assert.deepEqual(held.assessment.restIntrusions.map(r => r.credit), known.assessment.restIntrusions.map(r => r.credit));
  }
});
test('a very short last note 400 ms late is still heard, in both ways to play', () => {
  for (const style of ['tap', 'hold'] as const) {
    const late = play(shortEnding, .395, { bpm: 180, style });
    assert.deepEqual([late.rhythm, late.assessment.missing, late.assessment.extra], [100, 0, 0]);
  }
});
test('results come at the usual time unless the last note is still sounding late', () => {
  for (const exercise of [four, five, six, long, compoundLong]) {
    assert.ok(play(exercise, 0).wait < tick);
    assert.ok(play(exercise, .25).wait < tick);
    assert.ok(play(exercise, 0, { release: null }).wait < tick, 'no delay, so a note held too long does not wait');
    assert.ok(play(exercise, .35, { release: null, style: 'tap' }).wait < tick, 'Tap does not grade releases');
    assert.ok(play(exercise, .35, { release: null, offset: saved(.35) }).wait < tick, 'the saved offset already allows for it');
    assert.ok(play(exercise, .35, { release: null }).wait <= 350 + tick, 'at most the measured delay');
    assert.ok(play(exercise, .35, { release: null, automatic: false }).wait < tick, 'nothing to correct');
  }
  assert.ok(play(long, .4, { release: null }).wait <= largestOffset * 1000 + tick);
});
test('slow playing never holds recording open, so unfinished takes stay unfinished', () => {
  const capture = new Capture(long, 80, true, undefined, undefined, 'hold');
  capture.allowLateSound(record => possibleDelay(record, { recent: [] }));
  for (const n of capture.plan.notes) { capture.input('down', 'pointer:1', n.start * 1.1, 0); capture.input('up', 'pointer:1', n.start * 1.1 + (n.end - n.start), 0); }
  const record = capture.advance(capture.plan.captureEnd)!;
  assert.equal(record.endedAt, capture.plan.captureEnd);
  const { assessment } = judgeTake(record, { recent: [] });
  assert.equal(assessment.matches.at(-1)!.duration!.elapsed, null);
});
test('notes after the end neither gain nor lose from the longer recording', () => {
  for (const at of [.1, .2, .31, .36]) {
    // The student lets go on time, then taps again. Late sound does not make those taps count.
    const after = [[at, 'down'], [at + .05, 'up']] as const, before = at + .35 < .3;
    const result = play(five, .35, { release: -.2, after });
    assert.equal(result.assessment.extra, before ? 1 : 0, String(at));
    assert.equal(result.rhythm, before ? 100 * 5 / 6 : 100);
  }
  // With no delay, an extra tap inside the usual 300 ms counts, and one after it does not.
  assert.equal(play(long, 0, { release: -.2, after: [[.1, 'down'], [.15, 'up']] }).assessment.extra, 1);
  assert.equal(play(long, 0, { release: -.2, after: [[.31, 'down'], [.35, 'up']] }).assessment.extra, 0);
  // Nor when recording waits for a very short last note that never came.
  for (const style of ['tap', 'hold'] as const) {
    const skipped = play(shortEnding, .2, { bpm: 180, style, skip: 6, after: [[.2, 'down'], [.28, 'up']] });
    assert.deepEqual([skipped.assessment.missing, skipped.assessment.extra], [1, 0]);
  }
  // A second finger while the last note is still held is ignored, as during the take.
  const second = play(five, .35, { after: [[-.03, 'down', 'pointer:2'], [-.01, 'up', 'pointer:2']] });
  assert.deepEqual([second.rhythm, second.hold, second.assessment.extra], [100, 100, 0]);
});
test('stopping near the end: before the usual end it interrupts, after it the finished take keeps its result', () => {
  const early = play(five, .35, { release: null, stop: .2 });
  assert.equal(early.record.status, 'interrupted');
  assert.equal(early.record.reason, 'Stopped by learner');
  assert.equal(early.rhythm, null);
  const waiting = play(five, .35, { release: null, stop: .4 });
  assert.equal(waiting.record.status, 'completed');
  assert.equal(waiting.record.reason, undefined);
  assert.deepEqual([waiting.rhythm, waiting.assessment.matches.at(-1)!.holdCredit], [100, 0]);
});
