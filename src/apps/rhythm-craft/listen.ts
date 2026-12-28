/** Listen First: what a student worked out by ear, and what that is worth. It draws nothing and stores nothing.
 *
 * The blueprint starts rolled up and opens one layer at a time. Whatever the student built before a layer opened was
 * built without it, so it is compared with the target once, at that moment, and kept for the rest of the puzzle.
 * See docs/architecture/rhythm-craft-listen-first.md. */
import { add, compare } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore, type ScoreSymbol } from '../../music/score.ts';
import { chromatic, type SpelledPitch } from '../tunotes/domain/notation.ts';
import { measureOffset, placedEventDuration, type CraftPuzzle, type MaterialCounts, type PlacedEvent, type WorkspaceState } from './model.ts';
import { craftPlaybackPlan } from './playback.ts';
import { zeroMaterials, type MaterialId } from './rewards.ts';
import type { MismatchKind, SectionMismatch, ValidationResult } from './validator.ts';

/** `sound`: only the audio. `rhythm`: a melodic puzzle shows its rhythm. `full`: the ordinary blueprint. */
export type Disclosure = 'sound' | 'rhythm' | 'full';

export function nextDisclosure(stage: Disclosure, melodic: boolean): Disclosure {
  return stage === 'sound' && melodic ? 'rhythm' : 'full';
}
/** What a note is worth when everything still hidden is found by ear. */
export function noteWorth(stage: Disclosure, melodic: boolean): number {
  return stage === 'full' ? 1 : stage === 'sound' && melodic ? 3 : 2;
}

export type EarKind = 'rhythm' | 'pitch' | 'mark';
/** One musical fact the student found without seeing it. */
export interface EarPart {
  /** Names the fact in the target, so it can be kept once and only once. */
  readonly key: string;
  readonly kind: EarKind;
  readonly material: MaterialId;
  /** Parts heard as one thing, such as every member of a tied note, share a group. */
  readonly group: string;
  /** The student's pieces that show it. */
  readonly eventIds: readonly string[];
}

interface PlacedAttack { readonly start: Fraction; readonly duration: Fraction; readonly events: readonly PlacedEvent[] }

const startOf = (puzzle: CraftPuzzle, event: PlacedEvent) => add(measureOffset(puzzle.score, event.measure), event.start);
const same = (a: Fraction, b: Fraction) => compare(a, b) === 0;

function placedAttacks(puzzle: CraftPuzzle, workspace: WorkspaceState): PlacedAttack[] {
  const ordered = [...workspace.events].sort((a, b) => compare(startOf(puzzle, a), startOf(puzzle, b)));
  const attacks: { start: Fraction; duration: Fraction; events: PlacedEvent[] }[] = [];
  let previous: PlacedEvent | undefined;
  for (const event of ordered) {
    if (event.kind === 'note') {
      const tied = previous?.kind === 'note' && workspace.ties.some(tie => tie.fromId === previous!.id && tie.toId === event.id);
      if (tied) {
        const attack = attacks.at(-1)!;
        attack.duration = add(attack.duration, placedEventDuration(event));
        attack.events.push(event);
      } else attacks.push({ start: startOf(puzzle, event), duration: placedEventDuration(event), events: [event] });
    }
    previous = event;
  }
  return attacks;
}

/** Neighboring rests make one silence. A silence stops at the barline, where each measure is counted out. */
function silences<T extends { readonly measure: number }>(items: readonly T[], start: (item: T) => Fraction, end: (item: T) => Fraction) {
  const runs: { measure: number; start: Fraction; end: Fraction; items: T[] }[] = [];
  for (const item of items) {
    const run = runs.at(-1);
    if (run && run.measure === item.measure && same(run.end, start(item))) { run.end = end(item); run.items.push(item); }
    else runs.push({ measure: item.measure, start: start(item), end: end(item), items: [item] });
  }
  return runs;
}

/** Which of the target's pitches the student has clearly written, by target attack.
 * A note counts where it starts together with the target's note. When the rhythm has slipped, an opening run of three or
 * more right pitches also counts, as long as it moves. Anything looser would be a guess about what the student meant. */
