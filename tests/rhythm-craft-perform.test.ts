import assert from 'node:assert/strict';
import test from 'node:test';
import { craftConfigForPreset, defaultCraftConfig } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import type { CraftPuzzle, MaterialCounts } from '../src/apps/rhythm-craft/model.ts';
import {
  bankTake, displayChoices, finishBuilding, freshPerform, holdsToCheck, inTime, knownByEar, nextTry, performExercise, performMaterials, performTiming, readTake, fairAssessment, skillRows,
  takeFacts, takeHeadline, targetWorkspace, type PerformFact, type PerformScope, type TakeReading,
} from '../src/apps/rhythm-craft/perform.ts';
import { loadPerformSettings } from '../src/apps/rhythm-craft/perform-settings.ts';
import { craftPlaybackPlan, measurePlan, scheduleTakePlayback, soundPadPress } from '../src/apps/rhythm-craft/playback.ts';
import { totalMaterialCount } from '../src/apps/rhythm-craft/sharing.ts';
import { validatePuzzle } from '../src/apps/rhythm-craft/validator.ts';
import { assessAttempt } from '../src/apps/rhythm-walk/assessment.ts';
import { Capture } from '../src/apps/rhythm-walk/capture.ts';
import { evaluateAttempt } from '../src/apps/rhythm-walk/evaluation.ts';
import type { PlayStyle } from '../src/apps/rhythm-walk/play-policy.ts';
import { toNumber } from '../src/music/fraction.ts';
import { note, score, type RhythmEvent } from '../src/music/measure.ts';
import { deriveScore } from '../src/music/score.ts';

type Bar = readonly RhythmEvent[];
type Press = readonly [down: number, up: number];
function craft(bars: readonly [Bar, Bar], meter: [number, 4 | 8] = [4, 4]): CraftPuzzle {
  const music = score(bars.map(notes => ({ meter, notes: [...notes] }))), { symbols } = deriveScore(music);
  return {
    id: 'perform', config: defaultCraftConfig(), score: music, meter: meter.join('/') as CraftPuzzle['meter'], expressions: {}, pieces: [], snapStep: [1, 16],
    reward: { structure: symbols.length, detail: 0, connectors: 0, decor: 0 },
  };
}
const rest = (type: Parameters<typeof note>[0]) => note(type, { kind: 'rest' });
/** Half, quarter, quarter rest | dotted quarter, eighth tied to a half. The tie is one sound. */
const piece = craft([[note('half'), note('quarter'), rest('quarter')], [note('quarter', { dots: 1 }), note('eighth', { tieNext: true }), note('half')]]);
const SOUNDS = [[0, 2], [2, 3], [4, 5.5], [5.5, 8]] as const;

/** Play a take. Presses are in beats from the first downbeat. */
function play(puzzle: CraftPuzzle, presses: readonly Press[], { style = 'hold', scope = 'all', bpm = 80, stop }: { style?: PlayStyle; scope?: PerformScope; bpm?: number; stop?: number } = {}): TakeReading {
  const capture = new Capture(performExercise(puzzle, scope), bpm, true, performTiming, undefined, style), beat = 60 / bpm;
  for (const [down, up] of presses) { capture.input('down', 'keyboard', down * beat, 0); capture.input('up', 'keyboard', up * beat, 0); }
  const record = stop === undefined ? capture.advance(99)! : capture.interrupt('Stopped', stop * beat);
  return readTake(scope, record, fairAssessment(record, assessAttempt(record)));
}
const hold = (sounds: readonly (readonly [number, number])[] = SOUNDS): Press[] => sounds.map(([at, until]) => [at, until - 0.1]);
const tap = (sounds: readonly (readonly [number, number])[] = SOUNDS): Press[] => sounds.map(([at]) => [at, at + 0.15]);
const facts = (reading: TakeReading, ear = false) => takeFacts(reading, () => ear);
const kinds = (list: readonly PerformFact[]) => list.reduce<Record<string, number>>((sum, fact) => ({ ...sum, [fact.split(':')[0]!]: (sum[fact.split(':')[0]!] ?? 0) + 1 }), {});
const total = (list: Iterable<PerformFact>) => totalMaterialCount(performMaterials(list));

