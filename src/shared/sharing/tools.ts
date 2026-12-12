import { names as brandNames } from '../brand/names.ts';
import { CLICK_SOUNDS } from '../../music/click-sounds.ts';
import { TONE_SOUNDS } from '../../music/tone-sounds.ts';
import { LIMITS, METERS, TOOLS, TRANSPOSITIONS, TUNER_ACCURACIES, beatAccentCount } from '../../music/tool-options.ts';
import { toolPaths } from '../ui/tuno-routes.ts';
import { bool, choice, number, record, type ActivityAdapter } from './activity-link.ts';

// Projectors and the classroom worker validate snapshots without running a practice store.
const within = ({ min, max }: { min: number; max: number }, integer = true) =>
  (value: unknown) => number(value, min, max, integer);
const frequency = within(LIMITS.frequency, false);
const fields = {
  a4: within(LIMITS.a4, false),
  transposition(value: unknown) {
    const option = TRANSPOSITIONS.find(item => item.value === value);
    if (!option) throw new Error('Unsupported transposition.');
    return option.value;
  },
  showUno: bool,
  manualHz: (value: unknown) => value === null ? null : frequency(value),
  focus: (value: unknown) => choice(value, TOOLS.map(tool => tool.id)),
  tunerAccuracy: (value: unknown) => choice(value, TUNER_ACCURACIES.map(item => item.value)),
  toneNote: within(LIMITS.toneNote),
  octave: within(LIMITS.octave),
  sustain: bool,
  toneSound: (value: unknown) => choice(value, TONE_SOUNDS.map(item => item.value)),
  tempo: within(LIMITS.tempo),
  meter: (value: unknown) => choice(value, METERS.map(item => item.value)),
  numbered: bool,
  subdivision: within(LIMITS.subdivision),
  accent: bool,
  clickSound: (value: unknown) => choice(value, CLICK_SOUNDS.map(item => item.value)),
  beatAccents(value: unknown): readonly boolean[] {
    if (!Array.isArray(value) || value.length !== beatAccentCount) throw new Error('Invalid accents.');
    return Array.from(value, bool);
  },
};
export type ToolActivity = { readonly [K in keyof typeof fields]: ReturnType<typeof fields[K]> };
export const toolKeys = Object.keys(fields) as readonly (keyof ToolActivity)[];

export const toolAdapter: ActivityAdapter<ToolActivity> = {
  app: 'tuno', version: 1,
  path: value => toolPaths[value.focus],
  validate(input) {
    const raw = record(input, toolKeys);
    if (Object.keys(raw).length !== toolKeys.length) throw new Error('Incomplete tool settings.');
    return Object.fromEntries(toolKeys.map(key => [key, fields[key](raw[key])])) as ToolActivity;
  },
  describe: value => `${{tuner:'Tune',tone:'Tone',metronome:brandNames.metronome}[value.focus]} · A4 ${value.a4} Hz · ${value.tempo} BPM · ${value.meter}`,
};