function heardPitches(target: readonly { readonly start: Fraction }[], sounds: readonly number[], placed: readonly PlacedAttack[]): Map<number, PlacedAttack> {
  const found = new Map<number, PlacedAttack>();
  const written = placed.map(attack => attack.events[0]!.pitch && chromatic(attack.events[0]!.pitch as SpelledPitch));
  target.forEach((attack, i) => {
    const at = placed.findIndex(item => same(item.start, attack.start));
    if (at >= 0 && written[at] === sounds[i]) found.set(i, placed[at]!);
  });
  // Every note on one line is how a rhythm sketch looks. Unless it is exactly how the melody goes, it says nothing about pitch.
  if (placed.length >= 3 && new Set(written).size === 1 && new Set(sounds).size > 1 && found.size < placed.length) return new Map();
  let run = 0;
  while (run < placed.length && run < sounds.length && written[run] === sounds[run]) run++;
  if (run >= 3 && new Set(sounds.slice(0, run)).size > 1) for (let i = 0; i < run; i++) if (!found.has(i)) found.set(i, placed[i]!);
  return found;
}

/** Everything in the construction that matches the target and was still hidden at this stage. */
export function heardParts(puzzle: CraftPuzzle, workspace: WorkspaceState, stage: Disclosure): readonly EarPart[] {
  if (stage === 'full') return [];
  const { attacks, symbols } = deriveScore(puzzle.score);
  const placed = placedAttacks(puzzle, workspace);
  const parts: EarPart[] = [];
  const at = (start: Fraction) => placed.find(item => same(item.start, start));

  if (stage === 'sound') {
    attacks.forEach((attack, i) => {
      const heard = at(attack.start), group = `attack-${i}`;
      if (!heard) return;
      const eventIds = heard.events.map(event => event.id);
      // The ear hears one length. How it is divided into tied notes is a question of writing.
      if (same(heard.duration, attack.duration)) for (const { source } of attack.sources) {
        parts.push({ key: `rhythm:${source.id}`, kind: 'rhythm', material: 'structure', group, eventIds });
        if (source.dots) parts.push({ key: `dot:${source.id}`, kind: 'rhythm', material: 'connectors', group, eventIds });
        if (source.tieNext) parts.push({ key: `tie:${source.id}`, kind: 'rhythm', material: 'connectors', group, eventIds });
      }
      const first = attack.sources[0]!.source.id, wanted = puzzle.expressions[first], written = heard.events[0]!;
      for (const mark of ['dynamic', 'articulation'] as const) if (wanted?.[mark] && written[mark] === wanted[mark]) {
        parts.push({ key: `${mark}:${first}`, kind: 'mark', material: 'decor', group: `${mark}-${i}`, eventIds: [written.id] });
      }
    });
    const rests = silences<ScoreSymbol>(symbols.filter(symbol => symbol.source.kind === 'rest'), rest => rest.localStart, rest => add(rest.localStart, rest.duration));
    const placedRests = silences<PlacedEvent>(
      workspace.events.filter(event => event.kind === 'rest').sort((a, b) => a.measure - b.measure || compare(a.start, b.start)),
      rest => rest.start, rest => add(rest.start, placedEventDuration(rest)));
    rests.forEach((silence, i) => {
      const heard = placedRests.find(item => item.measure === silence.measure && same(item.start, silence.start) && same(item.end, silence.end));
      if (heard) for (const { source } of silence.items) {
        parts.push({ key: `rest:${source.id}`, kind: 'rhythm', material: 'detail', group: `silence-${i}`, eventIds: heard.items.map(event => event.id) });
      }
    });
  }

  if (puzzle.melody) {
    const sounds = attacks.map(attack => chromatic(puzzle.melody!.pitches[attack.sources[0]!.source.id]!));
    for (const [i, heard] of heardPitches(attacks, sounds, placed)) {
      // The dashed notehead already shows where the melody starts, so the first pitch is given, not found.
      if (i === 0) continue;
      parts.push({ key: `pitch:${attacks[i]!.sources[0]!.source.id}`, kind: 'pitch', material: 'structure', group: `attack-${i}`, eventIds: [heard.events[0]!.id] });
    }
  }
  return parts;
}

