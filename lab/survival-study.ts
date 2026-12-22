import { writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { Parallel } from './parallel.ts';
import { preset, groups, sum } from './config.ts';
import { finalist } from './finalists.ts';
import { distribution as dist } from './distribution.ts';
import { survival, best, remaining, contending, compare } from './survival.ts';

const out = process.argv[2] ?? 'lab/results/survival';
mkdirSync(out, { recursive: true });
const raw = out + '/games.jsonl';
writeFileSync(raw, '');
function game(m: Parallel) {
  m.advance();
  const { now, teams, outcome } = m;
  const time = outcome === 'Time limit';
  const order = teams.filter(contending).sort((a, b) => compare(b, a, 'Count'));
  const share = order.toSorted((a, b) => compare(b, a, 'Share'));
  const roster = teams.map((l) => ({
    size: l.members.length,
    team: l.id,
    points: l.score,
    in: remaining(l),
    alive: contending(l),
    idle: m.idleWindows.get(l) ?? 0,
    skill: sum(l.members.map((s) => s.p.npm)) / l.members.length,
    won: m.winners.includes(String(l.id)),
    share: time ? best(teams, 'Share').includes(l.id) : m.winners.includes(String(l.id)),
  }));
  const seats = m.seats.map((s) => ({
    group: s.p.group,
    id: s.p.key,
    team: m.bySeat.get(s)!.id,
    first: s.firstTurn,
    turns: s.turns,
    success: s.scores.play.correct,
    waits: s.waits,
    notes: sum(Object.values(s.scores).map((x) => x.correct)),
    idle: Math.max(s.longest, now - s.lastMusic),
    cycles: s.cycles,
    eligible: !['recovering', 'out'].includes(s.status),
    out: s.status === 'out' ? now - s.cycle!.closed! : null,
  }));
  const pair = order.slice(0, 2),
    ratio = share.slice(0, 2).map((l) => remaining(l) / l.members.length);
  return {
    seed: m.config.seed,
    now,
    outcome,
    roster,
    seats,
    triggers: m.triggers.length,
    margin: time && pair.length === 2 ? remaining(pair[0]!) - remaining(pair[1]!) : null,
    shareMargin: time && ratio.length === 2 ? ratio[0]! - ratio[1]! : null,
    pointMargin:
      time && pair.length === 2 && remaining(pair[0]!) === remaining(pair[1]!)
        ? pair[0]!.score - pair[1]!.score
        : null,
  };
}
type Game = ReturnType<typeof game>;
function seatStats(rows: Game['seats']) {
  const cycles = rows.flatMap((s) => s.cycles).filter((c) => c.closed !== c.out);
  const earned = cycles.filter((c) => c.qualified !== undefined);
  const opened = earned.filter((c) => c.opened !== undefined);
  const count = (fn: (s: Game['seats'][number]) => boolean) => rows.filter(fn).length;
  return {
    n: rows.length,
    turns: dist(rows.map((s) => s.turns)),
    first: dist(rows.flatMap((s) => (s.first === undefined ? [] : [s.first]))),
    wait: dist(rows.flatMap((s) => s.waits)),
    idle: dist(rows.map((s) => s.idle)),
    permanent: dist(rows.flatMap((s) => (s.out === null ? [] : [s.out]))),
    zero: count((s) => !s.success),
    none: count((s) => !s.turns),
    lostWithoutSuccess: count((s) => s.out !== null && !s.success),
    earlyExit: count((s) => s.out !== null && s.turns < 3),
    eligible: count((s) => s.eligible),
    three: count((s) => s.success >= 3),
    success: dist(rows.map((s) => s.success)),
    entries: cycles.length,
    earned: earned.length,
    admitted: earned.filter((c) => c.returned !== undefined).length,
    opened: opened.length,
    recovery: dist(earned.map((c) => c.qualified! - c.out)),
    returnWait: dist(opened.map((c) => c.opened! - c.qualified!)),
  };
}
function teamStats(teams: Game['roster']) {
  return {
    n: teams.length,
    countWins: teams.filter((t) => t.won).length,
    shareWins: teams.filter((t) => t.share).length,
    idle: teams.filter((t) => t.idle).length,
  };
}
function stats(games: Game[]) {
  const seats = games.flatMap((g) => g.seats),
    teams = games.flatMap((g) => g.roster);
  const winners = (k: number) =>
    games.map((g) => g.roster.toSorted((a, b) => a.skill - b.skill)[k]!).filter(Boolean);
  const durations = games.map((g) => g.now);
  return {
    n: games.length,
    duration: dist(durations),
    reasons: Object.fromEntries(
      [...new Set(games.map((g) => g.outcome))].map((k) => [
        k,
        games.filter((g) => g.outcome === k).length,
      ]),
    ),
    changed: games.filter((g) => g.roster.some((t) => t.share !== t.won)).length,
    shared: games.filter((g) => g.roster.filter((t) => t.won).length > 1).length,
    shareShared: games.filter((g) => g.roster.filter((t) => t.share).length > 1).length,
    margin: dist(games.flatMap((g) => g.margin ?? [])),
    shareMargin: dist(games.flatMap((g) => g.shareMargin ?? [])),
    pointMargin: dist(games.flatMap((g) => g.pointMargin ?? [])),
    idleGames: games.filter((g) => g.roster.some((t) => t.idle)).length,
    triggers: dist(games.map((g) => g.triggers)),
    productivity: dist(
      games.map((g) => (sum(g.seats.map((s) => s.notes)) * 60000) / g.now / g.seats.length),
    ),
    overall: seatStats(seats),
    groups: Object.fromEntries(groups.map((g, i) => [g, seatStats(seats.filter((s) => s.group === i))])),
    bySize: Object.fromEntries(
      [...new Set(teams.map((t) => t.size))].map((n) => [n, teamStats(teams.filter((t) => t.size === n))]),
    ),
    lowest: teamStats(winners(0)),
    highest: teamStats(winners(games[0]!.roster.length - 1)),
  };
}
const summaries: Record<string, ReturnType<typeof stats>> = {};
const matrix = [];
for (const n of [50, 9, 15, 24, 35, 64]) {
  const conditions = {
    Relay: finalist('Relay', n),
    Hybrid: finalist('Hybrid', n),
    Survival: survival(n),
    ...(n === 50
      ? {
          zero: survival(n, { returns: 0 }),
          one: survival(n, { returns: 1 }),
          two: survival(n, { returns: 2 }),
          line: survival(n, { placement: 'Line' }),
          priority: survival(n, { placement: 'Priority' }),
          stall45: survival(n, { stall: 45 }),
          balanced: { ...survival(n), assignment: 'Proficiency' as const },
          preference: { ...survival(n), assignment: 'Preference' as const },
        }
      : {}),
  };
  for (const [label, rules] of Object.entries(conditions)) {
    const key = n + '-' + label,
      count = n === 50 ? 300 : 100;
    const rows = Array.from({ length: count }, (_, i) =>
      game(new Parallel({ ...preset(n), seed: 40001 + i }, rules)),
    );
    matrix.push({ key, count, first: 40001, config: preset(n), rules });
    summaries[key] = stats(rows);
    appendFileSync(raw, rows.map((g) => JSON.stringify({ key, ...g }) + '\n').join(''));
    console.log(key, JSON.stringify(summaries[key].reasons));
    writeFileSync(out + '/summary.json', JSON.stringify(summaries, null, 2));
    writeFileSync(out + '/matrix.json', JSON.stringify(matrix, null, 2));
  }
}