test('the target is always the puzzle, and one measure stands alone', () => {
  assert.equal(performExercise(piece, 'all').score, piece.score);
  const crossing = craft([[note('half'), note('half', { tieNext: true })], [note('half'), note('half')]]);
  assert.equal(deriveScore(performExercise(crossing, 'all').score).attacks.length, 3);
  // Measure 1 ends at its barline. Measure 2 starts with the note that was tied in.
  assert.deepEqual([0, 1].map(m => deriveScore(performExercise(crossing, m as 0 | 1).score).attacks.length), [2, 2]);
  assert.equal(performExercise(crossing, 1).score.measures[0]!.notes[0]!.id, crossing.score.measures[1]!.notes[0]!.id);
});

test('Tap checks starts and quiet rests, and says nothing about lengths', () => {
  const reading = play(piece, tap(), { style: 'tap' });
  assert.ok(reading.whole);
  assert.equal(reading.wholeHeld, false);
  assert.ok(reading.notes.every(item => item.hold === null));
  assert.deepEqual(skillRows(reading, false).map(row => [row.id, row.right, row.total]), [['time', 4, 4], ['rest', 1, 1]]);
  assert.deepEqual(kinds(facts(reading)), { time: 4, rest: 1, take: 1 });
  // The same taps held through everything change nothing: a release is not something Tap hears.
  assert.deepEqual(kinds(facts(play(piece, SOUNDS.map(([at], i) => [at, (SOUNDS[i + 1]?.[0] ?? 8) - 0.02]), { style: 'tap' }))), { time: 4, rest: 1, take: 1 });
});

test('Tap + Hold checks lengths, releases and tied notes', () => {
  const reading = play(piece, hold());
  assert.ok(reading.wholeHeld);
  assert.deepEqual(reading.notes.map(item => [item.hold, item.joined]), [['good', false], ['good', false], ['good', true], ['good', true]]);
  assert.deepEqual(kinds(facts(reading)), { time: 4, hold: 4, joined: 2, rest: 1, take: 2 });
  // Short taps are in time and nothing more.
  const short = play(piece, tap());
  assert.ok(short.whole && !short.wholeHeld);
  assert.ok(short.notes.every(item => item.hold === 'short'));
  assert.deepEqual(kinds(facts(short)), { time: 4, rest: 1, take: 1 });
  // Playing the second half of a tie again is an extra attack, and the sound it splits is not right yet.
  const split = play(piece, [...hold(SOUNDS.slice(0, 3)), [5.5, 5.9], [6, 7.9]]);
  assert.equal(split.whole, false);
  assert.equal(split.notes[3]!.split, true);
  assert.equal(kinds(facts(split)).time, 3);
  assert.match(nextTry(split, { built: false, played: false, hidden: false, display: 'blueprint', longNotes: 4, bpm: 80 }).text, /Tied notes are one sound/);
});

test('missing, extra, early and late are told apart', () => {
  const missing = play(piece, hold(SOUNDS.filter((_, i) => i !== 1)));
  assert.deepEqual(missing.notes.map(item => item.timing), ['in-time', 'missing', 'in-time', 'in-time']);
  assert.equal(missing.notes[1]!.hold, null);
  const off = (shift: number) => play(piece, hold().map(([down, up], i) => i === 2 ? [down + shift, up] : [down, up])).notes[2]!.timing;
  assert.deepEqual([off(0.24), off(-0.24), off(0.03)], ['late', 'early', 'in-time']);
  const extra = play(piece, [...hold(SOUNDS.slice(0, 2)), [3.3, 3.5], ...hold(SOUNDS.slice(2))]);
  assert.equal(extra.played.filter(press => press.note === null).length, 1);
  assert.equal(extra.rests[0]!.quiet, false);
  assert.equal(facts(extra).some(fact => fact.startsWith('rest:')), false);
  // The notes on both sides are still the student's.
  assert.equal(kinds(facts(extra)).time, 4);
});

