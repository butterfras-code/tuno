import { stringStop } from '../../../shared/input/fingering-code.ts';
import type { PromptToken } from '../../../shared/input/fingering-policy.ts';
import { chromatic, type SpelledPitch } from './notation.ts';
import { stringPitch } from './string-fingering.ts';
import type { FingeringConfiguration } from './fingering.ts';

/** Focus filters the questions. Every sounding equivalent remains a correct answer. */
export function onString(chart: FingeringConfiguration, pitch: SpelledPitch, focus?: string) {
  return !!chart.pitches[chromatic(pitch)]?.some(code => !focus || code.startsWith(focus + ':'));
}

/** One set for the exercise, including alternatives. Never derive hints from the current question. */
export function exercisePlacements(chart: FingeringConfiguration, pool: readonly SpelledPitch[], focus?: string) {
  const placements = new Set<string>();
  for (const pitch of pool) for (const code of chart.pitches[chromatic(pitch)] ?? []) {
    const stop = stringStop(code);
    if (stop && (!focus || focus === stop.string) && stop.placement.length > 1) placements.add(stop.placement);
  }
  return [...placements];
}

/** Only teach a new movement when some pitch needs it. An ordinary
 * equivalent on an available string makes the altered stop optional. */
export function requiredPlacement(chart: FingeringConfiguration, pool: readonly SpelledPitch[], focus?: string) {
  for (const pitch of pool) {
    const choices = (chart.pitches[chromatic(pitch)] ?? []).map(stringStop)
      .filter(stop => stop && (!focus || focus === stop.string));
    if (choices.length && choices.every(stop => stop!.placement.length > 1)) return choices[0]!.placement;
  }
}

type Stop = NonNullable<ReturnType<typeof stringStop>>;
type Result = 'correct' | 'alternate' | 'wrong-string' | 'wrong-finger' | 'wrong-placement';
export interface StringEvidence {
  result: Result;
  /** The placement requested by a reminder, independent of the eventual scored answer. */
  cue?: Stop;
  /** The student's next attack sounded right. It may be a different valid fingering. */
  corrected?: Stop;
}

/** Match the complete answer set before distinguishing a string, finger or placement. */
function classify(chart: FingeringConfiguration, pitch: SpelledPitch, code: string): StringEvidence | undefined {
  const actual = stringStop(code);
  const choices = chart.pitches[chromatic(pitch)];
  if (!actual || !choices?.length || stringPitch(chart, code) === undefined) return;
  if (choices.includes(code)) return { result: code === choices[0] ? 'correct' : 'alternate' };
  const sameString = choices.map(stringStop).filter(choice => choice?.string === actual.string);
  if (!sameString.length) return { result: 'wrong-string' };
  const cue = actual.finger ? sameString.find(choice => choice?.finger === actual.finger) : undefined;
  return cue ? { result: 'wrong-placement', cue } : { result: 'wrong-finger' };
}

export function placementCorrection(chart: FingeringConfiguration, pitch: SpelledPitch, code: string) {
  return classify(chart, pitch, code)?.cue;
}

export function placementName(placement: string) {
  const modifier = placement.endsWith('-') ? 'Low ' : placement.endsWith('+') ? 'High ' : 'Finger ';
  return modifier + placement[0];
}

export function positionName(stop: Stop) {
  return stop.position ? (stop.position === 'half' ? 'Half' : 'First') + ' position. ' : '';
}

/** The activity owns the clock. A coaching cue passes no scored observation to it. */
export class StringCoach {
  // Auto Every can have both a visible question and a lookahead question in play.
  private used: (PromptToken & { pitch: number; target?: Stop })[] = [];
  correction(token: PromptToken, chart: FingeringConfiguration, pitch: SpelledPitch, code: string,
    report?: (evidence: StringEvidence) => void) {
    const evidence = classify(chart, pitch, code);
    if (!evidence) return;
    const midi = chromatic(pitch);
    const previous = this.used.find(item => item.session === token.session && item.prompt === token.prompt && item.pitch === midi);
    if (previous) {
      // Correct Only can keep this question after a scored miss. Only the next attack is a retry.
      if (previous.target && (evidence.result === 'correct' || evidence.result === 'alternate')) evidence.corrected = previous.target;
      delete previous.target;
      delete evidence.cue;
    } else if (evidence.cue) {
      this.used.push({ ...token, pitch: midi, target: evidence.cue });
      if (this.used.length > 2) this.used.shift();
    }
    report?.(evidence);
    return evidence.cue;
  }
}
