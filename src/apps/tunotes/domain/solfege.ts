import { chromatic, keyAccidental, letters, majorKey, type Accidental, type KeySignature, type Letter, type SpelledPitch, type Spelling } from './notation.ts';
import type { Preset } from './presets.ts';

export const degrees = ['Do','Re','Mi','Fa','Sol','La','Ti'] as const;
const raised = ['Di','Ri',null,'Fi','Si','Li',null] as const;
const lowered = [null,'Ra','Me',null,'Se','Le','Te'] as const;
export const syllables = [...degrees,...raised,...lowered].filter(s => s !== null);
export type DoSystem = 'fixed' | 'movable';
// No tonic accidental means traditional fixed Do or a legacy, letter-only observation.
export type SolfegeAnswer = { kind: 'solfege'; syllable: typeof syllables[number]; doLetter: Letter; doAccidental?: Accidental };

export function degreeIndex(letter: Letter, tonic: Letter) {
  return (letters.indexOf(letter) - letters.indexOf(tonic) + 7) % 7;
}
export function syllableFor(letter: Letter, doLetter: Letter) {
  return degrees[degreeIndex(letter, doLetter)]!;
}

/** Board accidentals are offsets from the signature, including a written cancellation. */
export function degreeName(value: Spelling, tonic: Letter) {
  const row = value.accidental === 0 ? degrees : value.accidental === 1 ? raised : value.accidental === -1 ? lowered : undefined;
  return row?.[degreeIndex(value.letter, tonic)] ?? undefined;
}
type DegreeKey = { tonic: Spelling; fifths: number };
export function degreeOf(pitch: Spelling, key?: DegreeKey): Spelling | undefined {
  const accidental = key ? pitch.accidental - keyAccidental(pitch.letter,key) : 0;
  if (accidental !== 0 && accidental !== 1 && accidental !== -1) return;
  const value = {letter:pitch.letter, accidental} as const;
  if (degreeName(value,key?.tonic.letter ?? 'C')) return value;
}
export function pitchSyllable(pitch: Spelling, key?: DegreeKey) {
  const value = degreeOf(pitch,key);
  if (!value) throw Error('This written alteration has no movable Do syllable.');
  return degreeName(value,key?.tonic.letter ?? 'C')!;
}
export function degreeAnswer(value: Spelling, key?: KeySignature): SolfegeAnswer {
  const doLetter = key?.tonic.letter ?? 'C';
  const syllable = degreeName(value,doLetter);
  if (!syllable || !key && value.accidental) throw Error('Invalid solfège answer.');
  return {kind:'solfege',syllable,doLetter,...(key ? {doAccidental:key.tonic.accidental} : {})};
}
export function acceptsSolfege(pitch: SpelledPitch, answer: SolfegeAnswer) {
  if (answer.doAccidental === undefined) return syllableFor(pitch.letter,answer.doLetter) === answer.syllable;
  const key = majorKey({letter:answer.doLetter,accidental:answer.doAccidental});
  const degree = degreeOf(pitch,key);
  return !!degree && degreeName(degree,answer.doLetter) === answer.syllable;
}
export function movableReady(preset: Preset, expansion: readonly (readonly SpelledPitch[])[] = []) {
  const supported = (p: SpelledPitch) => !!degreeOf(p,preset.key);
  return !preset.keyless && preset.pool.every(supported) && expansion.every(group => group.every(supported));
}

/** Nearest tonic to the middle of the selected notes, preferring the lower tie. */
export function referenceDo(preset: Preset): SpelledPitch {
  const notes = preset.pool.map(chromatic);
  const middle = (Math.min(...notes) + Math.max(...notes)) / 2;
  const tonic = { ...preset.key.tonic, octave: 0 };
  return { ...tonic, octave: Math.ceil((middle - chromatic(tonic)) / 12 - .5) };
}
