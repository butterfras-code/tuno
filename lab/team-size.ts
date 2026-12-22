import { Parallel } from './parallel.ts';
import { survival, remaining, contending } from './survival.ts';
import { preset } from './config.ts';
import { distribution } from './distribution.ts';
for (const [size, n] of [
  [50, 6],
  [50, 5],
  [64, 6],
  [64, 4],
  [35, 5],
  [35, 6],
  [24, 6],
  [15, 5],
  [9, 3],
  [49, 6],
  [49, 5],
  [59, 6],
  [59, 5],
] as const) {
  const games = [];
  for (let seed = 50001; seed <= 50500; seed++) {
    const m = new Parallel({ ...preset(size), seed }, { ...survival(size), teams: n });
    m.advance();
    const rows = m.teams
      .filter(contending)
      .map((t) => ({ n: t.members.length, left: remaining(t), points: t.score, team: t.id }));
    const winners = ['count', 'share', 'loss'].map((_, i) => {
      if (m.outcome !== 'Time limit') return m.winners.map(Number);
      const score = (t: (typeof rows)[number]) => [t.left, t.left / t.n, t.left - t.n][i]!;
      return rows
        .filter((t) =>
          rows.every((b) => score(t) > score(b) || (score(t) === score(b) && t.points >= b.points)),
        )
        .map((t) => t.team);
    });
    games.push({
      size,
      n,
      seed,
      end: m.now,
      wait: distribution(m.seats.flatMap((s) => s.waits)).median,
      weak: m.seats.filter((s) => !s.p.group && s.scores.play.correct >= 3).length,
      readers: m.seats.filter((s) => !s.p.group).length,
      teams: m.teams.map((t) => ({
        size: t.members.length,
        turns: t.opportunities / t.members.length,
        wins: winners.map((w) => w.includes(t.id)),
      })),
    });
  }
  for (const g of games) console.log(JSON.stringify(g));
}
