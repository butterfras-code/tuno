/** Performing a Rhythm Craft puzzle: what a take shows, what stays earned and what that is worth. It draws nothing and
 * stores nothing. Uno234 plans, records and assesses the take; this reads its verdict against the puzzle.
 * See docs/architecture/rhythm-craft-perform.md. */
import { createScore, deriveScore, type RhythmScore } from '../../music/score.ts';
import type { AttemptRecord } from '../rhythm-walk/capture.ts';
import type { Assessment } from '../rhythm-walk/assessment.ts';
import { assessAttempt, sustainEvidence } from '../rhythm-walk/assessment.ts';
import { assessmentPolicy } from '../rhythm-walk/assessment-policy.ts';
import { evaluateAttempt } from '../rhythm-walk/evaluation.ts';
import type { Exercise } from '../rhythm-walk/fixtures.ts';
import type { PlayStyle } from '../rhythm-walk/play-policy.ts';
import { musicalFeedback, unalignedTake } from '../rhythm-walk/results.ts';
import { rewardPolicy } from '../rhythm-walk/rewards.ts';
import { sourcePolicy } from '../rhythm-walk/shared/meter.ts';
import { planPassage, prototypeTiming } from '../rhythm-walk/timing.ts';
import type { Disclosure, EarPart } from './listen.ts';
import type { CraftPuzzle, MaterialCounts, PlacedEvent, WorkspaceState } from './model.ts';
import type { TakePlayback } from './playback.ts';
import { zeroMaterials } from './rewards.ts';

/** Uno234's timing, except that coming in a hair early still counts as coming in. Many of these puzzles have only four
 * notes, too few to measure a delay from, and the first is usually on the first beat. */
export const performTiming = { ...prototypeTiming, earlyStart: 0.15 };

/** Uno234 looks for the player's own tempo, and needs four notes that agree. In a puzzle of four notes one slip leaves
 * three: the take goes unread, or its beat bends toward the slip. The clicks are the other fair way to read it. They
 * decide when they find more right, and read an unread take only if at least half of it is on them. This comes after
 * every correction for a late sound, so a take on a late headset still asks for a timing check. */
export function fairAssessment(record: AttemptRecord, own: Assessment): Assessment {
  if (record.status !== 'completed' || !own.capturedAttacks || own.rhythm === 100) return own;
  // More notes than any passage has: no tempo is looked for, and the clicks are the measure.
  const clicks = assessAttempt({ ...record, assessmentPolicy: { ...(record.assessmentPolicy ?? assessmentPolicy), minimumTempoAttacks: 1000 } });
  if (clicks.rhythm === null) return own;
  const right = ({ matches }: Assessment) => matches.filter(match => match.credit === 1).length;
  if (own.rhythm !== null) return right(clicks) > right(own) ? clicks : own;
  return 2 * right(clicks) >= Math.max(own.expectedAttacks, own.capturedAttacks) ? clicks : own;
}

/** The whole puzzle, or one measure to rehearse. */
export type PerformScope = 'all' | 0 | 1;

/** The puzzle's own music, always, whatever the student looks at. Event ids stay the puzzle's.
 * One measure alone ends at its barline and starts with a fresh attack, so a tie across the barline is let go. */
export function performExercise(puzzle: CraftPuzzle, scope: PerformScope): Exercise {
  const measures = scope === 'all' ? puzzle.score.measures : [puzzle.score.measures[scope]!].map(({ meter, notes }) => ({
    meter, notes: notes.map((event, i) => i === notes.length - 1 ? { ...event, tieNext: false } : event),
  }));
  const score: RhythmScore = scope === 'all' ? puzzle.score : createScore({ measures });
  return { id: `${puzzle.id}-${scope}`, label: 'Rhythm Craft', description: '', score };
}

const planFor = (puzzle: CraftPuzzle, scope: PerformScope, bpm: number) => {
  const { score } = performExercise(puzzle, scope);
  return planPassage(score.measures, bpm, undefined, sourcePolicy(score.measures[0]!).pulse);
};
/** How many sounds are long enough for Tap + Hold to check at this tempo. The policy belongs to Uno234. */
export function holdsToCheck(puzzle: CraftPuzzle, scope: PerformScope, bpm: number): number {
  return planFor(puzzle, scope, bpm).notes.filter(note => sustainEvidence(note.end - note.start, null, false, note.end - note.start).eligible).length;
}

