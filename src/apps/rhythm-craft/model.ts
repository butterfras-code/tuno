import { add, compare, divide, fraction } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import type { RhythmScore } from '../../music/score.ts';
import { writtenDuration } from '../../music/written.ts';
import type { WrittenType } from '../../music/written.ts';
import type { SpelledPitch } from '../tunotes/domain/notation.ts';
import type { InstrumentScope } from '../rhythm-walk/shared/figures.ts';
import type { GenerationSettings } from '../rhythm-walk/shared/generation.ts';
import type { CountMeter } from '../rhythm-walk/shared/meter.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import type { CraftMelody } from './melody.ts';

export type DynamicMark = 'p' | 'mp' | 'mf' | 'f';
export type ArticulationMark = 'accent' | 'staccato';

export interface EventExpression {
  readonly dynamic?: DynamicMark;
  readonly articulation?: ArticulationMark;
}

export type CraftPresetId =
  | 'uno-1'
  | 'uno-2'
  | 'uno-3'
  | 'uno-4'
  | 'uno-5'
  | 'uil-1'
  | 'uil-2'
  | 'uil-3'
  | 'uil-4';

export type CraftMeterChoice = 'auto' | CountMeter;

export interface CraftElementsConfig {
  readonly notes: true;
  readonly rests: boolean;
  readonly dots: boolean;
  readonly ties: boolean;
  readonly dynamics: boolean;
  readonly articulations: boolean;
}

export interface CraftConfig {
  readonly presetId: CraftPresetId;
  readonly meter: CraftMeterChoice;
  readonly elements: CraftElementsConfig;
  readonly scope?: InstrumentScope;
  readonly generation?: GenerationSettings;
}

export type PieceCategory = 'note' | 'rest' | 'modifier' | 'expression';

export type PieceKey =
  | 'note:whole'
  | 'note:half'
  | 'note:quarter'
  | 'note:eighth'
  | 'note:16th'
  | 'rest:whole'
  | 'rest:half'
  | 'rest:quarter'
  | 'rest:eighth'
  | 'rest:16th'
  | 'mod:dot'
  | 'mod:tie'
  | 'dyn:p'
  | 'dyn:mp'
  | 'dyn:mf'
  | 'dyn:f'
  | 'art:accent'
  | 'art:staccato';

export interface PalettePieceSpec {
  readonly key: PieceKey;
  readonly category: PieceCategory;
  readonly count: number;
}

export interface MaterialCounts {
  readonly structure: number;
  readonly detail: number;
  readonly connectors: number;
  readonly decor: number;
}

export interface CraftPuzzle {
  readonly id: string;
  readonly config: CraftConfig;
  readonly score: RhythmScore;
  readonly meter: CountMeter;
  readonly expressions: Readonly<Record<string, EventExpression>>;
  readonly pieces: readonly PalettePieceSpec[];
  readonly reward: MaterialCounts;
  readonly snapStep: Fraction;
  /** Written pitches from the student's note range. Only melodic mode sets it. */
  readonly melody?: CraftMelody;
}

export interface PlacedEvent {
  readonly id: string;
  readonly measure: number;
  readonly start: Fraction;
  readonly kind: 'note' | 'rest';
  readonly type: WrittenType;
  readonly dots: 0 | 1;
  /** Written pitch. Every note has one in melodic mode; rests and rhythm-only notes never do. */
  readonly pitch?: SpelledPitch;
  readonly articulation?: ArticulationMark;
  readonly dynamic?: DynamicMark;
}

export interface PlacedTie {
  readonly id: string;
  readonly fromId: string;
  readonly toId: string;
}

export interface WorkspaceState {
  readonly events: readonly PlacedEvent[];
  readonly ties: readonly PlacedTie[];
  readonly nextId: number;
}

export const pieceOrder: readonly PieceKey[] = [
  'note:whole',
  'note:half',
  'note:quarter',
  'note:eighth',
  'note:16th',
  'rest:whole',
  'rest:half',
  'rest:quarter',
  'rest:eighth',
  'rest:16th',
  'mod:dot',
  'mod:tie',
  'dyn:p',
  'dyn:mp',
  'dyn:mf',
  'dyn:f',
  'art:accent',
  'art:staccato',
];

export const dynamicLevels: readonly DynamicMark[] = ['p', 'mp', 'mf', 'f'];
export const articulationMarks: readonly ArticulationMark[] = ['accent', 'staccato'];

export function pieceCategory(key: PieceKey): PieceCategory {
  if (key.startsWith('note:')) return 'note';
  if (key.startsWith('rest:')) return 'rest';
  if (key.startsWith('mod:')) return 'modifier';
  return 'expression';
}

export function eventPieceKey(kind: 'note' | 'rest', type: WrittenType): PieceKey {
  return `${kind}:${type}` as PieceKey;
}

export function placedEventDuration(event: Pick<PlacedEvent, 'type' | 'dots'>): Fraction {
  return writtenDuration(event.type, event.dots);
}

