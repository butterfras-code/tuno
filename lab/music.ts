import type { Profile } from './classroom.ts';
import type { Config } from './config.ts';
import { clamp } from './random.ts';

export function response(p: Profile, c: Config, index: number, bpm = 0) {
  const draw = bpm ? p.responses : p.practice;
  const difficulty = p.difficulty[index]!;
  const interval = (60000 / p.npm) * difficulty * Math.max(0.1, 1 + p.jitter * (draw() * 2 - 1));
  const pressure = bpm ? p.pressure * Math.max(0, bpm / 60 - 1) : 0;
  const elapsed = Math.round(bpm ? 1000 * c.reaction + c.latency * interval : interval);
  return {
    elapsed: Math.max(1, elapsed),
    correct: draw() < clamp(p.accuracy - 0.2 * (difficulty - 1) - pressure),
  };
}
