import { add, compare, divide, fraction, subtract } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import type { WrittenType } from '../../music/written.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import {
  eventPieceKey,
  measureOffset,
  placedEventDuration,
  remainingPieceCounts,
  type ArticulationMark,
  type CraftPuzzle,
  type DynamicMark,
  type PieceKey,
  type PlacedEvent,
  type PlacedTie,
  type WorkspaceState,
} from './model.ts';

export type WorkspaceMutationResult =
  | { readonly ok: true; readonly state: WorkspaceState }
  | { readonly ok: false; readonly reason: string };

export interface AdjacentTiePair {
  readonly from: PlacedEvent;
  readonly to: PlacedEvent;
  readonly crossBar: boolean;
  readonly alreadyTied: boolean;
  readonly existingTieId?: string;
}

function measureLengthOf(puzzle: CraftPuzzle, measure: number): Fraction {
  const m = puzzle.score.measures[measure];
  if (!m) return meterPolicy(puzzle.meter).length;
  return fraction(m.meter[0], m.meter[1]);
}

function overlaps(
  aStart: Fraction,
  aEnd: Fraction,
  bStart: Fraction,
  bEnd: Fraction,
): boolean {
  return compare(aStart, bEnd) < 0 && compare(bStart, aEnd) < 0;
}

function pruneInvalidTies(
  events: readonly PlacedEvent[],
  ties: readonly PlacedTie[],
  puzzle: CraftPuzzle,
): readonly PlacedTie[] {
  const byId = new Map(events.map(e => [e.id, e]));
  const sorted = [...events].sort((a, b) =>
    a.measure !== b.measure ? a.measure - b.measure : compare(a.start, b.start),
  );
  const nextById = new Map<string, PlacedEvent>();
  for (let i = 0; i < sorted.length - 1; i++) {
    nextById.set(sorted[i]!.id, sorted[i + 1]!);
  }

  return ties.filter(tie => {
    const from = byId.get(tie.fromId);
    const to = byId.get(tie.toId);
    if (!from || !to) return false;
    if (from.kind !== 'note' || to.kind !== 'note') return false;
    if (nextById.get(from.id)?.id !== to.id) return false;
    const fromEnd = add(measureOffset(puzzle.score, from.measure), add(from.start, placedEventDuration(from)));
    const toStart = add(measureOffset(puzzle.score, to.measure), to.start);
    return compare(fromEnd, toStart) === 0;
  });
}

export function canPlaceEvent(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  kind: 'note' | 'rest',
  type: WrittenType,
  measure: number,
  start: Fraction,
  ignoreEventId?: string,
  dots: 0 | 1 = 0,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (measure < 0 || measure >= puzzle.score.measures.length) {
    return { ok: false, reason: 'Choose Measure 1 or Measure 2.' };
  }
  if (!ignoreEventId) {
    const remaining = remainingPieceCounts(puzzle, state);
    const key = eventPieceKey(kind, type);
    if ((remaining[key] ?? 0) <= 0) {
      return { ok: false, reason: 'All pieces of that type are already placed.' };
    }
  }
  const dur = placedEventDuration({ type, dots });
  const end = add(start, dur);
  const barLen = measureLengthOf(puzzle, measure);
  if (compare(start, fraction(0)) < 0 || compare(end, barLen) > 0) {
    return { ok: false, reason: 'That piece extends past the barline.' };
  }
  for (const other of state.events) {
    if (other.id === ignoreEventId || other.measure !== measure) continue;
    const otherEnd = add(other.start, placedEventDuration(other));
    if (overlaps(start, end, other.start, otherEnd)) {
      return { ok: false, reason: 'That spot already has a piece in the way.' };
    }
  }
  return { ok: true };
}

export function placeEvent(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  kind: 'note' | 'rest',
  type: WrittenType,
  measure: number,
  start: Fraction,
): WorkspaceMutationResult {
  const check = canPlaceEvent(state, puzzle, kind, type, measure, start);
  if (!check.ok) return check;
  const created: PlacedEvent = {
    id: `p${state.nextId}`,
    measure,
    start,
    kind,
    type,
    dots: 0,
  };
  const events = [...state.events, created];
  return {
    ok: true,
    state: {
      events,
      ties: pruneInvalidTies(events, state.ties, puzzle),
      nextId: state.nextId + 1,
    },
  };
}

