import { chromatic, diatonic, keyAccidental, letters, sameAnswer } from './notation.ts';
import type { AnswerSpelling, KeySignature, WrittenPitch } from './notation.ts';

/** The 17 names on every answer board. The other four, E♯, B♯, C♭ and F♭, appear only where an exercise needs them. */
export function commonName(p: AnswerSpelling) {
  return !(p.accidental === 1 && (p.letter === 'B' || p.letter === 'E') || p.accidental === -1 && (p.letter === 'C' || p.letter === 'F'));
}

/** Notes to read in a key: all of its own notes, whatever their names, and common names as optional extras.
 * An added E♯ in C major is not offered. E♯ in F♯ major always is. */
export function namedInKey(p: AnswerSpelling, key: KeySignature) {
  return commonName(p) || p.accidental === keyAccidental(p.letter, key);
}

/** Diatonic keys occupy whole slots; the five black-key positions occupy half slots.
 * Both spellings of a black key share x, but live above/below the natural row.
 * E♯, B♯, C♭ and F♭ fill gaps in those rows when the key or `pool` has them, so no other button moves.
 */
export function answerLayout(key: KeySignature, pool: readonly AnswerSpelling[] = []) {
  const tonic = { ...key.tonic, octave: 4 }, low = chromatic(tonic);
  // A black key sits halfway between its neighbours, so F♯ and G♭ share a place.
  const place = (p: WrittenPitch) => diatonic(p) + p.accidental / 2;
  const pitches: WrittenPitch[] = [];
  for (let octave = 3; octave <= 5; octave++) for (const letter of letters) for (const accidental of [1, 0, -1] as const) {
    const pitch = { letter, accidental, octave };
    const semitone = chromatic(pitch);
    // The tonic is first and last. B♯ below C, or B below C♭, has its button at the other end.
    const column = place(pitch) - place(tonic);
    if (semitone < low || semitone > low + 12 || column < 0 || column > 7) continue;
    if (namedInKey(pitch, key) || pool.some(p => sameAnswer(p, pitch))) pitches.push(pitch);
  }
  return pitches.map(p => ({
    answer: { letter: p.letter, accidental: p.accidental },
    column: Math.round(2 * (place(p) - place(tonic))) + 1,
    row: p.accidental === 1 ? 1 : p.accidental === 0 ? 2 : 3,
    repeat: chromatic(p) === low + 12 && pitches.some(q => q.octave < p.octave && sameAnswer(q, p)),
  })).sort((a, b) => a.row - b.row || a.column - b.column);
}
