import { stringStop } from '../../../shared/input/fingering-code.ts';
import type { PromptToken } from '../../../shared/input/fingering-policy.ts';
import { chromatic, type SpelledPitch } from './notation.ts';
import { stringPitch } from './string-fingering.ts';
import type { FingeringConfiguration } from './fingering.ts';

/** Focus filters the questions. Every sounding equivalent remains a correct answer. */
export function onString(chart: FingeringConfiguration, pitch: SpelledPitch, focus?: string) {
  return !!chart.pitches[chromatic(pitch)]?.some(code => !focus || code.startsWith(focus + ':'));
}

export function placementCorrection(chart: FingeringConfiguration, pitch: SpelledPitch, code: string) {
  const actual = stringStop(code);
  if (!actual?.finger || stringPitch(chart, code) === undefined) return;
  const choices = chart.pitches[chromatic(pitch)] ?? [];
  if (choices.includes(code)) return;
  return choices.map(stringStop).find(choice => choice?.string === actual.string && choice.finger === actual.finger);
}

export function placementName(placement: string) {
  const modifier = placement.endsWith('-') ? 'Low ' : placement.endsWith('+') ? 'High ' : 'Finger ';
  return modifier + placement[0];
}

/** The activity owns the clock. A coaching cue passes no observation to it. */
export class StringCoach {
  private used?: PromptToken & { pitch: number };
  correction(token: PromptToken, chart: FingeringConfiguration, pitch: SpelledPitch, code: string) {
    if (this.used?.session === token.session && this.used.prompt === token.prompt && this.used.pitch === chromatic(pitch)) return;
    const target = placementCorrection(chart, pitch, code);
    if (target) this.used = { ...token, pitch: chromatic(pitch) };
    return target;
  }
}