export function moveEvent(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  measure: number,
  start: Fraction,
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target) return { ok: false, reason: 'Placed piece was not found.' };
  const check = canPlaceEvent(
    state,
    puzzle,
    target.kind,
    target.type,
    measure,
    start,
    eventId,
    target.dots,
  );
  if (!check.ok) return check;
  const events = state.events.map(e => (e.id === eventId ? { ...e, measure, start } : e));
  return {
    ok: true,
    state: {
      ...state,
      events,
      ties: pruneInvalidTies(events, state.ties, puzzle),
    },
  };
}

export function removeEvent(
  state: WorkspaceState,
  eventId: string,
): WorkspaceMutationResult {
  if (!state.events.some(e => e.id === eventId)) {
    return { ok: false, reason: 'Placed piece was not found.' };
  }
  const events = state.events.filter(e => e.id !== eventId);
  const ties = state.ties.filter(t => t.fromId !== eventId && t.toId !== eventId);
  return { ok: true, state: { ...state, events, ties } };
}

export function canAttachDot(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const target = state.events.find(e => e.id === eventId);
  if (!target) return { ok: false, reason: 'Select a placed note first.' };
  if (target.kind !== 'note') return { ok: false, reason: 'Dots attach to notes in Rhythm Craft.' };
  if (target.dots === 1) return { ok: false, reason: 'This note already has a dot.' };
  if (target.type === 'whole' || target.type === '16th') {
    return { ok: false, reason: 'Whole and 16th notes cannot take a dot here.' };
  }
  const baseDur = placedEventDuration(target);
  const extra = divide(baseDur, fraction(2));
  if (target.articulation === 'staccato' && compare(add(baseDur, extra), fraction(1, 4)) > 0) {
    return { ok: false, reason: 'Remove staccato before adding a dot to a quarter note.' };
  }
  if (remainingPieceCounts(puzzle, state)['mod:dot'] <= 0) {
    return { ok: false, reason: 'No dot pieces remaining in the palette.' };
  }
  const newEnd = add(target.start, add(baseDur, extra));
  const barLen = measureLengthOf(puzzle, target.measure);
  if (compare(newEnd, barLen) > 0) {
    return { ok: false, reason: 'Not enough room left in the measure for a dot.' };
  }
  // Verify cascade shift if any following events in the measure are pushed right.
  const following = state.events
    .filter(e => e.measure === target.measure && e.id !== target.id && compare(e.start, target.start) > 0)
    .sort((a, b) => compare(a.start, b.start));
  let cursor = newEnd;
  for (const e of following) {
    const start = compare(e.start, cursor) < 0 ? cursor : e.start;
    const end = add(start, placedEventDuration(e));
    if (compare(end, barLen) > 0) {
      return { ok: false, reason: 'Make room after this note before adding a dot.' };
    }
    cursor = end;
  }
  return { ok: true };
}

export function attachDot(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
): WorkspaceMutationResult {
  const check = canAttachDot(state, puzzle, eventId);
  if (!check.ok) return check;
  const target = state.events.find(e => e.id === eventId)!;
  const newEnd = add(target.start, placedEventDuration({ type: target.type, dots: 1 }));
  const following = state.events
    .filter(e => e.measure === target.measure && e.id !== target.id && compare(e.start, target.start) > 0)
    .sort((a, b) => compare(a.start, b.start));
  const shiftedStarts = new Map<string, Fraction>();
  let cursor = newEnd;
  for (const e of following) {
    const nextStart = compare(e.start, cursor) < 0 ? cursor : e.start;
    shiftedStarts.set(e.id, nextStart);
    cursor = add(nextStart, placedEventDuration(e));
  }
  const events = state.events.map(e => {
    if (e.id === eventId) return { ...e, dots: 1 as const };
    const shifted = shiftedStarts.get(e.id);
    return shifted ? { ...e, start: shifted } : e;
  });
  return {
    ok: true,
    state: {
      ...state,
      events,
      ties: pruneInvalidTies(events, state.ties, puzzle),
    },
  };
}

export function removeDot(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target || target.dots === 0) return { ok: false, reason: 'No dot to remove.' };
  const events = state.events.map(e => (e.id === eventId ? { ...e, dots: 0 as const } : e));
  return {
    ok: true,
    state: {
      ...state,
      events,
      ties: pruneInvalidTies(events, state.ties, puzzle),
    },
  };
}

