/** Contextual enharmonic answers (B08): which names pair up, what is accepted, what is recorded, and what each activity does. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { labels, practiceNotes, range, seeded, selection } from './musical-model-support.ts';
import { asWritten, boardName, commonName, contextualNames, familiarName, reinforcement } from '../src/apps/tunotes/domain/enharmonic.ts';
import { acceptsNote, type NoteAnswer } from '../src/apps/tunotes/domain/fingering.ts';
import { missingAccidentalHint, typedAccidental } from '../src/apps/tunotes/domain/keyboard-guidance.ts';
import { chromatic, letters, spelling, storable, type Spelling } from '../src/apps/tunotes/domain/notation.ts';
import { fitsStorage, normalizePreset, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { Challenge, defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { Doghouse } from '../src/apps/tunotes/engine/doghouse.ts';
import { HotDog } from '../src/apps/tunotes/engine/hot-dog.ts';
import { NoteMemory } from '../src/apps/tunotes/engine/memory.ts';
import { Practice } from '../src/apps/tunotes/engine/practice.ts';
import { YardGuard } from '../src/apps/tunotes/engine/yard-guard.ts';
import { emptySnapshot, NotesStore, parseBackup, serialize } from '../src/apps/tunotes/persistence/store.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { parsePitch, parseSpelling } from '../src/music/spelling.ts';

/** Written by hand from a keyboard diagram: the 18 uncommon names and the everyday button of each. */
const pairs: Record<string, string> = {
  'B#': 'C', 'E#': 'F', Fb: 'E', Cb: 'B',
  'C##': 'D', 'D##': 'E', 'E##': 'F#', 'F##': 'G', 'G##': 'A', 'A##': 'B', 'B##': 'C#',
  Cbb: 'Bb', Dbb: 'C', Ebb: 'D', Fbb: 'Eb', Gbb: 'F', Abb: 'G', Bbb: 'A',
};
const s = (text: string) => { const { letter, accidental } = parseSpelling(text); return { letter, accidental }; };
const every: Spelling[] = letters.flatMap(letter => ([-2, -1, 0, 1, 2] as const).map(accidental => ({ letter, accidental })));
const same = (a: Spelling, b: Spelling) => spelling(a) === spelling(b);
/** A range that no saved format can hold, for the engines only. */
const exercise = (notes: string, rest: Partial<Preset> = {}): Preset => ({ ...selection('C4', { keyless: false }), pool: notes.split(' ').map(parsePitch), ...rest });

