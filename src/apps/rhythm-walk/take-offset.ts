import { alignAttacks } from './alignment.ts';
import { assessAttempt } from './assessment.ts';
import type { Assessment } from './assessment.ts';
import type { AttemptRecord } from './capture.ts';
import { capturedHolds } from './evidence.ts';
import { estimateCompleteTake, estimateOffset, inputKind, takeEstimate } from './offset.ts';
import type { TimingOffset } from './offset.ts';

/** What this visit has learned about the sound delay. */
export interface VisitTiming {
  /** The offset new takes start with. */
  readonly saved?: TimingOffset;
  /** Recent measurements, newest first. They can explain a later take, never overrule one. */
  readonly recent: readonly TimingOffset[];
  /** A large change seen in the last take. It counts only if the next take agrees. */
  readonly unconfirmed?: TimingOffset;
}
export type OffsetSource =
  | 'saved'      // The offset the take started with, or none.
  | 'first'      // The visit's first measurement.
  | 'updated'    // This take measured a different delay, now saved.
  | 'take'       // This take's own measurement, for this take only.
  | 'recent'     // An earlier measurement from this visit, for this take only.
  | 'unmatched'; // Nothing known lines the take up.
export interface TakeTiming { record: AttemptRecord; assessment: Assessment; visit: VisitTiming; source: OffsetSource; reason?: string }

const recentLimit = 3;
/** Changing headphones can move the delay this far between takes. Beyond it, one take is as likely to
 * be the student playing off the beat, so a second take must agree. Provisional, in seconds. */
const largestChange = .25, agreement = .08;
const remember = (visit: VisitTiming, offset: TimingOffset): readonly TimingOffset[] => [offset, ...visit.recent.filter(o => o !== offset)].slice(0, recentLimit);

/** A press after the first beat that the correction moves back into the count-in was thrown away by
 * the correction, not by the student. */
function dropsPlayedNote(record: AttemptRecord) {
  return !!record.timingOffset && capturedHolds(record).some(h => h.countIn && record.events[h.eventIndex]!.region !== 'count-in');
}
/** A cheap test before the full assessment: most of the take must already sit near this offset. */
function plausible(record: AttemptRecord, offset: TimingOffset) {
  const expected = record.plan.notes.map(n => n.start), actual = capturedHolds(record, offset).filter(h => !h.countIn).map(h => h.down);
  return alignAttacks(expected, actual, record.policy.attackWindow).pairs.length >= .8 * Math.max(expected.length, actual.length);
}

/** The part of the recording this offset may use: as much as if the take had started with it. A
 * recording kept open for a late ending holds more than an earlier offset may be scored on. A press
 * after the usual end counts only as the last note: anything else was never recorded before either. */
function within(record: AttemptRecord): AttemptRecord {
  const { captureEnd, duration, notes } = record.plan, offset = record.timingOffset?.seconds ?? 0;
  if (record.status !== 'completed' || record.endedAt <= captureEnd) return record;
  const stray = record.events.find(e => e.accepted && e.action === 'down' && e.time >= captureEnd
    && Math.abs(e.time - offset - notes.at(-1)!.start) > record.policy.attackWindow);
  const end = Math.min(Math.max(captureEnd, duration + record.policy.releaseGrace + offset), stray?.time ?? Infinity);
  return { ...record, events: record.events.filter(e => e.time < end), endedAt: Math.min(record.endedAt, end) };
}
/** What a take's own presses, and the visit's earlier takes, say about its delay. Releases play no part. */
function measure(record: AttemptRecord, visit: VisitTiming) {
  const press = record.events.find(e => e.accepted && e.action === 'down');
  const usable = (o: TimingOffset | undefined): o is TimingOffset => !!press && o?.input === inputKind(press.source);
  const nearest = [...visit.recent, record.timingOffset].find(usable);
  return { usable, nearest, own: estimateCompleteTake(record, nearest?.seconds), dense: estimateOffset(record) };
}
/** The latest offset `judgeTake` could choose for a take, in seconds, before its last release is known. */
export function possibleDelay(record: AttemptRecord, visit: VisitTiming): number {
  const { usable, own, dense } = measure(record, visit);
  return Math.max(0, ...[own, dense].map(e => e.ok ? e.offset.seconds : 0),
    ...visit.recent.filter(o => usable(o) && plausible(record, o)).map(o => o.seconds));
}

/** Judge the delay on one finished take. A take that the known offset explains keeps it, so its
 * score is unchanged. Only a take that would go unscored, or lose a played note to the count-in,
 * is scored with another offset. Received times and note lengths are never altered. */
export function judgeTake(recording: AttemptRecord, visit: VisitTiming, automatic = true): TakeTiming {
  const record = within(recording);
  const apply = (offset: TimingOffset) => within({ ...recording, timingOffset: offset });
  const keep = (source: OffsetSource = 'saved', reason?: string): TakeTiming => ({ record, assessment: assessAttempt(record), visit, source, ...(reason ? { reason } : {}) });
  if (record.microphone || record.status !== 'completed' || !automatic) return keep();
  let reason: string | undefined;
  if (!record.timingOffset) {
    const measured = estimateOffset(recording);
    if (measured.ok) {
      const next = apply(measured.offset);
      return { record: next, assessment: assessAttempt(next), visit: { saved: measured.offset, recent: remember(visit, measured.offset) }, source: 'first' };
    }
    reason = measured.reason;
  }
  const known = keep('saved', reason);
  const { assessment } = known;
  const tooMuch = assessment.expectedAttacks > assessment.policy.maximumExpectedAttacks || assessment.capturedAttacks > assessment.policy.maximumCapturedAttacks;
  if (!assessment.expectedAttacks || !assessment.capturedAttacks || tooMuch) return known;
  const fits = assessment.basis !== 'unavailable';

  function attempt(offset: TimingOffset) {
    const next = apply(offset), result = assessAttempt(next);
    return result.basis === 'performed' ? { record: next, assessment: result } : null;
  }
  const { usable, nearest, own, dense } = measure(recording, visit);
  const measured = own.ok ? own : dense;
  // A take that fits teaches the visit where the delay is now, without changing its own score or
  // the saved offset.
  if (fits && !dropsPlayedNote(record)) return measured.ok ? { ...known, visit: { saved: visit.saved, recent: remember(visit, measured.offset) } } : known;
  let unconfirmed: TimingOffset | undefined;
  if (measured.ok && nearest && Math.abs(measured.offset.seconds - nearest.seconds) > largestChange
    && !(usable(visit.unconfirmed) && Math.abs(measured.offset.seconds - visit.unconfirmed.seconds) <= agreement)) unconfirmed = measured.offset;
  else if (measured.ok) {
    const { offset } = measured, judged = attempt(offset);
    if (judged) {
      const recent = remember(visit, offset);
      // Four or five notes explain themselves, but are too few to set the offset for later takes.
      // A tap-along calibration is the student's own choice and stays until they change it.
      const save = offset.samples >= takeEstimate.denseAttacks && visit.saved?.method !== 'tap';
      return { ...judged, visit: { saved: save ? offset : visit.saved, recent }, source: save ? 'updated' : 'take' };
    }
  }
  if (!fits) for (const offset of visit.recent) {
    if (!usable(offset) || !plausible(apply(offset), offset)) continue;
    const judged = attempt(offset);
    if (judged) return { ...judged, visit, source: 'recent' };
  }
  return fits ? known : { ...known, source: 'unmatched', visit: { saved: visit.saved, recent: visit.recent, ...(unconfirmed ? { unconfirmed } : {}) }, reason: measured.ok ? reason ?? 'This take’s timing could not be measured.' : measured.reason };
}
