import { names as brandNames } from '../../shared/brand/names.ts';
import { add, compare, divide, fraction, subtract } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import type { WrittenType } from '../../music/written.ts';
import type { SpelledPitch } from '../tunotes/domain/notation.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import { samePitch } from './melody.ts';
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

export type MutationMode = 'place' | 'move' | 'pitch' | 'swap' | 'replace' | 'attach' | 'remove';

export interface ConflictDetail {
  readonly removedEventIds: readonly string[];
  readonly removedMarks: readonly {
    readonly eventId: string;
    readonly mark: 'dot' | 'articulation' | 'dynamic';
  }[];
  readonly removedTieIds: readonly string[];
  readonly returnedLabels: readonly string[];
  readonly swappedEventIds?: readonly [string, string];
  readonly footprint?: {
    readonly measure: number;
    readonly start: Fraction;
    readonly duration: Fraction;
  };
}

export type WorkspaceMutationResult =
  | {
      readonly ok: true;
      readonly state: WorkspaceState;
      readonly changed?: boolean;
      readonly mode?: MutationMode;
      readonly summary?: string;
      readonly detail?: ConflictDetail;
    }
  | { readonly ok: false; readonly reason: string };

export interface AdjacentTiePair {
  readonly from: PlacedEvent;
  readonly to: PlacedEvent;
  readonly crossBar: boolean;
  readonly alreadyTied: boolean;
  readonly existingTieId?: string;
}

const typeLabelMap: Record<WrittenType, string> = {
  whole: 'Whole',
  half: 'Half',
  quarter: 'Quarter',
  eighth: 'Eighth',
  '16th': '16th',
};

const tiePitchReason = 'A tie joins two notes on the same pitch.';

function isDotAllowedOnType(type: WrittenType): boolean {
  return type !== 'whole' && type !== '16th';
}

function isStaccatoAllowedOnDuration(dur: Fraction): boolean {
  return compare(dur, fraction(1, 4)) <= 0;
}

function eventLabel(ev: Pick<PlacedEvent, 'kind' | 'type'>): string {
  return `${typeLabelMap[ev.type]} ${ev.kind === 'note' ? 'Note' : 'Rest'}`;
}

function eventReturnLabels(ev: PlacedEvent): string[] {
  const labels = [eventLabel(ev)];
  if (ev.dots === 1) labels.push('dot');
  if (ev.dynamic) labels.push(ev.dynamic);
  if (ev.articulation) labels.push(ev.articulation);
  return labels;
}

function formatReturnedSummary(
  prefix: string,
  returnedLabels: readonly string[],
  keptLabels?: readonly string[],
): string {
  const parts: string[] = [];
  if (keptLabels && keptLabels.length > 0) {
    parts.push(`kept ${keptLabels.join(', ')}`);
  }
  if (returnedLabels.length > 0) {
    parts.push(`returned ${returnedLabels.join(', ')} to palette`);
  }
  const cleanPrefix = prefix.replace(/\.$/, '');
  return parts.length > 0 ? `${cleanPrefix} (${parts.join('; ')}).` : `${cleanPrefix}.`;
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
    if (!samePitch(from.pitch, to.pitch)) return false;
    if (nextById.get(from.id)?.id !== to.id) return false;
    const fromEnd = add(measureOffset(puzzle.score, from.measure), add(from.start, placedEventDuration(from)));
    const toStart = add(measureOffset(puzzle.score, to.measure), to.start);
    return compare(fromEnd, toStart) === 0;
  });
}

