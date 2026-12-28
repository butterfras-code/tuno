import { Challenge, challengeScore, defaultTimed, type Comparison } from './challenge.ts';
import type { Result } from '../persistence/store.ts';
import type { Preset } from '../domain/presets.ts';

export class Zoomies extends Challenge {
  readonly raceInput: string;
  constructor(preset: Preset, raceInput: string, options: ConstructorParameters<typeof Challenge>[4]) {
    super(preset, defaultTimed, () => performance.now(), Math.random, options);
    this.raceInput = raceInput;
  }
}

export type RaceResult = Pick<Result, 'context' | 'challenge' | 'attempts' | 'correct' | 'interrupted' | 'activeMs' | 'at'>;

/** The legacy fingerprint's constant "letters" field cannot identify how a student answered. */
export function racePace(results: readonly RaceResult[], context: string, setup: Comparison | undefined) {
  if (!setup) return null;
  const recent = results.filter(r => {
    const c = r.challenge, s = c?.comparison;
    return r.context === context && !r.interrupted && r.activeMs === 60000 && r.attempts > 0 &&
      c?.end === 'completed' && c.rules.goal === 'timed' && c.rules.seconds === 60 &&
      c.rules.scoring === 'adjusted' && !c.rules.correctOnly && s &&
      s.input === setup.input && s.signature === setup.signature && s.instrument === setup.instrument &&
      s.offset === setup.offset && s.expansion === setup.expansion;
  }).sort((a,b) => a.at-b.at).slice(-5);
  if (!recent.length) return null;
  const scores = recent.map(r => challengeScore(r.correct,r.attempts)).sort((a,b) => a-b);
  return (scores[Math.floor((scores.length-1)/2)]! + scores[Math.floor(scores.length/2)]!) / 2;
}

function shuffle<T>(items: T[], random: () => number) {
  for (let i = items.length-1; i > 0; i--) {
    const j = Math.floor(random() * (i+1));
    [items[i],items[j]] = [items[j]!,items[i]!];
  }
  return items;
}

export function entrants<T>(player: T, choices: readonly T[], random = Math.random) {
  return [...shuffle(choices.filter(id => id !== player),random).slice(0,3),player];
}

// Calibrate the strongest of three, then independently shuffle running styles and lanes.
const styles = [
  { missRate: .05, burst: .05, hesitation: .08 },
  { missRate: .16, burst: .24, hesitation: .2 },
  { missRate: .1, burst: .13, hesitation: .14 },
];

export function opponents(median: number | null, random = Math.random) {
  const goal = median === null ? 30 : Math.max(1,median * 1.04);
  const fastest = goal * (.86 + .28 * random());
  const targets = shuffle([fastest, fastest * (.85 + .11 * random()), fastest * (.66 + .16 * random())],random);
  return shuffle([...styles],random).map((style,i) => performancePlan(targets[i]!,random,style));
}

/** Solve correct² / (correct + misses) = target, then distribute those attempts over one minute. */
export function performancePlan(target: number, random = Math.random, style = styles[0]!) {
  target = Math.min(600,target);
  const misses = Math.floor(target * style.missRate + random());
  const correct = Math.round((target + Math.sqrt(target * (target + 4 * misses))) / 2);
  const answers = shuffle(Array.from({length:correct + misses},(_,i) => i < correct),random);
  let time = 0, hits = 0, burst = 0;
  const events = answers.map((hit,i) => {
    if (!burst && random() < style.burst) burst = 3;
    const interval = burst ? .55 : random() < style.hesitation ? 2.1 : 1;
    if (burst) burst--;
    time += interval * (.72 + .56 * random());
    if (hit) hits++;
    return { at: time, score: challengeScore(hits,i+1) };
  });
  const scale = defaultTimed.seconds * 1000 / (time + .15 + .7 * random());
  for (const event of events) event.at *= scale;
  events.reverse();
  return (elapsed: number) => events.find(e => e.at <= elapsed)?.score ?? 0;
}
