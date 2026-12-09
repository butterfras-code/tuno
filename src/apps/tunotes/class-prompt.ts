import { clefForPitch, type Preset } from './domain/presets.ts';
import { spelling, pitchLabel, type WrittenPitch } from './domain/notation.ts';
import { movableReady, syllableFor, type DoSystem } from './domain/solfege.ts';
import { resolveSharedPreset, type RangeSelection } from './sharing.ts';

export function classDoLetter(system: DoSystem | undefined, preset: Preset) {
  if (system) return system === 'movable' && movableReady(preset) ? preset.key.tonic.letter : 'C';
}

export function nextClassPrompt(
  range: RangeSelection,
  system?: DoSystem,
  previous?: { id: number; pitch: WrittenPitch },
) {
  const preset = resolveSharedPreset(range.source);
  const last = previous && pitchLabel(previous.pitch);
  const pool = preset.pool.filter((p) => preset.pool.length === 1 || pitchLabel(p) !== last);
  const pitch = pool[Math.floor(Math.random() * pool.length)]!;
  const tonic = classDoLetter(system, preset);
  return {
    id: (previous?.id ?? 0) + 1,
    pitch,
    clef: clefForPitch(preset, pitch),
    key: preset.key,
    keyless: !!preset.keyless,
    signature: range.showKeySignature,
    answer: tonic ? syllableFor(pitch.letter, tonic) : spelling(pitch),
  };
}
