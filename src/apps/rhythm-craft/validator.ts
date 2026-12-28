import { names as brandNames } from '../../shared/brand/names.ts';
import { add, compare, fraction } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import type { RhythmScore } from '../../music/score.ts';
import {
  formatBeatPosition,
  placedEventDuration,
  totalRemainingPieces,
  type ArticulationMark,
  type CraftPuzzle,
  type DynamicMark,
  type MaterialCounts,
  type EventExpression,
  type PlacedEvent,
  type WorkspaceState,
} from './model.ts';

export type ValidationMode = 'exact' | 'equivalent';

/** Melodic puzzles tell apart `onset`, `duration`, `rest` and `pitch`. See ./melody-check.ts. */
export type MismatchKind = 'rhythm' | 'dot' | 'tie' | 'dynamic' | 'articulation' | 'onset' | 'duration' | 'rest' | 'pitch';

export interface SectionMismatch {
  readonly measure: number;
  readonly start: Fraction;
  readonly end: Fraction;
  readonly kind: MismatchKind;
  readonly message: string;
}

export interface ValidationResult {
  readonly ok: boolean;
  readonly earned: MaterialCounts;
  readonly unplacedCount: number;
  readonly measureOk: readonly [boolean, boolean];
  readonly mismatches: readonly SectionMismatch[];
  readonly summary: string;
}

export interface EffectiveAttack {
  readonly start: Fraction;
  readonly duration: Fraction;
  readonly dynamic?: DynamicMark;
  readonly articulation?: ArticulationMark;
}

/**
 * Derive sounding attacks with inherited active dynamics and articulations.
 * Provides a clean seam for future musical-equivalence validation (MVP+).
 */
export function buildEffectiveTimeline(
  score: RhythmScore,
  expressions: Readonly<Record<string, EventExpression>>,
): readonly EffectiveAttack[] {
  const derived = deriveScore(score);
  let activeDynamic: DynamicMark | undefined;
  return derived.attacks.map(attack => {
    const first = attack.sources[0]!;
    const expr = expressions[first.source.id];
    if (expr?.dynamic) activeDynamic = expr.dynamic;
    return {
      start: attack.start,
      duration: attack.duration,
      ...(activeDynamic ? { dynamic: activeDynamic } : {}),
      ...(expr?.articulation ? { articulation: expr.articulation } : {}),
    };
  });
}

export interface PuzzleValidator {
  readonly mode: ValidationMode;
  validate(puzzle: CraftPuzzle, workspace: WorkspaceState): ValidationResult;
}

const kindLabel: Record<MismatchKind, string> = {
  rhythm: 'rhythm',
  dot: 'dots',
  tie: 'ties',
  dynamic: 'dynamics',
  articulation: 'articulations',
  onset: 'rhythm',
  duration: 'rhythm',
  rest: 'rhythm',
  pitch: 'pitches',
};

function describeMismatches(mismatches: readonly SectionMismatch[]): string {
  const bars = [0, 1].filter(m => mismatches.some(item => item.measure === m));
  const kinds = [...new Set(mismatches.map(item => kindLabel[item.kind]))];
  const barText = bars.map(m => `Measure ${m + 1}`).join(' and ');
  return `Not quite yet — check ${barText} (${kinds.join(', ')}) and try again.`;
}