function pruneWithDiff(
  events: readonly PlacedEvent[],
  ties: readonly PlacedTie[],
  puzzle: CraftPuzzle,
): { readonly ties: readonly PlacedTie[]; readonly removedTieIds: readonly string[] } {
  const kept = pruneInvalidTies(events, ties, puzzle);
  const keptIds = new Set(kept.map(t => t.id));
  const removedTieIds = ties.filter(t => !keptIds.has(t.id)).map(t => t.id);
  return { ties: kept, removedTieIds };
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
  if (target.kind !== 'note') return { ok: false, reason: `Dots attach to notes in ${brandNames.craft}.` };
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
  if (articulation === 'staccato' && !isStaccatoAllowedOnDuration(placedEventDuration(target))) {
    return { ok: false, reason: 'Staccato only goes on quarter notes or shorter.' };
  }
  if (target.articulation === articulation) {
    return { ok: true, state, changed: false, mode: 'attach' };
  }
  const key = `art:${articulation}` as PieceKey;
  if (remainingPieceCounts(puzzle, state)[key] <= 0) {
    return { ok: false, reason: 'No matching articulation pieces remaining.' };
  }
  const previous = target.articulation;
  const events = state.events.map(e => (e.id === eventId ? { ...e, articulation } : e));
  if (previous) {
    return {
      ok: true,
      state: { ...state, events },
      changed: true,
      mode: 'replace',
      summary: `Replaced ${previous} with ${articulation}.`,
      detail: {
        removedEventIds: [],
        removedMarks: [{ eventId, mark: 'articulation' }],
        removedTieIds: [],
        returnedLabels: [previous],
      },
    };
  }
  return {
    ok: true,
    state: { ...state, events },
    changed: true,
    mode: 'attach',
  };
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
  return { ok: true, state: { ...state, events }, changed: true, mode: 'remove' };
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
  if (target.dynamic === dynamic) {
    return { ok: true, state, changed: false, mode: 'attach' };
  }
  const key = `dyn:${dynamic}` as PieceKey;
  if (remainingPieceCounts(puzzle, state)[key] <= 0) {
    return { ok: false, reason: 'No matching dynamic pieces remaining.' };
  }
  const previous = target.dynamic;
  const events = state.events.map(e => (e.id === eventId ? { ...e, dynamic } : e));
  if (previous) {
    return {
      ok: true,
      state: { ...state, events },
      changed: true,
      mode: 'replace',
      summary: `Replaced ${previous} with ${dynamic}.`,
      detail: {
        removedEventIds: [],
        removedMarks: [{ eventId, mark: 'dynamic' }],
        removedTieIds: [],
        returnedLabels: [previous],
      },
    };
  }
  return {
    ok: true,
    state: { ...state, events },
    changed: true,
    mode: 'attach',
  };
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
  return { ok: true, state: { ...state, events }, changed: true, mode: 'remove' };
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
  if (!samePitch(pair.from.pitch, pair.to.pitch)) return { ok: false, reason: tiePitchReason };
  const tie: PlacedTie = { id: `t${state.nextId}`, fromId, toId };
  return {
    ok: true,
    state: {
      ...state,
      ties: [...state.ties, tie],
      nextId: state.nextId + 1,
    },
    changed: true,
    mode: 'attach',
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
    changed: true,
    mode: 'remove',
  };
}

/** Every note joined to this one by ties, itself included. They are one sound, so they share one pitch. */
export function tiedChain(state: WorkspaceState, eventId: string): ReadonlySet<string> {
  const chain = new Set([eventId]);
  for (let grew = true; grew;) {
    grew = false;
    for (const tie of state.ties) {
      if (chain.has(tie.fromId) === chain.has(tie.toId)) continue;
      chain.add(tie.fromId).add(tie.toId);
      grew = true;
    }
  }
  return chain;
}

/** Change a placed note's written pitch. Notes tied to it move with it. */
export function setPitch(state: WorkspaceState, eventId: string, pitch: SpelledPitch): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target) return { ok: false, reason: 'Placed piece was not found.' };
  if (target.kind !== 'note') return { ok: false, reason: 'Rests are silent, so they have no pitch.' };
  if (samePitch(target.pitch, pitch)) return { ok: true, state, changed: false, mode: 'pitch' };
  const chain = tiedChain(state, eventId);
  return {
    ok: true,
    state: { ...state, events: state.events.map(e => (chain.has(e.id) ? { ...e, pitch } : e)) },
    changed: true,
    mode: 'pitch',
  };
}

/** Move a placed piece in time, in pitch, or both, as one edit. */
export function movePlaced(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  measure: number,
  start: Fraction,
  pitch?: SpelledPitch,
  hoveredEventId?: string,
): WorkspaceMutationResult {
  const moved = moveOrSwapEvent(state, puzzle, eventId, measure, start, hoveredEventId);
  if (!moved.ok || !pitch) return moved;
  const pitched = setPitch(moved.state, eventId, pitch);
  if (!pitched.ok || !pitched.changed) return moved;
  return moved.changed ? { ...moved, state: pitched.state } : { ...pitched, ...(moved.detail ? { detail: moved.detail } : {}) };
}