export type HoldOutcome = 'good' | 'short' | 'long' | 'unchecked';
export interface NoteOutcome {
  /** The target event that starts this sound. */
  readonly id: string;
  /** Beats of music, as a share of the passage. */
  readonly at: number;
  readonly until: number;
  readonly timing: 'in-time' | 'early' | 'late' | 'missing';
  /** Another attack split this sound, so its rhythm is not right yet. */
  readonly split: boolean;
  /** Null when the method does not hear lengths, or the note was not played. */
  readonly hold: HoldOutcome | null;
  /** It lasts through a dot or a tie. */
  readonly joined: boolean;
}
export interface RestOutcome { readonly id: string; readonly at: number; readonly until: number; readonly quiet: boolean;
  /** The student played on both sides of it. Silence alone shows nothing. */
  readonly shown: boolean }
/** One press, placed by the student's own beat, so it lines up with what the assessment heard. */
export interface PlayedMark { readonly at: number; readonly until: number; readonly note: number | null; readonly held: boolean }
export interface TakeReading {
  readonly style: PlayStyle;
  readonly scope: PerformScope;
  readonly finished: boolean;
  /** Uno234 could line the presses up with the music. Without that nothing is judged. */
  readonly judged: boolean;
  /** Presses arrived but fit no steady beat. A sound delay is as likely as the student. */
  readonly unaligned: boolean;
  readonly notes: readonly NoteOutcome[];
  readonly rests: readonly RestOutcome[];
  readonly played: readonly PlayedMark[];
  /** Everything played, nothing added, rests quiet: Uno234's top tier in one take. */
  readonly whole: boolean;
  /** The same take also held its long notes. */
  readonly wholeHeld: boolean;
  readonly targetBpm: number;
  readonly bpm: number | null;
  /** The presses as they fell, corrected for a measured sound delay and for nothing else. */
  readonly heard: TakePlayback;
  /** Uno234's one suggestion, in its own words. */
  readonly suggestion: string | null;
  readonly summary: string;
}

export const inTime = (note: NoteOutcome) => note.timing === 'in-time' && !note.split;

export function readTake(scope: PerformScope, record: AttemptRecord, assessment: Assessment): TakeReading {
  const { plan } = record, style = record.playStyle ?? 'hold';
  const evaluation = evaluateAttempt(record, record.timingOffset, assessment);
  const finished = record.status === 'completed';
  const judged = finished && evaluation.evidenceAvailable;
  const events = record.exercise.score.measures.map(measure => measure.notes);
  // The assessment fits one tempo and one starting shift. Marks use the same two numbers.
  const scale = assessment.performedBeat === null ? 1 : assessment.performedBeat / plan.pulseSeconds;
  const shift = assessment.startingDisplacement ?? 0;
  const own = (seconds: number) => (seconds - shift) / scale;
  const share = (seconds: number) => seconds / plan.duration;
  const extras = evaluation.extra.map(i => own(evaluation.holds[i]!.down));

  const notes = plan.notes.map((note, i): NoteOutcome => {
    const at = evaluation.matches.findIndex(match => match.expected === i), match = evaluation.matches[at];
    const error = assessment.matches[at]?.error ?? 0;
    const start = match ? own(evaluation.holds[match.hold]!.down) : note.start;
    return {
      id: events[note.sources[0]!.measure]![note.sources[0]!.event]!.id,
      at: share(note.start), until: share(note.end),
      timing: !match ? 'missing' : match.attackAccepted ? 'in-time' : error < 0 ? 'early' : 'late',
      split: extras.some(time => time > start && time < note.end),
      hold: !match || style === 'tap' ? null
        : match.durationFeedback === 'accepted' ? 'good'
        : match.durationFeedback === 'short' ? 'short'
        : match.durationFeedback === 'not-graded' ? 'unchecked'
        // A short sound that ran into a rest is a rest to fix, not a length to grade.
        : assessment.matches[at]?.duration?.eligible === false ? 'unchecked' : 'long',
      joined: note.sources.length > 1 || note.sources.some(source => events[source.measure]![source.event]!.dots > 0),
    };
  });
  const rests = plan.rests.map((rest, i): RestOutcome => {
    const before = plan.notes.filter(note => note.end <= rest.start + 1e-9).length - 1, after = plan.notes.findIndex(note => note.start >= rest.end - 1e-9);
    return {
      id: events[rest.source.measure]![rest.source.event]!.id, at: share(rest.start), until: share(rest.end),
      quiet: !evaluation.restViolations.some(violation => violation.rest === i),
      shown: (before >= 0 || after >= 0) && [before, after].every(n => n < 0 || notes[n]!.timing !== 'missing'),
    };
  });
  const played = evaluation.holds.flatMap((hold, i): PlayedMark[] => hold.countIn ? [] : [{
    at: share(own(hold.down)), until: share(own(hold.up ?? record.endedAt - hold.correction)),
    note: evaluation.matches.find(match => match.hold === i)?.expected ?? null, held: style === 'hold',
  }]);
  // One long rest can be written as several, and one press can only break it once. What counts is whether any broke.
  const whole = judged && notes.length > 0 && !evaluation.missing.length && !evaluation.extra.length && rests.every(rest => rest.quiet)
    && assessment.rhythm !== null && assessment.rhythm >= rewardPolicy.rhythm[0];
  const words = musicalFeedback(record, assessment);
  return {
    style, scope, finished, judged, unaligned: unalignedTake(record, assessment), notes, rests, played, whole,
    wholeHeld: whole && style === 'hold' && assessment.hold !== null && assessment.hold >= rewardPolicy.hold[0],
    heard: {
      presses: evaluation.holds.filter(hold => !hold.countIn).map(hold => ({ down: hold.down, up: hold.up ?? record.endedAt - hold.correction })),
      duration: plan.duration,
    },
    targetBpm: record.bpm, bpm: assessment.tempo?.bpm ?? null, ...words,
  };
}