export function snapStepForScore(score: RhythmScore): Fraction {
  const firstMeter = score.measures[0]?.meter ?? [4, 4];
  const meterId = `${firstMeter[0]}/${firstMeter[1]}` as CountMeter;
  const allNotes = score.measures.flatMap(m => m.notes);
  if (allNotes.some(n => n.type === '16th' || (n.type === 'eighth' && n.dots > 0))) {
    return fraction(1, 16);
  }
  if (meterId === '6/8' || allNotes.some(n => n.type === 'eighth' || (n.type === 'quarter' && n.dots > 0))) {
    return fraction(1, 8);
  }
  return fraction(1, 4);
}

export function pieceSpecsFromPuzzle(
  score: RhythmScore,
  expressions: Readonly<Record<string, EventExpression>>,
): readonly PalettePieceSpec[] {
  const counts = new Map<PieceKey, number>();
  const bump = (key: PieceKey) => counts.set(key, (counts.get(key) ?? 0) + 1);
  const derived = deriveScore(score);
  for (const sym of derived.symbols) {
    bump(eventPieceKey(sym.source.kind, sym.source.type));
    for (let d = 0; d < sym.source.dots; d++) bump('mod:dot');
    if (sym.source.tieNext) bump('mod:tie');
    const expr = expressions[sym.source.id];
    if (expr?.dynamic) bump(`dyn:${expr.dynamic}` as PieceKey);
    if (expr?.articulation) bump(`art:${expr.articulation}` as PieceKey);
  }
  return pieceOrder
    .filter(key => (counts.get(key) ?? 0) > 0)
    .map(key => ({ key, category: pieceCategory(key), count: counts.get(key)! }));
}

export function materialRewardForPieces(pieces: readonly PalettePieceSpec[]): MaterialCounts {
  let structure = 0;
  let detail = 0;
  let connectors = 0;
  let decor = 0;
  for (const spec of pieces) {
    if (spec.category === 'note') structure += spec.count;
    else if (spec.category === 'rest') detail += spec.count;
    else if (spec.category === 'modifier') connectors += spec.count;
    else decor += spec.count;
  }
  return { structure, detail, connectors, decor };
}

export function createEmptyWorkspace(): WorkspaceState {
  return { events: [], ties: [], nextId: 1 };
}

export function remainingPieceCounts(
  puzzle: CraftPuzzle,
  workspace: WorkspaceState,
): Record<PieceKey, number> {
  const remaining = Object.fromEntries(pieceOrder.map(k => [k, 0])) as Record<PieceKey, number>;
  for (const spec of puzzle.pieces) remaining[spec.key] = spec.count;
  for (const event of workspace.events) {
    const baseKey = eventPieceKey(event.kind, event.type);
    remaining[baseKey] = remaining[baseKey] - 1;
    if (event.dots === 1) remaining['mod:dot'] = remaining['mod:dot'] - 1;
    if (event.dynamic) {
      const dk = `dyn:${event.dynamic}` as PieceKey;
      remaining[dk] = remaining[dk] - 1;
    }
    if (event.articulation) {
      const ak = `art:${event.articulation}` as PieceKey;
      remaining[ak] = remaining[ak] - 1;
    }
  }
  remaining['mod:tie'] = remaining['mod:tie'] - workspace.ties.length;
  return remaining;
}

export function totalRemainingPieces(puzzle: CraftPuzzle, workspace: WorkspaceState): number {
  const counts = remainingPieceCounts(puzzle, workspace);
  return Object.values(counts).reduce((sum, n) => sum + Math.max(0, n), 0);
}

export function measureOffset(score: RhythmScore, measureIndex: number): Fraction {
  let offset = fraction(0);
  for (let i = 0; i < measureIndex; i++) {
    const m = score.measures[i]!;
    offset = add(offset, fraction(m.meter[0], m.meter[1]));
  }
  return offset;
}

export function snapPositionsForMeasure(meter: CountMeter, step: Fraction): readonly Fraction[] {
  const length = meterPolicy(meter).length;
  const positions: Fraction[] = [];
  for (let pos = fraction(0); compare(pos, length) < 0; pos = add(pos, step)) {
    positions.push(pos);
  }
  return positions;
}

export function formatBeatPosition(measure: number, start: Fraction, meter: CountMeter): string {
  const mNum = measure + 1;
  if (meter === '6/8') {
    const eighth = divide(start, fraction(1, 8));
    if (eighth[1] === 1) return `Measure ${mNum}, Count ${eighth[0] + 1}`;
    return `Measure ${mNum}, Beat ${Math.floor(eighth[0] / eighth[1] / 3) + 1}`;
  }
  const sixteenths = divide(start, fraction(1, 16));
  if (sixteenths[1] === 1) {
    const s = sixteenths[0];
    const beat = Math.floor(s / 4) + 1;
    const sub = s % 4;
    const suffix = sub === 0 ? '' : sub === 1 ? ' e' : sub === 2 ? ' &' : ' a';
    return `Measure ${mNum}, Beat ${beat}${suffix}`;
  }
  const beats = divide(start, fraction(1, 4));
  return `Measure ${mNum}, Beat ${Math.floor(beats[0] / beats[1]) + 1}`;
}
