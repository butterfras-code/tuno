import { chromatic, keyAccidental, letters, type Letter, type SpelledPitch } from './notation.ts';
import type { Preset } from './presets.ts';

export const syllables = ['Do','Re','Mi','Fa','Sol','La','Ti'] as const;
export type DoSystem = 'fixed' | 'movable';
export type SolfegeAnswer = { kind: 'solfege'; syllable: typeof syllables[number]; doLetter: Letter };

export function syllableFor(letter: Letter, doLetter: Letter) {
  return syllables[(letters.indexOf(letter) - letters.indexOf(doLetter) + 7) % 7]!;
}

export function acceptsSolfege(pitch: SpelledPitch, answer: SolfegeAnswer) {
  return syllableFor(pitch.letter,answer.doLetter) === answer.syllable;
}

export function movableReady(preset: Preset, expansion: readonly (readonly SpelledPitch[])[] = []) {
  const inKey = (p: SpelledPitch) => p.accidental === keyAccidental(p.letter,preset.key);
  return !preset.keyless && preset.pool.every(inKey) && expansion.every(group => group.every(inKey));
}

/** Nearest tonic to the middle of the selected notes, preferring the lower tie. */
export function referenceDo(preset: Preset): SpelledPitch {
  const notes = preset.pool.map(chromatic);
  const middle = (Math.min(...notes) + Math.max(...notes)) / 2;
  const tonic = { ...preset.key.tonic, octave: 0 };
  return { ...tonic, octave: Math.ceil((middle - chromatic(tonic)) / 12 - .5) };
}
