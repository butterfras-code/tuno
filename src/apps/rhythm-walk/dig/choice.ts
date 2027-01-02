import { captureCountingPreferences } from '../../../music/counting/preferences.ts';
import type { CountingPreferences } from '../../../music/counting/preferences.ts';
import { generationIssue, ingredients, selectedSixteenthPatterns, sixteenthPatterns } from '../shared/generation.ts';
import type { GenerationSettings } from '../shared/generation.ts';
import type { InstrumentScope } from '../shared/figures.ts';
import { meters as allMeters } from '../shared/meter.ts';
import type { CountMeter } from '../shared/meter.ts';
import { applyTeachingPreset, customizeTeachingPreset, teachingPresets, unoPresets } from '../shared/teaching-presets.ts';
import { elementsOf, layerOf, uilElements, uilLayers, uilMeters, unoKeys } from './layers.ts';
import type { FindKey, Rule, Track, Way } from './layers.ts';

/** Everything the student sets before the music. The hole's depth is a level on either track. */
export interface Choice {
  readonly track: Way;
  /** Layer from 1, kept for each track. */
  readonly depth: Readonly<Record<Track, number>>;
  /** Which of the two levels in the shared UIL I–II layer. */
  readonly first: 1 | 2;
  readonly scope: InstrumentScope;
  readonly measures: number;
  /** Clapping is tapping with the microphone. A link or a class gets it as tapping. */
  readonly mode: 'write' | 'tap' | 'clap';
  readonly counting: CountingPreferences;
  /** Notes dug out or buried by hand. They stay that way at every depth. */
  readonly mix: Readonly<Partial<Record<FindKey, boolean>>>;
  /** UIL time signatures buried by hand. */
  readonly closed: readonly CountMeter[];
  /** What was dug out beyond the UIL level: notes, rules and time signatures. */
  readonly extra: readonly FindKey[];
  /** The mix with no level. */
  readonly custom?: {
    readonly out: readonly FindKey[];
    /** What it started from. */
    readonly from: readonly FindKey[];
    /** It is the student's saved mix, not a copy of a level. */
    readonly saved: boolean;
  };
}
export const newcomer = (counting: CountingPreferences, mode: Choice['mode'] = 'write'): Choice =>
  ({ track: 'uno', depth: { uno: 2, uil: 1 }, first: 1, scope: 'general', measures: 2, mode, counting, mix: {}, closed: [], extra: [] });

export const depthOf = (choice: Choice): number => choice.track === 'custom' ? 1 : choice.depth[choice.track];
/** Go to another way of choosing. Custom starts with whatever is dug out now, until it holds a mix of its own. */
export function turnTo(choice: Choice, track: Way): Choice {
  if (track !== 'custom' || choice.track === 'custom' || choice.custom && (choice.custom.saved || customChanged(choice))) return { ...choice, track };
  const out = unoKeys.filter(key => isOut(choice, key));
  return { ...choice, track, custom: { out, from: out, saved: false } };
}
export const customChanged = ({ custom }: Choice): boolean => Boolean(custom) && custom!.out.join() !== custom!.from.join();
export function undone(choice: Choice): Choice {
  return choice.track === 'custom' ? { ...choice, custom: { ...choice.custom!, out: choice.custom!.from } } : { ...choice, mix: {}, closed: [], extra: [] };
}
const uilLevel = (choice: Choice): number => choice.depth.uil === 1 ? choice.first : uilLayers[choice.depth.uil - 1]!.levels[0];
export function isOut(choice: Choice, key: FindKey): boolean {
  if (choice.track === 'custom') return choice.custom!.out.includes(key);
  if (choice.track === 'uno') return choice.mix[key] ?? layerOf(key) <= choice.depth.uno;
  const own = uilElements(uilLevel(choice), choice.scope);
  return key.startsWith('meter:') ? openMeters(choice).some(m => key === `meter:${m}`) : elementsOf(key).every(e => own.has(e) || choice.extra.includes(e));
}
/** Whether the mix differs from the level as it comes. */
export const isMixed = (choice: Choice): boolean => choice.track === 'custom' ||
  (choice.track === 'uno' ? Object.entries(choice.mix).some(([key, out]) => out !== layerOf(key as FindKey) <= choice.depth.uno) : beyond(choice).length > 0);