/** Pass `pitch` for a note in melodic mode. Without it, a replaced note keeps its pitch. */
export function placeOrReplaceEvent(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  kind: 'note' | 'rest',
  type: WrittenType,
  measure: number,
  start: Fraction,
  pitch?: SpelledPitch,
): WorkspaceMutationResult {
  const pitchField = kind === 'note' && pitch ? { pitch } : {};
  // Putting the same piece back on its note only changes the pitch, so it needs no spare piece.
  const same = state.events.find(e => e.measure === measure && compare(e.start, start) === 0 &&
    e.kind === 'note' && e.type === type && e.dots === 0);
  if (kind === 'note' && pitch && same && !samePitch(same.pitch, pitch)) return setPitch(state, same.id, pitch);
  if (measure < 0 || measure >= puzzle.score.measures.length) {
    return { ok: false, reason: 'Choose Measure 1 or Measure 2.' };
  }
  const remaining = remainingPieceCounts(puzzle, state);
  const key = eventPieceKey(kind, type);
  if ((remaining[key] ?? 0) <= 0) {
    return { ok: false, reason: 'All pieces of that type are already placed.' };
  }
  const dur = placedEventDuration({ type, dots: 0 });
  const end = add(start, dur);
  const barLen = measureLengthOf(puzzle, measure);
  if (compare(start, fraction(0)) < 0 || compare(end, barLen) > 0) {
    return { ok: false, reason: 'That piece extends past the barline.' };
  }

  const colliding = state.events
    .filter(
      e =>
        e.measure === measure &&
        overlaps(start, end, e.start, add(e.start, placedEventDuration(e))),
    )
    .sort((a, b) => compare(a.start, b.start));

  if (colliding.length === 0) {
    const created: PlacedEvent = {
      id: `p${state.nextId}`,
      measure,
      start,
      kind,
      type,
      dots: 0,
      ...pitchField,
    };
    const events = [...state.events, created];
    const pruned = pruneWithDiff(events, state.ties, puzzle);
    return {
      ok: true,
      state: { events, ties: pruned.ties, nextId: state.nextId + 1 },
      changed: true,
      mode: 'place',
      detail: {
        removedEventIds: [],
        removedMarks: [],
        removedTieIds: pruned.removedTieIds,
        returnedLabels: pruned.removedTieIds.map(() => 'tie'),
        footprint: { measure, start, duration: dur },
      },
    };
  }

  const exactSameStart = colliding.find(e => compare(e.start, start) === 0);
  if (
    colliding.length === 1 &&
    exactSameStart &&
    exactSameStart.kind === kind &&
    exactSameStart.type === type &&
    exactSameStart.dots === 0
  ) {
    return {
      ok: true,
      state,
      changed: false,
      mode: 'place',
      detail: {
        removedEventIds: [],
        removedMarks: [],
        removedTieIds: [],
        returnedLabels: [],
        footprint: { measure, start, duration: dur },
      },
    };
  }

  const removedEventIds = colliding.map(e => e.id);
  const removedMarks: { eventId: string; mark: 'dot' | 'articulation' | 'dynamic' }[] = [];
  const returnedLabels: string[] = [];
  const summaryReturned: string[] = [];
  const keptLabels: string[] = [];
  const collidingIds = new Set(removedEventIds);
  let events: PlacedEvent[];
  let nextId = state.nextId;

  if (kind === 'note' && exactSameStart?.kind === 'note') {
    returnedLabels.push(eventLabel(exactSameStart));
    if (exactSameStart.dots === 1) {
      removedMarks.push({ eventId: exactSameStart.id, mark: 'dot' });
      returnedLabels.push('dot');
      summaryReturned.push('dot');
    }
    if (exactSameStart.dynamic) {
      keptLabels.push(exactSameStart.dynamic);
    }
    let keptArticulation: ArticulationMark | undefined;
    if (exactSameStart.articulation) {
      if (exactSameStart.articulation !== 'staccato' || isStaccatoAllowedOnDuration(dur)) {
        keptArticulation = exactSameStart.articulation;
        keptLabels.push(exactSameStart.articulation);
      } else {
        removedMarks.push({ eventId: exactSameStart.id, mark: 'articulation' });
        returnedLabels.push(exactSameStart.articulation);
        summaryReturned.push(exactSameStart.articulation);
      }
    }
    for (const other of colliding) {
      if (other.id === exactSameStart.id) continue;
      const otherLabels = eventReturnLabels(other);
      returnedLabels.push(...otherLabels);
      summaryReturned.push(...otherLabels);
    }
    const updated: PlacedEvent = {
      id: exactSameStart.id,
      measure,
      start,
      kind: 'note',
      type,
      dots: 0,
      ...(pitch ?? exactSameStart.pitch ? { pitch: pitch ?? exactSameStart.pitch! } : {}),
      ...(exactSameStart.dynamic ? { dynamic: exactSameStart.dynamic } : {}),
      ...(keptArticulation ? { articulation: keptArticulation } : {}),
    };
    events = state.events
      .filter(e => !collidingIds.has(e.id) || e.id === exactSameStart.id)
      .map(e => (e.id === exactSameStart.id ? updated : e));
  } else {
    for (const ev of colliding) {
      const evLabels = eventReturnLabels(ev);
      returnedLabels.push(...evLabels);
      if (ev.id === exactSameStart?.id) {
        if (ev.dots === 1) summaryReturned.push('dot');
        if (ev.dynamic) summaryReturned.push(ev.dynamic);
        if (ev.articulation) summaryReturned.push(ev.articulation);
      } else {
        summaryReturned.push(...evLabels);
      }
    }
    const created: PlacedEvent = {
      id: `p${state.nextId}`,
      measure,
      start,
      kind,
      type,
      dots: 0,
      ...pitchField,
    };
    nextId = state.nextId + 1;
    events = [...state.events.filter(e => !collidingIds.has(e.id)), created];
  }

  const pruned = pruneWithDiff(events, state.ties, puzzle);
  for (let i = 0; i < pruned.removedTieIds.length; i++) {
    returnedLabels.push('tie');
    summaryReturned.push('tie');
  }

  const targetLabel = eventLabel({ kind, type });
  const prefix = exactSameStart
    ? `Replaced ${eventLabel(exactSameStart)} with ${targetLabel}`
    : `Placed ${targetLabel}`;
  const summary = formatReturnedSummary(prefix, summaryReturned, keptLabels);

  return {
    ok: true,
    state: { events, ties: pruned.ties, nextId },
    changed: true,
    mode: 'replace',
    summary,
    detail: {
      removedEventIds,
      removedMarks,
      removedTieIds: pruned.removedTieIds,
      returnedLabels,
      footprint: { measure, start, duration: dur },
    },
  };
}

