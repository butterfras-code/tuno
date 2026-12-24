import { chromatic, letters, sameAnswer, spelling, spokenSpelling, type Spelling } from './notation.ts';

/** The 17 names on every answer board. */
export function commonName(p: Spelling) { return !familiarName(p); }
/** The everyday name one letter away from an uncommon one: F for E♯, G for F𝄪, F♯ for E𝄪.
 * Everyday names have none, so F♯ and G♭ always stay different answers. */
export function familiarName(p: Spelling): Spelling | undefined {
  if (!p.accidental) return;
  const letter = letters[(letters.indexOf(p.letter) + Math.sign(p.accidental) + 7) % 7]!;
  const between = chromatic({ ...p, octave: 4 }) - chromatic({ letter, accidental: 0, octave: 4 });
  const accidental = (between + 18) % 12 - 6;
  // F♯ is a semitone below G. It has its own button.
  if (Math.abs(p.accidental) === 1 && accidental) return;
  return { letter, accidental: accidental as -1 | 0 | 1 };
}
/** B08: a written name is right. For an uncommon name, so is the everyday name of the same sound. */
export function acceptsSpelling(written: Spelling, answer: Spelling) {
  const familiar = familiarName(written);
  return sameAnswer(written, answer) || !!familiar && sameAnswer(familiar, answer);
}

const signs = { single: [1, -1], sharp: [2], flat: [-2] } as const;
const family = (p: Spelling): keyof typeof signs => p.accidental === 2 ? 'sharp' : p.accidental === -2 ? 'flat' : 'single';
const members = (name: keyof typeof signs): readonly Spelling[] =>
  signs[name].flatMap(accidental => letters.map(letter => ({ letter, accidental }))).filter(p => !commonName(p));
/** Second names for the answer board, by the button they belong to. The whole family of each uncommon name
 * in the question appears together, so the board never points at the answer. */
export function contextualNames(question: readonly Spelling[]): ReadonlyMap<string, readonly Spelling[]> {
  const result = new Map<string, Spelling[]>();
  for (const name of new Set(question.filter(p => !commonName(p)).map(family))) for (const uncommon of members(name)) {
    const host = spelling(familiarName(uncommon)!);
    result.set(host, [...result.get(host) ?? [], uncommon]);
  }
  return result;
}

/** A page sends a class the written name, so every class server understands the answer. */
export function asWritten(written: Spelling, answer: Spelling): Spelling {
  return acceptsSpelling(written, answer) ? { letter: written.letter, accidental: written.accidental } : answer;
}

/** The button an answer belongs to, as the board shows it during this question: “F / E♯”. Right and wrong answers
 * get the same label, so a receipt never tells which it was. */
export function boardName(question: readonly Spelling[], answer: Spelling) {
  const host = spelling(familiarName(answer) ?? answer);
  return [host, ...(contextualNames(question).get(host) ?? []).map(spelling)].join(' / ');
}

export interface Reinforcement { readonly text: string; readonly spoken: string }
/** “F𝄪 sounds like G.” after a student answers an uncommon name with its everyday one. */
export function reinforcement(written: Spelling, answer: Spelling | undefined): Reinforcement | undefined {
  if (!answer || sameAnswer(written, answer) || !acceptsSpelling(written, answer)) return;
  return {
    text: `Correct! ${spelling(written)} sounds like ${spelling(answer)}.`,
    spoken: `Correct! ${spokenSpelling(written)} sounds like ${spokenSpelling(answer)}.`,
  };
}
