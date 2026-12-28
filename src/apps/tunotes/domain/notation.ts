import { noteName } from '../../../music/pitch.ts';
import { chromatic, code, conventionalTonic, diatonic, fifths, label, letters, parsePitch as parseSpelledPitch, sameSpelling, signatureAccidental, spellSound, spoken, UnsupportedSpelling } from '../../../music/spelling.ts';
import type { Alteration, Letter, SpelledPitch, Spelling } from '../../../music/spelling.ts';
/** `parseSpelledPitch` also reads doubles. Stored ranges keep `parsePitch`. */
export { chromatic, diatonic, letters, parsePitch as parseSpelledPitch, parseSpelling, pitchCode } from '../../../music/spelling.ts';
/** `Spelling` and `SpelledPitch` allow a double sharp or flat. A running exercise uses them. So does a version 2 range. Every other stored or sent format keeps `AnswerSpelling` and `WrittenPitch`. */
export type { Alteration, Letter, SpelledPitch, Spelling } from '../../../music/spelling.ts';

// This file adapts the spelling module to today's screens and data formats, which hold one sharp or flat.
/** Do not widen. Saved ranges, history, links and class messages depend on this limit: docs/architecture/musical-model.md. */
export type Accidental = -1 | 0 | 1;
/** A double accidental that reaches an existing format is refused. It must never become another note. */
function single(value: Alteration, letter: Letter): Accidental {
  if (value === -2 || value === 2) throw new UnsupportedSpelling(`${label({ letter, accidental: value })} needs a double accidental`);
  return value;
}
/** For a format that holds one sharp or flat: saved ranges, history, links and class messages. Refuses a double. */
export function storable(pitch: SpelledPitch): WrittenPitch { return { ...pitch, accidental: single(pitch.accidental, pitch.letter) }; }
export interface AnswerSpelling { readonly letter: Letter; readonly accidental: Accidental }
export interface WrittenPitch extends AnswerSpelling { readonly octave: number }
export type Clef = 'treble' | 'bass' | 'alto' | 'tenor' | 'treble-8';
export interface KeySignature { readonly tonic: AnswerSpelling; readonly fifths: number; readonly mode: 'major' }
export const C_MAJOR: KeySignature = Object.freeze({ tonic: Object.freeze({ letter: 'C', accidental: 0 }), fifths: 0, mode: 'major' });
export const anchors: Readonly<Record<Clef, WrittenPitch>> = {
  'treble-8': { letter: 'E', accidental: 0, octave: 3 },
  treble: { letter: 'E', accidental: 0, octave: 4 }, bass: { letter: 'G', accidental: 0, octave: 2 },
  alto: { letter: 'F', accidental: 0, octave: 3 }, tenor: { letter: 'D', accidental: 0, octave: 3 },
};
export function parsePitch(source: string): WrittenPitch {
  if (!/^[A-G][b#]?[0-8]$/.test(source)) throw new Error(`Invalid written pitch: ${source}; use C4, Bb3 or F#4 (octaves 0–8).`);
  const { letter, accidental, octave } = parseSpelledPitch(source);
  return Object.freeze({ letter, accidental: single(accidental, letter), octave });
}
export function staffPosition(pitch: SpelledPitch, clef: Clef) { return diatonic(pitch) - diatonic(anchors[clef]); }
export function pitchAt(position: number, clef: Clef): WrittenPitch {
  const value = diatonic(anchors[clef]) + position;
  if (!Number.isInteger(position) || value < 0 || value > 62) throw new Error('Staff position must resolve to octave 0–8.');
  return Object.freeze({ letter: letters[value % 7]!, accidental: 0, octave: Math.floor(value / 7) });
}
export function spelling(pitch: Spelling) { return label(pitch); }
export function pitchLabel(pitch: SpelledPitch) { return spelling(pitch) + pitch.octave; }
/** `F sharp`, for descriptions that no one sees. Speech software does not read ♯ and ♭ reliably. */
export function spokenSpelling(pitch: Spelling) { return spoken(pitch); }
export function spokenPitch(pitch: SpelledPitch) { return `${spokenSpelling(pitch)} ${pitch.octave}`; }
/** What a sound is called in this exercise: D♭4 in D♭ major, C♯4 in A major. Undefined when the exercise does not say. */
export function nameSound(sound: number, exercise?: { readonly pool: readonly SpelledPitch[]; readonly key: KeySignature; readonly keyless?: boolean }): SpelledPitch | undefined {
  if (!exercise) return;
  return spellSound(sound, { written: exercise.pool, ...(exercise.keyless ? {} : { tonic: exercise.key.tonic }) });
}
/** The exercise's name for a sound, or the tuner's usual name when the exercise has none. */
export function soundLabel(sound: number, exercise?: Parameters<typeof nameSound>[1]) {
  const named = nameSound(sound, exercise);
  return named ? pitchLabel(named) : noteName(sound);
}
export function sameAnswer(a: Spelling, b: Spelling) { return sameSpelling(a, b); }
/** F♯ and G♭, or B♯ and C: different names for one sound, in any octave. */
export function sameSound(a: Spelling, b: Spelling) { return (chromatic({ ...a, octave: 4 }) - chromatic({ ...b, octave: 4 })) % 12 === 0; }
export function ledgerPositions(position: number) {
  const result: number[] = [];
  for (let p = -2; p >= position; p -= 2) result.push(p);
  for (let p = 10; p <= position; p += 2) result.push(p);
  return result;
}
export function positionDescription(position: number) {
  if (position >= 0 && position <= 8) return `${['first', 'second', 'third', 'fourth', 'fifth'][Math.floor(position / 2)]} ${position % 2 ? 'space' : 'line'} from bottom`;
  return `${Math.abs(position < 0 ? position : position - 8)} half-space steps ${position < 0 ? 'below' : 'above'} staff`;
}

export const keyNames = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'] as const;
export function keySignature(name: string): KeySignature {
  if (!(keyNames as readonly string[]).includes(name)) throw new Error('Choose a supported major key.');
  const tonic = parsePitch(`${name}4`);
  return Object.freeze({ tonic, fifths: fifths(tonic), mode: 'major' });
}
/** Major keys past seven signs, such as G♯. A running exercise can use one. Only a version 2 range holds one. */
export function theoretical(key: KeySignature) { return Math.abs(key.fifths) > 7; }
/** The major key on any note with at most one sharp or flat, with that spelling. G♯ stays G♯. */
export function majorKey({ letter, accidental }: AnswerSpelling): KeySignature {
  const name = code({ letter, accidental });
  if ((keyNames as readonly string[]).includes(name)) return keySignature(name);
  return Object.freeze({ tonic: Object.freeze({ letter, accidental }), fifths: fifths({ letter, accidental }), mode: 'major' });
}
/** The key signature of the same sounds with at most seven signs. Say so on screen when using it. */
export function conventionalKey(key: KeySignature): KeySignature { return theoretical(key) ? keySignature(code(conventionalTonic(key.tonic))) : key; }
/** By signature, so that a stored tonic can be checked against it. */
export function keyName(key: KeySignature): string { return keyNames[key.fifths + 7] ?? code(key.tonic); }
/** What the signature gives a letter. G♯ major gives F𝄪. */
export function keyAccidental(letter: Letter, key: Pick<KeySignature,'fifths'>): Alteration { return signatureAccidental(letter, key.fifths); }
// Standard engraving placements, in half-spaces from each clef's bottom line.
export const keyPositions: Record<Clef, { sharp: readonly number[]; flat: readonly number[] }> = {
  'treble-8': { sharp: [8,5,9,6,3,7,4], flat: [4,7,3,6,2,5,1] },
  treble: { sharp: [8,5,9,6,3,7,4], flat: [4,7,3,6,2,5,1] },
  bass: { sharp: [6,3,7,4,1,5,2], flat: [2,5,1,4,0,3,-1] },
  alto: { sharp: [7,4,8,5,2,6,3], flat: [3,6,2,5,1,4,0] },
  tenor: { sharp: [2,6,3,7,4,8,5], flat: [5,8,4,7,3,6,2] },
};
