import type { Simulation } from './engine.ts';
import type { Cycle } from './behavior.ts';
import { groups, sum } from './config.ts';
import { distribution } from './distribution.ts';

type Seat = {
  name: string;
  group: number;
  status: string;
  turns: number;
  missed: number;
  slow: number;
  firstTurn: number | null;
  firstSuccess: number | null;
  beforeOut: number | null;
  observed: number;
  lastEnd: number | null;
  lastTurn: number | null;
  cycles: Cycle[];
  waits: number[];
  scores: { play: { attempts: number; correct: number } };
};
export const outcomes = ['No turn', 'No answer', 'No correct answer', 'Succeeded'];
export function classify(s: Pick<Seat, 'turns' | 'scores'>) {
  return !s.turns ? 0 : !s.scores.play.attempts ? 1 : !s.scores.play.correct ? 2 : 3;
}
const ratio = (n: number, d: number) => (d ? n / d : null);
export function competitive(seats: Seat[]) {
  return groups.map((group, i) => {
    const roster = seats.filter((s) => s.group === i),
      n = roster.length;
    const count = (fn: (s: Seat) => number) => sum(roster.map(fn));
    const counts = outcomes.map((_, i) => count((s) => Number(classify(s) === i)));
    const submitted = count((s) => s.scores.play.attempts),
      correct = count((s) => s.scores.play.correct),
      turns = count((s) => s.turns);
    const cycles = roster.flatMap((s) => s.cycles);
    return {
      group,
      n,
      counts,
      shares: counts.map((x) => ratio(x, n)),
      zero: n - counts[3]!,
      zeroShare: ratio(n - counts[3]!, n),
      turns,
      submitted,
      correct,
      accuracy: ratio(correct, submitted),
      successRate: ratio(correct, turns),
      late: count((s) => s.slow),
      missed: count((s) => s.missed),
      first: distribution(roster.flatMap((s) => s.firstSuccess ?? [])),
      unreached: distribution(roster.flatMap((s) => (s.firstSuccess === null ? [s.observed] : []))),
      beforeOut: distribution(roster.flatMap((s) => s.beforeOut ?? [])),
      stillInFirstLife: distribution(
        roster.flatMap((s) => (s.beforeOut === null ? [s.scores.play.correct] : [])),
      ),
      admissions: cycles.filter((x) => x.returned !== undefined).length,
      returns: cycles.filter((x) => x.opened !== undefined).length,
    };
  });
}

function stage() {
  return {
    completed: [] as number[],
    outstanding: [] as { name: string; elapsed: number }[],
    closed: [] as number[],
  };
}
export function waitsAt(seats: Seat[], ended: boolean) {
  const stages = {
    initial: stage(),
    competitive: stage(),
    earn: stage(),
    queue: stage(),
    admitted: stage(),
    total: stage(),
  };
  for (const s of seats) {
    function interval(
      target: ReturnType<typeof stage>,
      start: number | undefined,
      finish: number | null | undefined,
      closed?: number,
    ) {
      if (start === undefined) return;
      if (finish != null) target.completed.push(finish - start);
      else if (ended || closed !== undefined) target.closed.push((closed ?? s.observed) - start);
      else target.outstanding.push({ name: s.name, elapsed: s.observed - start });
    }
    interval(stages.initial, 0, s.firstTurn);
    stages.competitive.completed.push(...s.waits);
    if (s.lastEnd !== null && s.lastEnd >= (s.lastTurn ?? 0))
      interval(
        stages.competitive,
        s.lastEnd,
        null,
        s.status === 'out' ? Math.max(s.lastEnd, s.cycles.at(-1)?.closed ?? 0) : undefined,
      );
    for (const x of s.cycles) {
      interval(stages.earn, x.out, x.qualified, x.closed);
      interval(stages.queue, x.qualified, x.returned, x.closed);
      interval(stages.admitted, x.returned, x.opened, x.closed);
      interval(stages.total, x.out, x.opened, x.closed);
    }
  }
  return stages;
}

