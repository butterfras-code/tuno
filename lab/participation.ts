import { sum, groups, type Config } from './config.ts';
import { distribution as dist, results } from './metrics.ts';
import { Simulation } from './engine.ts';
import { Parallel } from './parallel.ts';
import { clamp } from './random.ts';
import type { Rules } from './formats.ts';

export type Round = Simulation | Parallel;
const ratio = (a: number, n: number) => (n ? a / n : null);
const avg = (xs: number[]) => ratio(sum(xs), xs.length);
const gap = (xs: number[]) => Math.max(0, ...xs.slice(1).map((x, i) => x - xs[i]!));
export function participation(m: Round, o: Rules) {
  const { now, seats } = m;
  const parallel = m instanceof Parallel ? m : null;
  const ops = m instanceof Parallel ? m.opportunities : m.openings;
  const teamStats =
    parallel?.teams.map((l) => {
      const turns = l.members.map((s) => s.turns);
      const wins = l.members.map((s) => s.scores.play.correct);
      return {
        id: l.id,
        size: turns.length,
        score: l.score,
        bonus: l.bonus,
        lives: l.lives,
        attempts: l.opportunities,
        correct: l.correct,
        finished: l.finished ?? null,
        spread: Math.max(...turns) - Math.min(...turns),
        perMember: avg(turns),
        topShare: ratio(Math.max(...wins), sum(wins)),
        won: parallel.rules.format !== 'Heats' && parallel.winners.includes(String(l.id)),
      };
    }) ?? [];
  const seatsData = seats.map((s) => {
    const own = ops.filter((x) => x.name === s.p.name);
    const successes = own.filter((x) => x.correct).map((x) => x.resolved!);
    const team = parallel?.teams.find((l) => l.members.includes(s));
    const awards = parallel?.bonusEvents.filter((x) => x.names.includes(s.p.name)).map((x) => x.at) ?? [];
    const meaningful = [...successes, ...awards].sort((a, b) => a - b);
    // The Worker does not create recovery records when re-entry is unavailable.
    const eliminatedAt = parallel ? s.cycles[0]?.out : own.find((x) => x.correct === false)?.resolved;
    const post =
      s.cycles.find((x) => x.closed !== undefined)?.closed ??
      (!parallel && !s.cycles.length ? eliminatedAt : undefined);
    return {
      name: s.p.name,
      eliminatedAt,
      group: s.p.group,
      team: team?.id,
      turns: s.turns,
      correct: successes.length,
      first: s.firstTurn ?? null,
      success: s.firstSuccess ?? null,
      longest: gap([0, ...meaningful, now]),
      cycles: s.cycles,
      waits: s.waits,
      notes: Object.values(s.scores).reduce((n, x) => n + x.attempts, 0),
      privateCorrect: s.scores.practice.correct,
      bonus: awards.length,
      postMs: post === undefined ? 0 : now - post,
      postAttempts: parallel?.sideAttempts.has(s)
        ? s.scores.practice.attempts - parallel.sideAttempts.get(s)!
        : 0,
      awareness: s.attention,
      competitiveness: s.p.competitiveness,
    };
  });
  const cycles = seatsData.flatMap((x) => x.cycles);
  const qualified = cycles.filter((c) => c.qualified !== undefined);
  const counts = (students: typeof seatsData) => {
    const n = students.length;
    const early = students.filter((x) => x.eliminatedAt !== undefined && x.eliminatedAt <= 180000);
    const eliminated = students.filter((x) => x.eliminatedAt !== undefined);
    const earned = eliminated.filter((x) => x.cycles.some((c) => c.qualified !== undefined));
    const actual = earned.filter((x) => x.cycles.some((c) => c.opened !== undefined));
    return {
      n,
      turns: sum(students.map((x) => x.turns)),
      successes: sum(students.map((x) => x.correct)),
      noTurn: students.filter((x) => !x.turns).length,
      noSuccess: students.filter((x) => x.turns && !x.correct).length,
      firstMinute: students.filter((x) => x.first !== null && x.first <= 60000).length,
      successAt: [1, 3, 5].map(
        (min) => students.filter((x) => x.success !== null && x.success <= min * 60000).length,
      ),
      early: early.length,
      back: early.filter((x) => (x.cycles[0]?.opened ?? Infinity) <= 300000).length,
      eliminated: eliminated.length,
      earned: earned.length,
      returned: actual.length,
    };
  };
  const byGroup = groups.map((_, i) => counts(seatsData.filter((x) => x.group === i)));
  const byTempo = [...new Set(ops.map((x) => x.bpm))].map((bpm) => ({
    bpm,
    groups: groups.map((_, i) => {
      const names = new Set(seatsData.filter((s) => s.group === i).map((s) => s.name));
      const set = ops.filter((x) => x.bpm === bpm && names.has(x.name));
      return {
        n: set.length,
        correct: set.filter((x) => x.correct).length,
        timeouts: set.filter((x) => x.timeout).length,
      };
    }),
  }));
  const heatEnds = teamStats.flatMap((l) => l.finished ?? []);
  const stage = parallel?.finalAt;
  const {
    summary,
    play,
    practice,
    doghouse,
    competitive,
    observation,
    transitions,
    intervals,
    students,
    triggers,
    byAbility,
    circulation,
    participation,
    earning,
    queued,
    toTurn,
    afterQualification,
    population,
  } = results(m);
  const involvement = investment(m, o);
  return {
    summary,
    play,
    practice,
    doghouse,
    competitive,
    observation,
    transitions,
    intervals,
    students,
    triggers,
    byAbility,
    circulation,
    participation,
    earning,
    queued,
    toTurn,
    afterQualification,
    population,
    counts: counts(seatsData),
    byGroup,
    byTempo,
    teamStats,
    seats: seatsData,
    perMinute: now ? (summary.turns * 60000) / now / seats.length : 0,
    first: dist(seatsData.flatMap((s) => s.first ?? [])),
    firstSuccess: dist(seatsData.flatMap((s) => s.success ?? [])),
    longest: dist(seatsData.map((s) => s.longest)),
    wait: dist(seatsData.flatMap((s) => s.waits)),
    heatGap: stage === undefined ? null : Math.max(...heatEnds) - Math.min(...heatEnds),
    spectatorWaits: heatEnds.map((at) => (stage ?? now) - at),
    finalAt: stage ?? null,
    finalDuration: stage === undefined ? null : now - stage,
    qualified: qualified.length,
    returnAt: [15, 30, 60, 120].map(
      (t) => qualified.filter((c) => c.opened !== undefined && c.opened - c.qualified! <= t * 1000).length,
    ),
    afterEarned: dist(
      qualified.flatMap((c) => (c.returned === undefined ? [] : [c.returned - c.qualified!])),
    ),
    afterAdmission: dist(
      qualified.flatMap((c) => (c.opened === undefined ? [] : [c.opened - c.returned!])),
    ),
    investment: involvement,
    attention: avg(seatsData.filter((s) => s.name !== parallel?.human?.p.name).map((s) => s.awareness)),
    bonus: parallel?.bonusEvents.length ?? 0,
    bonusReach: seatsData.filter((s) => s.bonus > 0).length,
    shareTop: avg(teamStats.filter((t) => t.won).flatMap((t) => t.topShare ?? [])),
  };
}

