import { speedPresets } from '../src/apps/tunotes/engine/hot-dog.ts';

export const sections = [
  ['Flute', 'Fl', 'flute'],
  ['Oboe', 'Ob', 'oboe'],
  ['Clarinet', 'Cl', 'clarinet-bb'],
  ['Bass clarinet', 'BC', 'clarinet-bb'],
  ['Bassoon', 'Bn', 'bassoon'],
  ['Alto sax', 'AS', 'alto-sax'],
  ['Tenor sax', 'TS', 'alto-sax'],
  ['Baritone sax', 'BS', 'alto-sax'],
  ['Horn', 'Hn', 'horn-f'],
  ['Trumpet', 'Tp', 'trumpet-bb'],
  ['Trombone', 'Tb', 'trombone'],
  ['Euphonium', 'Eu', 'euphonium'],
  ['Tuba', 'Tu', 'tuba'],
  ['Mallet percussion', 'MP', 'keyboards'],
] as const;
export const concert = [7, 1, 9, 2, 1, 4, 2, 1, 3, 7, 5, 2, 2, 4];
export const sizes = [9, 15, 24, 35, 50, 64];
export const groups = ['Struggling', 'Developing', 'Proficient', 'Strong', 'Underchallenged'];
export const styles = ['Active', 'Casual', 'Spectator'];
export const speeds = [...Object.keys(speedPresets), 'Custom'];
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export function preset(size = 50) {
  const counts = concert.map((n) => Math.floor((n * size) / 50));
  for (let i = sum(counts); i < size; i++) {
    const residuals = concert.map((n, j) => (n * size) / 50 - counts[j]!);
    counts[residuals.indexOf(Math.max(...residuals))]!++;
  }
  if (size === 15) {
    counts.fill(0);
    counts[2] = 15;
  }
  return {
    version: 2,
    legacy: false,
    medians: [2800, 2300, 1800, 1400, 1100],
    personSD: 0.16,
    attemptSD: 0.19,
    correlation: 0.45,
    switchScale: 1,
    switchMin: [0, 0, 200, 250, 800],
    switchMax: [150, 100, 700, 800, 3000],
    seed: 147,
    trial: 0,
    counts,
    beginner: size === 15,
    horizon: 600,
    speed: 'Classic',
    doghouse: true,
    pauseAfter: 10,
    pauseSeconds: 0,
    start: 60,
    increase: 10,
    rounds: 1,
    maximum: 180,
    fluency: [10, 25, 40, 20, 5],
    low: [8, 13, 18, 24, 30],
    high: [13, 18, 24, 30, 40],
    waiting: [60, 20, 20],
    patience: [20, 60, 20],
    thresholds: [45, 100, 120],
    novelty: true,
    latency: 0.65,
    reaction: 0.3,
    accuracy: 0.91,
    accuracySpread: 0.08,
    consistency: 0.22,
    familiarity: 0.18,
    edge: 0.15,
    accidental: 0.14,
    ledger: 0.12,
    pressure: 0.05,
    competitiveness: 0.55,
    motivation: 0.65,
    distractibility: 0.5,
    resilience: 0.6,
    awareness: 0.7,
    variation: 0.25,
    recovery: 20,
    startRecovery: 0.9,
    continuePractice: 0.65,
  };
}
export type Config = ReturnType<typeof preset>;
export function validate(c: Config) {
  const base = preset();
  if (c?.version === 1) c = { ...base, ...c, version: 2, legacy: true };
  const invalid = (key: string) => {
    throw Error('Check ' + key);
  };
  if (!c || Object.keys(c).some((k) => !Object.hasOwn(base, k))) invalid('configuration keys');
  for (const [k, v] of Object.entries(base)) {
    const value = c[k as keyof Config];
    if (Array.isArray(v)) {
      if (
        !Array.isArray(value) ||
        value.length !== v.length ||
        value.some((x) => !Number.isFinite(x) || x < 0 || x > 15000)
      )
        invalid(k);
    } else if (typeof v !== typeof value || (typeof value === 'number' && !Number.isFinite(value)))
      invalid(k);
  }
  if (c.version !== 2 || !speeds.includes(c.speed)) invalid('version or speed');
  if (c.counts.some((x) => !Number.isInteger(x)) || sum(c.counts) < 2 || sum(c.counts) > 100)
    invalid('composition (2–100)');
  for (const a of [c.fluency, c.waiting, c.patience])
    if (Math.abs(sum(a) - 100) > 0.00001) invalid('weights (each group must total 100)');
  if (c.low.some((x, i) => x < 1 || x > c.high[i]! || c.high[i]! > 100) || c.thresholds.some((x) => x < 1))
    invalid('profile ranges');
  if (c.medians.some((x) => x < 1) || c.switchMin.some((x, i) => x > c.switchMax[i]!))
    invalid('latency ranges');
  const limits: Record<string, number[]> = {
    version: [2, 2],
    seed: [0, 4294967295],
    trial: [0, 4294967295],
    pauseAfter: [1, 10000],
    pauseSeconds: [0, 3600],
    horizon: [1, 7200],
    start: [20, 300],
    maximum: [c.start, 1000],
    rounds: [1, 256],
    increase: [0, 100],
    recovery: [1, 600],
  };
  for (const [key, x] of Object.entries(c)) {
    if (typeof x !== 'number') continue;
    const bounds = limits[key];
    if (
      bounds
        ? !Number.isInteger(x) || x < bounds[0]! || x > bounds[1]!
        : x < 0 || x > (['latency', 'reaction', 'switchScale'].includes(key) ? 5 : 1)
    )
      invalid(key);
  }
  return c;
}