export function moveOrSwapEvent(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  measure: number,
  start: Fraction,
  hoveredEventId?: string,
): WorkspaceMutationResult {
  const moving = state.events.find(e => e.id === eventId);
  if (!moving) return { ok: false, reason: 'Placed piece was not found.' };
  if (measure < 0 || measure >= puzzle.score.measures.length) {
    return { ok: false, reason: 'Choose Measure 1 or Measure 2.' };
  }
  const movingDur = placedEventDuration(moving);
  const barLen = measureLengthOf(puzzle, measure);

  const trySwap = (target: PlacedEvent): WorkspaceMutationResult | null => {
    if (target.id === moving.id) return null;
    const targetDur = placedEventDuration(target);

    if (compare(movingDur, targetDur) === 0) {
      const events = state.events.map(e => {
        if (e.id === moving.id) return { ...e, measure: target.measure, start: target.start };
        if (e.id === target.id) return { ...e, measure: moving.measure, start: moving.start };
        return e;
      });
      const pruned = pruneWithDiff(events, state.ties, puzzle);
      const tieLabels = pruned.removedTieIds.map(() => 'tie');
      return {
        ok: true,
        state: { ...state, events, ties: pruned.ties },
        changed: true,
        mode: 'swap',
        summary: formatReturnedSummary(
          `Swapped ${eventLabel(moving)} and ${eventLabel(target)}`,
          tieLabels,
        ),
        detail: {
          removedEventIds: [],
          removedMarks: [],
          removedTieIds: pruned.removedTieIds,
          returnedLabels: tieLabels,
          swappedEventIds: [moving.id, target.id],
          footprint: { measure: target.measure, start: target.start, duration: movingDur },
        },
      };
    }

    if (moving.measure === target.measure) {
      const first = compare(moving.start, target.start) < 0 ? moving : target;
      const second = first.id === moving.id ? target : moving;
      const firstEnd = add(first.start, placedEventDuration(first));
      if (compare(firstEnd, second.start) === 0) {
        const newSecondStart = first.start;
        const newFirstStart = add(first.start, placedEventDuration(second));
        const events = state.events.map(e => {
          if (e.id === first.id) return { ...e, start: newFirstStart };
          if (e.id === second.id) return { ...e, start: newSecondStart };
          return e;
        });
        const pruned = pruneWithDiff(events, state.ties, puzzle);
        const tieLabels = pruned.removedTieIds.map(() => 'tie');
        const movingNewStart = moving.id === first.id ? newFirstStart : newSecondStart;
        return {
          ok: true,
          state: { ...state, events, ties: pruned.ties },
          changed: true,
          mode: 'swap',
          summary: formatReturnedSummary(
            `Swapped ${eventLabel(moving)} and ${eventLabel(target)}`,
            tieLabels,
          ),
          detail: {
            removedEventIds: [],
            removedMarks: [],
            removedTieIds: pruned.removedTieIds,
            returnedLabels: tieLabels,
            swappedEventIds: [moving.id, target.id],
            footprint: { measure: moving.measure, start: movingNewStart, duration: movingDur },
          },
        };
      }
    }

    return null;
  };

  if (hoveredEventId && hoveredEventId !== eventId) {
    const hoveredTarget = state.events.find(e => e.id === hoveredEventId);
    if (hoveredTarget) {
      const swapped = trySwap(hoveredTarget);
      if (swapped) return swapped;
    }
  }

  if (measure === moving.measure && compare(start, moving.start) === 0) {
    return {
      ok: true,
      state,
      changed: false,
      mode: 'move',
      detail: {
        removedEventIds: [],
        removedMarks: [],
        removedTieIds: [],
        returnedLabels: [],
        footprint: { measure, start, duration: movingDur },
      },
    };
  }

  const end = add(start, movingDur);
  if (compare(start, fraction(0)) < 0 || compare(end, barLen) > 0) {
    return { ok: false, reason: 'That piece extends past the barline.' };
  }

  const colliding = state.events
    .filter(
      e =>
        e.id !== eventId &&
        e.measure === measure &&
        overlaps(start, end, e.start, add(e.start, placedEventDuration(e))),
    )
    .sort((a, b) => compare(a.start, b.start));

  if (colliding.length === 1) {
    const flip = trySwap(colliding[0]!);
    if (
      flip &&
      flip.ok &&
      flip.detail?.footprint &&
      flip.detail.footprint.measure === measure &&
      compare(flip.detail.footprint.start, start) === 0
    ) {
      return flip;
    }
  }

  const collidingIds = new Set(colliding.map(e => e.id));
  const returnedLabels = colliding.flatMap(eventReturnLabels);
  const events = state.events
    .filter(e => !collidingIds.has(e.id))
    .map(e => (e.id === eventId ? { ...e, measure, start } : e));
  const pruned = pruneWithDiff(events, state.ties, puzzle);
  for (let i = 0; i < pruned.removedTieIds.length; i++) {
    returnedLabels.push('tie');
  }

  const mode: MutationMode = colliding.length > 0 ? 'replace' : 'move';
  const summary = formatReturnedSummary(
    colliding.length > 0 ? `Moved ${eventLabel(moving)}` : 'Piece moved',
    returnedLabels,
  );

  return {
    ok: true,
    state: { ...state, events, ties: pruned.ties },
    changed: true,
    mode,
    summary,
    detail: {
      removedEventIds: colliding.map(e => e.id),
      removedMarks: [],
      removedTieIds: pruned.removedTieIds,
      returnedLabels,
      footprint: { measure, start, duration: movingDur },
    },
  };
}

