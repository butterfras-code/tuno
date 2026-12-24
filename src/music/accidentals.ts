/** Which accidentals to print. Pure: it decides what a reader needs, and never how a sign is drawn.
 *
 * Notation has no single rule, so the caller names the context:
 * - `measure`: ordinary music. A sign holds for its own line or space, in its own octave, until the measure ends.
 * - `prompts`: separate questions in a row. Each note repeats its own sign, because each may be answered alone.
 *   A note that returns to the key after a changed one gets a reminder, because a musician would carry the sign over.
 * Pass one measure, one line of an unbarred exercise, or the notes now on one staff. Each call starts fresh.
 * See docs/architecture/musical-model.md.
 */
import { alteration, diatonic, signatureAccidental, type Alteration, type SpelledPitch } from './spelling.ts';

export type AccidentalScope = 'measure' | 'prompts';

/** One entry for each note: the sign to print, or nothing. `signature` is the number of sharps (or flats,
 * below zero) printed on the staff. Use 0 when the key signature is hidden. */
export function printedAccidentals(notes: readonly SpelledPitch[], signature: number, scope: AccidentalScope): (Alteration | undefined)[] {
  const inForce = new Map<number, Alteration>();
  return notes.map(note => {
    const place = diatonic(note), key = signatureAccidental(note.letter, signature);
    const changed = note.accidental !== (inForce.get(place) ?? key);
    inForce.set(place, note.accidental);
    return changed || scope === 'prompts' && note.accidental !== key ? note.accidental : undefined;
  });
}

const signs: Readonly<Record<Alteration, string>> = { [-2]: 'double flat', [-1]: 'flat', 0: 'natural', 1: 'sharp', 2: 'double sharp' };
/** The printed sign in words. A natural has a name here, although `spoken()` leaves it out of a note's name. */
export function spokenSign(value: Alteration) { return signs[alteration(value)]; }
