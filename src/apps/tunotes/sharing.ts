import { validateAuto, quarterBeats, type AutoSettings } from './engine/auto-every.ts';
import { bool, choice, list, record, text } from '../../shared/sharing/activity-link.ts';
import type { ActivityAdapter } from '../../shared/sharing/activity-link.ts';
import { commonNotes, restoreInstrument, matchingCatalogPreset, normalizePreset, generatedPresetName, presets, selectedPitches } from './domain/presets.ts';
import type { Preset, PresetSource } from './domain/presets.ts';
import { refuseLater } from './domain/collection.ts';
import { isVersion2, openSaved, storedForm } from './domain/saved-range.ts';
import { inputInstruments } from './domain/input.ts';
import { movableReady } from './domain/solfege.ts';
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
const sourceKeys = ['drill','id','name','clef','range','content','key','keyless','exactRange','accidentals','ledgerBelow','ledgerAbove','editorVersion','modifiers','availableClefs','endpointClefs','collection','instrument','expansion'];
/** One resolved value for built-ins, custom selections, and incoming links. */
export function resolveSharedPreset(source: PresetSource, legacySpellings = false): Preset {
  if (isVersion2(source)) return openSaved(source);
  const normalized = normalizePreset(source,{legacySpellings});
  return matchingCatalogPreset(normalized) ?? normalized;
}
export function portableSource(preset: Preset): PresetSource {
  const source = Object.fromEntries(sourceKeys.filter(k => preset[k as keyof Preset] !== undefined).map(k => [k,structuredClone(preset[k as keyof Preset])])) as unknown as PresetSource;
  const builtin = presets.find(p => p.id === preset.id);
  if (builtin) return source;
  // Note choices have one stored form, whoever wrote them.
  return source.collection ? storedForm({...source,id:'custom-shared'}) : {...source,id:'custom-shared',name:generatedPresetName(source,preset.pool)};
}
type RangePlan = (preset: Preset, adaptive: boolean) => ReturnType<typeof expansionPlan>;
export function captureRange(preset: Preset, adaptive: boolean, showKeySignature: boolean, legacySpellings = false, plan: RangePlan = expansionPlan): RangeSelection {
  return validateRange({source:portableSource(preset),pool:preset.pool.map(pitchLabel),expansionPools:plan(preset, adaptive).map(pool => pool.map(pitchLabel)),adaptive,showKeySignature},legacySpellings,plan,true);
}
/** Practice and Challenge are `written`: they also open keys past seven signs, 𝄪 and 𝄫. Games and multiplayer never offered them. */
export function validateRangeSource(source: unknown, legacySpellings = false, written = false): Preset {
  const s = record(source,sourceKeys); refuseLater(s,2);
  if (isVersion2(s)) {
    if (!written) throw new Error('Double sharps and flats can be played in Practice and Challenge, not here yet.');
    if (s.id !== 'custom-shared') throw new Error('Invalid range identity.');
    return openSaved(s as unknown as PresetSource);
  }
  text(s.id,80); text(s.name,80);
  if (!/^[a-zA-Z0-9_-]+$/.test(s.id as string)) throw new Error('Invalid range identity.');
  if (list(s.range,2).length !== 2) throw new Error('A range needs two boundaries.');
  list(s.range,2).forEach(v => text(v,3));
  if (s.expansion !== undefined) { if (list(s.expansion,2).length !== 2) throw new Error('Invalid range expansion.'); list(s.expansion,2).forEach(v => parsePitch(text(v,3))); }
  if (s.instrument !== undefined) text(s.instrument,80);
  const key = record(s.key,['tonic','fifths','mode']); record(key.tonic,['letter','accidental','octave']);
  return resolveSharedPreset(s as unknown as PresetSource,legacySpellings);
}
export function validateRange(input: unknown, legacySpellings = false, plan: RangePlan = expansionPlan, written = false): RangeSelection {
  const raw = record(input,['source','pool','expansionPools','adaptive','showKeySignature']);
  const adaptive = bool(raw.adaptive);
  const complete = validateRangeSource(raw.source,legacySpellings,written);
  // Every staff step of nine octaves with three signs, or with five.
  const pool = list(raw.pool,written ? 315 : 189).map(v => text(v,5));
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
/** The choice as pages without E♯, B♯, C♭ and F♭ can open it, for a range that this device keeps. Nothing is sent this way:
 * a class and a link get the whole range. */
export function commonRange(range: RangeSelection): RangeSelection | undefined {
  const preset = rangePreset(range), common = commonNotes(preset);
  return common && preset.key.fifths !== -7 ? {...range,pool:common.pool.map(pitchLabel)} : undefined;
}
/** An instrument to answer with, beside the activity because released copies refuse unknown activity fields and ignore
 * unknown parameters. The microphone is never one of them. Anything unknown, missing or repeated leaves the usual input. */
const inputParameter = 'input';
export function withInstrument(href: string, instrument: string): string {
  const url = new URL(href); url.searchParams.set(inputParameter,instrument); return url.href;
}
export function linkedInstrument(href: string): string | undefined {
  const values = new URL(href).searchParams.getAll(inputParameter);
  return values.length === 1 ? inputInstruments.find(item => item.value === values[0])?.value : undefined;
}
/** The answer method that goes with the setup sentence. A link that has it opens with the sentence, as an ordinary visit does,
 * and says how to answer in the sentence's own terms. It is a parameter for the same reasons as the instrument. */
const sentenceParameter = 'sentence';
export function withSentence(href: string, method: string): string {
  const url = new URL(href); url.searchParams.set(sentenceParameter,method); return url.href;
}
export function linkedSentence(href: string): string | undefined {
  const values = new URL(href).searchParams.getAll(sentenceParameter), method = values.length === 1 ? values[0]! : '';
  return ['names','fixed-do','movable-do'].includes(method) || inputInstruments.some(item => item.value === method) ? method : undefined;
}
export const notesAdapter: ActivityAdapter<NotesActivity> = {
  app:'tunotes',version:1,path:() => '/notes/',
  validate(input) {
    const raw = record(input,['mode','ranges','pace','intro','rules','format','auto','solfege']);
    const mode = choice(raw.mode,['practice','challenge','multiplayer']);
    const ranges = list(raw.ranges,8).map(range => validateRange(range,false,expansionPlan,mode !== 'multiplayer'));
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