/** What a UIL mix adds to the level it is at now. */
function beyond(choice: Choice): readonly FindKey[] {
  const own = uilElements(uilLevel(choice), choice.scope);
  return choice.extra.filter(key => !own.has(key));
}
/** The UIL time signatures in use: the level's own, less the buried ones, and any that were added. */
export function openMeters(choice: Choice): readonly CountMeter[] {
  const own = uilMeters(uilLevel(choice)), open = allMeters.filter(m => own.includes(m) ? !choice.closed.includes(m) : choice.extra.includes(`meter:${m}`));
  return open.length ? open : own;
}
export function levelName(choice: Choice): string {
  if (choice.track === 'custom') return 'Custom';
  if (choice.track === 'uil') return uilLayers[choice.depth.uil - 1]!.label + (isMixed(choice) ? ' custom' : '');
  return unoPresets[choice.depth.uno - 1]!.label + (isMixed(choice) ? ' custom' : '');
}

/** Dig one note out, or bury it. The reason is returned when the note has to stay as it is. */
export function toggle(choice: Choice, key: FindKey): { choice: Choice; refused?: string; also?: FindKey } {
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  if (choice.track === 'uil') {
    const meter = id as CountMeter, own = uilMeters(uilLevel(choice)), open = openMeters(choice);
    if (kind !== 'meter' || !own.includes(meter)) {
      const has = uilElements(uilLevel(choice), choice.scope), parts = elementsOf(key).filter(e => !has.has(e));
      if (!parts.length) return { choice, refused: 'figure' };
      if (open.length === 1 && open[0] === meter) return { choice, refused: 'last-meter' };
      const others = choice.extra.filter(e => !parts.includes(e));
      return { choice: { ...choice, extra: isOut(choice, key) ? others : [...others, ...parts] } };
    }
    if (open.length === 1 && open[0] === meter) return { choice, refused: 'last-meter' };
    const next = open.includes(meter) ? open.filter(m => m !== meter) : [...open, meter];
    // Meters of deeper layers keep the state they had.
    return { choice: { ...choice, closed: [...choice.closed.filter(m => !own.includes(m)), ...own.filter(m => !next.includes(m))] } };
  }
  const out = !isOut(choice, key);
  if (!out && kind === 'meter' && allMeters.filter(m => isOut(choice, `meter:${m}`)).length === 1) return { choice, refused: 'last-meter' };
  let next = set(choice, key, out);
  // 6/8 is counted in eighths, so it brings them along.
  const also: FindKey | undefined = out && key === 'meter:6/8' && !isOut(next, 'ingredient:eighth') ? 'ingredient:eighth' : undefined;
  if (also) next = set(next, also, true);
  return also ? { choice: next, also } : { choice: next };
}
function set(choice: Choice, key: FindKey, out: boolean): Choice {
  if (choice.track === 'custom') return { ...choice, custom: { ...choice.custom!, out: unoKeys.filter(k => k === key ? out : isOut(choice, k)) } };
  const mix = { ...choice.mix };
  if (out === layerOf(key) <= choice.depth.uno) delete mix[key]; else mix[key] = out;
  return { ...choice, mix };
}

