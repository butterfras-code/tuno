import type { InputMode } from '../domain/input.ts';
import { pitchLabel } from '../domain/notation.ts';
import { matchingCatalogPreset, presets, writtenToConcert, type Preset } from '../domain/presets.ts';

export type Invitation = Readonly<{ kind: 'fingering' | 'instrument' | 'notes'; label: string; detail: string }>;

/** Sounding pitches the microphone names reliably. Both ends stay a semitone inside the detector's 55–1766 Hz,
 * so a note played a little flat or sharp is still heard. */
const heard = { low: 34, high: 92 };
export function microphoneMisses(preset: Preset, concertToWritten: number): 'low' | 'high' | undefined {
  const sounding = preset.pool.map(pitch => writtenToConcert(pitch, concertToWritten));
  return sounding.some(note => note < heard.low) ? 'low' : sounding.some(note => note > heard.high) ? 'high' : undefined;
}
export const microphoneHears = (preset: Preset, concertToWritten: number) => !microphoneMisses(preset, concertToWritten);

const staffLadder = ['lines-and-spaces', 'ledger-1-both', 'ledger-2-both'];
/** Built-in sets that keep every note just practiced, smallest first. Custom sets have no clear next one. */
export function broaderPresets(preset: Preset, practiced: Preset['pool'] = preset.pool): Preset[] {
  if (!matchingCatalogPreset(preset)) return [];
  const ladder = preset.instrument ? presets.filter(p => p.instrument === preset.instrument).sort((a,b) => a.pool.length - b.pool.length)
    : staffLadder.map(level => presets.find(p => p.id === `${preset.clef}-${level}`)!);
  return ladder.filter(next => covers(next, practiced));
}
/** `next` has every practiced note and at least one more. */
export function covers(next: Preset, practiced: Preset['pool']) {
  const notes = new Set(next.pool.map(pitchLabel));
  return notes.size > practiced.length && practiced.every(pitch => notes.has(pitchLabel(pitch)));
}
export const broaderPreset = (preset: Preset, practiced?: Preset['pool']): Preset | undefined => broaderPresets(preset, practiced)[0];

/** Ways to go on after a strong round, in no order of importance. Never an easier way to answer than the current one. */
export function invitations({ preset, mode, piano, microphone, next }: {
  /** Every note practiced, including those that Adaptive added. */
  preset: Preset;
  mode: InputMode;
  /** The chart these notes would open is the piano. */
  piano: boolean;
  /** The microphone's transposition, or nothing where there is no microphone. */
  microphone?: number;
  next?: Preset;
}): Invitation[] {
  const choices: Invitation[] = [];
  if (mode === 'names' || mode === 'solfege') choices.push({ kind: 'fingering', label: piano ? 'Try piano keys' : 'Try fingerings', detail: 'Same notes' });
  if (mode !== 'mic' && microphone !== undefined && microphoneHears(preset, microphone)) {
    choices.push({ kind: 'instrument', label: preset.instrument?.startsWith('vocal-') ? 'Sing the notes' : 'Grab your instrument', detail: 'Same notes, with the mic' });
  }
  choices.push({ kind: 'notes', label: 'Try more notes', detail: next ? next.name.split(' — ').at(-1)! : 'You choose' });
  return choices;
}
