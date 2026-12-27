import { names as brandNames } from '../../shared/brand/names.ts';
import { arcadeActivities } from '../../shared/classroom/activities.ts';
import { bool, choice, record, type ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { commonName } from './domain/answer-layout.ts';
import { inputInstruments, instrumentAvailability, nonMicInputs } from './domain/input.ts';
import { commonNotes, type Preset } from './domain/presets.ts';
import { movableYardPlan, yardExpansionPlan } from './engine/yard-expansion.ts';
import { captureRange, resolveSharedPreset, validateRange, type RangeSelection } from './sharing.ts';

export interface YardSettings {
  timerMode: '2m' | '5m' | 'endless';
  input: (typeof nonMicInputs)[number];
  expansionModel?: 'yard-v1';
  muted: boolean;
  range: RangeSelection;
}
/** Unmarked links recorded the generic Practice plan. `yard-v1` links record this plan, and both ends must agree on it.
 * With Note Names it was fixed before E♯, B♯, C♭ and F♭ had buttons, so it leaves them out. The game adds them itself. */
function expansionFor(input: YardSettings['input']) {
  return (preset: Preset, adaptive: boolean) => {
    if (!adaptive) return [];
    if (input === 'movable-do') return movableYardPlan(preset);
    const names = input === 'names', playable = names ? commonNotes(preset) : preset;
    if (!playable) throw new Error('Choose at least one playable note.');
    if (names && preset.key.fifths === -7) return [];
    const item = inputInstruments.find(item => item.value === input);
    const availability = item && instrumentAvailability(item, playable);
    return yardExpansionPlan(playable, availability?.disabled ? undefined : availability?.chart, names, names ? commonName : undefined);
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