export const exactValidator: PuzzleValidator = {
  mode: 'exact',
  validate(puzzle: CraftPuzzle, workspace: WorkspaceState): ValidationResult {
    const unplacedCount = totalRemainingPieces(puzzle, workspace);
    const earned = { structure: 0, detail: 0, connectors: 0, decor: 0 };
    const derived = deriveScore(puzzle.score);
    const studentTieOut = new Map(workspace.ties.map(t => [t.fromId, t.toId]));
    const tieTargets = new Map(derived.symbols.map((symbol, i) => [symbol.source.id, derived.symbols[i + 1]]));
    const mismatches: SectionMismatch[] = [];

    for (let m = 0; m < puzzle.score.measures.length; m++) {
      const targetBar = puzzle.score.measures[m]!;
      const barLen = fraction(targetBar.meter[0], targetBar.meter[1]);
      const targetSymbols = derived.symbols.filter(s => s.measure === m);
      const studentEvents = workspace.events
        .filter(e => e.measure === m)
        .sort((a, b) => compare(a.start, b.start));

      const matchedStudentIds = new Set<string>();

      for (const ts of targetSymbols) {
        const match: PlacedEvent | undefined = studentEvents.find(
          e => compare(e.start, ts.localStart) === 0,
        );
        const tsEnd = add(ts.localStart, ts.duration);
        const posLabel = formatBeatPosition(m, ts.localStart, puzzle.meter);

        if (!match || match.kind !== ts.source.kind || match.type !== ts.source.type) {
          mismatches.push({
            measure: m,
            start: ts.localStart,
            end: tsEnd,
            kind: 'rhythm',
            message: `${posLabel}: expected a ${ts.source.type} ${ts.source.kind}.`,
          });
          continue;
        }

        matchedStudentIds.add(match.id);

        if (match.kind === 'note') earned.structure++;
        else earned.detail++;
        if (match.dots === ts.source.dots) earned.connectors += match.dots;

        if (match.dots !== ts.source.dots) {
          mismatches.push({
            measure: m,
            start: ts.localStart,
            end: tsEnd,
            kind: 'dot',
            message: `${posLabel}: ${ts.source.dots ? 'missing dot' : 'unexpected dot'}.`,
          });
        }

        const tiedTo = studentTieOut.get(match.id);
        const next = tieTargets.get(ts.source.id);
        const correctTie = ts.source.tieNext && tiedTo !== undefined && next && workspace.events.some(e =>
          e.id === tiedTo && e.measure === next.measure && compare(e.start, next.localStart) === 0 &&
          e.kind === next.source.kind && e.type === next.source.type,
        );
        if (correctTie) earned.connectors++;
        if (ts.source.tieNext ? !correctTie : tiedTo !== undefined) {
          mismatches.push({
            measure: m,
            start: ts.localStart,
            end: tsEnd,
            kind: 'tie',
            message: `${posLabel}: ${ts.source.tieNext ? 'missing tie to next note' : 'unexpected tie'}.`,
          });
        }

        const targetExpr = puzzle.expressions[ts.source.id];
        const targetDynamic = targetExpr?.dynamic;
        if (targetDynamic && match.dynamic === targetDynamic) earned.decor++;
        if (match.dynamic !== targetDynamic) {
          mismatches.push({
            measure: m,
            start: ts.localStart,
            end: tsEnd,
            kind: 'dynamic',
            message: `${posLabel}: ${targetDynamic ? `expected dynamic ${targetDynamic}` : 'unexpected dynamic marking'}.`,
          });
        }

        const targetArt = targetExpr?.articulation;
        if (targetArt && match.articulation === targetArt) earned.decor++;
        if (match.articulation !== targetArt) {
          mismatches.push({
            measure: m,
            start: ts.localStart,
            end: tsEnd,
            kind: 'articulation',
            message: `${posLabel}: ${targetArt ? `expected ${targetArt}` : 'unexpected articulation'}.`,
          });
        }
      }

      for (const extra of studentEvents) {
        if (matchedStudentIds.has(extra.id)) continue;
        const extraEnd = add(extra.start, placedEventDuration(extra));
        const alreadyHighlighted = mismatches.some(
          x => x.measure === m && compare(x.start, extraEnd) < 0 && compare(extra.start, x.end) < 0,
        );
        if (!alreadyHighlighted) {
          mismatches.push({
            measure: m,
            start: extra.start,
            end: extraEnd,
            kind: 'rhythm',
            message: `${formatBeatPosition(m, extra.start, puzzle.meter)}: ${extra.type} ${extra.kind} does not match the blueprint.`,
          });
        }
      }

      const filled = studentEvents.reduce(
        (sum, e) => add(sum, placedEventDuration(e)),
        fraction(0),
      );
      if (compare(filled, barLen) !== 0 && !mismatches.some(x => x.measure === m)) {
        mismatches.push({
          measure: m,
          start: fraction(0),
          end: barLen,
          kind: 'rhythm',
          message: `Measure ${m + 1} is not filled completely.`,
        });
      }
    }

    const m0Ok = !mismatches.some(x => x.measure === 0);
    const m1Ok = !mismatches.some(x => x.measure === 1);
    const ok = mismatches.length === 0 && unplacedCount === 0;
    return {
      ok,
      earned,
      unplacedCount,
      measureOk: [m0Ok, m1Ok],
      mismatches,
      summary: ok ? `Blueprint matched! ${brandNames.character} approves the build.` : describeMismatches(mismatches),
    };
  },
};

export function validatePuzzle(
  puzzle: CraftPuzzle,
  workspace: WorkspaceState,
  mode: ValidationMode = 'exact',
): ValidationResult {
  if (mode === 'exact') return exactValidator.validate(puzzle, workspace);
  // Future 'equivalent' mode can evaluate buildEffectiveTimeline equality here.
  return exactValidator.validate(puzzle, workspace);
}