function applyDotOnEvent(event: PlacedEvent, stripStaccato: boolean): PlacedEvent {
  if (stripStaccato) {
    const { articulation: _removed, ...rest } = event;
    return { ...rest, dots: 1 as const };
  }
  return { ...event, dots: 1 as const };
}

function tryCleanDotAttach(
  baseState: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  originalTies: readonly PlacedTie[],
  mode: 'attach' | 'move',
  prefix: string,
): WorkspaceMutationResult | null {
  const target = baseState.events.find(e => e.id === eventId);
  if (!target || target.kind !== 'note' || target.dots === 1 || !isDotAllowedOnType(target.type)) {
    return null;
  }
  const newDur = placedEventDuration({ type: target.type, dots: 1 });
  const newEnd = add(target.start, newDur);
  const barLen = measureLengthOf(puzzle, target.measure);
  if (compare(newEnd, barLen) > 0) return null;

  const following = baseState.events
    .filter(e => e.measure === target.measure && e.id !== target.id && compare(e.start, target.start) > 0)
    .sort((a, b) => compare(a.start, b.start));

  let cursor = newEnd;
  const shiftedStarts = new Map<string, Fraction>();
  for (const e of following) {
    const nextStart = compare(e.start, cursor) < 0 ? cursor : e.start;
    const end = add(nextStart, placedEventDuration(e));
    if (compare(end, barLen) > 0) return null;
    shiftedStarts.set(e.id, nextStart);
    cursor = end;
  }

  const removedMarks: { eventId: string; mark: 'dot' | 'articulation' | 'dynamic' }[] = [];
  const returnedLabels: string[] = [];
  const stripStaccato = target.articulation === 'staccato' && !isStaccatoAllowedOnDuration(newDur);
  if (stripStaccato) {
    removedMarks.push({ eventId: target.id, mark: 'articulation' });
    returnedLabels.push('staccato');
  }

  const events = baseState.events.map(e => {
    if (e.id === eventId) return applyDotOnEvent(e, stripStaccato);
    const shifted = shiftedStarts.get(e.id);
    return shifted ? { ...e, start: shifted } : e;
  });

  const pruned = pruneWithDiff(events, originalTies, puzzle);
  for (let i = 0; i < pruned.removedTieIds.length; i++) {
    returnedLabels.push('tie');
  }
  const hasConflicts = removedMarks.length > 0 || pruned.removedTieIds.length > 0;

  return {
    ok: true,
    state: { ...baseState, events, ties: pruned.ties },
    changed: true,
    mode: hasConflicts ? 'replace' : mode,
    ...(mode === 'move' || hasConflicts ? { summary: formatReturnedSummary(prefix, returnedLabels) } : {}),
    detail: {
      removedEventIds: [],
      removedMarks,
      removedTieIds: pruned.removedTieIds,
      returnedLabels,
    },
  };
}