export type Snapshot = Pick<Simulation, 'now' | 'seats' | 'triggers'> & {
  r: { remaining: string[]; pending: string[] };
};
export function checkpoint(sim: Snapshot) {
  const { now, seats, r } = sim;
  const count = (fn: (s: (typeof seats)[number]) => boolean) => seats.filter(fn).length;
  const work = (key: 'practice' | 'play' | 'doghouse') => ({
    attempts: sum(seats.map((s) => s.scores[key].attempts)),
    correct: sum(seats.map((s) => s.scores[key].correct)),
  });
  const triggers = [0, ...sim.triggers.map((t) => t.at), now];
  return {
    at: now,
    size: seats.length,
    active: r.remaining.length,
    eligible: count((s) => s.status === 'ready' || s.status === 'next'),
    doghouse: count((s) => s.status === 'recovering' || s.status === 'eligible'),
    recovering: count((s) => s.status === 'recovering'),
    queued: r.pending.length,
    admitted: count((s) => s.cycle?.returned !== undefined && s.cycle.opened === undefined),
    out: count((s) => s.status === 'out'),
    practicing: count((s) => s.activity === 'practice' || s.activity === 'doghouse'),
    watching: count((s) => s.activity === 'watch'),
    away: count((s) => s.activity === 'away'),
    playing: count((s) => s.activity === 'play'),
    play: work('play'),
    practice: work('practice'),
    recovery: work('doghouse'),
    opportunities: distribution(seats.map((s) => s.turns)),
    successes: distribution(seats.map((s) => s.scores.play.correct)),
    successful: count((s) => s.scores.play.correct > 0),
    successShare: count((s) => s.scores.play.correct > 0) / seats.length,
    musicalIdle: distribution(seats.map((s) => now - s.lastMusic)),
    competitiveIdle: distribution(seats.map((s) => now - (s.lastTurn ?? 0))),
    flags: sim.triggers.length,
    gaps: distribution(triggers.slice(1).map((t, i) => t - triggers[i]!)),
  };
}
export function minutes(sim: Pick<Simulation, 'checkpoints' | 'end'>) {
  return [1, 2, 3, 4, 5].map((minute) => {
    const data = sim.checkpoints[minute - 1] ?? null;
    return {
      minute,
      data,
      status: data ? 'observed' : sim.end === 'natural' ? 'finished' : sim.end ? 'horizon' : 'pending',
    };
  });
}
export function combineMinutes(rows: ReturnType<typeof minutes>[]) {
  return [0, 1, 2, 3, 4].map((i) => {
    const points = rows.map((x) => x[i]!);
    const seen = points.flatMap((x) => x.data ?? []);
    const mean = (fn: (s: (typeof seen)[number]) => number) =>
      seen.length ? sum(seen.map(fn)) / seen.length : null;
    const fields = [
      'active',
      'eligible',
      'doghouse',
      'recovering',
      'queued',
      'admitted',
      'out',
      'practicing',
      'watching',
      'away',
      'playing',
      'successful',
      'successShare',
      'flags',
    ] as const;
    return {
      minute: i + 1,
      observed: seen.length,
      finished: points.filter((x) => x.status === 'finished').length,
      ...Object.fromEntries(fields.map((k) => [k, mean((s) => s[k])])),
      ...Object.fromEntries(
        (['play', 'practice', 'recovery'] as const).map((k) => [
          k,
          { attempts: mean((s) => s[k].attempts), correct: mean((s) => s[k].correct) },
        ]),
      ),
      ...Object.fromEntries(
        (['opportunities', 'successes', 'musicalIdle', 'competitiveIdle', 'gaps'] as const).map((k) => [
          k,
          {
            median: distribution(seen.flatMap((s) => s[k].median ?? [])),
            max: distribution(seen.flatMap((s) => s[k].max ?? [])),
          },
        ]),
      ),
    };
  });
}
