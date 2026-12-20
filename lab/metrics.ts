import { groups, sum } from './config.ts';
import type { Simulation } from './engine.ts';

import { competitive, waitsAt, minutes as observationMinutes, combineMinutes } from './observation.ts';
import { distribution } from './distribution.ts';
export { distribution } from './distribution.ts';
export type Run = Pick<
  Simulation,
  | 'config'
  | 'seats'
  | 'now'
  | 'events'
  | 'population'
  | 'triggers'
  | 'handoffs'
  | 'end'
  | 'checkpoints'
  | 'five'
> & { r: { remaining: string[]; pending: string[] } };
export function results(sim: Run) {
  const { now, seats, config, end, population, triggers, events } = sim;
  const students = seats.map((s) => {
    const time = { ...s.time };
    time[s.activity] += now - s.since;
    const scores = Object.values(s.scores);
    return {
      name: s.p.name,
      firstTurn: s.firstTurn ?? null,
      firstSuccess: s.firstSuccess ?? null,
      beforeOut: s.beforeOut ?? null,
      lastEnd: s.lastEnd ?? null,
      lastTurn: s.lastTurn ?? null,
      observed: now,
      instrument: s.p.instrument,
      style: s.p.style,
      patience: s.p.patience,
      status: s.status,
      activity: s.activity,
      group: s.p.group,
      npm: s.p.npm,
      turns: s.turns,
      waits: s.waits,
      scores: s.scores,
      attempts: sum(scores.map((x) => x.attempts)),
      correct: sum(scores.map((x) => x.correct)),
      missed: s.missed,
      slow: s.slow,
      time,
      longest: Math.max(s.longest, now - s.lastMusic),
      cycles: s.cycles,
      returns: s.cycles.filter((x) => x.returned !== undefined).length,
    };
  });
  const total = (fn: (s: (typeof students)[number]) => number) => sum(students.map(fn));
  const size = students.length,
    minutes = (now * size) / 60000;
  const rate = (x: number) => (minutes ? x / minutes : 0);
  const byAbility = groups.map((group, i) => {
    const subset = students.filter((s) => s.group === i);
    const attempts = sum(subset.map((s) => s.attempts));
    return {
      group,
      n: subset.length,
      attempts,
      accuracy: attempts ? sum(subset.map((s) => s.correct)) / attempts : null,
      turns: distribution(subset.map((s) => s.turns)),
      notes: distribution(subset.map((s) => s.correct)),
      zero: subset.filter((s) => !s.turns).length,
    };
  });
  const means = byAbility.flatMap((g) => (g.n ? [g.turns.mean!] : []));
  const cycles = students.flatMap((x) => x.cycles);
  const qualified = cycles.filter((x) => x.qualified !== undefined);
  const returns = qualified.filter((x) => x.returned !== undefined);
  const markers = [0, ...triggers.map((t) => t.at), now];
  const intervals = markers.slice(1).map((x, i) => x - markers[i]!);
  const time = (key: keyof (typeof students)[number]['time']) => total((s) => s.time[key]);
  const notes = (key: keyof (typeof students)[number]['scores']) => ({
    attempts: total((s) => s.scores[key].attempts),
    correct: total((s) => s.scores[key].correct),
  });
  const play = notes('play'),
    practice = notes('practice'),
    doghouse = notes('doghouse');
  const summary = {
    size,
    elapsed: now,
    duration: end === 'natural' ? now : null,
    finished: end === 'natural',
    withinFive: end !== 'natural' && now < 300000 ? null : end === 'natural' && now <= 300000,
    unfinished: end === 'horizon',
    attempts: total((s) => s.attempts),
    correct: total((s) => s.correct),
    attemptRate: rate(total((s) => s.attempts)),
    correctRate: rate(total((s) => s.correct)),
    playing: rate(time('play')) / 60000,
    practicing: rate(time('practice') + time('doghouse')) / 60000,
    watching: rate(time('watch')) / 60000,
    away: rate(time('away')) / 60000,
    five: sim.five,
    longest: Math.max(...students.map((s) => s.longest)),
    turns: total((s) => s.turns),
    zero: total((s) => Number(!s.turns)),
    gap: Math.max(...means) - Math.min(...means),
    wrong: play.attempts - play.correct,
    slow: total((s) => s.slow),
    missed: total((s) => s.missed),
    cycles: cycles.length,
    immediate: cycles.filter((x) => x.started === x.out).length,
    qualified: qualified.length,
    returns: returns.length,
    repeaters: students.filter((x) => x.returns >= 2).length,
    extra: sum(cycles.map((x) => x.extra)),
    continued: qualified.filter((x) => x.extra > 0).length,
    pending: qualified.filter((x) => x.returned === undefined && x.closed === undefined).length,
    active: sim.r.remaining.length,
    triggers: triggers.length,
    medianWait: distribution(students.flatMap((s) => s.waits)).median,
  };
  return {
    config,
    competitive: competitive(students),
    observation: observationMinutes(sim),
    transitions: waitsAt(students, end === 'natural'),
    handoffs: sim.handoffs,
    end,
    summary,
    play,
    practice,
    doghouse,
    byAbility,
    students,
    population,
    triggers,
    intervals,
    events,
    waits: distribution(students.flatMap((s) => s.waits)),
    participation: distribution(students.map((s) => s.turns)),
    earning: distribution(qualified.map((x) => x.qualified! - x.out)),
    queued: distribution(returns.map((x) => x.returned! - x.qualified!)),
    toTurn: distribution(returns.flatMap((x) => (x.opened === undefined ? [] : [x.opened - x.out]))),
    afterQualification: distribution(
      returns.flatMap((x) => (x.opened === undefined ? [] : [x.opened - x.qualified!])),
    ),
    circulation: distribution(intervals),
  };
}
export type Result = ReturnType<typeof results>;
export function aggregate(rows: Result[]) {
  const students = rows.flatMap((r) => r.students);
  const values = (fn: (r: Result) => number | null) => distribution(rows.flatMap((r) => fn(r) ?? []));
  return {
    runs: rows.length,
    competitive: competitive(students),
    observation: combineMinutes(rows.map((r) => r.observation)),
    transitions: Object.fromEntries(
      Object.keys(rows[0]!.transitions).map((key) => {
        const stages = rows.map((r) => r.transitions[key as keyof Result['transitions']]);
        return [
          key,
          {
            completed: distribution(stages.flatMap((x) => x.completed)),
            outstanding: distribution(stages.flatMap((x) => x.outstanding.map((y) => y.elapsed))),
            closed: distribution(stages.flatMap((x) => x.closed)),
          },
        ];
      }),
    ),
    statistics: Object.fromEntries(
      Object.keys(rows[0]!.summary).map((k) => [
        k,
        values((r) => {
          const v = r.summary[k as keyof Result['summary']];
          return v === null ? null : Number(v);
        }),
      ]),
    ),
    waits: distribution(students.flatMap((s) => s.waits)),
    turns: distribution(students.map((s) => s.turns)),
    notes: distribution(students.map((s) => s.correct)),
    byAbility: groups.map((group, i) => ({
      group,
      turns: distribution(students.filter((s) => s.group === i).map((s) => s.turns)),
      accuracy: values((r) => r.byAbility[i]!.accuracy),
    })),
    ...Object.fromEntries(
      (['earning', 'queued', 'toTurn', 'afterQualification', 'circulation'] as const).map((k) => [
        k,
        values((r) => r[k].median),
      ]),
    ),
    ...Object.fromEntries(
      (['play', 'practice', 'doghouse'] as const).map((k) => [k, values((r) => r[k].attempts)]),
    ),
  };
}
