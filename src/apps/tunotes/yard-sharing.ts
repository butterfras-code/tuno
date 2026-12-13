import { names as brandNames } from '../../shared/brand/names.ts';
import { arcadeActivities } from '../../shared/classroom/activities.ts';
import { bool, choice, record, type ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { inputInstruments, instrumentAvailability, nonMicInputs } from './domain/input.ts';
import { playablePreset, type Preset } from './domain/presets.ts';
import { yardExpansionPlan } from './engine/yard-expansion.ts';
import { captureRange, resolveSharedPreset, validateRange, type RangeSelection } from './sharing.ts';

export interface YardSettings {
  timerMode: '2m' | '5m' | 'endless';
  input: (typeof nonMicInputs)[number];
  expansionModel?: 'yard-v1';
  muted: boolean;
  range: RangeSelection;
}
// Unmarked links recorded the generic Practice plan. New links verify the plan used by the game.
function expansionFor(input: YardSettings['input']) {
  return (preset: Preset, adaptive: boolean) => {
    const playable = playablePreset(preset, input);
    if (!playable) throw new Error('Choose at least one playable note.');
    if (!adaptive) return [];
    const item = inputInstruments.find(item => item.value === input);
    const availability = item && instrumentAvailability(item, playable);
    return yardExpansionPlan(playable, availability?.disabled ? undefined : availability?.chart, input === 'names');
  };
}

export function captureYardRange(preset: Preset, input: YardSettings['input'], adaptive: boolean, signature: boolean) {
  return captureRange(resolveSharedPreset(preset, true), adaptive, signature, true, expansionFor(input));
}
export const yardAdapter: ActivityAdapter<YardSettings> = {
  app: 'yard-guard',
  version: 1,
  path: () => arcadeActivities['yard-guard'].path,
  validate(input) {
    const raw = record(input, ['timerMode', 'muted', 'range', 'input', 'expansionModel']);
    const inputMethod = choice(raw.input, nonMicInputs);
    const expansionModel = raw.expansionModel === undefined ? undefined : choice(raw.expansionModel, ['yard-v1'] as const);
    return {
      ...(expansionModel && { expansionModel }),
      input: inputMethod,
      timerMode: choice(raw.timerMode, ['2m', '5m', 'endless']),
      muted: bool(raw.muted),
      range: validateRange(raw.range, !!expansionModel || inputMethod !== 'names', expansionModel ? expansionFor(inputMethod) : undefined),
    };
  },
  describe: (value) =>
    `${brandNames.guard} · ` +
    value.range.source.name +
    ' · ' +
    { '2m': '2 min', '5m': '5 min', endless: 'Endless' }[value.timerMode],
};