/** Facts about the target that a complete take has shown. Each is named after the music, so it can be earned once and
 * from any method. Later methods add their own kinds, such as `pitch:` or `fingering:`. */
export type PerformFact = `time:${string}` | `ear:${string}` | `rest:${string}` | `hold:${string}` | `joined:${string}` | 'take:notes' | 'take:holds';

/** What this take proves. A rehearsed measure, a stopped take and a take nobody could judge prove nothing here.
 * `ownEar` says whether the student knows a note's rhythm from listening alone. */
export function takeFacts(reading: TakeReading, ownEar: (id: string) => boolean): readonly PerformFact[] {
  if (reading.scope !== 'all' || !reading.judged) return [];
  const facts: PerformFact[] = [];
  for (const note of reading.notes) {
    if (inTime(note)) {
      facts.push(`time:${note.id}`);
      if (ownEar(note.id)) facts.push(`ear:${note.id}`);
    }
    if (note.hold === 'good') facts.push(`hold:${note.id}`, ...(note.joined ? [`joined:${note.id}` as const] : []));
  }
  for (const rest of reading.rests) if (rest.quiet && rest.shown) facts.push(`rest:${rest.id}`);
  if (reading.whole) facts.push('take:notes');
  if (reading.wholeHeld) facts.push('take:holds');
  return facts;
}

/** Whether a note's rhythm came from the ear: it was still rolled up, or the student had already written it down from
 * listening. So solving the puzzle first, by ear, costs nothing here. A rhythm that was shown first is read, not heard. */
export function knownByEar(id: string, listening: boolean, opened: Disclosure, secured: readonly EarPart[]): boolean {
  return listening && (opened === 'sound' || secured.some(part => part.key === `rhythm:${id}`));
}

export const THREE = 3;
/** What a set of facts is worth in all. It only grows with the set, and a take pays the difference.
 * Playing pays about a third of what building pays, so the workshop still runs on building. */
export function performMaterials(facts: Iterable<PerformFact>): MaterialCounts {
  const all = [...new Set(facts)], count = (kind: string) => all.filter(fact => fact.startsWith(kind)).length;
  return {
    structure: Math.floor((count('time:') + count('hold:') + count('ear:')) / THREE),
    detail: count('rest:') ? 1 : 0,
    connectors: count('joined:') ? 1 : 0,
    decor: count('take:'),
  };
}

/** One puzzle's performance record: every fact shown so far, and materials that wait for the building to be finished. */
export interface PerformProgress {
  readonly facts: ReadonlySet<PerformFact>;
  readonly pending: MaterialCounts;
  /** The construction matched the target at some Submit. Later edits cannot undo that. */
  readonly built: boolean;
  /** Complete takes, for wording only. Nothing is limited. */
  readonly takes: number;
}
export const freshPerform = (): PerformProgress => ({ facts: new Set(), pending: zeroMaterials(), built: false, takes: 0 });

const each = (change: (id: keyof MaterialCounts) => number): MaterialCounts =>
  ({ structure: change('structure'), detail: change('detail'), connectors: change('connectors'), decor: change('decor') });

