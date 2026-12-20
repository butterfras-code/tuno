import type { Profile } from './classroom.ts';
import type { Config } from './config.ts';
import { clamp, normal } from './random.ts';

export function probability(p: Profile, difficulty: number, bpm: number) {
  const pressure = p.pressure * Math.max(0, bpm / 60 - 1);
  return clamp(p.accuracy - 0.2 * (difficulty - 1) - pressure);
}

export function response(p: Profile, c: Config, index: number, bpm = 0, difficulty = p.difficulty[index]!) {
  const draw = bpm ? p.responses : p.practice;

  // Preserve the first draw even in revised mode to keep the second
  // (correctness) draw paired with the equivalent legacy attempt.
  const interval = (60000 / p.npm) * difficulty * Math.max(0.1, 1 + p.jitter * (draw() * 2 - 1));

  const elapsed = Math.round(
    bpm && !c.legacy
      ? p.median * difficulty * Math.exp(c.attemptSD * normal(p.timing))
      : bpm
        ? 1000 * c.reaction + c.latency * interval
        : interval,
  );
  return {
    elapsed: Math.max(1, elapsed),
    correct: draw() < probability(p, difficulty, bpm),
  };
}
