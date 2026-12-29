/** The spelling module, checked exhaustively and against notes entered by hand.
 * There are 35 spellings and nine octaves, so these tests cover every case instead of sampling.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fixture, reference } from './musical-model-support.ts';
import * as Spelling from '../src/music/spelling.ts';
import {
  alteration, atFifths, chromatic, code, conventionalTonic, diatonic, fifths, inverse, label, letters, majorRun, majorScale, parsePitch, parseSpelling,
  pitchCode, pitchLabel, sameSpelling, signatureAccidental, spellSound, spoken, spokenPitch, transpose, UnsupportedSpelling, type Alteration, type Interval, type SpelledPitch,
} from '../src/music/spelling.ts';
import * as Notation from '../src/apps/tunotes/domain/notation.ts';
import { acceptsNote, trumpetFingering } from '../src/apps/tunotes/domain/fingering.ts';
import { instruments } from '../src/apps/tunotes/domain/presets.ts';
import { microphoneTranspositions } from '../src/apps/tunotes/engine/microphone.ts';
import { noteFrequency, writtenToConcert } from '../src/music/pitch.ts';

const known = fixture<{
  theoreticalMajorScales: Record<string, string>; soundingNumbers: Record<string, number>; staffPlaces: [string, string, boolean][];
  runs: Record<string, string>; conventionalTonics: Record<string, string>; writtenIntervals: Record<string, Interval>;
  transpositions: [string, string, string, string][]; refusedTranspositions: [string, string][]; spoken: Record<string, string>;
  sounds: [number, string, string, string | null][];
}>('spelling.json');
const scales = { ...reference.conventionalMajorScales, ...known.theoreticalMajorScales };
const accidentals: readonly Alteration[] = [-2, -1, 0, 1, 2];
const spellings = letters.flatMap(letter => accidentals.map(accidental => ({ letter, accidental })));
const pitches: SpelledPitch[] = spellings.flatMap(value => Array.from({ length: 9 }, (_, octave) => ({ ...value, octave })));
const tonics = spellings.filter(value => Math.abs(value.accidental) < 2);
const list = (text: string) => text ? text.split(' ').map(parsePitch) : [];
const refused = (run: () => unknown) => { try { run(); return false; } catch (error) { assert.ok(error instanceof UnsupportedSpelling); return true; } };
const intervals = Object.entries(known.writtenIntervals).filter(([offset]) => offset !== 'about');

test('all 21 major scales with a single-accidental tonic match hand-entered notes', () => {
  assert.equal(Object.keys(scales).length, 21);
  for (const [name, notes] of Object.entries(scales)) assert.equal(majorScale(parseSpelling(name)).map(code).join(' '), notes, name);
  for (const name of ['G#', 'D#', 'A#']) assert.ok(majorScale(parseSpelling(name)).some(note => note.accidental === 2), `${name} needs a double sharp`);
});
test('every scale uses seven letters, agrees with its signature and has major steps from every degree and octave', () => {
  const major = [0, 2, 4, 5, 7, 9, 11];
  let runs = 0;
  for (const tonic of tonics) {
    const scale = majorScale(tonic);
    assert.equal(new Set(scale.map(note => note.letter)).size, 7);
    for (const note of scale) assert.equal(signatureAccidental(note.letter, fifths(tonic)), note.accidental);
    for (let octave = 0; octave < 7; octave++) for (let degree = 0; degree < 7; degree++) {
      const first = { ...scale[degree]!, octave: octave + Math.floor((letters.indexOf(tonic.letter) + degree) / 7) }, run = majorRun(first, tonic, 8);
      run.forEach((note, i) => {
        assert.equal(diatonic(note), diatonic(first) + i, 'one letter at a time');
        assert.equal(chromatic(note) - chromatic(first), major[(degree + i) % 7]! + 12 * Math.floor((degree + i) / 7) - major[degree]!);
      });
      runs++;
    }
  }
  assert.equal(runs, 21 * 49);
});
test('written runs cross the octave at C and may start on any degree', () => {
  for (const [request, notes] of Object.entries(known.runs)) {
    const [first, tonic] = request.split(' in ');
    assert.equal(majorRun(parsePitch(first!), parseSpelling(tonic!), 8).map(pitchCode).join(' '), notes, request);
  }
  // A note outside the key is refused. It is never renamed to fit.
  assert.throws(() => majorRun(parsePitch('F4'), parseSpelling('G'), 8), { name: 'RangeError', message: 'F is not in G major.' });
  assert.throws(() => majorRun(parsePitch('Ab4'), parseSpelling('G#'), 8), RangeError);
  assert.ok(refused(() => majorRun(parsePitch('G8'), parseSpelling('G'), 8)), 'the run leaves octave 8');
  assert.throws(() => majorRun(parsePitch('G4'), parseSpelling('G'), 1.5), RangeError);
});

test('sounding numbers and staff places keep B♯, C♭ and doubles in the octave of their letter', () => {
  for (const [name, sound] of Object.entries({ ...reference.soundingNumbers, ...known.soundingNumbers })) assert.equal(chromatic(parsePitch(name)), sound, name);
  for (const [a, b, same] of [...reference.staffPlaces, ...known.staffPlaces]) assert.equal(diatonic(parsePitch(a)) === diatonic(parsePitch(b)), same, `${a} ${b}`);
  for (const pitch of pitches) {
    assert.equal(diatonic(pitch), diatonic({ ...pitch, accidental: 0 }), 'an accidental never moves a note on the staff');
    assert.equal(chromatic(pitch), chromatic({ ...pitch, accidental: 0 }) + pitch.accidental);
  }
});
test('conventional equivalents keep the sound, have a printable signature and never change a normal key', () => {
  for (const [from, to] of Object.entries(known.conventionalTonics)) assert.equal(code(conventionalTonic(parseSpelling(from))), to, from);
  const sound = (note: Spelling.Spelling) => (chromatic({ ...note, octave: 4 }) % 12 + 12) % 12;
  for (const tonic of tonics) {
    const other = conventionalTonic(tonic);
    assert.ok(Math.abs(fifths(other)) <= 7);
    assert.deepEqual(majorScale(tonic).map(sound), majorScale(other).map(sound), code(tonic));
    if (Math.abs(fifths(tonic)) <= 7) assert.equal(other, tonic);
  }
});

test('labels are unique and round-trip in display and ASCII text', () => {
  assert.equal(pitches.length, 315);
  assert.equal(new Set(pitches.map(pitchLabel)).size, 315);
  assert.equal(new Set(spellings.map(spoken)).size, 35, 'every spelling sounds different when spoken');
  for (const pitch of pitches) for (const text of [pitchLabel(pitch), pitchCode(pitch)]) assert.deepEqual(parsePitch(text), pitch, text);
  for (const value of spellings) for (const text of [label(value), code(value)]) assert.ok(sameSpelling(parseSpelling(text), value), text);
  for (const [name, words] of Object.entries(known.spoken)) assert.equal(spokenPitch(parsePitch(name)), words);
  assert.equal(label(parseSpelling('F##')), 'F𝄪');
  assert.equal(label(parseSpelling('Bbb')), 'B𝄫');
});
test('the line of fifths round-trips for all 35 spellings and refuses the next step', () => {
  for (const value of spellings) assert.ok(sameSpelling(atFifths(fifths(value)), value), code(value));
  assert.deepEqual([fifths(parseSpelling('Fbb')), fifths(parseSpelling('B##'))], [-15, 19]);
  for (const position of [-16, 20, 0.5, NaN]) assert.ok(refused(() => atFifths(position)), String(position));
  for (const signature of [-22, 21, 0.5, NaN]) assert.ok(refused(() => signatureAccidental('F', signature)), String(signature));
});

test('transposition moves staff and sound exactly, returns home, and refuses instead of clamping', () => {
  let moved = 0, stopped = 0;
  for (const [offset, by] of intervals) for (const pitch of pitches) {
    let result: SpelledPitch;
    try { result = transpose(pitch, by); } catch (error) { assert.ok(error instanceof UnsupportedSpelling); stopped++; continue; }
    moved++;
    assert.equal(chromatic(result) - chromatic(pitch), by.semitones, offset);
    assert.equal(diatonic(result) - diatonic(pitch), by.steps, offset);
    assert.deepEqual(transpose(result, inverse(by)), pitch, `${pitchCode(pitch)} by ${offset}`);
  }
  assert.equal(moved + stopped, intervals.length * 315);
  assert.ok(moved > 1800 && stopped > 0);
});
test('hand-entered band transpositions use the correct letter', () => {
  for (const [concert, offset, written, why] of known.transpositions) {
    assert.equal(pitchCode(transpose(parsePitch(concert), known.writtenIntervals[offset]!)), written, why);
    assert.equal(pitchCode(transpose(parsePitch(written), inverse(known.writtenIntervals[offset]!))), concert, why);
  }
  for (const [pitch, offset] of known.refusedTranspositions) assert.ok(refused(() => transpose(parsePitch(pitch), known.writtenIntervals[offset]!)), pitch);
  assert.throws(() => transpose(parsePitch('C4'), { steps: 0.5, semitones: 1 }), RangeError);
});
test('the same number of semitones gives a different note for a different number of steps', () => {
  const from = parsePitch('F#4');
  for (const [steps, semitones, expected] of [[1, 2, 'G#4'], [2, 2, 'Ab4'], [0, 1, 'F##4'], [1, 1, 'G4'], [-1, -1, 'E#4'], [0, -1, 'F4'], [-1, -2, 'E4'], [4, 6, 'C5'], [3, 6, 'B#4'], [7, 12, 'F#5']] as const)
    assert.equal(pitchCode(transpose(from, { steps, semitones })), expected);
  assert.ok(refused(() => transpose(from, { steps: 0, semitones: 2 })));
});
test('a transposed scale is the scale of the transposed tonic in every conventional key', () => {
  for (const name of Object.keys(reference.conventionalMajorScales)) for (const [offset, by] of intervals) {
    const tonic = parseSpelling(name), target = transpose({ ...tonic, octave: 4 }, by);
    assert.deepEqual(majorScale(tonic).map(note => code(transpose({ ...note, octave: 4 }, by))), majorScale(target).map(code), `${name} by ${offset}`);
  }
});
test('spelled intervals keep every current instrument and microphone offset, sound and octave', () => {
  for (const offset of [...instruments.map(i => i.transpose), ...microphoneTranspositions.map(t => t.offset)]) {
    const by = known.writtenIntervals[offset]!;
    assert.equal(by.semitones, offset);
    const written = parsePitch('F#4'), concert = transpose(written, inverse(by));
    assert.equal(chromatic(concert), writtenToConcert(chromatic(written), offset));
    assert.equal(noteFrequency(chromatic(concert)), noteFrequency(writtenToConcert(66, offset)));
  }
});

test('a sound takes its name from the music in front of the student, or stays unnamed', () => {
  for (const [sound, written, tonic, expected] of known.sounds) {
    const result = spellSound(sound, { written: list(written), ...(tonic ? { tonic: parseSpelling(tonic) } : {}) });
    assert.equal(result && pitchCode(result), expected ?? undefined, `${sound} with ${written || 'no notes'} in ${tonic || 'no key'}`);
  }
  for (const tonic of tonics) for (let octave = 1; octave < 8; octave++) for (const note of majorScale(tonic)) {
    const pitch = { ...note, octave };
    for (const context of [{ written: [pitch] }, { tonic }, { written: [pitch], tonic }]) assert.equal(pitchCode(spellSound(chromatic(pitch), context)!), pitchCode(pitch));
  }
  assert.throws(() => spellSound(60.5, {}), RangeError);
});

test('unsupported alterations and text are refused', () => {
  for (const value of [-3, 3, 0.5, NaN, Infinity]) assert.ok(refused(() => alteration(value)), String(value));
  assert.ok(Object.is(alteration(-0), 0));
  for (const text of ['', 'F', 'F###4', 'Fbbb4', 'F#b4', 'F♯♯4', 'f4', 'H4', 'F9', 'F-1', 'F4 ', ' F4', 'F##', '𝄪4']) assert.ok(refused(() => parsePitch(text)), text);
  for (const text of ['', 'x', '4', 'F4', 'F###']) assert.ok(refused(() => parseSpelling(text)), text);
  for (const name of ['B##', 'G##', 'Fbb']) assert.ok(refused(() => majorScale(parseSpelling(name))), name);
  for (const run of [label, code, spoken]) assert.ok(refused(() => run({ letter: 'F', accidental: 3 as Alteration })));
  assert.ok(Object.isFrozen(parsePitch('F##4')) && Object.isFrozen(majorScale(parseSpelling('C'))) && Object.isFrozen(majorRun(parsePitch('C4'), parseSpelling('C'), 2)));
});

test('the app adapter agrees with the module for every note it accepts', () => {
  for (const pitch of pitches.filter(p => Math.abs(p.accidental) < 2)) {
    const adapted = Notation.parsePitch(pitchCode(pitch));
    assert.deepEqual(adapted, parsePitch(pitchCode(pitch)));
    assert.equal(Notation.pitchLabel(adapted), pitchLabel(pitch));
    assert.equal(Notation.chromatic(adapted), chromatic(pitch));
    assert.equal(Notation.diatonic(adapted), diatonic(pitch));
  }
  for (const [i, name] of Notation.keyNames.entries()) {
    const key = Notation.keySignature(name);
    assert.deepEqual(key, { tonic: parsePitch(`${name}4`), fifths: i - 7, mode: 'major' });
    assert.ok(Object.is(key.fifths, i - 7));
    for (const letter of letters) assert.equal(Notation.keyAccidental(letter, key), signatureAccidental(letter, i - 7));
  }
  const narrow: SpelledPitch = Notation.parsePitch('F#4');
  // @ts-expect-error A spelled pitch may hold a double accidental, so the app cannot take it without a check.
  const wide: Notation.WrittenPitch = narrow;
  assert.equal(wide, narrow);
});
test('sound-based answers accept F𝄪 as G when the note arrives', () => {
  const doubleSharp = parsePitch('F##4') as Notation.WrittenPitch, g = { kind: 'keyboard', note: 67 } as const;
  assert.ok(acceptsNote(doubleSharp, { ...g, matchOctave: true }));
  assert.ok(acceptsNote(doubleSharp, { kind: 'fingering', code: trumpetFingering.pitches[67]![0]! }, 'trumpet-bb'));
  assert.ok(acceptsNote(doubleSharp, { letter: 'G', accidental: 0 }), 'B08: the everyday partner'); assert.ok(!acceptsNote(doubleSharp, { letter: 'F', accidental: 1 }));
});

test('the module stays independent, and only the shared accidental rule, the notation adapter, staff drawings, worksheet transposition, Entry Ticket parts and the Watch staff reader use it', () => {
  const root = new URL('../src/', import.meta.url), source = readFileSync(new URL('music/spelling.ts', root), 'utf8');
  assert.doesNotMatch(source, /^\s*(import|export .* from)\b|\bimport\(|\b(document|window|localStorage)\b/m);
  const users = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(file => /\.[jt]s$/.test(file) && /music\/spelling|\.\/spelling\.ts/.test(readFileSync(new URL(file, root), 'utf8')));
  // A new user can bring double accidentals into a screen or a data format.
  // Add it here only with the slice that opens that boundary, after its reader and tests exist.
  assert.deepEqual(users.map(file => file.replaceAll('\\', '/')).sort(), ['apps/tunotes/domain/notation.ts', 'apps/tunotes/ui/staff.ts', 'apps/tunotes/ui/tug-score.ts', 'board/ticket-parts.ts', 'music/accidentals.ts', 'watch/journeys/staff.ts', 'worksheets/engraving.ts', 'worksheets/ensemble.ts']);
});