export function attachDotResolving(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  eventId: string,
  opts?: { readonly ignoreInventory?: boolean },
): WorkspaceMutationResult {
  const target = state.events.find(e => e.id === eventId);
  if (!target) return { ok: false, reason: 'Select a placed note first.' };
  if (target.kind !== 'note') return { ok: false, reason: `Dots attach to notes in ${brandNames.craft}.` };
  if (target.dots === 1) return { ok: false, reason: 'This note already has a dot.' };
  if (!isDotAllowedOnType(target.type)) {
    return { ok: false, reason: 'Whole and 16th notes cannot take a dot here.' };
  }
  if (!opts?.ignoreInventory && remainingPieceCounts(puzzle, state)['mod:dot'] <= 0) {
    return { ok: false, reason: 'No dot pieces remaining in the palette.' };
  }
  const newDur = placedEventDuration({ type: target.type, dots: 1 });
  const newEnd = add(target.start, newDur);
  const barLen = measureLengthOf(puzzle, target.measure);
  if (compare(newEnd, barLen) > 0) {
    return { ok: false, reason: 'Not enough room left in the measure for a dot.' };
  }

  const clean = tryCleanDotAttach(state, puzzle, eventId, state.ties, 'attach', 'Added dot');
  if (clean) return clean;

  const removedMarks: { eventId: string; mark: 'dot' | 'articulation' | 'dynamic' }[] = [];
  const returnedLabels: string[] = [];
  const stripStaccato = target.articulation === 'staccato' && !isStaccatoAllowedOnDuration(newDur);
  if (stripStaccato) {
    removedMarks.push({ eventId: target.id, mark: 'articulation' });
    returnedLabels.push('staccato');
  }

  const colliding = state.events
    .filter(
      e =>
        e.measure === target.measure &&
        e.id !== target.id &&
        overlaps(target.start, newEnd, e.start, add(e.start, placedEventDuration(e))),
    )
    .sort((a, b) => compare(a.start, b.start));
  const collidingIds = new Set(colliding.map(e => e.id));
  const removedEventIds = colliding.map(e => e.id);
  for (const ev of colliding) returnedLabels.push(...eventReturnLabels(ev));

  const events = state.events
    .filter(e => !collidingIds.has(e.id))
    .map(e => (e.id === eventId ? applyDotOnEvent(e, stripStaccato) : e));

  const pruned = pruneWithDiff(events, state.ties, puzzle);
  for (let i = 0; i < pruned.removedTieIds.length; i++) {
    returnedLabels.push('tie');
  }

  return {
    ok: true,
    state: { ...state, events, ties: pruned.ties },
    changed: true,
    mode: 'replace',
    summary: formatReturnedSummary('Added dot', returnedLabels),
    detail: {
      removedEventIds,
      removedMarks,
      removedTieIds: pruned.removedTieIds,
      returnedLabels,
    },
  };
}

function shiftBetweenLeft(
  state: WorkspaceState,
  fromNewEnd: Fraction,
  between: readonly PlacedEvent[],
  maxShift: Fraction | null,
): WorkspaceState {
  let leftFloor = fromNewEnd;
  const shiftedStarts = new Map<string, Fraction>();
  for (const e of between) {
    let nextStart = leftFloor;
    if (maxShift !== null) {
      const candidate = subtract(e.start, maxShift);
      if (compare(candidate, leftFloor) > 0) nextStart = candidate;
    }
    shiftedStarts.set(e.id, nextStart);
    leftFloor = add(nextStart, placedEventDuration(e));
  }
  return {
    ...state,
    events: state.events.map(e => {
      const shifted = shiftedStarts.get(e.id);
      return shifted ? { ...e, start: shifted } : e;
    }),
  };
}

