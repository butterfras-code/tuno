import { fingeringFor, slideRestriction } from './fingering.ts';
import { chromatic } from './notation.ts';
import type { Preset } from './presets.ts';
import type { DoSystem } from './solfege.ts';

export type InputMode = 'names' | 'instrument' | 'mic' | 'solfege';
export const inputInstruments = [
  ...(['violin','viola','cello','double-bass'] as const).map(instrument => ({value: instrument, label: instrument === 'double-bass' ? 'Double bass' : instrument[0]!.toUpperCase() + instrument.slice(1), instrument, valves: 3 as const})),
  { value: 'piano', label: 'Piano', instrument: undefined, valves: 3 as const },
  { value: 'trumpet-bb', label: 'B♭ Trumpet', instrument: 'trumpet-bb', valves: 3 as const },
  { value: 'horn-f', label: 'Horn in F (Dbl)', instrument: 'horn-f', valves: 3 as const },
  { value: 'euphonium-3', label: 'Euphonium – 3V', instrument: 'euphonium', valves: 3 as const },
  { value: 'euphonium-4', label: 'Euphonium – 4V', instrument: 'euphonium', valves: 4 as const },
  { value: 'tuba-3', label: 'B♭ Tuba – 3V', instrument: 'tuba', valves: 3 as const },
  { value: 'tuba-4', label: 'B♭ Tuba – 4V', instrument: 'tuba', valves: 4 as const },
] as const;

// Keep the game and classroom input lists unchanged.
export const practiceInstruments = [...inputInstruments,
  { value: 'trombone', label: 'Trombone', instrument: 'trombone', valves: undefined },
] as const;
export const nonMicInputs = ['names', 'fixed-do', 'movable-do', ...inputInstruments.map(item => item.value)] as const;
export const arcadeInputs = [...nonMicInputs, 'mic'] as const;

export function encodeInput(mode: InputMode, instrument: string, system: DoSystem) {
  if (mode === 'solfege') return system === 'fixed' ? 'fixed-do' : 'movable-do';
  return mode === 'instrument' ? instrument : mode;
}

export function decodeInput(input: string) {
  if (input === 'fixed-do' || input === 'movable-do') {
    return { mode: 'solfege', system: input === 'fixed-do' ? 'fixed' : 'movable' } as const;
  }
  if (input === 'mic' || input === 'names') return { mode: input } as const;
  return { mode: 'instrument', instrument: input } as const;
}

export function instrumentAvailability(item: typeof practiceInstruments[number], preset: Preset) {
  const chart = fingeringFor(item.instrument, item.valves);
  const disabled = item.instrument === 'trombone' ? !!slideRestriction(preset.pool) : Boolean(item.instrument && (!chart || !preset.pool.every(p => chart.pitches[chromatic(p)])));
  return { chart, disabled };
}
