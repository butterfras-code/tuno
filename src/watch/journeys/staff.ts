import { fifths, letters, parseSpelling, sameSpelling, signatureAccidental, spoken, type Alteration, type Letter, type SpelledPitch } from '../../music/spelling.ts';

export type { SpelledPitch };
const places = ['first', 'second', 'third', 'fourth', 'fifth'];
const signs: Readonly<Record<string, Alteration>> = { 'double sharp': 2, 'double flat': -2, sharp: 1, flat: -1, natural: 0 };

/** Reads the note as a student does: the place on the staff, then the key signature, then any sign before the note.
 * It uses the description that screen readers get, so a wrong or missing description stops the journey. */
export function readStaff(label: string): SpelledPitch {
  const [, clef, tonic, sign = 'natural'] = /^(treble|bass) clef, (?:no key signature|([A-G])(?: (sharp|flat))? major), /.exec(label) ?? [];
  // Counted in lines and spaces from the first line.
  const [, where, kind] = /(first|second|third|fourth|fifth) (line|space)/.exec(label) ?? [];
  const [, far, side] = /(\d+) half-space steps? (below|above) staff/.exec(label) ?? [];
  const step = where ? places.indexOf(where) * 2 + (kind === 'space' ? 1 : 0)
    : far ? side === 'below' ? -Number(far) : 8 + Number(far) : NaN;
  if (!clef || Number.isNaN(step)) throw Error('Unexpected staff: ' + label);
  const position = (clef === 'treble' ? 4 * 7 + 2 : 2 * 7 + 4) + step;
  const letter = letters[position % 7]!;
  const written = /(double sharp|double flat|sharp|flat|natural) before the note/.exec(label)?.[1];
  const signature = tonic ? fifths({ letter: tonic as Letter, accidental: signs[sign]! }) : 0;
  return { letter, octave: Math.floor(position / 7), accidental: written ? signs[written]! : signatureAccidental(letter, signature) };
}

/** The answer button for a note. The one-octave keyboard accepts any octave, so C uses its upper key. */
export function answerButton(note: SpelledPitch, method: string) {
  if (method === 'Note names') return spoken(note);
  if (note.accidental) throw Error('This method needs natural notes');
  if (method === 'Fixed do') return ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Ti'][letters.indexOf(note.letter)]!;
  if (method === 'Piano keys') return `Answer ${note.letter} ${note.letter === 'C' ? 5 : 4}`;
  throw Error('Unknown answer method: ' + method);
}
/** Whether the note on the staff is this one, written like C♯, in any octave. */
export const isCalled = (note: SpelledPitch, spelling: string) => sameSpelling(note, parseSpelling(spelling));
