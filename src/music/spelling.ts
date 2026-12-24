/** Written pitch spelling. Pure: no screens, storage, activities, instruments or answer controls.
 *
 * Two identities stay apart:
 * - written: letter + accidental + octave, what a musician reads
 * - sounding: a chromatic number, what an ear, key or valve produces
 * Sound is always derived from a written note. A written note is never guessed from sound without a context.
 *
 * Arithmetic that needs more than two sharps or flats throws. Nothing here clamps or drops an accidental.
 * See docs/architecture/musical-model.md.
 */
export const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export type Letter = typeof letters[number];
/** Wider than the app's `Accidental`, which still ends at one sharp or flat. */
export type Alteration = -2 | -1 | 0 | 1 | 2;
export interface Spelling { readonly letter: Letter; readonly accidental: Alteration }
export interface SpelledPitch extends Spelling { readonly octave: number }

export class UnsupportedSpelling extends Error {
  constructor(detail: string) { super(`Unsupported spelling: ${detail}.`); this.name = 'UnsupportedSpelling'; }
}
/** The only way for a calculated number to become an accidental. */
export function alteration(value: number, detail = 'accidental'): Alteration {
  if (!Number.isInteger(value) || Math.abs(value) > 2) throw new UnsupportedSpelling(`${detail} (${value})`);
  return (value + 0) as Alteration; // + 0 turns -0 into 0.
}
function pitch(letter: Letter, accidental: Alteration, octave: number): SpelledPitch {
  if (!Number.isInteger(octave) || octave < 0 || octave > 8) throw new UnsupportedSpelling(`${letter}${octave} is outside octaves 0–8`);
  return Object.freeze({ letter, accidental, octave });
}

// ── Position and sound ──
const naturals = [0, 2, 4, 5, 7, 9, 11] as const;
/** Staff order. An accidental never changes it. */
export function diatonic(pitch: SpelledPitch) { return pitch.octave * 7 + letters.indexOf(pitch.letter); }
/** MIDI numbering, C4 = 60. The octave belongs to the letter: B♯3 = 60 and C♭4 = 59. */
export function chromatic(pitch: SpelledPitch) {
  return (pitch.octave + 1) * 12 + naturals[letters.indexOf(pitch.letter)]! + pitch.accidental;
}
export function sameSpelling(a: Spelling, b: Spelling) { return a.letter === b.letter && a.accidental === b.accidental; }
const atDiatonic = (position: number) => ({ letter: letters[(position % 7 + 7) % 7]!, octave: Math.floor(position / 7) });

// ── Text. Every reader and writer shares these rows. ──
const rows: Readonly<Record<Alteration, readonly [symbol: string, ascii: string, words: string]>> = {
  [-2]: ['𝄫', 'bb', ' double flat'], [-1]: ['♭', 'b', ' flat'], 0: ['', '', ''], 1: ['♯', '#', ' sharp'], 2: ['𝄪', '##', ' double sharp'],
};
const row = (value: Spelling) => rows[alteration(value.accidental, `${value.letter} accidental`)];
/** `F𝄪`. Many text fonts lack 𝄪 and 𝄫, so check a screen before showing them. */
export function label(value: Spelling) { return value.letter + row(value)[0]; }
export function pitchLabel(value: SpelledPitch) { return label(value) + value.octave; }
/** `F##`, for keyboards and data. */
export function code(value: Spelling) { return value.letter + row(value)[1]; }
export function pitchCode(value: SpelledPitch) { return code(value) + value.octave; }
/** `F double sharp`, for speech. */
export function spoken(value: Spelling) { return value.letter + row(value)[2]; }
export function spokenPitch(value: SpelledPitch) { return `${spoken(value)} ${value.octave}`; }

const signs = new Map<string, Alteration>(([-2, -1, 0, 1, 2] as const).flatMap(value => rows[value].slice(0, 2).map(sign => [sign, value] as const)));
/** Reads either text form. Existing data formats keep their own stricter reader. */
export function parseSpelling(source: string): Spelling {
  const accidental = signs.get(source.slice(1));
  if (!/^[A-G]/.test(source) || accidental === undefined) throw new UnsupportedSpelling(source || 'empty text');
  return Object.freeze({ letter: source[0] as Letter, accidental });
}
export function parsePitch(source: string): SpelledPitch {
  if (!/[0-8]$/.test(source)) throw new UnsupportedSpelling(source || 'empty text');
  const { letter, accidental } = parseSpelling(source.slice(0, -1));
  return pitch(letter, accidental, Number(source.at(-1)));
}

