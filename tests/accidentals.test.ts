/** Which signs are printed. Expected signs are entered by hand from ordinary notation rules. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { printedAccidentals, spokenSign, type AccidentalScope } from '../src/music/accidentals.ts';
import { diatonic, letters, parsePitch, pitchCode, signatureAccidental, UnsupportedSpelling, type Alteration, type SpelledPitch } from '../src/music/spelling.ts';

const signs: Record<string, Alteration | undefined> = { '-': undefined, bb: -2, b: -1, n: 0, '#': 1, x: 2 };
const check = (scope: AccidentalScope, rows: [signature: number, notes: string, expected: string, why?: string][]) => {
  for (const [signature, notes, expected, why] of rows)
    assert.deepEqual(printedAccidentals(notes.split(' ').map(parsePitch), signature, scope), expected.split(' ').map(sign => signs[sign]), `${notes} with ${signature}: ${why ?? ''}`);
};
test('in a measure a sign holds for its own place until another sign replaces it', () => check('measure', [
  [0, 'F#4 F#4 F4 F4 F#4', '# - n - #'],
  [0, 'F#4 F5 F4', '# - n', 'another octave is another place'],
  [1, 'F#4 F4 F#4', '- n #', 'back to the key after a natural'],
  [-1, 'Bb4 B4 B4 Bb4', '- n - b'],
  [0, 'F#4 Gb4 G4', '# b n', 'F♯ and G♭ share a sound and not a place'],
  [0, 'B#3 C4 Cb4 B3', '# - b n', 'octave boundary'],
  [6, 'E#4 F#4 E4 E#4', '- - n #', 'F♯ major'],
  [7, 'B#3 E#4 B3 B#3', '- - n #', 'C♯ major'],
  [-6, 'Cb5 C5 Cb5', '- n b', 'G♭ major'],
  [-7, 'Fb4 Cb5 F4 Fb4', '- - n b', 'C♭ major'],
  [0, 'E#4 B#4 Cb5 Fb4 E4', '# # b b n'],
  [0, 'F#4 F##4 F#4 F4', '# x # n', 'one plain sharp returns from a double'],
  [8, 'F##4 F#4 F##4', '- # x', 'G♯ major'],
  [0, 'Bb4 Bbb4 Bb4', 'b bb b'],
]));
test('separate prompts repeat their own sign and add a reminder after a change', () => check('prompts', [
  [0, 'F#4 F#4', '# #'],
  [0, 'F#4 F4 F4', '# n -', 'one reminder is enough'],
  [0, 'F#4 G4 F4', '# - n', 'still on the staff'],
  [0, 'F#4 F5', '# -'],
  [1, 'F4 F4 F#4 F#4', 'n n # -'],
  [6, 'E#4 E4 E#4', '- n #'],
  [-7, 'Fb4 F4 Fb4', '- n b'],
  [0, 'F4', '-'],
]));

/** What a musician plays. `carry` keeps a sign for later notes in the same place. */
function read(notes: readonly SpelledPitch[], printed: readonly (Alteration | undefined)[], signature: number, carry: boolean) {
  const held = new Map<number, Alteration>();
  return notes.map((note, i) => {
    const place = diatonic(note), accidental = printed[i] ?? held.get(place) ?? signatureAccidental(note.letter, signature);
    if (carry) held.set(place, accidental);
    return pitchCode({ ...note, accidental });
  });
}
test('every printed line reads back as the same notes, and prompts read the same alone or carried', () => {
  let state = 7;
  const draw = (count: number) => (state = state * 16807 % 2147483647) % count;
  for (let signature = -7; signature <= 7; signature++) for (let line = 0; line < 200; line++) {
    const notes = Array.from({ length: 12 }, (): SpelledPitch => ({ letter: letters[draw(line % 2 ? 7 : 2)]!, accidental: (draw(5) - 2) as Alteration, octave: 4 + draw(2) }));
    const expected = notes.map(pitchCode), measure = printedAccidentals(notes, signature, 'measure'), prompts = printedAccidentals(notes, signature, 'prompts');
    assert.deepEqual(read(notes, measure, signature, true), expected);
    assert.deepEqual(read(notes, prompts, signature, true), expected);
    assert.deepEqual(read(notes, prompts, signature, false), expected);
  }
});
test('signs have names, and anything past a double is refused', () => {
  assert.deepEqual(([-2, -1, 0, 1, 2] as const).map(spokenSign), ['double flat', 'flat', 'natural', 'sharp', 'double sharp']);
  assert.throws(() => spokenSign(3 as Alteration), UnsupportedSpelling);
  assert.throws(() => printedAccidentals([parsePitch('F4')], 0.5, 'measure'), UnsupportedSpelling);
  assert.deepEqual(printedAccidentals([], 0, 'prompts'), []);
});
