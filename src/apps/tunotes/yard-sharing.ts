import { bool, choice, record, type ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { validateRange, type RangeSelection } from './sharing.ts';

export const yardInputs = [
  'names',
  'piano',
  'trumpet-bb',
  'horn-f',
  'euphonium-3',
  'euphonium-4',
  'tuba-3',
  'tuba-4',
  'violin',
  'viola',
  'cello',
  'double-bass',
] as const;
export interface YardSettings {
  timerMode: '2m' | '5m' | 'endless';
  input: (typeof yardInputs)[number];
  muted: boolean;
  range: RangeSelection;
}
export const yardInput = (mode: string, instrument: string) =>
  choice(mode === 'names' ? 'names' : instrument, yardInputs);
export const yardAdapter: ActivityAdapter<YardSettings> = {
  app: 'yard-guard',
  version: 1,
  path: () => '/notes/?game=yard-guard',
  validate(input) {
    const raw = record(input, ['timerMode', 'muted', 'range', 'input']);
    const inputMethod = choice(raw.input, yardInputs);
    return {
      input: inputMethod,
      timerMode: choice(raw.timerMode, ['2m', '5m', 'endless']),
      muted: bool(raw.muted),
      range: validateRange(raw.range, inputMethod !== 'names'),
    };
  },
  describe: (value) =>
    'Yard Guard · ' +
    value.range.source.name +
    ' · ' +
    { '2m': '2 min', '5m': '5 min', endless: 'Endless' }[value.timerMode],
};