// ── Keys. On the line of fifths … B♭ F C G D … each step right adds a sharp. ──
const fifthOrder = 'FCGDAEB';
/** C is 0, G is 1, F is -1. For a major tonic this is the key signature. */
export function fifths(value: Spelling) { return fifthOrder.indexOf(value.letter) - 1 + 7 * value.accidental; }
export function atFifths(position: number): Spelling {
  if (!Number.isInteger(position)) throw new UnsupportedSpelling(`${position} fifths`);
  const letter = fifthOrder[((position + 1) % 7 + 7) % 7] as Letter;
  return Object.freeze({ letter, accidental: alteration(Math.floor((position + 1) / 7), `${letter} at ${position} fifths`) });
}
/** What a signature gives this letter. Eight sharps give F𝄪. */
export function signatureAccidental(letter: Letter, signature: number): Alteration {
  if (!Number.isInteger(signature)) throw new UnsupportedSpelling(`a signature of ${signature}`);
  return alteration(Math.floor((signature - fifthOrder.indexOf(letter) - 1) / 7) + 1, `${letter} in a signature of ${signature}`);
}
/** A signature's signs in the order that a staff prints them. Each letter has one sign. Past seven, the first
 * letters of the circle need a double sign. Those follow the single signs: C♯ G♯ D♯ A♯ E♯ B♯ F𝄪. */
export function signatureOrder(signature: number): readonly Spelling[] {
  const circle = [...signature < 0 ? [...fifthOrder].reverse() : fifthOrder] as Letter[], count = Math.abs(signature);
  const signs = circle.map(letter => ({ letter, accidental: signatureAccidental(letter, signature) }));
  const doubles = Math.max(0, count - 7);
  return Object.freeze([...signs.slice(doubles, count), ...signs.slice(0, doubles)]);
}
/** Seven notes with seven different letters. */
export function majorScale(tonic: Spelling): readonly Spelling[] {
  return Object.freeze([0, 2, 4, -1, 1, 3, 5].map(offset => atFifths(fifths(tonic) + offset)));
}
/** Consecutive scale notes upward. It may start on any degree, but `first` must belong to the scale. */
export function majorRun(first: SpelledPitch, tonic: Spelling, count: number): readonly SpelledPitch[] {
  if (!Number.isInteger(count) || count < 0) throw new RangeError('Choose a whole number of notes.');
  const scale = new Map(majorScale(tonic).map(note => [note.letter, note.accidental]));
  if (scale.get(first.letter) !== first.accidental) throw new RangeError(`${label(first)} is not in ${label(tonic)} major.`);
  return Object.freeze(Array.from({ length: count }, (_, i) => {
    const { letter, octave } = atDiatonic(diatonic(first) + i);
    return pitch(letter, scale.get(letter)!, octave);
  }));
}
/** The usual name for a key past seven sharps or flats: G♯ becomes A♭. Say so on screen when using it. */
export function conventionalTonic(tonic: Spelling): Spelling {
  const position = fifths(tonic);
  return Math.abs(position) <= 7 ? tonic : atFifths(position + (position > 0 ? -12 : 12));
}

// ── Transposition ──
/** Two numbers, because one is ambiguous: 2 semitones up from F♯ is G♯ by one step and A♭ by two. */
export interface Interval { readonly steps: number; readonly semitones: number }
export function inverse(interval: Interval): Interval { return { steps: 0 - interval.steps, semitones: 0 - interval.semitones }; }
export function transpose(from: SpelledPitch, by: Interval): SpelledPitch {
  if (!Number.isInteger(by.steps) || !Number.isInteger(by.semitones)) throw new RangeError('An interval needs whole steps and semitones.');
  const { letter, octave } = atDiatonic(diatonic(from) + by.steps);
  const natural = pitch(letter, 0, octave);
  return pitch(letter, alteration(chromatic(from) + by.semitones - chromatic(natural), `${pitchCode(from)} transposed to ${letter}`), octave);
}

// ── Naming a sound ──
export interface SpellingContext { readonly written?: readonly SpelledPitch[]; readonly tonic?: Spelling }
/** Name a sound the way the music in front of the student does: first its own notes, then the same
 * note in another octave, then the key. Without a match the caller chooses, so nothing is guessed. */
export function spellSound(sound: number, { written = [], tonic }: SpellingContext): SpelledPitch | undefined {
  if (!Number.isInteger(sound)) throw new RangeError('A sound needs a whole chromatic number.');
  const scale = tonic ? majorScale(tonic) : [];
  const inKey = (value: Spelling) => scale.some(note => sameSpelling(note, value));
  const place = (value: Spelling) => {
    const octave = (sound - chromatic({ letter: value.letter, accidental: value.accidental, octave: 0 })) / 12;
    return Number.isInteger(octave) && octave >= 0 && octave <= 8 ? [pitch(value.letter, value.accidental, octave)] : [];
  };
  // A range can hold both C♯ and D♭. Prefer the one that belongs to the key.
  const choose = (matches: readonly SpelledPitch[]) => matches.find(inKey) ?? matches[0];
  return choose(written.filter(note => chromatic(note) === sound)) ?? choose(written.flatMap(place)) ?? scale.flatMap(place)[0];
}