export function moveDot(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  fromEventId: string,
  toEventId: string,
): WorkspaceMutationResult {
  const from = state.events.find(e => e.id === fromEventId);
  const to = state.events.find(e => e.id === toEventId);
  if (!from || from.dots !== 1) return { ok: false, reason: 'No dot to move.' };
  if (!to) return { ok: false, reason: 'Drop dot onto a placed note.' };
  if (to.kind !== 'note') return { ok: false, reason: `Dots attach to notes in ${brandNames.craft}.` };
  if (!isDotAllowedOnType(to.type)) {
    return { ok: false, reason: 'Whole and 16th notes cannot take a dot here.' };
  }
  if (fromEventId === toEventId) {
    return { ok: true, state, changed: false, mode: 'move' };
  }
  if (to.dots === 1) return { ok: false, reason: 'This note already has a dot.' };

  const withoutFromDot: WorkspaceState = {
    ...state,
    events: state.events.map(e => (e.id === fromEventId ? { ...e, dots: 0 as const } : e)),
  };

  // Try 1: in-place or right-shift without moving earlier events.
  const direct = tryCleanDotAttach(withoutFromDot, puzzle, toEventId, state.ties, 'move', 'Moved dot');
  if (direct) return direct;

  // Try 2: same measure with target to the right of source — compact freed space leftward.
  if (from.measure === to.measure && compare(to.start, from.start) > 0) {
    const baseFromDur = placedEventDuration({ type: from.type, dots: 0 });
    const freed = divide(baseFromDur, fraction(2));
    const fromNewEnd = add(from.start, baseFromDur);
    const between = withoutFromDot.events
      .filter(
        e =>
          e.measure === from.measure &&
          compare(e.start, from.start) > 0 &&
          compare(e.start, to.start) <= 0,
      )
      .sort((a, b) => compare(a.start, b.start));

    const shiftedByFreed = shiftBetweenLeft(withoutFromDot, fromNewEnd, between, freed);
    const shiftedClean = tryCleanDotAttach(
      shiftedByFreed,
      puzzle,
      toEventId,
      state.ties,
      'move',
      'Moved dot',
    );
    if (shiftedClean) return shiftedClean;

    const packedState = shiftBetweenLeft(withoutFromDot, fromNewEnd, between, null);
    const packedClean = tryCleanDotAttach(
      packedState,
      puzzle,
      toEventId,
      state.ties,
      'move',
      'Moved dot',
    );
    if (packedClean) return packedClean;

    const packedTo = packedState.events.find(e => e.id === toEventId)!;
    const packedEnd = add(packedTo.start, placedEventDuration({ type: packedTo.type, dots: 1 }));
    const barLen = measureLengthOf(puzzle, from.measure);
    if (compare(packedEnd, barLen) <= 0) {
      const resolved = attachDotResolving(packedState, puzzle, toEventId, { ignoreInventory: true });
      if (resolved.ok) {
        const returnedLabels = resolved.detail?.returnedLabels ?? [];
        return {
          ...resolved,
          summary: formatReturnedSummary('Moved dot', returnedLabels),
        };
      }
      return resolved;
    }
  }

  // Try 3: left-of-source, cross-measure, or conflict cleanup fallback.
  const fallback = attachDotResolving(withoutFromDot, puzzle, toEventId, { ignoreInventory: true });
  if (!fallback.ok) return fallback;
  const returnedLabels = fallback.detail?.returnedLabels ?? [];
  const hasConflicts =
    (fallback.detail?.removedEventIds.length ?? 0) > 0 ||
    (fallback.detail?.removedMarks.length ?? 0) > 0 ||
    (fallback.detail?.removedTieIds.length ?? 0) > 0;
  return {
    ...fallback,
    mode: hasConflicts ? 'replace' : 'move',
    summary: formatReturnedSummary('Moved dot', returnedLabels),
  };
}

export function moveTie(
  state: WorkspaceState,
  puzzle: CraftPuzzle,
  tieId: string,
  newFromId: string,
  newToId: string,
): WorkspaceMutationResult {
  const existing = state.ties.find(t => t.id === tieId);
  if (!existing) return { ok: false, reason: 'Tie was not found.' };
  if (existing.fromId === newFromId && existing.toId === newToId) {
    return { ok: true, state, changed: false, mode: 'move' };
  }
  const pair = adjacentTiePairs(state, puzzle).find(
    p => p.from.id === newFromId && p.to.id === newToId,
  );
  if (!pair) return { ok: false, reason: 'Ties connect two adjacent notes with no gap.' };
  if (pair.alreadyTied) return { ok: false, reason: 'Those notes are already tied.' };
  if (!samePitch(pair.from.pitch, pair.to.pitch)) return { ok: false, reason: tiePitchReason };
  return {
    ok: true,
    state: {
      ...state,
      ties: state.ties.map(t => (t.id === tieId ? { ...t, fromId: newFromId, toId: newToId } : t)),
    },
    changed: true,
    mode: 'move',
    summary: 'Tie moved.',
  };
}

