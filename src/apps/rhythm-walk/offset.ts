import { alignAttacks } from './alignment.ts';
import type { AttemptRecord } from './capture.ts';
export type InputKind = 'keyboard' | 'pointer';
export interface TimingOffset { version: 1; seconds: number; input: InputKind; method: 'estimated' | 'tap'; samples: number; spread: number }
export type OffsetResult = { ok: true; offset: TimingOffset } | { ok: false; reason: string };
export const inputKind = (source: string): InputKind => source === 'keyboard' ? 'keyboard' : 'pointer';
export const median = (values: readonly number[]) => { const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2; };
function assess(deltas: number[], input: InputKind, method: TimingOffset['method']): OffsetResult {
  const seconds = median(deltas);
  const errors = deltas.map(d => Math.abs(d - seconds)).sort((a, b) => a - b);
  const spread = errors[Math.ceil(errors.length * .9) - 1]!;
  const half = Math.floor(deltas.length / 2);
  if (spread > .08 || Math.abs(median(deltas.slice(0, half)) - median(deltas.slice(-half))) > .06)
    return { ok: false, reason: 'Timing varies or drifts too much to infer a constant offset. Try tap-along calibration.' };
  return { ok: true, offset: { version: 1, seconds, input, method, samples: deltas.length, spread } };
}
/** The presses one estimate may use, or the reason there are none. */
function attacks(record: AttemptRecord): { expected: number[]; actual: number[]; input: InputKind } | string {
  if (record.microphone) return 'Microphone timing is separate from pad calibration.';
  if (record.status !== 'completed') return 'Complete an exercise before estimating timing.';
  const downs = record.events.filter(e => e.accepted && e.action === 'down' && e.region !== 'outside' && e.time >= -.4);
  if (new Set(downs.map(e => inputKind(e.source))).size !== 1) return 'Use one input method, then calibrate it.';
  return { expected: record.plan.notes.map(n => n.start), actual: downs.map(e => e.time), input: inputKind(downs[0]!.source) };
}
/** One estimate looks this far for a shift, then takes the median of presses this close to it. */
const searchLimit = .4, matchWindow = .08;
/** No measured offset, and no press that supports one, can be later than this. */
export const largestOffset = searchLimit + matchWindow;
type Candidate = { offset: number; pairs: [number, number][]; cost: number };
/** Every constant shift within 400 ms that lines some presses up, best first. */
function shifts(expected: number[], actual: number[]) {
  const candidates: Candidate[] = [];
  for (const e of expected) for (const a of actual) {
    const initial = a - e;
    if (Math.abs(initial) > searchLimit) continue;
    const first = alignAttacks(expected, actual, matchWindow, initial);
    if (!first.pairs.length) continue;
    const offset = median(first.pairs.map(([i, j]) => actual[j]! - expected[i]!));
    const aligned = alignAttacks(expected, actual, matchWindow, offset);
    candidates.push({ offset, ...aligned });
  }
  return candidates.sort((a, b) => b.pairs.length - a.pairs.length || a.cost - b.cost);
}
const competes = (c: Candidate, best: Candidate) => Math.abs(c.offset - best.offset) > .1 && c.pairs.length >= best.pairs.length - 1 && c.cost / c.pairs.length <= best.cost / best.pairs.length + .02;
/** Estimate only from completed, sufficiently dense, consistent and unambiguous patterns. */
export function estimateOffset(record: AttemptRecord): OffsetResult {
  const fail = (reason: string): OffsetResult => ({ ok: false, reason });
  const evidence = attacks(record);
  if (typeof evidence === 'string') return fail(evidence);
  const { expected, actual, input } = evidence;
  if (Math.min(expected.length, actual.length) < 6) return fail('Not enough attacks to estimate timing. Use Quarter steps or tap-along calibration.');
  if (Math.min(expected.length, actual.length) / Math.max(expected.length, actual.length) < .8) return fail('Too many missing or extra taps to estimate timing. Try tap-along calibration.');
  const candidates = shifts(expected, actual), best = candidates[0];
  if (!best || best.pairs.length < 6 || best.pairs.length / Math.max(expected.length, actual.length) < .8)
    return fail('Too few taps follow the expected pattern. Try tap-along calibration.');
  if (candidates.some(c => competes(c, best)))
    return fail('More than one timing alignment fits. Try tap-along calibration.');
  return assess(best.pairs.map(([i, j]) => actual[j]! - expected[i]!), input, 'estimated');
}
/** Provisional limits for a take the known offset cannot explain. */
export const takeEstimate = Object.freeze({ minimumAttacks: 4, denseAttacks: 6, shortSpread: .05, shortMaximum: .35, nearer: .06 });
/** A second look at a take that would otherwise go unscored: every written note was played once,
 * and one constant shift explains all of them. Four or five notes need closer agreement, and
 * only a late shift, which is the direction a sound delay takes. `known` is the best offset so
 * far (zero without one). An incomplete alternative that is clearly farther from it, such as
 * coming in a beat early and leaving out a note, does not make the complete one ambiguous. */