test('silence proves a rest only between notes that were played, and nothing at all proves nothing', () => {
  assert.equal(kinds(facts(play(piece, hold([SOUNDS[0], SOUNDS[2], SOUNDS[3]])))).rest, undefined);
  assert.deepEqual(facts(play(piece, [])), []);
  const opening = craft([[rest('quarter'), note('quarter'), note('half')], [note('half'), note('half')]]);
  const reading = play(opening, hold([[1, 2], [2, 4], [4, 6], [6, 8]]));
  assert.ok(reading.whole, 'an opening rest is played by coming in after it');
  assert.equal(kinds(facts(reading)).rest, 1);
  assert.equal(facts(play(opening, hold([[0, 1], [1, 2], [2, 4], [4, 6], [6, 8]]))).some(fact => fact.startsWith('rest:')), false);
});

test('pressing constantly does not earn the notes it happens to hit', () => {
  const mashed = play(piece, Array.from({ length: 32 }, (_, i) => [i / 4, i / 4 + 0.1] as const), { style: 'tap' });
  assert.equal(mashed.whole, false);
  assert.equal(total(facts(mashed)), 0);
});

test('sounds too short to check are never scored, promised or paid', () => {
  const quick = craft([[note('eighth'), note('eighth'), note('quarter'), note('eighth'), note('eighth'), note('quarter')], [note('quarter'), note('quarter'), note('quarter'), note('quarter')]]);
  const sounds = deriveScore(quick.score).attacks.map(({ start, duration }) => [toNumber(start) * 4, (toNumber(start) + toNumber(duration)) * 4] as const);
  assert.equal(holdsToCheck(quick, 'all', 80), 6);
  assert.equal(holdsToCheck(quick, 'all', 160), 0);
  const some = play(quick, hold(sounds));
  assert.deepEqual(skillRows(some, false).find(row => row.id === 'hold'), { id: 'hold', label: 'Held', right: 6, total: 6, note: '4 too short to check' });
  const none = play(quick, sounds.map(([at, until]) => [at, until - 0.15]), { bpm: 160 });
  assert.ok(none.whole);
  assert.equal(none.wholeHeld, false);
  assert.deepEqual(skillRows(none, false).find(row => row.id === 'hold'), { id: 'hold', label: 'Held', right: 0, total: 0, note: 'No notes long enough to check at this speed' });
  assert.deepEqual(kinds(facts(none)), { time: 10, take: 1 });
  // Slower is never worth less.
  assert.ok(total(facts(play(quick, hold(sounds), { bpm: 50 }))) >= total(facts(some)));
});

test('a stopped take, a measure alone and an unjudged take earn nothing', () => {
  assert.deepEqual(facts(play(piece, hold(), { stop: 7 })), []);
  const alone = play(piece, hold([[0, 1.5], [1.5, 4]]), { scope: 1 });
  assert.ok(alone.whole);
  assert.deepEqual(alone.notes.map(item => item.id), play(piece, []).notes.slice(2).map(item => item.id));
  assert.deepEqual(facts(alone), []);
  assert.equal(takeHeadline(alone, { built: false, played: false }), 'You played measure 2!');
  const wild = play(piece, [[0.4, 0.5], [1.1, 1.2], [1.9, 2], [2.75, 2.8], [4.9, 5], [6.3, 6.4], [7.1, 7.2]], { style: 'tap' });
  if (!wild.judged) { assert.deepEqual(facts(wild), []); assert.deepEqual(skillRows(wild, false), []); }
});

