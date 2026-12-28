import { ingredients, sixteenthPatterns } from '../shared/generation.ts';
import type { IngredientId, SixteenthPatternId } from '../shared/generation.ts';
import { profileFigures, rhythmFigures } from '../shared/figures.ts';
import type { FigureId, InstrumentScope } from '../shared/figures.ts';
import { teachingPresets, unoPresets } from '../shared/teaching-presets.ts';
import type { CountMeter } from '../shared/meter.ts';
import type { RhythmEvent } from '../../../music/measure.ts';

/** What lies in each layer. Read from the level definitions, so the ground always matches the levels. */
export type Track = 'uno' | 'uil';
/** The three ways to choose: two families of levels, and a mix with no level. */
export type Way = Track | 'custom';
export type Rule = 'ties' | 'syncopation' | 'allowUnintuitiveNotation';
/** Something in the ground. A UIL level's own figures are fixed. Everything else can be dug out or buried. */
export type Find =
  | { kind: 'ingredient'; id: IngredientId; name: string }
  | { kind: 'pattern'; id: SixteenthPatternId; name: string }
  | { kind: 'rule'; id: Rule; name: string }
  | { kind: 'meter'; id: CountMeter; name: string }
  | { kind: 'figure'; id: FigureId; name: string };
export type FindKey = `${Find['kind']}:${string}`;
export const keyOf = (find: Find): FindKey => `${find.kind}:${find.id}`;
export interface Layer {
  label: string;
  /** Finds in lines. The sixteenth patterns have a line of their own. */
  lines: readonly (readonly Find[])[];
}

const meterOrder: readonly CountMeter[] = ['4/4', '2/4', '3/4', '6/8'];
const ruleNames: Record<Rule, string> = { ties: 'Ties', syncopation: 'Syncopation', allowUnintuitiveNotation: 'Rests off the beat' };
/** Sixteenths and dotted eighths only sound inside the five patterns, so the patterns stand in for both. */
const inPatterns: readonly IngredientId[] = ['sixteenth', 'dotted-eighth'];

const figureNames: Record<FigureId, string> = {
  QR: 'Quarter rest', RE: 'Eighth rest and eighth note', ER: 'Eighth note and eighth rest', Q: 'Quarter note', H: 'Half note', 'H.': 'Dotted half note',
  W: 'Whole note', EE: 'Two eighth notes', 'Q.E': 'Dotted quarter and eighth note', EQE: 'Eighth, quarter, eighth', 'E.S': 'Dotted eighth and sixteenth',
  ESS: 'Eighth and two sixteenths', SSSS: 'Four sixteenths',
};
export const figureEvents = (id: FigureId): readonly RhythmEvent[] => rhythmFigures[id].events;

const unoFinds: readonly Find[] = [
  ...ingredients.filter(i => !inPatterns.includes(i.id)).map((i): Find => ({ kind: 'ingredient', id: i.id, name: i.label })),
  ...(Object.keys(ruleNames) as Rule[]).map((id): Find => ({ kind: 'rule', id, name: ruleNames[id] })),
  ...meterOrder.map((id): Find => ({ kind: 'meter', id, name: `${id} time` })),
  ...sixteenthPatterns.map((p): Find => ({ kind: 'pattern', id: p.id, name: p.label })),
];
export const unoKeys = unoFinds.map(keyOf);
/** What the finds are, for choosing without levels. The order says nothing about difficulty. */
const groups: readonly { label: string; has: (find: Find) => boolean }[] = [
  { label: 'Notes', has: f => f.kind === 'ingredient' && !/dotted|rest/.test(f.id) },
  { label: 'Dotted notes', has: f => f.kind === 'ingredient' && /dotted/.test(f.id) && !/rest/.test(f.id) },
  { label: 'Rests', has: f => f.kind === 'ingredient' && /rest/.test(f.id) },
  { label: 'Sixteenths', has: f => f.kind === 'pattern' },
  { label: 'Ties and syncopation', has: f => f.kind === 'rule' },
  { label: 'Time signatures', has: f => f.kind === 'meter' },
];
const byLength = ['whole', 'dotted-half', 'half', 'dotted-quarter', 'quarter', 'eighth', 'triplet-eighth', 'sixteenth'];
const lengthOf = (find: Find) => byLength.indexOf(find.id.replace('-rest', ''));
const customGroups: readonly Layer[] = groups.map(({ label, has }) => ({ label, lines: [unoFinds.filter(has).sort((a, b) => lengthOf(a) - lengthOf(b))] }));
export const groupOf = (key: FindKey): number => 1 + customGroups.findIndex(({ lines }) => lines[0]!.some(find => keyOf(find) === key));
function firstLevel(find: Find): number {
  return 1 + unoPresets.findIndex(({ recommended: r }) =>
    find.kind === 'ingredient' ? r.ingredients.includes(find.id)
      : find.kind === 'pattern' ? r.ingredients.includes('sixteenth')
        : find.kind === 'meter' ? r.meters!.includes(find.id)
          : find.kind === 'rule' && Boolean(r[find.id]));
}
const depths = new Map(unoFinds.map(find => [keyOf(find), firstLevel(find)]));
/** The first level of Uno's Choice that includes this find. */
export const layerOf = (key: FindKey): number => depths.get(key)!;

