import { note, score } from '../../music/measure.ts';
import { planPassage } from '../../apps/rhythm-walk/timing.ts';
import { similarityThreshold } from '../../shared/audio/attacks/signal.ts';
import type { Observed } from '../../shared/audio/attacks/signal.ts';

import { stats } from '../../shared/audio/attacks/matching.ts';
export { evaluate, median } from '../../shared/audio/attacks/matching.ts';
export type { Expected } from '../../shared/audio/attacks/matching.ts';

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
