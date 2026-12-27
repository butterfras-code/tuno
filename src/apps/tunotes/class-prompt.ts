import { clefForPitch, type Preset } from './domain/presets.ts';
import { spelling, pitchLabel, storable, type WrittenPitch } from './domain/notation.ts';
import { movableReady, pitchSyllable, type DoSystem } from './domain/solfege.ts';
import { rangePreset, type RangeSelection } from './sharing.ts';

export function classDoLetter(system: DoSystem | undefined, preset: Preset) {
  if (system === 'fixed') return 'C';
  if (system === 'movable') {
    if (!movableReady(preset)) throw Error('Choose a key and supported movable Do spellings.');
    return preset.key.tonic.letter;
  }
}

export function nextClassPrompt(
  range: RangeSelection,
  system?: DoSystem,
  previous?: { id: number; pitch: WrittenPitch },
) {
  const preset = rangePreset(range);
  const last = previous && pitchLabel(previous.pitch);
  const pool = preset.pool.filter((p) => preset.pool.length === 1 || pitchLabel(p) !== last);
  const pitch = storable(pool[Math.floor(Math.random() * pool.length)]!);
  const tonic = classDoLetter(system, preset);
  return {
    id: (previous?.id ?? 0) + 1,
    pitch,
    clef: clefForPitch(preset, pitch),
    key: preset.key,
    keyless: !!preset.keyless,
    signature: range.showKeySignature,
    answer: tonic ? pitchSyllable(pitch,system === 'movable' ? preset.key : undefined) : spelling(pitch),
  };
}
