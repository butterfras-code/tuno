import { chromatic, diatonic, keyAccidental, letters, sameAnswer } from './notation.ts';
import type { KeySignature, SpelledPitch, Spelling } from './notation.ts';
import { commonName, familiarName } from './enharmonic.ts';

export { commonName };

/** Notes to read in a key: all of its own notes, whatever their names, and common names as optional extras.
 * An added E♯ in C major is not offered. E♯ in F♯ major always is. */
export function namedInKey(p: Spelling, key: KeySignature) {
  return commonName(p) || p.accidental === keyAccidental(p.letter, key);
}

/** The board starts and ends here. C♭ major uses the B button. */
export function boardTonic(key: KeySignature): Spelling { return familiarName(key.tonic) ?? key.tonic; }

/** Diatonic keys occupy whole slots; the five black-key positions occupy half slots.
 * Both spellings of a black key share x, but live above/below the natural row.
 * Only the 17 everyday names have buttons. Uncommon names appear as second labels while a question needs them (B08).
 */
export function answerLayout(key: KeySignature) {
  const tonic = { ...boardTonic(key), octave: 4 }, low = chromatic(tonic);
  // A black key sits halfway between its neighbours, so F♯ and G♭ share a place.
  const place = (p: SpelledPitch) => diatonic(p) + p.accidental / 2;
  const pitches: SpelledPitch[] = [];
  for (let octave = 3; octave <= 5; octave++) for (const letter of letters) for (const accidental of [1, 0, -1] as const) {
    const pitch = { letter, accidental, octave };
    const semitone = chromatic(pitch);
    // The tonic is first and last.
    const column = place(pitch) - place(tonic);
    if (semitone < low || semitone > low + 12 || column < 0 || column > 7) continue;
    if (commonName(pitch)) pitches.push(pitch);
  }
  return pitches.map(p => ({
    answer: { letter: p.letter, accidental: p.accidental },
    column: Math.round(2 * (place(p) - place(tonic))) + 1,
    row: p.accidental === 1 ? 1 : p.accidental === 0 ? 2 : 3,
    repeat: chromatic(p) === low + 12 && pitches.some(q => q.octave < p.octave && sameAnswer(q, p)),
  })).sort((a, b) => a.row - b.row || a.column - b.column);
}