export function moveDynamic(
  state: WorkspaceState,
  _puzzle: CraftPuzzle,
  fromEventId: string,
  toEventId: string,
): WorkspaceMutationResult {
  const from = state.events.find(e => e.id === fromEventId);
  const to = state.events.find(e => e.id === toEventId);
  if (!from || !from.dynamic) return { ok: false, reason: 'No dynamic marking to move.' };
  if (!to) return { ok: false, reason: 'Drop dynamic onto a placed note.' };
  if (to.kind !== 'note') return { ok: false, reason: 'Dynamics attach to notes, not rests.' };
  if (fromEventId === toEventId || to.dynamic === from.dynamic) {
    return { ok: true, state, changed: false, mode: 'move' };
  }

  const fromDyn = from.dynamic;
  const toDyn = to.dynamic;
  const events = state.events.map(e => {
    if (e.id === fromEventId) {
      if (toDyn) return { ...e, dynamic: toDyn };
      const { dynamic: _removed, ...rest } = e;
      return rest;
    }
    if (e.id === toEventId) {
      return { ...e, dynamic: fromDyn };
    }
    return e;
  });

  if (toDyn) {
    return {
      ok: true,
      state: { ...state, events },
      changed: true,
      mode: 'swap',
      summary: `Swapped ${fromDyn} and ${toDyn}.`,
      detail: {
        removedEventIds: [],
        removedMarks: [],
        removedTieIds: [],
        returnedLabels: [],
        swappedEventIds: [fromEventId, toEventId],
      },
    };
  }
  return {
    ok: true,
    state: { ...state, events },
    changed: true,
    mode: 'move',
    summary: 'Dynamic moved.',
    detail: {
      removedEventIds: [],
      removedMarks: [],
      removedTieIds: [],
      returnedLabels: [],
    },
  };
}

export function moveArticulation(
  state: WorkspaceState,
  _puzzle: CraftPuzzle,
  fromEventId: string,
  toEventId: string,
): WorkspaceMutationResult {
  const from = state.events.find(e => e.id === fromEventId);
  const to = state.events.find(e => e.id === toEventId);
  if (!from || !from.articulation) return { ok: false, reason: 'No articulation to move.' };
  if (!to) return { ok: false, reason: 'Drop articulation onto a placed note.' };
  if (to.kind !== 'note') return { ok: false, reason: 'Articulations attach to notes, not rests.' };
  if (fromEventId === toEventId) {
    return { ok: true, state, changed: false, mode: 'move' };
  }
  const fromArt = from.articulation;
  if (fromArt === 'staccato' && !isStaccatoAllowedOnDuration(placedEventDuration(to))) {
    return { ok: false, reason: 'Staccato only goes on quarter notes or shorter.' };
  }
  if (to.articulation === fromArt) {
    return { ok: true, state, changed: false, mode: 'move' };
  }

  const toArt = to.articulation;
  const canSwap = Boolean(
    toArt && (toArt !== 'staccato' || isStaccatoAllowedOnDuration(placedEventDuration(from))),
  );
  const events = state.events.map(e => {
    if (e.id === fromEventId) {
      if (canSwap && toArt) return { ...e, articulation: toArt };
      const { articulation: _removed, ...rest } = e;
      return rest;
    }
    if (e.id === toEventId) {
      return { ...e, articulation: fromArt };
    }
    return e;
  });

  if (canSwap && toArt) {
    return {
      ok: true,
      state: { ...state, events },
      changed: true,
      mode: 'swap',
      summary: `Swapped ${fromArt} and ${toArt}.`,
      detail: {
        removedEventIds: [],
        removedMarks: [],
        removedTieIds: [],
        returnedLabels: [],
        swappedEventIds: [fromEventId, toEventId],
      },
    };
  }
  if (toArt) {
    return {
      ok: true,
      state: { ...state, events },
      changed: true,
      mode: 'replace',
      summary: `Moved ${fromArt} (returned ${toArt} to palette).`,
      detail: {
        removedEventIds: [],
        removedMarks: [{ eventId: toEventId, mark: 'articulation' }],
        removedTieIds: [],
        returnedLabels: [toArt],
      },
    };
  }
  return {
    ok: true,
    state: { ...state, events },
    changed: true,
    mode: 'move',
    summary: 'Articulation moved.',
    detail: {
      removedEventIds: [],
      removedMarks: [],
      removedTieIds: [],
      returnedLabels: [],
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
    samePitch(a.pitch, b.pitch) &&
    compare(subtract(a.start, b.start), fraction(0)) === 0
  );
}