// An observational lens only. This never changes an action, attention draw or answer.
export function investment(m: Round, o: Rules) {
  const p = o.investment,
    span = p.recency * 1000;
  const recent = (at: number, last: number) => Math.exp(-(at - last) / span);
  const events = m instanceof Parallel ? m.opportunities : m.openings;
  const parallel = m instanceof Parallel ? m : null;
  const points = m.seats
    .filter((s) => s !== parallel?.human)
    .map((s) => {
      const own = events.filter((t) => t.name === s.p.name);
      const team = parallel?.teams.find((l) => l.members.includes(s));
      const peer =
        team && o.format !== 'Heats'
          ? parallel!.opportunities.filter((x) => x.team === team.id && x.name !== s.p.name)
          : [];
      const awards = parallel?.bonusEvents.filter((x) => x.names.includes(s.p.name)) ?? [];
      const out = s.cycles.find((x) => x.closed !== undefined)?.closed;
      const values = [];
      for (let at = 5000; at <= m.now; at += 5000) {
        const last = own.findLast((x) => x.at <= at)?.at ?? 0;
        const contribution = own.findLast((x) => x.correct && x.resolved! <= at)?.resolved ?? 0;
        const shared = peer.findLast((x) => x.at <= at)?.at;
        const earned = awards.findLast((x) => x.at <= at)?.at;
        const section = team
          ? team.members.filter((t) => t !== s && t.p.instrument === s.p.instrument).length /
            Math.max(1, team.members.length - 1)
          : 0;
        const teamEffect =
          shared === undefined
            ? 0
            : recent(at, shared) * (p.team * (0.5 + s.p.competitiveness) + p.section * section);
        values.push(
          clamp(
            0.85 -
              p.opportunity * (1 - recent(at, last)) -
              p.success * (1 - recent(at, contribution)) +
              teamEffect +
              (earned === undefined ? 0 : p.practice * recent(at, earned)) -
              (out !== undefined && at >= out ? p.elimination : 0),
          ),
        );
      }
      return { name: s.p.name, mean: avg(values), last: values.at(-1) ?? null };
    });
  return {
    mean: avg(points.flatMap((x) => x.mean ?? [])),
    last: avg(points.flatMap((x) => x.last ?? [])),
    points,
  };
}
export function runCase(c: Config, o: Rules) {
  const m = o.format === 'Original' ? new Simulation(c) : new Parallel(c, o);
  m.advance(Math.min(300000, c.horizon * 1000));
  if (!m.end && m instanceof Simulation) m.clock.now = Math.min(300000, c.horizon * 1000);
  const five = structuredClone(participation(m, o));
  m.advance();
  return {
    seed: c.seed,
    five,
    duration: m.end === 'natural' ? m.now : null,
    unfinished: m.end === 'horizon',
    winners: m instanceof Parallel ? m.winners : m.r.remaining,
    outcome: m instanceof Parallel ? m.outcome : m.end,
    finalAt: m instanceof Parallel ? m.finalAt : null,
    finish: m.end,
    heatEnds: m instanceof Parallel && o.format === 'Heats' ? m.teams.map((l) => l.finished) : [],
  };
}
