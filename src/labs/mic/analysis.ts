import { note, score } from '../../music/measure.ts';
import { planPassage } from '../../apps/rhythm-walk/timing.ts';
import { similarityThreshold } from './signal.ts';
import type { Observed } from './signal.ts';

export interface Expected {
  time: number; duration?: number; rest?: boolean; articulation?: string;
  writtenMidi?: number; concertMidi?: number;
}

// One entry per quarter pulse. Each pair of eighths occupies one pulse.
export type Figure = 'quarter' | 'pair' | 'rest';
const example: Figure[] = [
  'quarter', 'pair', 'quarter', 'rest',
  'pair', 'quarter', 'pair', 'quarter',
  'quarter', 'rest', 'pair', 'quarter',
  'pair', 'pair', 'quarter', 'rest',
];

export function pattern(measures: number, kind: string): Figure[] {
  return Array.from({ length: measures * 4 }, (_, i) => {
    if (kind === 'example') return example[i % example.length]!;
    if (kind === 'generated') {
      const roll = Math.random();
      if (i % 4 && roll < .18) return 'rest';
      if (roll > .6) return 'pair';
    }
    return 'quarter';
  });
}

export function written(figure: Figure) {
  return figure === 'pair' ? [note('eighth'), note('eighth')] :
    [note('quarter', { kind: figure === 'rest' ? 'rest' : 'note' })];
}

export function exercise(bpm: number, measures: number, figures = pattern(measures, 'quarters')) {
  const music = score(Array.from({ length: measures }, (_, i) => ({
    meter: [4, 4] as const, notes: figures.slice(i * 4, i * 4 + 4).flatMap(written),
  })));
  return planPassage(music.measures, bpm);
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export function median(a: number[]) {
  const sorted = [...a].sort((x, y) => x - y);
  return mean([sorted[Math.floor((a.length - 1) / 2)]!, sorted[Math.floor(a.length / 2)]!]);
}
function stats(a: number[]) {
  if (!a.length) return null;
  const average = mean(a);
  return { mean: average, median: median(a), min: Math.min(...a), max: Math.max(...a),
    sd: Math.sqrt(mean(a.map(x => (x - average) ** 2))),
    absoluteMean: mean(a.map(Math.abs)), largest: Math.max(...a.map(Math.abs)) };
}

export function calibrate(clicks: number[], observed: Observed[]) {
  let amplitudeHits = 0;
  const pairs = clicks.map(time => {
    const hits = observed.filter(x => !x.suppressed && x.time >= time && x.time < time + .65);
    if (hits.length) amplitudeHits++;
    const best = hits.sort((a, b) => (b.correlation ?? 0) - (a.correlation ?? 0))[0];
    return best && (best.correlation ?? 0) >= similarityThreshold ? (best.time - time) * 1000 : null;
  });
  const delays = pairs.filter(x => x !== null);
  const ms = stats(delays);
  const outliers = ms ? delays.filter(x => Math.abs(x - ms.median) > 20).length : 0;
  const usable = ms && delays.length - outliers >= Math.ceil(clicks.length * .625);
  return { emitted: clicks.length, amplitudeHits, detected: delays.length, delaysMs: pairs, ms, outliers,
    offsetMs: usable ? ms.median : null,
    confidence: !usable ? 'insufficient' : delays.length === clicks.length && ms.sd < 5 ? 'high' : 'moderate' };
}

// Ordered alignment maximizes matches first, then minimizes total absolute error.
// Two rolling cost rows and one byte per cell for backtracking.
export function match(expected: Expected[], observed: Observed[], offsetMs: number, windowMs: number) {
  const width = observed.length + 1;
  const path = new Uint8Array((expected.length + 1) * width);
  const reward = (expected.length + 1) * windowMs;
  let prev = new Float64Array(width), row = new Float64Array(width);
  const error = (i: number, j: number) => (observed[j]!.time - expected[i]!.time) * 1000 - offsetMs;
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j < width; j++) {
      const delta = Math.abs(error(i - 1, j - 1));
      const take = delta <= windowMs ? prev[j - 1]! + reward - delta : -Infinity;
      row[j] = Math.max(take, prev[j]!, row[j - 1]!);
      path[i * width + j] = row[j] === take ? 1 : row[j] === prev[j] ? 2 : 3;
    }
    [row, prev] = [prev, row];
  }
  const beats = Array<{ index: number; errorMs: number } | null>(expected.length).fill(null);
  const extras: number[] = [];
  let i = expected.length, j = observed.length;
  while (j) {
    const action = path[i * width + j];
    if (action === 1) { --i; --j; beats[i] = { index: j, errorMs: error(i, j) }; }
    else if (action === 2) --i;
    else extras.push(--j);
  }
  return { beats, extras: extras.reverse() };
}

export function evaluate(expected: Expected[], observed: Observed[], offsetMs: number, windowMs: number) {
  const attacks = expected.filter(e => !e.rest);
  const alignment = match(attacks, observed, offsetMs, windowMs);
  const errors = alignment.beats.flatMap(x => x ? [x.errorMs] : []);
  return { ...alignment, offsetMs, expected: attacks.length, detected: observed.length,
    matched: errors.length, missed: attacks.length - errors.length, extra: alignment.extras.length, ms: stats(errors) };
}