/** UIL I and II use the same figures, so they share a layer. */
export const uilLayers = [{ label: 'UIL I–II', levels: [1, 2] }, { label: 'UIL III', levels: [3] }, { label: 'UIL IV', levels: [4] }] as const;
export const uilMeters = (level: number): readonly CountMeter[] => teachingPresets[level - 1]!.recommended.meters!;

/** What a figure needs when it is mixed in. The rhythms come from the pattern when there is one. */
export function elementsOf(key: FindKey): readonly FindKey[] {
  if (!key.startsWith('figure:')) return [key];
  const id = key.slice(7) as FigureId, events = JSON.stringify(figureEvents(id)), pattern = sixteenthPatterns.find(p => JSON.stringify(p.events) === events);
  if (pattern) return [`pattern:${pattern.id}`];
  const parts = ingredients.filter(i => figureEvents(id).some(e => JSON.stringify(e) === JSON.stringify(i.event))).map((i): FindKey => `ingredient:${i.id}`);
  return id === 'EQE' ? [...parts, 'rule:syncopation'] : parts;
}
const uilFigures = (level: number, scope: InstrumentScope) => profileFigures({ version: 1, level, scope });
/** Everything a UIL level uses, in the same terms as Uno's Choice. */
export const uilElements = (level: number, scope: InstrumentScope): ReadonlySet<FindKey> => new Set([
  ...uilFigures(level, scope).flatMap(id => elementsOf(`figure:${id}`)), ...uilMeters(level).map((m): FindKey => `meter:${m}`)]);
/** The layer where a UIL find lies. What UIL never uses lies below its last level. */
export function uilLayerOf(key: FindKey, scope: InstrumentScope): number {
  const layer = uilLayers.findIndex(({ levels: [level] }) => key.startsWith('figure:') ? uilFigures(level, scope).some(id => key === `figure:${id}`) : uilElements(level, scope).has(key));
  return layer < 0 ? uilLayers.length + 1 : layer + 1;
}
export function layersOf(track: Way, scope: InstrumentScope): readonly Layer[] {
  if (track === 'custom') return customGroups;
  if (track === 'uno') return unoPresets.map((preset, i) => {
    const here = unoFinds.filter(find => layerOf(keyOf(find)) === i + 1);
    return { label: preset.label, lines: [here.filter(f => f.kind !== 'pattern'), here.filter(f => f.kind === 'pattern')].filter(line => line.length) };
  });
  const official = uilLayers.map(({ label, levels }, i): Layer => {
    const above = uilLayers[i - 1]?.levels[0];
    const known = above ? uilFigures(above, scope) : [], knownMeters = above ? uilMeters(above) : [];
    return { label, lines: [[
      ...uilFigures(levels[0], scope).filter(id => !known.includes(id)).map((id): Find => ({ kind: 'figure', id, name: figureNames[id] })),
      ...meterOrder.filter(m => uilMeters(levels[0]).includes(m) && !knownMeters.includes(m)).map((id): Find => ({ kind: 'meter', id, name: `${id} time` })),
    ]] };
  });
  const extras = unoFinds.filter(find => uilLayerOf(keyOf(find), scope) > uilLayers.length);
  return [...official, { label: 'Extras', lines: [extras.filter(f => f.kind !== 'pattern'), extras.filter(f => f.kind === 'pattern')] }];
}