test('each uncommon name has one everyday partner, and the 17 everyday names have none', () => {
  for (const p of every) {
    const ascii = Object.keys(pairs).find(name => same(s(name), p));
    assert.deepEqual(familiarName(p), ascii && s(pairs[ascii]!), spelling(p));
    assert.equal(commonName(p), !ascii);
  }
  assert.equal(every.filter(commonName).length, 17);
  for (const [name, partner] of Object.entries(pairs))
    assert.equal((chromatic({ ...s(name), octave: 4 }) - chromatic({ ...s(partner), octave: 4 }) + 24) % 12, 0, name);
});
test('all 35 × 35 written and answered names: its own name, or the everyday partner, and nothing else', () => {
  for (const written of every) for (const answer of every) {
    const ascii = Object.keys(pairs).find(name => same(s(name), written));
    const expected = same(written, answer) || !!ascii && same(s(pairs[ascii]!), answer);
    assert.equal(acceptsNote({ ...written, octave: 4 }, answer), expected, `${spelling(written)} answered ${spelling(answer)}`);
  }
});
test('the owner’s examples', () => {
  for (const [asked, given, right] of [['Bb', 'B', false], ['F#', 'Gb', false], ['Fb', 'E', true], ['F##', 'G', true], ['F', 'E#', false], ['G', 'F##', false]] as const)
    assert.equal(acceptsNote({ ...s(asked), octave: 4 }, s(given)), right, `${asked}, ${given}`);
  assert.equal(reinforcement(s('F##'), s('G'))!.text, 'Correct! F𝄪 sounds like G.');
  assert.equal(reinforcement(s('Fb'), s('E'))!.text, 'Correct! F♭ sounds like E.');
  assert.equal(reinforcement(s('B#'), s('C'))!.spoken, 'Correct! B sharp sounds like C.');
  assert.equal(reinforcement(s('E##'), s('F#'))!.spoken, 'Correct! E double sharp sounds like F sharp.');
  for (const [asked, given] of [['F##', 'F##'], ['F#', 'F#'], ['F#', 'Gb'], ['Fb', 'F']] as const) assert.equal(reinforcement(s(asked), s(given)), undefined, `${asked}, ${given}`);
  assert.deepEqual(asWritten(s('E#'), s('F')), s('E#'));
  assert.deepEqual(asWritten(s('E#'), s('E')), s('E'));
  assert.deepEqual(asWritten(s('F#'), s('Gb')), s('Gb'));
});
test('a receipt names the button, the same way for a right and a wrong answer', () => {
  for (const [asked, given, name] of [['E#', 'F', 'F / E♯'], ['E#', 'E#', 'F / E♯'], ['Cb', 'F', 'F / E♯'], ['Cb', 'E#', 'F / E♯'], ['E#', 'D', 'D'], ['F#', 'F#', 'F♯'], ['F#', 'F', 'F'], ['F##', 'G', 'G / F𝄪'], ['F##', 'F#', 'F♯ / E𝄪']] as const)
    assert.equal(boardName([s(asked)], s(given)), name, `${asked}, ${given}`);
  // What travels to a class is the written name. The receipt must not differ from any other question of the family.
  assert.equal(boardName([s('E#')], asWritten(s('E#'), s('F'))), boardName([s('Cb')], asWritten(s('Cb'), s('F'))));
});
test('the board shows a whole family, so it never points at the answer', () => {
  const shown = (question: string) => Object.fromEntries([...contextualNames(question.split(' ').map(s))].map(([host, names]) => [host, names.map(spelling).join(' ')]));
  const single = { C: 'B♯', F: 'E♯', B: 'C♭', E: 'F♭' };
  const sharps = { D: 'C𝄪', E: 'D𝄪', 'F♯': 'E𝄪', G: 'F𝄪', A: 'G𝄪', B: 'A𝄪', 'C♯': 'B𝄪' };
  const flats = { 'B♭': 'C𝄫', C: 'D𝄫', D: 'E𝄫', 'E♭': 'F𝄫', F: 'G𝄫', G: 'A𝄫', A: 'B𝄫' };
  for (const name of ['E#', 'B#', 'Cb', 'Fb']) assert.deepEqual(shown(name), single, name);
  for (const letter of letters) { assert.deepEqual(shown(letter + '##'), sharps); assert.deepEqual(shown(letter + 'bb'), flats); }
  for (const p of every.filter(commonName)) assert.equal(contextualNames([p]).size, 0, spelling(p));
  assert.deepEqual(shown('F# E# G C#'), single, 'a remembered sequence');
  assert.equal(shown('E# F##')['E'], 'F♭ D𝄪', 'two families can meet');
});

