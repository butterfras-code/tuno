import { distribution } from './distribution.ts';
import type { Draw } from './random.ts';
export const conditions = ['Prepared', 'Watching', 'Private', 'Advance', 'Minimal'] as const;
export type Condition = (typeof conditions)[number];

export function schedule(n: number, start: number, step: number, random: Draw) {
  const plan = [];
  for (let block = 0; plan.length < n; block++) {
    const order = [...conditions];
    while (order.length && plan.length < n) {
      const condition = order.splice(Math.floor(random() * order.length), 1)[0]!;
      plan.push({ condition, bpm: Math.min(300, start + step * block) });
    }
  }
  return plan;
}
export type Trial = {
  trial?: number;
  written?: string;
  condition: Condition;
  bpm: number;
  method: string;
  previous: string;
  interrupted: boolean;
  started: number;
  notice: number | null;
  opened: number | null;
  pitch: string;
  privateAttempts: number;
  privateCorrect: number;
};
export function measure(t: Trial, now: number, answer: string | null, invalid: string | null = null) {
  const elapsed = t.opened === null ? null : now - t.opened;
  const windowMs = 240000 / t.bpm;
  const timeout = invalid === null && elapsed !== null && elapsed >= windowMs;
  const submitted = !timeout && !invalid && answer !== null && elapsed !== null && elapsed >= 0;
  return {
    ...t,
    windowMs,
    invalid,
    timeout,
    answeredAt: submitted ? now : null,
    answer: submitted ? answer : null,
    latency: submitted ? elapsed : null,
    correct: submitted && answer === t.pitch,
    advanceMs: t.opened !== null && t.notice !== null ? t.opened - t.notice : null,
  };
}
export type TrialResult = ReturnType<typeof measure>;
export function interruption(hidden: boolean, gap: number) {
  return hidden ? 'Hidden tab' : gap > 150 ? 'Frame gap over 150 ms' : null;
}
export function trialSummary(rows: TrialResult[]) {
  const clean = rows.filter((t) => !t.invalid);
  const subset = (xs: TrialResult[]) => {
    const times = distribution(xs.flatMap((x) => x.latency ?? []));
    return {
      valid: xs.length,
      submitted: times.n,
      correct: xs.filter((t) => t.correct).length,
      timeout: xs.filter((t) => t.timeout).length,
      times,
    };
  };
  const byCondition = conditions.map((condition) => ({
    condition,
    ...subset(clean.filter((t) => t.condition === condition)),
  }));
  const difference = (a: number, b: number) => {
    const x = byCondition[a]!.times.median,
      y = byCondition[b]!.times.median;
    return x === null || y === null ? null : Math.round(x - y);
  };
  return {
    invalid: rows.length - clean.length,
    byCondition,
    versusPrepared: conditions.map((_, i) => difference(i, 0)),
    advanceSaving: difference(2, 3),
    minimalSaving: difference(2, 4),
    byTempo: [...new Set(clean.map((t) => t.bpm))]
      .sort((a, b) => a - b)
      .map((bpm) => ({ bpm, ...subset(clean.filter((t) => t.bpm === bpm)) })),
  };
}