test('facts add up across takes, and nothing is paid twice', () => {
  const first = play(piece, hold(SOUNDS.slice(0, 2))), second = play(piece, hold(SOUNDS.slice(2)));
  let progress = freshPerform(), paid = 0;
  const bank = (reading: TakeReading, ear = false) => { const result = bankTake(progress, facts(reading, ear)); progress = result.progress; paid += totalMaterialCount(result.earned); return result; };
  bank(first);
  const afterFirst = paid;
  assert.ok(afterFirst > 0);
  assert.equal(totalMaterialCount(bank(first).earned), 0, 'the same take again');
  assert.equal(bank(first).fresh.length, 0);
  bank(second);
  assert.equal(kinds([...progress.facts]).time, 4);
  assert.equal(progress.facts.has('take:notes'), false, 'two halves are not one take');
  const whole = bank(play(piece, hold()));
  assert.deepEqual(whole.earned, { structure: 0, detail: 1, connectors: 0, decor: 2 });
  // Tap after Tap + Hold is the same music. It has nothing new to show.
  assert.equal(totalMaterialCount(bank(play(piece, tap(), { style: 'tap' })).earned), 0);
  assert.equal(paid, total(progress.facts));
});

test('order never matters: Tap first or Tap + Hold first come to the same', () => {
  const takes = [play(piece, tap(), { style: 'tap' }), play(piece, hold()), play(piece, hold(SOUNDS.slice(1)))].map(reading => facts(reading));
  const sum = (order: readonly number[]) => order.reduce((at, i) => {
    const result = bankTake(at.progress, takes[i]!);
    return { progress: result.progress, paid: at.paid + totalMaterialCount(result.earned) };
  }, { progress: freshPerform(), paid: 0 }).paid;
  assert.deepEqual(new Set([[0, 1, 2], [1, 0, 2], [2, 1, 0], [2, 0, 1]].map(sum)), new Set([total(takes[1]!)]));
});

test('materials wait for the building and arrive once', () => {
  const zero: MaterialCounts = { structure: 0, detail: 0, connectors: 0, decor: 0 };
  const before = bankTake(freshPerform(), facts(play(piece, tap(), { style: 'tap' })));
  assert.deepEqual(before.deposit, zero, 'not to spend yet');
  assert.deepEqual(before.progress.pending, before.earned);
  const done = finishBuilding(before.progress);
  assert.deepEqual(done.deposit, before.earned);
  assert.deepEqual(done.progress.pending, zero);
  assert.deepEqual(finishBuilding(done.progress).deposit, zero, 'a second Submit');
  // From now on a new skill pays at once.
  const after = bankTake(done.progress, facts(play(piece, hold())));
  assert.ok(totalMaterialCount(after.deposit) > 0);
  assert.deepEqual(after.deposit, after.earned);
  assert.deepEqual(after.progress.pending, zero);
});

test('by ear means the rhythm was never shown first', () => {
  const id = 'n1', part = { key: `rhythm:${id}`, kind: 'rhythm' as const, material: 'structure' as const, group: 'attack-0', eventIds: ['x'], proof: '' };
  assert.equal(knownByEar(id, false, 'full', []), false, 'an ordinary puzzle opens with its blueprint');
  assert.equal(knownByEar(id, true, 'sound', []), true);
  assert.equal(knownByEar(id, true, 'rhythm', []), false);
  assert.equal(knownByEar(id, true, 'full', [part]), true, 'written by ear before anything was shown');
  assert.equal(knownByEar('n2', true, 'full', [part]), false);
  const reading = play(piece, tap(), { style: 'tap' });
  assert.equal(total(facts(reading, true)) > total(facts(reading)), true);
  // Only for notes that were played right.
  assert.equal(kinds(facts(play(piece, tap(SOUNDS.slice(0, 2)), { style: 'tap' }), true)).ear, 2);
});