/** The generator settings for a choice. They may still have a generationIssue. */
export function settingsOf(choice: Choice): GenerationSettings {
  if (choice.track === 'custom') return { measures: choice.measures, ...elements(choice) };
  const definition = choice.track === 'uil' ? teachingPresets[uilLevel(choice) - 1]! : unoPresets[choice.depth.uno - 1]!;
  // Every level fills four measures. The real length is checked afterwards, so a short one can be explained.
  const applied = applyTeachingPreset({ ...definition.recommended, measures: 4 }, definition, undefined, choice.scope);
  if (!applied.supported) throw new Error(applied.reasons.join(' '));
  const level = { ...applied.settings, measures: choice.measures };
  level.sixteenthPatterns = selectedSixteenthPatterns(level);
  if (!isMixed(choice)) return choice.track === 'uil' ? { ...level, meters: uilMeters(uilLevel(choice)).filter(m => openMeters(choice).includes(m)) } : level;
  // A UIL mix leaves the official figure rules behind, as Custom always has.
  return customizeTeachingPreset({ ...level, ...elements(choice) });
}
/** Exactly what is dug out, as settings. */
function elements(choice: Choice) {
  const out = (kind: string, id: string) => isOut(choice, `${kind}:${id}` as FindKey);
  const patterns = sixteenthPatterns.filter(p => out('pattern', p.id)).map(p => p.id);
  return {
    ingredients: ingredients.filter(i => i.id === 'sixteenth' ? patterns.length : i.id === 'dotted-eighth' ? patterns.includes('dotted-8-16') : out('ingredient', i.id)).map(i => i.id),
    sixteenthPatterns: patterns, meters: allMeters.filter(m => out('meter', m)),
    ties: out('rule', 'ties'), syncopation: out('rule', 'syncopation'), allowUnintuitiveNotation: out('rule', 'allowUnintuitiveNotation'),
  };
}
/** Why Start is off, in the student's words. */
export function problemWith(choice: Choice, settings = settingsOf(choice)): string {
  if (!generationIssue(settings)) return '';
  const enough = [1, 2, 3, 4].find(measures => !generationIssue({ ...settings, measures }));
  return enough ? `${choice.track === 'custom' ? 'This mix' : levelName(choice)} needs at least ${enough} measures.` : 'Not enough notes to fill every measure.';
}

/** Open the hole at saved settings. A mix without a level of its own opens in Custom. */
export function choiceFrom(settings: GenerationSettings, counting: CountingPreferences, mode: Choice['mode']): Choice {
  const base: Choice = { ...newcomer(counting, mode), measures: settings.measures };
  const identity = settings.teachingPreset, uil = teachingPresets.findIndex(p => p.id === identity?.id) + 1;
  const patterns = selectedSixteenthPatterns(settings), meters = settings.meters ?? [settings.meter ?? '4/4'];
  const holds = (key: FindKey) => {
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    return kind === 'ingredient' ? settings.ingredients.some(i => i === id) : kind === 'pattern' ? patterns.some(p => p === id)
      : kind === 'meter' ? meters.some(m => m === id) : Boolean(settings[id as Rule]);
  };
  if (uil) {
    const depth = uilLayers.findIndex(layer => (layer.levels as readonly number[]).includes(uil)) + 1;
    const level: Choice = { ...base, track: 'uil', depth: { ...base.depth, uil: depth }, first: uil === 2 ? 2 : 1, scope: identity!.scope ?? 'general',
      closed: uilMeters(uil).filter(m => !meters.includes(m)) };
    if (!identity!.customized) return level;
    // A level with more in it. One with notes taken out is a mix of its own.
    const own = uilElements(uil, level.scope), mixed = { ...level, extra: unoKeys.filter(key => holds(key) && !own.has(key)) };
    if (mixed.extra.length && [...own].every(key => key.startsWith('meter:') || holds(key))) return mixed;
  }
  const level = unoPresets.findIndex(p => p.id === identity?.id) + 1;
  if (!level) { const out = unoKeys.filter(holds); return { ...base, track: 'custom', custom: { out, from: out, saved: true } }; }
  const mix = Object.fromEntries(unoKeys.filter(key => holds(key) !== layerOf(key) <= level).map(key => [key, holds(key)]));
  return { ...base, depth: { ...base.depth, uno: level }, mix };
}
const ordered = (value: unknown): string => JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
export const sameCounting = (a: CountingPreferences, b: CountingPreferences): boolean => ordered(captureCountingPreferences(a)) === ordered(captureCountingPreferences(b));
/** Whether two choices ask for the same exercise. Ground dug on the other track does not count. */
export const sameChoice = (a: Choice, b: Choice): boolean => a.mode === b.mode && sameCounting(a.counting, b.counting) && ordered(settingsOf(a)) === ordered(settingsOf(b));
