import test from 'node:test';
import assert from 'node:assert/strict';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { invitations, microphoneHears } from '../src/apps/tunotes/engine/invitation.ts';
import { describeRound, moreNotes, trickyRun } from '../src/apps/tunotes/engine/next-round.ts';
import { aboutNote, nextCheer, nextSentence, plain, praise, roundKind, roundSentence, RoundTally, slippedLine, wayWords } from '../src/apps/tunotes/engine/round-outro.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import type { NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { fingerprint, fitsStorage, presets, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { startingPreset } from '../src/apps/tunotes/domain/tug-range.ts';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import type { InputMode } from '../src/apps/tunotes/domain/input.ts';
import { emptySnapshot, parseBackup, serialize } from '../src/apps/tunotes/persistence/store.ts';

const preset = (id: string) => presets.find(p => p.id === id)!;
const labels = (p: Preset) => p.pool.map(pitchLabel);
const named = (text: string): NoteAnswer => ({ letter: text[0] as 'C', accidental: text[1] === '♭' ? -1 : text[1] === '♯' ? 1 : 0 });
/** Plays a round. `slips` says what was answered instead, in order, for each note. */
function play(p: Preset, count: number, slips: Record<string, NoteAnswer[]> = {}, continueAfter: 'instant' | 'correct' = 'instant') {
  let now = 0; const session = new Practice(p, false, () => now, Math.random, { continueAfter }), tally = new RoundTally();
  const left = structuredClone(slips);
  for (let i = 0; i < count; i++) {
    now += 1000;
    const wrong = left[pitchLabel(session.pitch)]?.shift();
    if (session.answer(session.token, wrong ?? { letter: session.pitch.letter, accidental: session.pitch.accidental })) tally.record(session.last!, 'names');
    now += 1000; session.advance(session.token);
  }
  return { session, tally };
}
function describe(p: Preset, count: number, slips = {}, { mode = 'names' as InputMode, instrument = 'piano', offset = 0, whole = undefined as Preset | undefined, mic = true } = {}) {
  const { session, tally } = play(p, count, slips);
  const steps = invitations({ preset: p, mode, piano: instrument === 'piano', microphone: mic ? offset : undefined });
  return describeRound({ session, whole, micHere: mic, steps, input: { mode, selectedInstrument: { value: instrument }, mic: { transpositionOffset: String(offset) } }, signature: true, points: '1', accuracy: '1%', treats: 0 }, tally);
}

test('the kind of round decides what is said and offered', () => {
  assert.deepEqual([[0, 0], [9, 9], [20, 18], [12, 11], [20, 15], [20, 10]].map(([n, right]) => roundKind(n!, right!)), ['none', 'quick', 'strong', 'steady', 'between', 'rough']);
  assert.equal(praise('strong', true), 'Every single one!');
  const trumpet = preset('trumpet-bb-starter'), way = { instrument: 'trumpet-bb', offset: 2 };
  const strong = describe(trumpet, 20, {}, way);
  assert.deepEqual([strong.notes.map(n => n.label), strong.ways.map(w => w.label)], [['8 notes', '11 notes', '15 notes'], ['Fingerings', 'My trumpet']]);
  const rough = describe(trumpet, 12, { E4: [named('F'), named('D')] }, way);
  assert.deepEqual([rough.kind, rough.notes.map(n => n.kind), rough.ways], ['between', ['tricky'], []]);
  for (const count of [0, 5]) { const round = describe(trumpet, count, {}, way); assert.deepEqual([round.notes, round.ways], [[], []]); }
});

test('fingerings come first, then the microphone, and piano keys last where they are not the instrument', () => {
  const ways = (id: string, options: object) => describe(preset(id), 20, {}, options).ways.map(w => w.label);
  assert.deepEqual(ways('violin-starter', { instrument: 'violin' }), ['Fingerings', 'My violin']);
  assert.deepEqual(ways('flute-starter', {}), ['My flute', 'Piano keys']);
  assert.deepEqual(ways('keyboards-starter', {}), ['Piano keys', 'My mallets']);
  assert.deepEqual(ways('trumpet-bb-starter', { instrument: 'trumpet-bb', offset: 2, mode: 'instrument' }), ['My trumpet']);
  assert.deepEqual(ways('trumpet-bb-starter', { instrument: 'trumpet-bb', offset: 2, mode: 'mic' }), [], 'nothing left to offer');
});

test('a bass hears why its low strings have no microphone offer', () => {
  const bass = (id: string, options = {}) => describe(preset(id), 20, {}, { instrument: 'double-bass', offset: 12, ...options });
  for (const id of ['double-bass-starter-e', 'double-bass-starter-a']) {
    assert.equal(microphoneHears(preset(id), 12), false);
    assert.match(bass(id).micNote!, /this low.*double bass/); assert.ok(!bass(id).ways.some(w => w.kind === 'instrument'));
  }
  assert.equal(bass('double-bass-starter').micNote, undefined, 'the D string is heard');
  assert.equal(bass('double-bass-starter-e', { mic: false }).micNote, undefined, 'a page without a microphone never offers one');
});

