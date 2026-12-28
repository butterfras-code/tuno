import { musicalSeconds, quarterPulse } from '../../music/tempo.ts';
export { musicalSeconds, quarterPulse } from '../../music/tempo.ts';
import { add, fraction, toNumber, divide, compare, multiply } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { derivePassage } from '../../music/measure.ts';
import type { RhythmMeasure } from '../../music/measure.ts';
export interface TimingPolicy { readonly attackWindow: number; readonly releaseGrace: number; readonly leadIn: number;
  /** How far before the first beat a press still starts the music when no sound delay has been measured. Players tend to
   * come in a hair early. Left out, any press before the first beat belongs to the count-in. */
  readonly earlyStart?: number }
/** Seconds, provisional engineering defaults, not teaching thresholds. */
export const prototypeTiming: TimingPolicy = { attackWindow: 0.18, releaseGrace: 0.30, leadIn: 0.12 };
export interface Source { measure: number; event: number }
export interface ExpectedNote { start: number; end: number; sources: Source[]; finalSegmentDuration?: number }
export interface ExpectedRest { start: number; end: number; source: Source }
export function planPassage(measures: readonly RhythmMeasure[], bpm: number, policy: TimingPolicy = prototypeTiming, pulse: Fraction = quarterPulse) {
  const passage = derivePassage(measures);
  if (!passage.measures.length) throw new Error('Empty passage.');
  const seconds = (time: Fraction) => musicalSeconds(time, bpm, pulse);
  const notes: ExpectedNote[] = passage.attacks.map(a => {
    const last = a.sources.at(-1)!;
    return { start: seconds(a.start), end: seconds(add(a.start, a.duration)), sources: a.sources,
      finalSegmentDuration: seconds(passage.measures[last.measure]!.events[last.event]!.duration) };
  });
  let offset = fraction(0);
  const rests: ExpectedRest[] = [];
  const pulses: { time: number; downbeat: boolean; countIn: boolean; beat: number }[] = [];
  const firstLength = passage.measures[0]!.length;
  // Whole count-in bars, with at least four performance pulses.
  const countInMeasures = Math.ceil(4 / toNumber(divide(firstLength, pulse)));
  const countIn = seconds(multiply(firstLength, fraction(countInMeasures)));
  function addPulses(start: Fraction, length: Fraction, count: boolean) {
    for (let p = fraction(0), beat = 1; compare(p, length) < 0; p = add(p, pulse), beat++) {
      pulses.push({ time: seconds(add(start, p)) - (count ? countIn : 0), downbeat: compare(p, fraction(0)) === 0, countIn: count, beat });
    }
  }
  for (let bar = 0; bar < countInMeasures; bar++) addPulses(multiply(firstLength, fraction(bar)), firstLength, true);
  passage.measures.forEach((measure, m) => {
    addPulses(offset, measure.length, false);
    measure.events.filter(e => e.kind === 'rest').forEach(e => rests.push({ start: seconds(add(offset, e.start)), end: seconds(add(offset, e.end)), source: { measure: m, event: e.index } }));
    offset = add(offset, measure.length);
  });
  const duration = seconds(passage.length);
  return { notes, rests, pulses, duration, countIn, captureEnd: duration + policy.releaseGrace, pulseSeconds: seconds(pulse) };
}
export type Plan = ReturnType<typeof planPassage>;
/** DOM monotonic timestamp -> AudioContext timeline. No latency correction. */
export function inputAudioTime(timestampMs: number, anchor: { performanceMs: number; audioSeconds: number }): number {
  return anchor.audioSeconds + (timestampMs - anchor.performanceMs) / 1000;
}
/** A busy device can stall audio while performance time runs on, so the clicks fall behind the
 * original pairing. Pair the clocks again only for a real slip; smaller gaps are read jitter. */
export function followAudioClock<T extends { performanceMs: number; audioSeconds: number }>(anchor: T, now: T): T {
  return Math.abs(inputAudioTime(now.performanceMs, anchor) - now.audioSeconds) > 0.04 ? now : anchor;
}
/** Watches both clocks through a take and pairs them again after a real slip. The audio clock moves
 * in jumps on many devices, so one reading can be far behind. A slip counts only when every reading
 * in the last moment is more than 40 ms away on the same side; the latest edge of the jumps then
 * becomes the new pairing. Ordinary jumps never move it. */
export function createClockFollower(start: { performanceMs: number; audioSeconds: number }) {
  const lead = (r: { performanceMs: number; audioSeconds: number }) => r.audioSeconds - r.performanceMs / 1000;
  let anchor = start, readings: { performanceMs: number; audioSeconds: number }[] = [], slips = 0;
  return {
    anchor: () => anchor,
    /** How many times the clocks were paired again. */
    slips: () => slips,
    read(now: { performanceMs: number; audioSeconds: number }) {
      readings = [...readings.filter(r => now.performanceMs - r.performanceMs <= 160), now];
      if (readings.length < 4) return;
      const moves = readings.map(r => lead(r) - lead(anchor));
      if (Math.max(...moves) >= -.04 && Math.min(...moves) <= .04) return;
      anchor = readings.reduce((a, b) => lead(b) > lead(a) ? b : a);
      readings = [now]; slips++;
    },
  };
}