test('a hidden rhythm stays hidden in every word of the results', () => {
  const context = { built: false, played: false, hidden: true, display: 'memory' as const, longNotes: 4, bpm: 80 };
  const late = play(piece, hold().map(([down, up], i) => i === 2 ? [down + 0.24, up] : [down, up]));
  assert.equal(skillRows(late, true).find(row => row.id === 'hold')!.total, null, 'how many notes are long is part of the rhythm');
  for (const reading of [late, play(piece, hold(SOUNDS.slice(1))), play(piece, tap()), play(piece, [])]) {
    assert.doesNotMatch(`${nextTry(reading, context).text} ${takeHeadline(reading, context)}`, /skipped|came (late|early)|half|eighth|beat \d/i);
  }
  assert.match(nextTry(late, { ...context, hidden: false }).text, /A note in measure 2 came late/);
});

test('one step is offered at a time, and it leads on', () => {
  const say = (reading: TakeReading, change: Partial<Parameters<typeof nextTry>[1]> = {}) =>
    nextTry(reading, { built: false, played: false, hidden: false, display: 'blueprint', longNotes: 4, bpm: 80, ...change });
  const taps = play(piece, tap(), { style: 'tap' }), holds = play(piece, hold());
  assert.equal(takeHeadline(taps, { built: false, played: false }), 'You can play it!');
  assert.equal(say(taps).action, 'build');
  assert.notEqual(takeHeadline(taps, { built: false, played: true }), 'You can play it!', 'said once');
  assert.equal(say(taps, { played: true }).action, 'hold');
  assert.equal(say(taps, { played: true, longNotes: 0 }).action, 'memory');
  assert.equal(say(holds, { built: true }).action, 'memory');
  assert.equal(say(holds, { built: true, display: 'memory' }).action, 'faster');
  assert.equal(say(play(piece, hold(SOUNDS.slice(0, 2)))).action, 'measure-2');
  assert.equal(say(play(piece, hold([[0, 2], [2, 3]]), { scope: 0 })).action, 'all');
});

test('only what the puzzle has shown can be looked at', () => {
  const views = (opened: 'sound' | 'rhythm' | 'full', melodic: boolean, written = false, built = false) => displayChoices({ opened, melodic, written, built }).join(' ');
  assert.equal(views('sound', true), 'memory');
  assert.equal(views('sound', false, true), 'memory mine');
  assert.equal(views('rhythm', true), 'memory rhythm');
  assert.equal(views('full', true), 'memory rhythm blueprint');
  assert.equal(views('full', false, true), 'memory mine blueprint');
  assert.equal(views('full', false, true, true), 'memory blueprint notation');
});

test('coming in a hair early is still coming in, here and only here', () => {
  const early = hold().map(([down, up], i): Press => [i ? down : down - 0.08, up]);
  assert.ok(play(piece, early).whole);
  assert.equal(play(piece, [[-1, -0.8], ...hold()]).whole, true, 'tapping along with the count-in is free');
  const plain = new Capture(performExercise(piece, 'all'), 80, true, undefined, undefined, 'hold');
  for (const [down, up] of early) { plain.input('down', 'keyboard', down * 0.75, 0); plain.input('up', 'keyboard', up * 0.75, 0); }
  assert.deepEqual(evaluateAttempt(plain.advance(99)!).missing, [0], 'Uno234 keeps its own policy');
});