/** Keep what a take proved. `earned` is what this take added; `deposit` is what can be spent now. */
export function bankTake(progress: PerformProgress, proved: readonly PerformFact[]) {
  const facts = new Set([...progress.facts, ...proved]);
  const before = performMaterials(progress.facts), after = performMaterials(facts);
  const earned = each(id => after[id] - before[id]);
  const fresh = proved.filter(fact => !progress.facts.has(fact));
  const pending = progress.built ? progress.pending : each(id => progress.pending[id] + earned[id]);
  return { progress: { ...progress, facts, pending, takes: progress.takes + 1 }, fresh, earned, deposit: progress.built ? earned : zeroMaterials() };
}
/** Finishing the construction delivers whatever waited, once. */
export function finishBuilding(progress: PerformProgress) {
  return { progress: { ...progress, built: true, pending: zeroMaterials() }, deposit: progress.built ? zeroMaterials() : progress.pending };
}

// --- Words ---
export interface SkillRow { readonly id: 'time' | 'hold' | 'rest'; readonly label: string; readonly right: number;
  /** Null when saying it would give away a rhythm that is still hidden. */
  readonly total: number | null; readonly note?: string }
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
/** Each skill this take could be checked on, by itself. A skill nobody checked is not mentioned as a score. */
export function skillRows(reading: TakeReading, hidden: boolean): readonly SkillRow[] {
  if (!reading.judged) return [];
  const { notes, rests, style } = reading, rows: SkillRow[] = [];
  if (notes.length) rows.push({ id: 'time', label: 'In time', right: notes.filter(inTime).length, total: notes.length });
  if (style === 'hold') {
    const long = notes.filter(note => note.hold && note.hold !== 'unchecked'), short = notes.filter(note => note.hold === 'unchecked').length;
    // How many of the notes are long is part of the rhythm.
    rows.push({ id: 'hold', label: 'Held', right: long.filter(note => note.hold === 'good').length, total: hidden && long.length ? null : long.length,
      ...(!long.length ? { note: 'No notes long enough to check at this speed' } : short && !hidden ? { note: `${short} too short to check` } : {}) });
  }
  if (rests.length) rows.push({ id: 'rest', label: 'Quiet rests', right: rests.filter(rest => rest.quiet && rest.shown).length, total: rests.length });
  return rows;
}
/** "3 notes in time, 2 long notes held": what a set of facts means to a student. */
export function describeFacts(facts: readonly PerformFact[]): string {
  const count = (kind: string) => facts.filter(fact => fact.startsWith(kind)).length;
  return [
    ...(facts.includes('take:holds') ? ['a whole take with every hold'] : facts.includes('take:notes') ? ['a whole take'] : []),
    ...(count('time:') ? [`${plural(count('time:'), 'note')} in time`] : []),
    ...(count('hold:') ? [`${plural(count('hold:'), 'long note')} held`] : []),
    ...(count('rest:') ? [plural(count('rest:'), 'quiet rest')] : []),
    ...(count('ear:') ? [`${count('ear:')} by ear`] : []),
  ].join(', ');
}

export function takeHeadline(reading: TakeReading, { built, played }: { built: boolean; played: boolean }): string {
  if (!reading.judged || !reading.notes.some(note => note.timing !== 'missing')) return reading.summary;
  if (reading.whole) return reading.scope !== 'all' ? `You played measure ${reading.scope + 1}!`
    : !built && !played ? 'You can play it!'
    : !reading.wholeHeld ? 'You played it all!'
    : reading.notes.some(note => note.hold === 'unchecked') ? 'Every note, and the long ones held!' : 'Every note, every length!';
  const right = reading.notes.filter(inTime).length;
  return right ? `${right} of ${plural(reading.notes.length, 'note')} in time` : reading.summary;
}

