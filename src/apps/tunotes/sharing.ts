import { validateAuto, quarterBeats, type AutoSettings } from './engine/auto-every.ts';
import { bool, choice, list, record, text } from '../../shared/sharing/activity-link.ts';
import type { ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { restoreInstrument, matchingCatalogPreset, normalizePreset, generatedPresetName, presets } from './domain/presets.ts';
import type { Preset, PresetSource } from './domain/presets.ts';
import { expansionPlan } from './engine/adaptive.ts';
import { pitchLabel, parsePitch } from './domain/notation.ts';
import { defaultTimed, validateRules } from './engine/challenge.ts';
import type { ChallengeRules } from './engine/challenge.ts';
import type { Format } from './engine/multiplayer.ts';

export interface RangeSelection { source: PresetSource; pool: string[]; expansionPools: string[][]; adaptive: boolean; showKeySignature: boolean }
export interface NotesActivity {
  mode: 'practice' | 'challenge' | 'multiplayer';
  ranges: RangeSelection[];
  solfege?: 'movable' | 'fixed';
  pace: 'instant' | 'correct' | 'auto';
  auto?: AutoSettings;
  intro: boolean;
  rules: ChallengeRules;
  format: Format;
}
const sourceKeys = ['id','name','clef','range','content','key','keyless','exactRange','accidentals','ledgerBelow','ledgerAbove','editorVersion','modifiers','availableClefs','endpointClefs','collection','instrument','expansion'];
/** One resolved value for built-ins, custom selections, and incoming links. */
export function resolveSharedPreset(source: PresetSource, legacySpellings = false): Preset {
  const normalized = normalizePreset(source,{legacySpellings});
  return matchingCatalogPreset(normalized) ?? normalized;
}
export function portableSource(preset: Preset): PresetSource {
  const source = Object.fromEntries(sourceKeys.filter(k => preset[k as keyof Preset] !== undefined).map(k => [k,structuredClone(preset[k as keyof Preset])])) as unknown as PresetSource;
  const builtin = presets.find(p => p.id === preset.id);
  return builtin ? source : {...source,id:'custom-shared',name:generatedPresetName(source,preset.pool)};
}
type RangePlan = (preset: Preset, adaptive: boolean) => ReturnType<typeof expansionPlan>;
export function captureRange(preset: Preset, adaptive: boolean, showKeySignature: boolean, legacySpellings = false, plan: RangePlan = expansionPlan): RangeSelection {
  return validateRange({source:portableSource(preset),pool:preset.pool.map(pitchLabel),expansionPools:plan(preset, adaptive).map(pool => pool.map(pitchLabel)),adaptive,showKeySignature},legacySpellings,plan);
}
export function validateRangeSource(source: unknown, legacySpellings = false): Preset {
  const s = record(source,sourceKeys); text(s.id,80); text(s.name,80);
  if (!/^[a-zA-Z0-9_-]+$/.test(s.id as string)) throw new Error('Invalid range identity.');
  if (list(s.range,2).length !== 2) throw new Error('A range needs two boundaries.');
  list(s.range,2).forEach(v => text(v,3));
  if (s.expansion !== undefined) { if (list(s.expansion,2).length !== 2) throw new Error('Invalid range expansion.'); list(s.expansion,2).forEach(v => parsePitch(text(v,3))); }
  if (s.instrument !== undefined) text(s.instrument,80);
  const key = record(s.key,['tonic','fifths','mode']); record(key.tonic,['letter','accidental','octave']);
  return resolveSharedPreset(s as unknown as PresetSource,legacySpellings);
}
export function validateRange(input: unknown, legacySpellings = false, plan: RangePlan = expansionPlan): RangeSelection {
  const raw = record(input,['source','pool','expansionPools','adaptive','showKeySignature']);
  const adaptive = bool(raw.adaptive);
  const preset = validateRangeSource(raw.source,legacySpellings);
  const pool = list(raw.pool,189).map(v => text(v,5));
  if (JSON.stringify(pool) !== JSON.stringify(preset.pool.map(pitchLabel))) throw new Error('This range definition is no longer supported with the same notes.');
  const expansionPools = list(raw.expansionPools,64).map(pool => list(pool,189).map(v => text(v,5)));
  if (JSON.stringify(expansionPools) !== JSON.stringify(plan(preset, adaptive).map(pool => pool.map(pitchLabel)))) throw new Error('This adaptive range is no longer supported with the same expansion.');
  const source = restoreInstrument(structuredClone(raw.source) as PresetSource);
  // A label in a link is only text. Show the notes the range really has.
  if (preset.collection && source.id === 'custom-shared') Object.assign(source,{name:preset.name});
  return {expansionPools,source,pool,adaptive,showKeySignature:bool(raw.showKeySignature)};
}
export const notesAdapter: ActivityAdapter<NotesActivity> = {
  app:'tunotes',version:1,path:() => '/notes/',
  validate(input) {
    const raw = record(input,['mode','ranges','pace','intro','rules','format','auto','solfege']);
    const mode = choice(raw.mode,['practice','challenge','multiplayer']);
    const ranges = list(raw.ranges,8).map(range => validateRange(range));
    if (!ranges.length || mode !== 'multiplayer' && ranges.length !== 1) throw new Error('Invalid number of player ranges.');
    // Current multiplayer uses one adaptation and notation choice for the round.
    if (mode === 'multiplayer' && ranges.some(r => r.adaptive !== ranges[0]!.adaptive || r.showKeySignature !== ranges[0]!.showKeySignature)) throw new Error('Unsupported per-player round settings.');
    const rules = validateRules(raw.rules);
    const pace = choice(raw.pace,['instant','correct','auto']);
    if (raw.auto !== undefined && pace !== 'auto') throw new Error('Unexpected automatic pacing settings.');
    if (pace === 'auto' && mode !== 'practice') throw new Error('Automatic pacing requires Practice.');
    const solfege = raw.solfege === undefined ? undefined : choice(raw.solfege,['fixed','movable']);
    return {mode,ranges,pace,...(solfege ? {solfege} : {}),...(pace === 'auto' ? { auto: validateAuto(raw.auto) } : {}),intro:bool(raw.intro),rules:mode === 'practice' ? defaultTimed : rules,format:choice(raw.format,['turns','pairs','head-to-head'])};
  },
  describe(value) {
    const range = value.ranges[0]!;
    return [value.mode === 'multiplayer' ? `${value.ranges.length} players · ${{turns:'Pass and Play',pairs:'Side by Side','head-to-head':'Head to Head'}[value.format]}` : value.mode === 'challenge' ? 'Challenge' : 'Practice',range.source.name,range.adaptive ? 'Adaptive' : 'Fixed range',value.mode === 'practice' ? value.auto ? `Every ${quarterBeats(value.auto.value)} beats at ${value.auto.bpm} BPM` : value.pace === 'correct' ? 'Correct Only' : 'Normal' : `${value.rules.goal === 'timed' ? `${value.rules.seconds} seconds` : `${value.rules.target} correct`}${value.rules.correctOnly ? ' · Correct Only' : ''}`].join(' · ');
  },
};
