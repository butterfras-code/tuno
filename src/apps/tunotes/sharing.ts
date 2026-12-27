import { validateAuto, quarterBeats, type AutoSettings } from './engine/auto-every.ts';
import { bool, choice, list, record, text } from '../../shared/sharing/activity-link.ts';
import type { ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { commonNotes, restoreInstrument, matchingCatalogPreset, normalizePreset, generatedPresetName, presets, selectedPitches } from './domain/presets.ts';
import type { Preset, PresetSource } from './domain/presets.ts';
import { refuseLater } from './domain/collection.ts';
import { movableReady } from './domain/solfege.ts';
import { expansionPlan } from './engine/adaptive.ts';
import { pitchLabel, parsePitch, spelling, storable } from './domain/notation.ts';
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
const sourceKeys = ['drill','id','name','clef','range','content','key','keyless','exactRange','accidentals','ledgerBelow','ledgerAbove','editorVersion','modifiers','availableClefs','endpointClefs','collection','instrument','expansion'];
/** One resolved value for built-ins, custom selections, and incoming links. */
export function resolveSharedPreset(source: PresetSource, legacySpellings = false): Preset {
  const normalized = normalizePreset(source,{legacySpellings});
  return matchingCatalogPreset(normalized) ?? normalized;
}
export function portableSource(preset: Preset): PresetSource {
  const source = Object.fromEntries(sourceKeys.filter(k => preset[k as keyof Preset] !== undefined).map(k => [k,structuredClone(preset[k as keyof Preset])])) as unknown as PresetSource;
  const builtin = presets.find(p => p.id === preset.id);
  return builtin ? source : {...source,id:'custom-shared',name:generatedPresetName(source,preset.pool.map(storable))};
}
type RangePlan = (preset: Preset, adaptive: boolean) => ReturnType<typeof expansionPlan>;
export function captureRange(preset: Preset, adaptive: boolean, showKeySignature: boolean, legacySpellings = false, plan: RangePlan = expansionPlan): RangeSelection {
  return validateRange({source:portableSource(preset),pool:preset.pool.map(p => pitchLabel(storable(p))),expansionPools:plan(preset, adaptive).map(pool => pool.map(pitchLabel)),adaptive,showKeySignature},legacySpellings,plan);
}
export function validateRangeSource(source: unknown, legacySpellings = false): Preset {
  const s = record(source,sourceKeys); refuseLater(s,1); text(s.id,80); text(s.name,80);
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
  const complete = validateRangeSource(raw.source,legacySpellings);
  const pool = list(raw.pool,189).map(v => text(v,5));
  // Links made before E♯, B♯, C♭ and F♭ were readable keep the notes they were sent with.
  // A built-in range that changed since then is found in its earlier definition: see catalog-history.ts.
  const preset = [complete,commonNotes(complete)].find(p => p && JSON.stringify(pool) === JSON.stringify(p.pool.map(pitchLabel)));
  if (!preset) throw new Error('This range definition is no longer supported with the same notes.');
  const expansionPools = list(raw.expansionPools,64).map(pool => list(pool,189).map(v => text(v,5)));
  if (JSON.stringify(expansionPools) !== JSON.stringify(plan(preset, adaptive).map(pool => pool.map(pitchLabel)))) throw new Error('This adaptive range is no longer supported with the same expansion.');
  const source = restoreInstrument(structuredClone(raw.source) as PresetSource);
  // A label in a link is only text. Show the notes the range really has.
  if (preset.collection && source.id === 'custom-shared' || matchingCatalogPreset(complete)) Object.assign(source,{name:complete.name});
  return {expansionPools,source,pool,adaptive,showKeySignature:bool(raw.showKeySignature)};
}
/** The exercise with exactly the notes of a validated range. Its source alone can name more: see `validateRange`. */
export function rangePreset(range: RangeSelection, id = range.source.id, legacySpellings = false): Preset {
  const preset = resolveSharedPreset({...range.source,id},legacySpellings), pool = selectedPitches(preset,range.pool);
  return pool.length === preset.pool.length ? preset : {...preset,pool};
}
/** A saved range follows its key. A link keeps its notes, and a saved choice made before these notes were readable gains them. */
export function completeRange(range: RangeSelection): RangeSelection {
  return {...range,pool:resolveSharedPreset(range.source).pool.map(pitchLabel)};
}
/** What a page without E♯, B♯, C♭ and F♭ can read, and the names it leaves out. */
export function commonRange(range: RangeSelection) {
  const preset = rangePreset(range), common = commonNotes(preset);
  return {range:common && preset.key.fifths !== -7 ? {...range,pool:common.pool.map(pitchLabel)} : undefined,
    left:common === preset ? [] : [...new Set(preset.pool.filter(p => !common?.pool.includes(p)).map(spelling))]};
}
/** Class Mode sends the notes that every open page can read, as before. Pages do not yet tell the class which
 * notes they know. Remove this when they do. The teacher's page and the server both call it. */
export function classNotes(value: NotesActivity): NotesActivity {
  return {...value,ranges:value.ranges.map(selected => {
    const {range} = commonRange(selected);
    if (!range) throw new Error(`${spelling(selected.source.key!.tonic)} major can’t be sent to a class yet. Choose another key.`);
    return range;
  })};
}
/** Says what a class will not get, for the teacher to see before sending. */
export function classNotesLeftOut(value: NotesActivity) {
  const names = [...new Set(value.ranges.flatMap(range => commonRange(range).left))];
  return names.length ? `Class Mode leaves out ${names.join(' and ')} for now.` : '';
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
    if (solfege === 'movable' && mode !== 'multiplayer') {
      const range = ranges[0]!, preset = rangePreset(range);
      if (!movableReady(preset,range.adaptive ? expansionPlan(preset) : []))
        throw Error('Movable Do needs a key and a supported syllable for every note.');
    }
    return {mode,ranges,pace,...(solfege ? {solfege} : {}),...(pace === 'auto' ? { auto: validateAuto(raw.auto) } : {}),intro:bool(raw.intro),rules:mode === 'practice' ? defaultTimed : rules,format:choice(raw.format,['turns','pairs','head-to-head'])};
  },
  describe(value) {
    const range = value.ranges[0]!;
    return [value.mode === 'multiplayer' ? `${value.ranges.length} players · ${{turns:'Pass and Play',pairs:'Side by Side','head-to-head':'Head to Head'}[value.format]}` : value.mode === 'challenge' ? 'Challenge' : 'Practice',range.source.name,range.adaptive ? 'Adaptive' : 'Fixed range',value.mode === 'practice' ? value.auto ? `Every ${quarterBeats(value.auto.value)} beats at ${value.auto.bpm} BPM` : value.pace === 'correct' ? 'Correct Only' : 'Normal' : `${value.rules.goal === 'timed' ? `${value.rules.seconds} seconds` : `${value.rules.target} correct`}${value.rules.correctOnly ? ' · Correct Only' : ''}`].join(' · ');
  },
};