export type NextAction = 'timing' | 'measure-1' | 'measure-2' | 'all' | 'hold' | 'build' | 'memory' | 'faster';
export interface NextStep { readonly text: string; readonly action?: NextAction }
/** What went wrong, when it was one thing and the student may see where the notes go. */
function oneSlip({ notes, played, rests }: TakeReading): string | null {
  const wrong = notes.filter(note => note.timing !== 'in-time'), extra = played.filter(press => press.note === null);
  const where = (share: number) => `measure ${share < 0.5 ? 1 : 2}`;
  if (wrong.length === 1 && !extra.length) {
    const { timing, at } = wrong[0]!;
    return timing === 'missing' ? `Nearly! You skipped a note in ${where(at)}.` : `Nearly! A note in ${where(at)} came ${timing}.`;
  }
  // A note far enough off is a missing one and an extra one. To the player it is one note that came late.
  if (wrong.length === 1 && extra.length === 1 && wrong[0]!.timing === 'missing') {
    const i = notes.indexOf(wrong[0]!), { at } = wrong[0]!, press = extra[0]!.at;
    if (press > (notes[i - 1]?.at ?? -1) && press < (notes[i + 1]?.at ?? 2)) return `Nearly! A note in ${where(at)} came ${press < at ? 'early' : 'late'}.`;
  }
  if (wrong.length || !extra.length) return null;
  const at = extra[0]!.at;
  if (extra.every(press => notes.some(note => note.joined && press.at > note.at && press.at < note.until))) return 'Tied notes are one sound. Play the first and let it last.';
  if (rests.some(rest => at >= rest.at && at < rest.until)) return `Nearly! Keep the rest in ${where(at)} quiet.`;
  return extra.length === 1 ? `Nearly! There’s one extra tap in ${where(at)}.` : null;
}
/** One invitation, never a list. The nearest useful step comes first. */
export function nextTry(reading: TakeReading, { built, played, hidden, display, longNotes, bpm }: {
  built: boolean; /** A whole take came before this one. */ played: boolean; /** The rhythm is rolled up, so no word may place its notes. */ hidden: boolean; display: PerformDisplay; longNotes: number; bpm: number;
}): NextStep {
  if (reading.unaligned) return { text: 'Follow the clicks. If they sound late, check your timing.', action: 'timing' };
  if (!reading.whole) {
    const trouble = [0, 1].map(measure => reading.notes.filter(note => (note.at < 0.5 ? 0 : 1) === measure && (!inTime(note) || note.hold === 'short' || note.hold === 'long')).length
      + reading.rests.filter(rest => (rest.at < 0.5 ? 0 : 1) === measure && !rest.quiet).length);
    if (reading.scope === 'all' && reading.judged && reading.notes.some(inTime)) for (const measure of [0, 1] as const) {
      if (trouble[measure]! >= 2 && !trouble[1 - measure]) return { text: `Measure ${measure + 1} is the tricky one. Practice it alone.`, action: `measure-${measure + 1}` as NextAction };
    }
    const slip = reading.scope === 'all' && reading.judged && !hidden ? oneSlip(reading) : null;
    return { text: slip ?? reading.suggestion ?? 'So close. Play it once more.' };
  }
  if (reading.scope !== 'all') return { text: 'Now put it back in the whole piece.', action: 'all' };
  if (!built && !played) return { text: 'Can you write it?', action: 'build' };
  if (reading.style === 'tap' && longNotes) return { text: 'Now hold each note for its full length.', action: 'hold' };
  if (reading.style === 'hold' && !reading.wholeHeld && reading.suggestion) return { text: reading.suggestion };
  if (display !== 'memory') return { text: 'Can you play it without looking?', action: 'memory' };
  if (bpm <= 180) return { text: 'Try it a little faster.', action: 'faster' };
  return { text: built ? 'On to the next one?' : 'Can you write it?', ...(built ? {} : { action: 'build' as const }) };
}

/** What the student can look at while playing. Only what the puzzle has already shown, or the student wrote. */
export type PerformDisplay = 'memory' | 'mine' | 'rhythm' | 'blueprint' | 'notation';
export function displayChoices({ opened, melodic, written, built }: { opened: Disclosure; melodic: boolean; written: boolean; built: boolean }): readonly PerformDisplay[] {
  return [
    'memory',
    ...(written && !built ? ['mine' as const] : []),
    // Rhythm alone stays useful after the melody opens: this method plays no pitches.
    ...(opened === 'rhythm' || melodic && opened === 'full' ? ['rhythm' as const] : []),
    ...(opened === 'full' ? ['blueprint' as const] : []),
    ...(built ? ['notation' as const] : []),
  ];
}

/** The answer as written music. Only a finished puzzle may show it. */
export function targetWorkspace(puzzle: CraftPuzzle): WorkspaceState {
  const { symbols } = deriveScore(puzzle.score);
  const events = symbols.map(({ source, measure, localStart }): PlacedEvent => ({
    id: source.id, measure, start: localStart, kind: source.kind, type: source.type, dots: source.dots ? 1 : 0,
    ...(puzzle.melody?.pitches[source.id] ? { pitch: puzzle.melody.pitches[source.id]! } : {}),
    ...puzzle.expressions[source.id],
  }));
  return { events, nextId: events.length + 1, ties: symbols.flatMap(({ source }, i) => source.tieNext ? [{ id: `tie-${source.id}`, fromId: source.id, toId: symbols[i + 1]!.source.id }] : []) };
}
