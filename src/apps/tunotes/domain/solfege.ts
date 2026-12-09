import { keyAccidental, letters, type Letter, type WrittenPitch } from './notation.ts';
import type { Preset } from './presets.ts';

export const syllables = ['Do','Re','Mi','Fa','Sol','La','Ti'] as const;
export type DoSystem = 'fixed' | 'movable';
export type SolfegeAnswer = { kind: 'solfege'; syllable: typeof syllables[number]; doLetter: Letter };

export function syllableFor(letter: Letter, doLetter: Letter) {
  return syllables[(letters.indexOf(letter) - letters.indexOf(doLetter) + 7) % 7]!;
}

export function acceptsSolfege(pitch: WrittenPitch, answer: SolfegeAnswer) {
  return syllableFor(pitch.letter,answer.doLetter) === answer.syllable;
}

export function movableReady(preset: Preset, expansion: readonly (readonly WrittenPitch[])[] = []) {
  const inKey = (p: WrittenPitch) => p.accidental === keyAccidental(p.letter,preset.key);
  return !preset.keyless && preset.pool.every(inKey) && expansion.every(group => group.every(inKey));
}
