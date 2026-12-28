/** Listen First: what a student worked out by ear, and what that is worth. It draws nothing and stores nothing.
 *
 * The blueprint starts rolled up and opens one layer at a time. Submit compares the whole construction with the target.
 * So does opening a layer, because whatever was built before it opened was built without it. Three things stay apart:
 * what was ever found (it pays once and is never taken back), what is right in the construction now, and what is new.
 * See docs/architecture/rhythm-craft-listen-first.md. */
import { add, compare } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore, type ScoreSymbol } from '../../music/score.ts';
import { chromatic, type SpelledPitch } from '../tunotes/domain/notation.ts';
import { measureOffset, placedEventDuration, type CraftPuzzle, type MaterialCounts, type PlacedEvent, type WorkspaceState } from './model.ts';
import { craftPlaybackPlan } from './playback.ts';
import { zeroMaterials, type MaterialId } from './rewards.ts';

/** `sound`: only the audio. `rhythm`: a melodic puzzle shows its rhythm. `full`: the ordinary blueprint. */
export type Disclosure = 'sound' | 'rhythm' | 'full';

export function nextDisclosure(stage: Disclosure, melodic: boolean): Disclosure {
  return stage === 'sound' && melodic ? 'rhythm' : 'full';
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
  /** What was written, where: the exact thing that was checked. It changes as soon as the student changes that. */
  readonly proof: string;
  /** The dashed notehead gives the first pitch away. It can be right, but it is not found. */
  readonly given?: true;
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

interface PitchMatch { readonly attack: PlacedAttack; readonly proof: string }
const soundOf = (attack: PlacedAttack) => attack.events[0]!.pitch && chromatic(attack.events[0]!.pitch as SpelledPitch);
/** Which of the target's pitches the student has written, by target attack.
 * A note is right when it starts together with the target's note at the same pitch. It is also right when it is next in
 * line: every pitch from the start of the melody up to it is right, whatever its rhythm. Both are things the student has
 * shown. Whether luck had a part is not asked (P15). One written note answers for one note of the melody. */
function matchPitches(target: readonly { readonly start: Fraction }[], sounds: readonly number[], placed: readonly PlacedAttack[]): Map<number, PitchMatch> {
  const found = new Map<number, PitchMatch>(), used = new Set<PlacedAttack>();
  const written = placed.map(soundOf);
  target.forEach((attack, i) => {
    const at = placed.findIndex(item => same(item.start, attack.start));
    if (at < 0 || written[at] !== sounds[i]) return;
    found.set(i, { attack: placed[at]!, proof: `pitch ${attack.start} ${sounds[i]}` });
    used.add(placed[at]!);
  });
  for (let i = 0; i < placed.length && i < sounds.length && written[i] === sounds[i]; i++) if (!found.has(i) && !used.has(placed[i]!)) {
    // Being next in line depends on every note before it, too.
    found.set(i, { attack: placed[i]!, proof: `line ${placed[i]!.start} ${written.slice(0, i + 1)}` });
  }
  return found;
}

/** Everything in the construction that matches the target now, whoever found it and however. */
export function rightParts(puzzle: CraftPuzzle, workspace: WorkspaceState): readonly EarPart[] {
  const { attacks, symbols } = deriveScore(puzzle.score);
  const placed = placedAttacks(puzzle, workspace);
  const parts: EarPart[] = [];

  attacks.forEach((attack, i) => {
    const heard = placed.find(item => same(item.start, attack.start)), group = `attack-${i}`;
    if (!heard) return;
    const eventIds = heard.events.map(event => event.id), proof = `rhythm ${heard.start} ${heard.duration}`;
    // The ear hears one length. How it is divided into tied notes is a question of writing.
    if (same(heard.duration, attack.duration)) for (const { source } of attack.sources) {
      parts.push({ key: `rhythm:${source.id}`, kind: 'rhythm', material: 'structure', group, eventIds, proof });
      if (source.dots) parts.push({ key: `dot:${source.id}`, kind: 'rhythm', material: 'connectors', group, eventIds, proof });
      if (source.tieNext) parts.push({ key: `tie:${source.id}`, kind: 'rhythm', material: 'connectors', group, eventIds, proof });
    }
    const first = attack.sources[0]!.source.id, wanted = puzzle.expressions[first], written = heard.events[0]!;
    for (const mark of ['dynamic', 'articulation'] as const) if (wanted?.[mark] && written[mark] === wanted[mark]) {
      parts.push({ key: `${mark}:${first}`, kind: 'mark', material: 'decor', group: `${mark}-${i}`, eventIds: [written.id], proof: `${mark} ${heard.start} ${written[mark]}` });
    }
  });

  const rests = silences<ScoreSymbol>(symbols.filter(symbol => symbol.source.kind === 'rest'), rest => rest.localStart, rest => add(rest.localStart, rest.duration));
  const placedRests = silences<PlacedEvent>(
    workspace.events.filter(event => event.kind === 'rest').sort((a, b) => a.measure - b.measure || compare(a.start, b.start)),
    rest => rest.start, rest => add(rest.start, placedEventDuration(rest)));
  rests.forEach((silence, i) => {
    const heard = placedRests.find(item => item.measure === silence.measure && same(item.start, silence.start) && same(item.end, silence.end));
    if (heard) for (const { source } of silence.items) {
      parts.push({ key: `rest:${source.id}`, kind: 'rhythm', material: 'detail', group: `silence-${i}`, eventIds: heard.items.map(event => event.id), proof: `rest ${heard.measure} ${heard.start} ${heard.end}` });
    }
  });

  if (puzzle.melody) {
    const sounds = attacks.map(attack => chromatic(puzzle.melody!.pitches[attack.sources[0]!.source.id]!));
    for (const [i, { attack, proof }] of matchPitches(attacks, sounds, placed)) {
      parts.push({
        key: `pitch:${attacks[i]!.sources[0]!.source.id}`, kind: 'pitch', material: 'structure', group: `attack-${i}`,
        eventIds: attack.events.map(event => event.id), proof, ...(i === 0 ? { given: true as const } : {}),
      });
    }
  }
  return parts;
}

/** The parts that were still hidden at this stage, so only the ear can have found them. */
export function byEar(parts: readonly EarPart[], stage: Disclosure): readonly EarPart[] {
  return parts.filter(part => !part.given && (stage === 'sound' || stage === 'rhythm' && part.kind === 'pitch'));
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

/** How many things a listener would count: a tied note is one rhythm, and so is one silence. */
export function countParts(parts: readonly EarPart[], kind: EarKind): number {
  return new Set(parts.filter(part => part.kind === kind).map(part => part.group)).size;
}
/** "3 rhythms and 2 pitches", counted as they are heard: a tied note is one rhythm. */
export function describeParts(parts: readonly EarPart[], more = ''): string {
  const names: Record<EarKind, readonly [string, string]> = {
    rhythm: ['rhythm', 'rhythms'], pitch: ['pitch', 'pitches'], mark: ['expression mark', 'expression marks'],
  };
  const phrases = (['rhythm', 'pitch', 'mark'] as const).flatMap(kind => {
    const count = countParts(parts, kind);
    return count ? [`${count} ${names[kind][count === 1 ? 0 : 1]}`] : [];
  });
  if (more && phrases[0]) phrases[0] = phrases[0].replace(' ', ` ${more}`);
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

/** What to try next, in one short sentence. It names one measure and one thing to listen for, never a note or an answer. */
export function nextStep(puzzle: CraftPuzzle, workspace: WorkspaceState, right: readonly EarPart[], left: number, stage: Disclosure): string {
  if (!workspace.events.length) return 'Place what you hear, then Submit.';
  const has = (kind: EarKind, id: string) => right.some(part => part.kind === kind && part.eventIds.includes(id));
  const ordered = [...workspace.events].sort((a, b) => compare(startOf(puzzle, a), startOf(puzzle, b)));
  const rhythm = ordered.find(event => !has('rhythm', event.id));
  // What is open can be looked at. What is rolled up is for the ear.
  const again = (what: 'rhythm' | 'pitches', event: PlacedEvent) => stage === 'full' || stage === 'rhythm' && what === 'rhythm'
    ? `Compare the ${what} in Measure ${event.measure + 1}.`
    : `Listen to the ${what} in Measure ${event.measure + 1}.`;
  if (soundsAlike(puzzle, workspace)) {
    return left ? `It sounds just like the target! ${pieces(left)} left to write in.`
      : `It sounds just like the target! The blueprint writes it another way. ${stage === 'full' ? 'Compare the two.' : 'Reveal it to compare.'}`;
  }
  if (rhythm) return again('rhythm', rhythm);
  const pitch = puzzle.melody && ordered.find(event => event.kind === 'note' && !has('pitch', event.id));
  // Every note on one line is a good first pass at the rhythm. The melody is the second.
  const sounds = new Set(ordered.flatMap(event => event.pitch ? [chromatic(event.pitch)] : []));
  if (pitch && sounds.size === 1 && placedAttacks(puzzle, workspace).length > 2) return 'Now find the melody: move the notes up or down.';
  if (pitch) return again('pitches', pitch);
  const mark = ordered.find(event => (['dynamic', 'articulation'] as const).some(kind =>
    event[kind] && !right.some(part => part.key.startsWith(kind) && part.eventIds.includes(event.id))));
  if (mark) return `Listen for loud, soft and short notes in Measure ${mark.measure + 1}.`;
  return `All right so far! ${pieces(left)} to go.`;
}
const pieces = (count: number) => count === 1 ? '1 piece' : `${count} pieces`;

/** Uno's words after a check. New finds come first. Without any, what is still right gets its due. */
export function checkHeadline(fresh: readonly EarPart[], right: readonly EarPart[], before: readonly EarPart[]): string {
  if (fresh.length) return before.length ? `${describeParts(fresh, 'more ')} by ear!` : `You found ${describeParts(fresh)} by ear!`;
  const now = describeParts(right.filter(part => !part.given));
  if (!now) return 'Good try! Listen once more, then change something.';
  return `You have ${now} right.`;
}