test('playback keeps every press where it fell', () => {
  const reading = play(piece, [[-0.1, 1.2], [2.3, 2.5], [4, 5.4], [6.9, 8.2]]);
  const beat = 60 / 80;
  assert.deepEqual(reading.heard.presses.map(({ down, up }) => [down, up].map(time => Math.round(time / beat * 1000) / 1000)), [[-0.1, 1.2], [2.3, 2.5], [4, 5.4], [6.9, 8.2]]);
  const started: { at: number; until?: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  /** Enough of an audio graph to be connected and scheduled. */
  const box = () => ({ gain: param(), connect() {}, disconnect() {} });
  const audio = {
    sampleRate: 48000, currentTime: 3, destination: box(), createGain: box, createWaveShaper: box, createPeriodicWave: () => ({}),
    createOscillator() {
      const entry: { at: number; until?: number } = { at: 0 };
      return { ...box(), frequency: param(), detune: param(), setPeriodicWave() {}, start(at: number) { entry.at = at; started.push(entry); }, stop(until: number) { entry.until = until; } };
    },
  } as unknown as BaseAudioContext;
  soundPadPress(audio, 'triangle');
  assert.deepEqual(started.splice(0), [{ at: 3, until: 3.09 }, { at: 3, until: 3.09 }], 'one short octave sounds immediately, without a click');
  const result = scheduleTakePlayback(audio, reading.heard, '4/4', 80, 'triangle', 10);
  // Eight clicks, then two octaves for each press. The early first press moves the beat later instead of being cut.
  const tones = started.slice(8).filter((_, i) => i % 2 === 0), origin = 10 + 0.1 * beat, near = (value: number) => Math.round(value * 1000) / 1000;
  assert.deepEqual(tones.map(tone => [tone.at, tone.until!].map(near)), reading.heard.presses.map(({ down, up }) => [origin + down, origin + up].map(near)));
  assert.equal(near(result.duration), near(0.1 * beat + 8.2 * beat));
});

test('a measure of the target sounds alone', () => {
  const crossing = craft([[note('half'), note('half', { tieNext: true })], [note('half'), note('half')]]), whole = craftPlaybackPlan(crossing);
  const at = (measure: number) => measurePlan(whole, crossing, measure).attacks.map(({ start, duration }) => [toNumber(start) * 4, toNumber(duration) * 4]);
  assert.deepEqual(at(0), [[0, 2], [2, 2]]);
  assert.deepEqual(at(1), [[0, 2], [2, 2]]);
});

test('every generated puzzle can be performed, and pays a bounded amount for it', () => {
  const next = (seed: number) => { let s = seed; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; };
  let performed = 0, built = 0;
  for (const preset of ['uno-1', 'uno-2', 'uno-3', 'uno-4', 'uno-5', 'uil-4'] as const) for (let seed = 1; seed <= 12; seed++) {
    const puzzle = generateCraftPuzzle(craftConfigForPreset(preset), next(seed * 7919)), { attacks } = deriveScore(puzzle.score);
    const beat = puzzle.meter === '6/8' ? 3 / 8 : 1 / 4;
    const sounds = attacks.map(({ start, duration }) => [toNumber(start) / beat, (toNumber(start) + toNumber(duration)) / beat] as const);
    const reading = play(puzzle, sounds.map(([at, until]) => [at, until - Math.min(0.1, (until - at) * 0.2)])), label = `${preset} ${seed}`;
    assert.ok(reading.whole && reading.notes.every(inTime), label);
    assert.equal(reading.wholeHeld, holdsToCheck(puzzle, 'all', 80) > 0, label);
    const most = performMaterials(facts(reading, true)), tapOnly = total(facts(play(puzzle, tap(sounds), { style: 'tap' })));
    assert.ok(tapOnly <= total(facts(reading)), label);
    assert.ok(most.structure <= attacks.length && most.detail <= 1 && most.connectors <= 1 && most.decor <= 2, label);
    // Building pays more than playing, so the workshop still runs on construction.
    assert.ok(total(facts(reading)) <= totalMaterialCount(puzzle.reward), `${label}: ${total(facts(reading))} of ${totalMaterialCount(puzzle.reward)}`);
    performed += total(facts(reading)); built += totalMaterialCount(puzzle.reward);
    // The answer as notation is exactly the puzzle.
    assert.ok(validatePuzzle(puzzle, targetWorkspace(puzzle), 'exact').ok, label);
  }
  assert.ok(performed / built < 0.55, `a performance pays about half of the building at most: ${performed / built}`);
});

test('a shared assessment gives Uno234 the same evaluation', () => {
  const capture = new Capture(performExercise(piece, 'all'), 80, true, undefined, undefined, 'hold');
  for (const [down, up] of hold()) { capture.input('down', 'keyboard', down * 0.75, 0); capture.input('up', 'keyboard', up * 0.75, 0); }
  const record = capture.advance(99)!;
  assert.deepEqual(evaluateAttempt(record, record.timingOffset, assessAttempt(record)), evaluateAttempt(record));
});

test('settings survive bad storage', () => {
  const store = globalThis as { localStorage?: unknown }, before = store.localStorage;
  const read = (value: string | null) => { Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => value }, configurable: true }); return loadPerformSettings(); };
  assert.deepEqual(read(null), { style: 'tap', metronome: true });
  assert.deepEqual(read('{"style":"hold","metronome":false}'), { style: 'hold', metronome: false });
  assert.deepEqual(read('{"style":"flute"}'), { style: 'tap', metronome: true });
  assert.deepEqual(read('{'), { style: 'tap', metronome: true });
  Object.defineProperty(globalThis, 'localStorage', { value: before, configurable: true });
});