export function estimateCompleteTake(record: AttemptRecord, known = 0): OffsetResult {
  const fail = (reason: string): OffsetResult => ({ ok: false, reason });
  const evidence = attacks(record);
  if (typeof evidence === 'string') return fail(evidence);
  const { expected, actual, input } = evidence;
  if (expected.length < takeEstimate.minimumAttacks || actual.length !== expected.length) return fail('Not enough evidence in this take to measure its timing.');
  const candidates = shifts(expected, actual), best = candidates[0];
  if (!best || best.pairs.length !== expected.length) return fail('Too few taps follow the expected pattern. Try tap-along calibration.');
  const distance = (c: Candidate) => Math.abs(c.offset - known);
  if (candidates.some(c => competes(c, best) && !(c.pairs.length < expected.length && distance(c) >= distance(best) + takeEstimate.nearer)))
    return fail('More than one timing alignment fits. Try tap-along calibration.');
  const result = assess(best.pairs.map(([i, j]) => actual[j]! - expected[i]!), input, 'estimated');
  if (result.ok && expected.length < takeEstimate.denseAttacks
    && (result.offset.spread > takeEstimate.shortSpread || result.offset.seconds < 0 || result.offset.seconds > takeEstimate.shortMaximum + 1e-9))
    return fail('Not enough evidence in this take to measure its timing.');
  return result;
}
export const calibrationPulse = .75;
export const calibrationWarmup = 4;
export const calibrationCount = 16;
/** Taps are seconds relative to the first click; four warm-up clicks are ignored. */
export function estimateTapOffset(taps: readonly number[], input: InputKind): OffsetResult {
  const groups = new Map<number, number[]>();
  for (const tap of taps) {
    const beat = Math.round(tap / calibrationPulse), delta = tap - beat * calibrationPulse;
    if (beat < calibrationWarmup || beat >= calibrationCount) continue;
    const group = groups.get(beat) ?? []; group.push(delta); groups.set(beat, group);
  }
  const deltas = [...groups].sort(([a], [b]) => a - b).filter(([, values]) => values.length === 1 && Math.abs(values[0]!) <= .35).map(([, values]) => values[0]!);
  if (deltas.length < 9) return { ok: false, reason: 'Tap once per click through the whole sequence. At least nine clear taps are needed; try again.' };
  return assess(deltas, input, 'tap');
}
export function readOffset(value: string | null): TimingOffset | undefined {
  try {
    const x = JSON.parse(value ?? 'null') as TimingOffset | null;
    if (x?.version === 1 && ['keyboard', 'pointer'].includes(x.input) && ['estimated', 'tap'].includes(x.method) && Number.isFinite(x.seconds) && Math.abs(x.seconds) <= .4 && Number.isInteger(x.samples) && x.samples >= 6 && Number.isFinite(x.spread) && x.spread >= 0 && x.spread <= .08) return x;
  } catch { /* Invalid or unavailable session data leaves timing uncalibrated. */ }
  return undefined;
}
