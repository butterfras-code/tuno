/** Feedback for a melodic puzzle. The rhythm check is the same one rhythm-only puzzles use; this adds pitch and says
 * which kind of difference to look and listen for. It never names the answer. */
import { names as brandNames } from '../../shared/brand/names.ts';
import { add, compare } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import { chromatic, spelling } from '../tunotes/domain/notation.ts';
import { attackPitches, samePitch, targetPitches } from './melody.ts';
import { formatBeatPosition, type CraftPuzzle, type WorkspaceState } from './model.ts';
import { exactValidator, type MismatchKind, type SectionMismatch, type ValidationResult } from './validator.ts';

const rhythmKinds: ReadonlySet<MismatchKind> = new Set(['rhythm', 'onset', 'duration', 'rest', 'dot', 'tie']);
const kindLabels: Record<MismatchKind, string> = {
  rhythm: 'rhythm', onset: 'where notes start', duration: 'note lengths', rest: 'rests', dot: 'dots', tie: 'ties',
  pitch: 'pitches', dynamic: 'dynamics', articulation: 'articulations',
};

function list(items: readonly string[]): string {
  return items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}
function bars(mismatches: readonly SectionMismatch[]): string {
  return list([0, 1].filter(m => mismatches.some(item => item.measure === m)).map(m => `Measure ${m + 1}`));
}

/** Say what kind of rhythm difference it is, from what sits at that place. */
function refine(puzzle: CraftPuzzle, workspace: WorkspaceState, item: SectionMismatch): SectionMismatch {
  if (item.kind !== 'rhythm') return item;
  const at = formatBeatPosition(item.measure, item.start, puzzle.meter);
  const target = deriveScore(puzzle.score).symbols.find(s => s.measure === item.measure && compare(s.localStart, item.start) === 0);
  const placed = workspace.events.find(e => e.measure === item.measure && compare(e.start, item.start) === 0);
  if (target && placed && target.source.kind !== placed.kind || target?.source.kind === 'rest') {
    return { ...item, kind: 'rest', message: `${at}: compare sound and silence here.` };
  }
  if (target && placed) return { ...item, kind: 'duration', message: `${at}: compare how long this note lasts.` };
  return { ...item, kind: 'onset', message: target ? `${at}: a block starts here.` : `${at}: no block starts here.` };
}

export function validateMelody(puzzle: CraftPuzzle, workspace: WorkspaceState): ValidationResult {
  const melody = puzzle.melody!;
  const base = exactValidator.validate(puzzle, workspace);
  const mismatches = base.mismatches.map(item => refine(puzzle, workspace, item));
  let pitchedRight = 0;
  let respelled: { readonly written: string; readonly target: string } | undefined;
  const heard = new Set<string>();
  for (const symbol of deriveScore(puzzle.score).symbols) {
    if (symbol.source.kind !== 'note') continue;
    const placed = workspace.events.find(e => e.kind === 'note' && e.measure === symbol.measure && compare(e.start, symbol.localStart) === 0);
    if (!placed?.pitch) continue;
    const target = melody.pitches[symbol.source.id]!;
    // Two spellings of one sound both match the block's height and the melody. The written name is still worth saying.
    if (chromatic(placed.pitch) === chromatic(target)) {
      if (placed.type === symbol.source.type) pitchedRight++;
      if (!samePitch(placed.pitch, target)) respelled ??= { written: spelling(placed.pitch), target: spelling(target) };
      continue;
    }
    // A tied note repeats the pitch before it, so one difference is reported once.
    const from = workspace.ties.find(tie => tie.toId === placed.id)?.fromId;
    heard.add(placed.id);
    if (from && heard.has(from)) continue;
    mismatches.push({
      measure: symbol.measure, start: symbol.localStart, end: add(symbol.localStart, symbol.duration),
      kind: 'pitch', message: `${formatBeatPosition(symbol.measure, symbol.localStart, puzzle.meter)}: compare the height of this note.`,
    });
  }

  const pitch = mismatches.filter(item => item.kind === 'pitch');
  const rhythm = mismatches.filter(item => rhythmKinds.has(item.kind));
  const ok = mismatches.length === 0 && base.unplacedCount === 0;
  let summary: string;
  if (ok) {
    summary = `${base.summary}${respelled ? ` Same sound! ${respelled.written} and ${respelled.target} are two names for one pitch. This blueprint writes ${respelled.target}.` : ''}`;
  } else if (!rhythm.length && pitch.length) {
    summary = `The rhythm fits! ${pitch.length === 1 ? 'One note' : `${pitch.length} notes`} in ${bars(pitch)} ${pitch.length === 1 ? 'sits' : 'sit'} at a different height. Play Target, then Yours, and compare.`;
  } else if (rhythm.length && !pitch.length && sameOrder(puzzle, workspace)) {
    summary = `Your pitches are in order! Now compare the rhythm in ${bars(rhythm)}: ${list(kinds(rhythm))}.`;
  } else if (!mismatches.length) {
    summary = `So far so good. ${brandNames.character} still has pieces for you to place.`;
  } else {
    summary = `Not quite yet. Listen, then check ${bars(mismatches)}: ${list(kinds(mismatches))}.`;
  }
  return {
    ...base, ok, summary, mismatches,
    earned: { ...base.earned, structure: pitchedRight },
    measureOk: [!mismatches.some(x => x.measure === 0), !mismatches.some(x => x.measure === 1)],
  };
}

function kinds(mismatches: readonly SectionMismatch[]): string[] {
  return [...new Set(mismatches.map(item => kindLabels[item.kind]))];
}
function sameOrder(puzzle: CraftPuzzle, workspace: WorkspaceState): boolean {
  const target = targetPitches(puzzle).map(chromatic), placed = attackPitches(workspace).map(chromatic);
  return target.length === placed.length && target.every((sound, i) => sound === placed[i]);
}
