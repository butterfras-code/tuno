/** Presentation timing, deliberately independent of pitch detection and display smoothing. */
export type FeedbackEvidence = { note: number; cents: number } | null;
import type { TunerLimits } from '../music/tool-options.ts';
import type { UnoPose } from '../shared/ui/uno-pose.ts';
export type { UnoPose } from '../shared/ui/uno-pose.ts';
export const TUNER_FEEDBACK = {
  holdMs: 2500,
  graceMs: 220,
  /** Progress lost per ms outside after the grace. Two makes even in-and-out swings lose ground. */
  drainRate: 2,
} as const;

/** The one in-or-out rule: enter at the first limit, stay until past the second. */
export const isInTune = (cents: number, limits: TunerLimits, already = false) =>
  Math.abs(cents) <= (already ? limits.leaveCents : limits.enterCents);

export function createTunerFeedback() {
  const { holdMs, graceMs, drainRate } = TUNER_FEEDBACK;
  let previous: number | null = null;
  /** Remembered through a brief dropout, so an unreliable frame does not ask for a fresh entry. */
  let entered = false;
  let held = 0;
  let badSince: number | null = null;
  let missingSince: number | null = null;
  let outSince: number | null = null;
  let silentSince: number | null = null;
  let note: number | null = null;
  let noteSince = 0;
  let rewardedNote: number | null = null;
  let caughtAt: number | null = null;
  let pose: UnoPose = 'rest';
  let wasGood = false;
  let reward = 0;
  return {
    reset() {
      previous = null; entered = false; held = 0; badSince = missingSince = silentSince = outSince = null;
      note = rewardedNote = caughtAt = null; pose = 'rest'; wasGood = false;
    },
    update(now: number, evidence: FeedbackEvidence, silent: boolean, limits: TunerLimits) {
      const last = previous ?? now;
      const dt = Math.max(0, now - last);
      previous = now;
      if (dt > 250) { held = 0; wasGood = false; }
      // The time since the last update belongs to the state it was in. Outside, only
      // the part after the grace drains. Missing evidence never drains; see below.
      if (outSince !== null && badSince !== null) {
        held = Math.max(0, held - drainRate * Math.max(0, now - Math.max(last, badSince + graceMs)));
      }
      if (evidence && evidence.note !== note) {
        note = evidence.note; noteSince = now; held = 0; entered = false; wasGood = false;
      }
      if (evidence === null) { noteSince = now; missingSince ??= now; }
      // Silence and lost pitch pause briefly, then end the hold.
      if (missingSince !== null && now - missingSince > graceMs) { held = 0; entered = false; }
      if (evidence !== null) {
        missingSince = null;
        entered = isInTune(evidence.cents, limits, entered);
      }
      const inTune = evidence !== null && entered;
      if (silent) silentSince ??= now;
      else silentSince = null;
      if (evidence !== null && !inTune) outSince ??= now;
      else outSince = null;
      if (inTune) {
        if (wasGood) held = Math.min(holdMs, held + dt);
        badSince = null;
      } else badSince ??= now;
      wasGood = inTune;
      if (rewardedNote !== null && (
        (silentSince !== null && now - silentSince >= 500)
        || (outSince !== null && now - outSince >= 700)
        || (evidence !== null && evidence.note !== rewardedNote && now - noteSince >= 250)
      )) { rewardedNote = null; held = 0; }
      if (caughtAt !== null && now - caughtAt < 1100) pose = 'catch';
      else {
        caughtAt = null;
        if (inTune) {
          if (rewardedNote !== null) pose = 'happy';
          else if (held >= holdMs) {
            rewardedNote = note; caughtAt = now; pose = 'catch'; reward++;
          } else pose = held >= 1200 ? 'beg' : held >= 250 ? 'wag' : 'rest';
        } else if (badSince !== null && now - badSince > graceMs) pose = 'rest';
      }
      return { inTune, pose, progress: rewardedNote !== null && inTune ? 1 : held / holdMs, reward };
    },
  };
}