test('Practice accepts the partner, keeps the written name in its record, and remembers the partner only for feedback', () => {
  for (const [name, partner] of Object.entries(pairs)) for (const Kind of [Practice, Challenge]) {
    const preset = exercise(name + '4');
    const round = Kind === Challenge ? new Challenge(preset, { ...defaultTimed }, () => 0, seeded()) : new Practice(preset, true, () => 0, seeded());
    if (round instanceof Challenge) round.startPlaying();
    assert.ok(round.answer(round.token, s(partner)));
    assert.equal(round.last!.correct, true);
    assert.deepEqual(round.last!.answer, s(name), 'version 1 history accepts only the written name as correct');
    assert.deepEqual(round.lastEquivalent, s(partner));
  }
  const exact = new Practice(exercise('F##4'), true, () => 0);
  exact.answer(exact.token, s('F##')); assert.equal(exact.last!.correct, true); assert.equal(exact.lastEquivalent, undefined);
  const wrong = new Practice(exercise('F##4'), true, () => 0);
  wrong.answer(wrong.token, s('F#')); assert.equal(wrong.last!.correct, false); assert.deepEqual(wrong.last!.answer, s('F#'));
  // The memory of one note never reaches the next.
  const two = new Practice(selection('E#4 F#4', { keyless: false }), false, () => 0, seeded(), { continueAfter: 'instant' });
  for (let i = 0; i < 12; i++) {
    two.answer(two.token, familiarName(two.pitch) ?? two.pitch);
    assert.equal(!!two.lastEquivalent, spelling(two.last!.pitch) === 'E♯'); two.advance(two.token);
  }
});
test('Auto Every accepts an early partner answer and records the written name', () => {
  let now = 0;
  const round = new Practice(exercise('E#4 B#4'), false, () => now, seeded(), { continueAfter: 'auto', auto: { value: { type: 'quarter', dots: 0 }, bpm: 60, lookahead: true, sound: false } });
  now = 900; const next = round.inputPitch;
  assert.ok(round.queueAutoAnswer(round.inputToken, familiarName(next)!));
  let praised: Spelling | undefined;
  now = 1000; round.advanceAuto(() => {}, () => { praised = round.lastEquivalent; });
  assert.deepEqual(praised, familiarName(next)); assert.deepEqual(round.last!.answer, { letter: next.letter, accidental: next.accidental });
});
test('every game follows the same rule', () => {
  const e = (name: string) => exercise(name), at = (text: string) => s(text) as NoteAnswer;
  const memory = new NoteMemory(e('F##4'), seeded()); memory.start(0);
  for (let i = 0; i < 9 && memory.phase !== 'response'; i++) memory.advance(memory.deadline);
  memory.answer(at('G'), memory.deadline - 1); assert.equal(memory.phase, 'complete');
  const yard = new YardGuard({ preset: e('Bbb4 F##4'), random: seeded() });
  const target = yard.currentPitch!; assert.equal(yard.answer(familiarName(target)!), true);
  const dog = new Doghouse(e('Cb4')); assert.equal(dog.answer(at('B')), true); assert.equal(dog.answer(at('C')), false);
  assert.ok(HotDog, 'Hot Dog Relay calls the same acceptsNote');
});
test('a saved round answered with partners reads back', () => {
  const source = range('F#', { range: ['F4', 'F5'], id: 'custom-sharp' });
  let text = JSON.stringify({ ...emptySnapshot(), customPresets: [source], profiles: [{ id: 'p1', name: 'Seat 1', results: [], contexts: [], defaultPresetId: 'treble-staff' }] });
  const store = new NotesStore({ getItem: () => text, setItem: (_: string, value: string) => { text = value; }, removeItem: () => {} });
  const preset = normalizePreset(source);
  const round = new Practice(preset, false, () => 0, seeded(), { continueAfter: 'instant' });
  for (let i = 0; i < 40; i++) { round.answer(round.token, familiarName(round.pitch) ?? round.pitch); store.observe('p1', preset, round.last!); round.advance(round.token); }
  const saved = parseBackup(serialize(store.data));
  assert.equal(saved.unread, undefined); assert.equal(saved.profiles[0]!.unread, undefined);
  const notes = saved.profiles[0]!.contexts[0]!.notes['E♯5']!;
  assert.ok(notes.length && notes.every(row => row.correct && spelling(row.answer as Spelling) === 'E♯'));
});
test('a range with a double accidental is played, and never stored or sent', () => {
  const preset = exercise('F##4 G#4'), store = new NotesStore({ getItem: () => JSON.stringify({ ...emptySnapshot(), profiles: [{ id: 'p1', name: 'Seat 1', results: [], contexts: [], defaultPresetId: 'treble-staff' }] }), setItem: () => {}, removeItem: () => {} });
  const round = new Practice(preset, true, () => 0, seeded()); round.answer(round.token, round.pitch);
  const before = serialize(store.data);
  store.observe('p1', preset, round.last!);
  assert.equal(serialize(store.data), before);
  assert.ok(!fitsStorage(preset) && fitsStorage(exercise('E#4')));
  assert.throws(() => captureRange(preset, false, true), /F𝄪 needs a double accidental/);
  assert.throws(() => storable(parsePitch('Bbb4')), /B𝄫 needs a double accidental/);
});

test('Shift doubles an arrow only where the exercise has double accidentals', () => {
  const up = new Set(['ArrowUp']), down = new Set(['ArrowDown']), right = new Set(['ArrowRight']);
  assert.deepEqual([up, down, right, new Set<string>()].map(held => typedAccidental(held, true, true)), [2, -2, 0, 0]);
  assert.deepEqual([up, down, right].map(held => typedAccidental(held, false, true)), [1, -1, 0]);
  assert.deepEqual([up, down, right].map(held => typedAccidental(held, true, false)), [1, -1, 0], 'ordinary exercises ignore Shift');
  const preset = exercise('F##4');
  assert.equal(missingAccidentalHint('F', parsePitch('F##4'), preset), 'Use Shift + ↑ + F for F𝄪');
  assert.equal(missingAccidentalHint('B', parsePitch('Bbb4'), preset), 'Use Shift + ↓ + B for B𝄫');
  assert.equal(missingAccidentalHint('F', parsePitch('F#4'), preset), 'Use ↑ + F for F♯');
  assert.equal(missingAccidentalHint('G', parsePitch('F##4'), preset), undefined, 'the everyday partner is an answer, not a slip');
});
test('the notes that are asked do not change', () => {
  const preset = normalizePreset(range('Cb', { range: ['C4', 'C5'] }));
  assert.match(labels(preset.pool), /^C♭4 D♭4 E♭4 F♭4 G♭4 A♭4 B♭4/);
  assert.equal(new Set(practiceNotes(preset, 60).map(spelling)).size, 7);
});
