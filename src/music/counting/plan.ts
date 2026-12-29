import { add, compare, divide, fraction, multiply, subtract } from '../fraction.ts';
import type { Fraction } from '../fraction.ts';
import { createScore, deriveScore } from '../score.ts';
import type { RhythmScore, ScoreSymbol } from '../score.ts';
import { immutable, writtenDenominators } from '../written.ts';
import { captureCountingPreferences, defaultCountingPreferences } from './preferences.ts';
import type { CountingPreferences } from './preferences.ts';
import { countAt } from './vocabulary.ts';
import type { CountToken } from './vocabulary.ts';
export type CountId = `count:${number}:${number}/${number}`;
export type UnitId = `unit:${string}`;
export type CountReason = 'attack' | 'rest-onset' | 'long-note' | 'written-dot' | 'tied-eighths' | 'tied-sixteenth';
export interface CountPosition {
  readonly id: CountId;
  readonly position: Fraction;
  readonly localPosition: Fraction;
  readonly measure: number;
  readonly symbolId: string;
  readonly unitId: UnitId;
  readonly expectedToken: CountToken;
  readonly label: string;
  readonly reasons: readonly CountReason[];
}
export interface NotationSymbol extends ScoreSymbol {
  readonly unitId: UnitId | null;
  readonly counts: readonly CountPosition[];
}
export interface InferredUnit {
  readonly id: UnitId;
  readonly symbolIds: readonly string[];
  readonly start: Fraction;
  readonly end: Fraction;
  readonly duration: Fraction;
  readonly counts: readonly CountPosition[];
  readonly expectedRest: boolean;
  readonly restApplicable: boolean;
  readonly durationApplicable: boolean;
}
export interface CountingPlan {
  readonly source: RhythmScore;
  readonly preferences: CountingPreferences;
  readonly symbols: readonly NotationSymbol[];
  readonly units: readonly InferredUnit[];
  /** This is both the required and the available input set. */
  readonly counts: readonly CountPosition[];
  readonly subdivisionSymbolIds: readonly string[];
}
function assertCountingCapability(source: RhythmScore, symbols: readonly ScoreSymbol[]) {
  for (const s of symbols) {
    const n = s.source, compound = source.measures[s.measure]!.meter[1] === 8;
    const triplet = n.timeModification;
    if (n.dots > 1 || (n.type === 'whole' && (n.dots || source.measures[s.measure]!.meter[0] !== 4)) ||
        (n.type === '16th' && (compound || n.dots)) || (n.type === 'eighth' && n.dots && (compound || n.kind === 'rest')) ||
        (compound && n.type === 'half' && n.dots !== 1) ||
        (!compound && n.type === 'half' && n.dots && n.kind === 'rest') ||
        (triplet && (compound || n.type !== 'eighth' || n.dots || n.kind === 'rest' || triplet[0] !== 3 || triplet[1] !== 2 || n.tieNext || s.tiedToPrevious))) throw new Error(`Unsupported counting notation: ${n.id}`);
    if (s.tupletGroup === n.id && divide(s.localStart, fraction(1, 4))[1] !== 1) throw new Error('Counting triplets must start on quarter beats.');
    if (s.tiedToPrevious) {
      const prev = symbols[symbols.indexOf(s) - 1]!;
      if (source.measures[prev.measure]!.meter.join('/') !== source.measures[s.measure]!.meter.join('/')) throw new Error('Mixed-meter counting tie chains are unsupported.');
    }
  }
}
/**
 * Teaching choices, not a formula to extend (counting-schemes-spec.md, decision 6): in simple meters, on a beat,
 * quarters and eighths tied to a dotted quarter's length, a dotted quarter tied to an eighth, and a dotted eighth
 * tied to a sixteenth.
 */