export function attachArticulation(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  articulation: ArticulationMark,
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target) return { ok: false, reason: 'Select a placed note first.' };
  if (target.kind !== 'note') return { ok: false, reason: 'Articulations attach to notes, not rests.' };
  if (articulation === 'staccato' && compare(placedEventDuration(target), fraction(1, 4)) > 0) {
    return { ok: false, reason: 'Staccato only goes on quarter notes or shorter.' };
  }
  if (target.articulation === articulation) return { ok: true, state };
  const key = `art:${articulation}` as PieceKey;
  if (remainingPieceCounts(puzzle, state)[key] <= 0) {
    return { ok: false, reason: 'No matching articulation pieces remaining.' };
  }
  const events = state.events.map(e => (e.id === eventId ? { ...e, articulation } : e));
  return { ok: true, state: { ...state, events } };
}

export function removeArticulation(
  state: WorkspaceState,
  eventId: string,
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target || !target.articulation) return { ok: false, reason: 'No articulation to remove.' };
  const events = state.events.map(e => {
    if (e.id !== eventId) return e;
    const { articulation: _removed, ...rest } = e;
    return rest;
  });
  return { ok: true, state: { ...state, events } };
}

export function attachDynamic(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  dynamic: DynamicMark,
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target) return { ok: false, reason: 'Select a placed note first.' };
  if (target.kind !== 'note') return { ok: false, reason: 'Dynamics attach to notes, not rests.' };
  if (target.dynamic === dynamic) return { ok: true, state };
  const key = `dyn:${dynamic}` as PieceKey;
  if (remainingPieceCounts(puzzle, state)[key] <= 0) {
    return { ok: false, reason: 'No matching dynamic pieces remaining.' };
  }
  const events = state.events.map(e => (e.id === eventId ? { ...e, dynamic } : e));
  return { ok: true, state: { ...state, events } };
}

export function removeDynamic(
  state: WorkspaceState,
  eventId: string,
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target || !target.dynamic) return { ok: false, reason: 'No dynamic marking to remove.' };
  const events = state.events.map(e => {
    if (e.id !== eventId) return e;
    const { dynamic: _removed, ...rest } = e;
    return rest;
  });
  return { ok: true, state: { ...state, events } };
}

export function adjacentTiePairs(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
): readonly AdjacentTiePair[] {
  const sorted = [...state.events].sort((a, b) =>
    a.measure !== b.measure ? a.measure - b.measure : compare(a.start, b.start),
  );
  const pairs: AdjacentTiePair[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const from = sorted[i]!;
    const to = sorted[i + 1]!;
    if (from.kind !== 'note' || to.kind !== 'note') continue;
    const fromEnd = add(
      measureOffset(puzzle.score, from.measure),
      add(from.start, placedEventDuration(from)),
    );
    const toStart = add(measureOffset(puzzle.score, to.measure), to.start);
    if (compare(fromEnd, toStart) !== 0) continue;
    const existing = state.ties.find(t => t.fromId === from.id && t.toId === to.id);
    pairs.push({
      from,
      to,
      crossBar: from.measure !== to.measure,
      alreadyTied: Boolean(existing),
      ...(existing ? { existingTieId: existing.id } : {}),
    });
  }
  return pairs;
}

export function attachTie(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  fromId: string,
  toId: string,
): WorkspaceMutationResult {
  if (remainingPieceCounts(puzzle, state)['mod:tie'] <= 0) {
    return { ok: false, reason: 'No tie pieces remaining in the palette.' };
  }
  const pair = adjacentTiePairs(state, puzzle).find(
    p => p.from.id === fromId && p.to.id === toId,
  );
  if (!pair) return { ok: false, reason: 'Ties connect two adjacent notes with no gap.' };
  if (pair.alreadyTied) return { ok: false, reason: 'Those notes are already tied.' };
  const tie: PlacedTie = { id: `t${state.nextId}`, fromId, toId };
  return {
    ok: true,
    state: {
      ...state,
      ties: [...state.ties, tie],
      nextId: state.nextId + 1,
    },
  };
}

export function removeTie(
  state: WorkspaceState,
  tieId: string,
): WorkspaceMutationResult {
  if (!state.ties.some(t => t.id === tieId)) {
    return { ok: false, reason: 'Tie was not found.' };
  }
  return {
    ok: true,
    state: {
      ...state,
      ties: state.ties.filter(t => t.id !== tieId),
    },
  };
}

export function isPlacedEqual(a: PlacedEvent, b: PlacedEvent): boolean {
  return (
    a.measure === b.measure &&
    compare(a.start, b.start) === 0 &&
    a.kind === b.kind &&
    a.type === b.type &&
    a.dots === b.dots &&
    a.articulation === b.articulation &&
    a.dynamic === b.dynamic &&
    compare(subtract(a.start, b.start), fraction(0)) === 0
  );
}