test('sentences claim only what the answers show', () => {
  const tpt = preset('trumpet-bb-starter'), way = wayWords('names', { piano: false });
  const say = (attempts: number, correct: number, retries = false) => plain(roundSentence({ attempts, correct, pool: 5, preset: tpt, way, retries }));
  assert.equal(say(24, 22), 'You named 22 of 24 notes in C major.');
  assert.equal(say(24, 22, true), 'You named 22 notes in C major in 24 tries.');
  assert.equal(say(24, 24), 'You named all 24 notes in C major.');
  assert.equal(say(0, 0), 'No notes yet. These 5 are waiting.');
  const e4 = tpt.pool.find(p => pitchLabel(p) === 'E4')!;
  const { tally } = play(tpt, 30, { E4: [named('F'), named('F')] });
  assert.match(plain(aboutNote(e4, tally)), /^E4 slipped 2 of \d times\. Both times, you said F\.$/);
  assert.equal(plain(slippedLine(tpt.pool, tally)), 'E4 slipped away twice. Tap it to see why.');
  const hand = new RoundTally();
  hand.record({ pitch: e4, answer: { kind: 'fingering', code: '1' }, correct: false, responseMs: 1, activity: 'practice', preset: tpt.id }, 'instrument');
  assert.doesNotMatch(plain(aboutNote(e4, hand)), /you said/i, 'a fingering does not name a note');
});

test('per-note counts stay complete past the hundred answers a round keeps', () => {
  const { session, tally } = play(preset('trumpet-bb-starter'), 160, { E4: Array.from({ length: 12 }, () => named('F')) });
  assert.equal(session.observations.length, 100);
  assert.equal(tally.missed(session.preset.pool[2]!), 12);
  assert.equal([...tally.notes.values()].reduce((sum, note) => sum + note.asked, 0), 160);
});

test('every next set is an ordinary range that keeps the practiced notes', () => {
  for (const p of [startingPreset('vocal-soprano'), ...presets]) for (const next of moreNotes(p)) {
    assert.equal(next.collection, undefined); assert.ok(fitsStorage(next)); captureRange(next, false, false);
    assert.ok(labels(p).every(label => labels(next).includes(label)), `${p.id} to ${next.name}`);
  }
});

test('a short run works for every note of every built-in range, without a note collection', () => {
  for (const p of [startingPreset('vocal-soprano'), ...presets]) if (p.pool.length > 3) for (const pitch of p.pool) {
    const run = trickyRun(p, p.pool, { missed: (q: object) => q === pitch ? 1 : 0 } as unknown as RoundTally)!;
    assert.ok(run, `${p.id} ${pitchLabel(pitch)}`);
    assert.ok(run.pool.length >= 3 && run.pool.length <= 5 && labels(run).includes(pitchLabel(pitch)));
    assert.equal(run.collection, undefined); captureRange(run, false, false);
  }
});

test('a short run keeps its results with the range it came from, and is never a preset', () => {
  const { session, tally } = play(preset('trumpet-bb-one-octave'), 20, { E4: [named('F'), named('F'), named('F')] });
  const run = trickyRun(session.preset, session.preset.pool, tally)!;
  assert.equal(run.id, 'trumpet-bb-one-octave'); assert.match(run.name, /^Tricky notes: /);
  assert.notEqual(fingerprint(run), fingerprint(session.preset), 'five easy notes never raise the best of the whole range');
  // The saved format accepts such a result with no preset for the run.
  const data = emptySnapshot();
  data.profiles.push({ id: 'p', name: 'P', defaultPresetId: session.preset.id, contexts: [], results: [{ version: 1, context: fingerprint(run), attempts: 20, correct: 20, first20: 20, interrupted: false, at: 1, activeMs: 1, preview: { shown: false, skipped: false, completed: false } }] });
  assert.equal(parseBackup(serialize(data)).profiles[0]!.results.length, 1);
  assert.deepEqual(data.customPresets, []);
  // After a strong short run, the first offer is the student's whole set.
  const after = describe(run, 20, {}, { instrument: 'trumpet-bb', offset: 2, whole: session.preset });
  assert.deepEqual([after.notes[0]!.kind, after.notes[0]!.label, after.notes[0]!.preset], ['home', 'All 8 notes', session.preset]);
});

test('the next sentence and its cheer follow the choice', () => {
  const round = describe(preset('trumpet-bb-starter'), 20, {}, { instrument: 'trumpet-bb', offset: 2 }), [notes, , big] = round.notes, [way, mic] = round.ways;
  const say = (pick: object) => [plain(nextSentence(pick, 5, round.way)), nextCheer(pick, round)];
  assert.deepEqual(say({}), ['Next, I’ll name the same 5 notes.', 'Or pull the rope to try something new.']);
  assert.deepEqual(say({ notes }), ['Next, I’ll name 8 notes.', 'You’re ready for three new notes.']);
  assert.deepEqual(say({ notes: big })[1], 'A big stretch. Take your time.');
  assert.deepEqual(say({ way }), ['Next, I’ll play the same 5 notes with fingerings.', 'You know the names. Now try the fingerings.']);
  assert.deepEqual(say({ way: mic }), ['Next, I’ll play the same 5 notes on my trumpet.', 'You know these. Let’s hear them!']);
  assert.deepEqual(say({ notes, way }), ['Next, I’ll play 8 notes with fingerings.', 'New notes and a new skill. Go for it!']);
});