function taughtTie(members: readonly ScoreSymbol[], compound: boolean): 'tied-eighths' | 'tied-sixteenth' | null {
  const first = members[0]!, notes = members.map(s => s.source);
  if (compound || notes.length < 2 || divide(first.localStart, fraction(1, 4))[1] !== 1) return null;
  if (notes.length === 2 && notes[0]!.dots === 1 && !notes[1]!.dots) {
    if (notes[0]!.type === 'quarter' && notes[1]!.type === 'eighth') return 'tied-eighths';
    if (notes[0]!.type === 'eighth' && notes[1]!.type === '16th') return 'tied-sixteenth';
  }
  return notes.every(n => !n.dots && (n.type === 'quarter' || n.type === 'eighth')) &&
    compare(subtract(members.at(-1)!.end, first.start), fraction(3, 8)) === 0 ? 'tied-eighths' : null;
}
/** Only rule interpreter. Single bars are simply one-element passages. */
export function buildCountingPlan(input: RhythmScore, preferences: CountingPreferences = defaultCountingPreferences): CountingPlan {
  const source = createScore(input), prefs = captureCountingPreferences(preferences);
  const derived = deriveScore(source);
  assertCountingCapability(source, derived.symbols);
  const groups: ScoreSymbol[][] = [];
  for (const symbol of derived.symbols) {
    if (symbol.source.kind === 'rest' && !prefs.includeRests) continue;
    if (symbol.tiedToPrevious) groups.at(-1)!.push(symbol);
    else groups.push([symbol]);
  }
  const counts: CountPosition[] = [], units: InferredUnit[] = [], marked = new Set<string>();
  for (const members of groups) {
    const first = members[0]!, last = members.at(-1)!;
    const id: UnitId = `unit:${first.source.id}`, duration = subtract(last.end, first.start);
    const pulse = source.measures[first.measure]!.meter[1] === 8 ? fraction(3, 8) : fraction(1, 4);
    const positions = new Map<string, { position: Fraction; reasons: Set<CountReason> }>();
    const include = (position: Fraction, reason: CountReason) => {
      const key = position.join('/'), item = positions.get(key) ?? { position, reasons: new Set<CountReason>() };
      item.reasons.add(reason); positions.set(key, item);
    };
    const rest = first.source.kind === 'rest';
    include(first.start, rest ? 'rest-onset' : 'attack');
    if (prefs.dotted) for (const member of members) {
      const n = member.source, compound = source.measures[member.measure]!.meter[1] === 8;
      if (n.dots !== 1 || (compound && n.type !== 'quarter')) continue;
      marked.add(n.id);
      const step = fraction(1, writtenDenominators[n.type] * 2);
      for (let p = member.start; compare(p, member.end) < 0; p = add(p, step)) include(p, 'written-dot');
    }
    const taught = taughtTie(members, source.measures[first.measure]!.meter[1] === 8);
    // Without dotted subdivision each tied note shows its own count. The dotted eighth and sixteenth fill one beat,
    // so they show its two halves, 1 &.
    if (taught && !prefs.dotted && prefs.longNotes) {
      if (taught === 'tied-sixteenth') include(add(first.start, fraction(1, 8)), taught);
      else members.forEach(s => include(s.start, taught));
    }
    if (taught && prefs.dotted) {
      members.forEach(s => marked.add(s.source.id));
      for (let p = first.start; compare(p, last.end) < 0; p = add(p, fraction(1, taught === 'tied-sixteenth' ? 16 : 8))) include(p, taught);
    }
    if (prefs.longNotes && compare(duration, multiply(pulse, fraction(2))) >= 0) {
      for (let p = add(first.start, pulse); compare(p, last.end) < 0; p = add(p, pulse)) {
        const member = members.find(s => compare(p, s.start) >= 0 && compare(p, s.end) < 0)!;
        // A depicted dotted subdivision owns its member's internal counts.
        // Retain overlapping reasons, but do not insert a competing pulse grid.
        if (!marked.has(member.source.id) || positions.has(p.join('/'))) include(p, 'long-note');
      }
    }
    if (prefs.longNotes && compare(duration, multiply(pulse, fraction(2))) >= 0) members.forEach(s => marked.add(s.source.id));
    const unitCounts: CountPosition[] = [...positions.values()].sort((a, b) => compare(a.position, b.position)).map(({ position, reasons }) => {
      const symbol = members.find(s => compare(position, s.start) >= 0 && compare(position, s.end) < 0)!;
      const localPosition = add(symbol.localStart, subtract(position, symbol.start));
      const compound = source.measures[symbol.measure]!.meter[1] === 8;
      const expectedToken = countAt(localPosition, compound, prefs.vocabulary, !!symbol.source.timeModification);
      if (!expectedToken) throw new Error('Unsupported counting position.');
      const countId: CountId = `count:${symbol.measure}:${localPosition[0]}/${localPosition[1]}`;
      const beat = divide(localPosition, fraction(1, compound ? 8 : 4));
      return { id: countId, position, localPosition, measure: symbol.measure, symbolId: symbol.source.id, unitId: id, expectedToken,
        label: `Measure ${symbol.measure + 1}, ${compound ? 'count' : 'beat'} ${Math.floor(beat[0] / beat[1]) + 1}, offset ${localPosition.join('/')} whole notes`, reasons: [...reasons].sort() };
    });
    counts.push(...unitCounts);
    units.push({ id, symbolIds: members.map(s => s.source.id), start: first.start, end: last.end, duration, counts: unitCounts, expectedRest: rest, restApplicable: prefs.includeRests,
      durationApplicable: unitCounts.length > 1 && (prefs.showDurationLine || prefs.internalAppearance !== 'unchanged') });
  }
  const symbols = derived.symbols.map(s => ({ ...s, unitId: units.find(u => u.symbolIds.includes(s.source.id))?.id ?? null, counts: counts.filter(c => c.symbolId === s.source.id) }));
  return immutable({ source, preferences: prefs, symbols, counts, units, subdivisionSymbolIds: [...marked] });
}