test('one slip in a short puzzle costs one note, not the take', () => {
  // Uno234 needs four notes that agree on a tempo. With one of four this late, only the clicks can judge the rest.
  const late = tap().map(([down, up], i): Press => i === 2 ? [down + 0.42, up + 0.42] : [down, up]);
  const slipped = play(piece, late, { style: 'tap' });
  assert.ok(slipped.judged);
  assert.equal(slipped.unaligned, false);
  assert.deepEqual(slipped.notes.map(inTime), [true, true, false, true]);
  const words = { built: false, played: false, display: 'blueprint' as const, longNotes: 4, bpm: 80 };
  assert.equal(nextTry(slipped, { ...words, hidden: false }).text, 'Nearly! A note in measure 2 came late.');
  assert.doesNotMatch(nextTry(slipped, { ...words, hidden: true }).text, /measure|late/);
  const capture = new Capture(performExercise(piece, 'all'), 80, true, performTiming, undefined, 'tap');
  for (const [down, up] of late) { capture.input('down', 'keyboard', down * 0.75, 0); capture.input('up', 'keyboard', up * 0.75, 0); }
  const record = capture.advance(99)!, alone = assessAttempt(record);
  assert.equal(alone.basis, 'unavailable', 'Uno234 still leaves such a take unscored');
  assert.equal(fairAssessment(record, alone).basis, 'target');
  // Nothing on the clicks, as with a late headset or no pulse at all: still a timing question, not a list of mistakes.
  for (const shift of [[0.45, 0.45, 0.45, 0.45], [0.3, -0.25, 0.4, -0.3]]) {
    const off = play(piece, tap().map(([down, up], i): Press => [down + shift[i]!, up + shift[i]!]), { style: 'tap' });
    assert.ok(off.unaligned, String(shift));
    assert.deepEqual(facts(off), []);
  }
});

test('the beat does not bend toward one slip, and a steady player keeps their own tempo', () => {
  for (const slip of [0, 1, 2, 3]) for (const beats of [0.3, 0.36]) {
    const reading = play(piece, tap().map(([down, up], i): Press => i === slip ? [down + beats, up + beats] : [down, up]), { style: 'tap' });
    assert.deepEqual(reading.notes.map(inTime), [0, 1, 2, 3].map(i => i !== slip), `note ${slip} late by ${beats}`);
  }
  // A tenth slower than the clicks, but steady: Uno234 follows the player, and nothing is held against them.
  const slower = play(piece, tap().map(([down, up]): Press => [down * 1.1, up * 1.1]), { style: 'tap' });
  assert.ok(slower.whole);
  assert.equal(Math.round(slower.bpm!), 73);
});
