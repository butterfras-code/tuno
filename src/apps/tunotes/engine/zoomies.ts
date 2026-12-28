import { Challenge, challengeScore, defaultTimed } from './challenge.ts';
import type { Result } from '../persistence/store.ts';
import type { Preset } from '../domain/presets.ts';

export class Zoomies extends Challenge {
  readonly raceInput: string;
  constructor(preset: Preset, raceInput: string, options: ConstructorParameters<typeof Challenge>[4]) {
    super(preset, defaultTimed, () => performance.now(), Math.random, options);
    this.raceInput = raceInput;
  }
}

/** A few recent, uninterrupted races on the same range, adaptation setting and input. */
export type RaceResult = Pick<Result, 'context' | 'challenge' | 'attempts' | 'correct' | 'interrupted'>;
export function racePace(results: readonly RaceResult[], context: string, input: string) {
  const recent = results.filter(r => r.context === context && r.challenge?.raceInput === input &&
    !r.interrupted && r.challenge.end === 'completed' && r.attempts).slice(-5);
  if (!recent.length) return 30;
  return Math.max(2, recent.reduce((sum,r) => sum + challengeScore(r.correct,r.attempts), 0) / recent.length);
}

export function entrants<T>(player: T, choices: readonly T[], random = Math.random) {
  const available = choices.filter(id => id !== player);
  const draw = () => available.splice(Math.floor(random() * available.length), 1)[0]!;
  return [draw(), draw(), draw(), player];
}

/** Generate the entire timeline before Ready. Sampling it consumes no randomness. */
export function performancePlan(pace: number, random = Math.random) {
  const accuracy = .84 + random() * .14;
  const target = Math.min(600, pace * (.8 + .4 * random()));
  // One factor for the expected correct count, another for whole-race accuracy.
  const interval = defaultTimed.seconds * 1000 * accuracy ** 2 / target;
  const events = [{ at: 0, score: 0 }];
  let at = 0, correct = 0, burst = 0;
  while (true) {
    if (!burst && random() < .16) burst = 3;
    const speed = burst ? .58 : random() < .16 ? 1.95 : 1;
    if (burst) burst--;
    at += interval * speed * (.72 + .64 * random());
    if (at >= defaultTimed.seconds * 1000) break;
    if (random() < accuracy) correct++;
    events.push({ at, score: challengeScore(correct, events.length) });
  }
  events.reverse();
  return (elapsed: number) => events.find(e => e.at <= elapsed)?.score ?? 0;
}