/** Only what was not secured before. A part stays secured whatever happens to the construction later. */
export function newParts(secured: readonly EarPart[], heard: readonly EarPart[]): readonly EarPart[] {
  const known = new Set(secured.map(part => part.key));
  return heard.filter(part => !known.has(part.key));
}

/** One extra material for each part found by ear, on top of the ordinary reward for a correct piece.
 * A note has two parts in a melody, so it can be worth 3. A rest, dot, tie or mark has one, and can be worth 2. */
export function earBonus(parts: readonly EarPart[]): MaterialCounts {
  const bonus = { ...zeroMaterials() };
  for (const part of parts) bonus[part.material]++;
  return bonus;
}

/** "3 rhythms and 2 pitches", counted as they are heard: a tied note is one rhythm. */
export function describeParts(parts: readonly EarPart[]): string {
  const names: Record<EarKind, readonly [string, string]> = {
    rhythm: ['rhythm', 'rhythms'], pitch: ['pitch', 'pitches'], mark: ['expression mark', 'expression marks'],
  };
  const phrases = (['rhythm', 'pitch', 'mark'] as const).flatMap(kind => {
    const count = new Set(parts.filter(part => part.kind === kind).map(part => part.group)).size;
    return count ? [`${count} ${names[kind][count === 1 ? 0 : 1]}`] : [];
  });
  return phrases.length < 3 ? phrases.join(' and ') : `${phrases.slice(0, -1).join(', ')} and ${phrases.at(-1)}`;
}

/** Whether the construction and the target play back exactly alike. Two ways of writing one rhythm can. */
export function soundsAlike(puzzle: CraftPuzzle, workspace: WorkspaceState): boolean {
  const heard = (plan: ReturnType<typeof craftPlaybackPlan>) => JSON.stringify(plan.attacks.map(attack => [
    attack.start, attack.duration, attack.concert ?? null, attack.articulation ?? null, attack.staccato,
    attack.segments.flatMap((segment, i) => segment.dynamic === attack.segments[i - 1]?.dynamic ? [] : [segment.dynamic]),
  ]));
  return heard(craftPlaybackPlan(puzzle, workspace)) === heard(craftPlaybackPlan(puzzle));
}

const shown: Record<Disclosure, (kind: MismatchKind) => boolean> = {
  sound: () => false,
  rhythm: kind => kind !== 'pitch',
  full: () => true,
};
/** The marks that may be drawn. A mark on something still hidden would let a student search note by note. */
export function visibleMismatches(result: ValidationResult, stage: Disclosure): readonly SectionMismatch[] {
  return result.mismatches.filter(item => shown[stage](item.kind));
}

/** What Submit says while part of the blueprint is rolled up. A finished build gets a place to listen, never a count or
 * a name. An unfinished one is not judged, so placing one piece at a time and submitting it finds nothing out. */
export function listenFeedback(result: ValidationResult, alike: boolean, stage: Disclosure): string {
  const left = result.unplacedCount, pieces = left === 1 ? '1 piece is' : `${left} pieces are`;
  if (alike) {
    return left
      ? `It sounds just like the target! ${pieces} left to write in.`
      : 'Your ears are right: it sounds just like the target! The blueprint writes it another way. Reveal it to compare.';
  }
  if (left) return `Nice and steady. ${pieces} still in the palette. Play Yours to hear what you have so far.`;
  const place = (items: readonly SectionMismatch[]) => {
    const bars = [0, 1].filter(measure => items.some(item => item.measure === measure)).map(measure => `Measure ${measure + 1}`);
    return bars.join(' and ');
  };
  const pitch = result.mismatches.filter(item => item.kind === 'pitch');
  const marks = result.mismatches.filter(item => item.kind === 'dynamic' || item.kind === 'articulation');
  const rhythm = result.mismatches.filter(item => !pitch.includes(item) && !marks.includes(item));
  if (rhythm.length) {
    return stage === 'sound'
      ? `The rhythm in ${place(rhythm)} sounds a little different. Play Target, then Yours, and tap along.`
      : `Compare the rhythm in ${place(rhythm)} with the blueprint.`;
  }
  if (pitch.length) return `The rhythm fits! Now listen for the pitches in ${place(pitch)}. Play Target, then Yours.`;
  return `The notes fit! Listen for how loud or short they are in ${place(marks)}.`;
}
