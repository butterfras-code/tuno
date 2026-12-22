import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { preset, type Config } from './config.ts';
import { finalist, finalists, type Options } from './finalists.ts';
import { rules, type Rules } from './formats.ts';
import { Parallel } from './parallel.ts';
import { contest } from './dynamics.ts';
import { participation, runCase } from './participation.ts';

export function matrix() {
  const grid: Record<
    string,
    { config: Config; rules: Rules; count: number; seed: number; rounds: number }
  > = {};
  for (const k of finalists) {
    function add(
      label: string,
      opt: Partial<Options> = {},
      custom: Partial<Rules> = {},
      n = 50,
      config: Partial<Config> = {},
      count = 100,
      seed = 147,
      rounds = 1,
    ) {
      grid[k + '-' + label] = {
        config: { ...preset(n), ...config },
        rules: { ...finalist(k, n, opt), ...custom },
        count,
        seed,
        rounds,
      };
    }
    for (const n of [9, 15, 24, 35, 50, 64]) {
      add('main' + n, {}, {}, n);
      grid['Original-main' + n] = {
        config: preset(n),
        rules: { ...rules, format: 'Original' },
        count: 100,
        seed: 147,
        rounds: 1,
      };
    }
    add('holdout', {}, {}, 50, {}, 500, 9001);
    add('balanced', {}, { assignment: 'Proficiency' });
    add('ceiling', {}, { maximum: 100 });
    add('timed', {}, { tempo: 'Time' });
    add('switch', {}, {}, 50, { switchScale: 2 });
    add('lessFluent', {}, {}, 50, { fluency: [20, 35, 30, 12, 3] });
    add('patient', {}, {}, 50, { thresholds: [68, 150, 180] });
    if (k === 'Relay') {
      for (const score of ['Double 30', 'Double 60', 'Streak', 'Practice'] as const)
        add(score.replace(' ', ''), { score });
      add('faster', {}, { increase: 10 });
    } else {
      add(k === 'Hybrid' ? 'ten' : 'five', { goal: k === 'Hybrid' ? 10 : 5 });
      add('small', { small: true });
      add('proportion', { finish: 'Proportion' });
      add('promise', { promise: k !== 'Hybrid' });
      add('limit300', {}, { duration: 300 });
      if (k === 'Survival') {
        for (const protection of ['One lap', 'Two laps', '60 seconds'] as const)
          add(protection.replace(' ', ''), { protection });
        add('local', {}, { closure: 'Final three' });
        add('timeOnly', {}, { closure: 'Four minutes' });
        add('tail', {}, { placement: 'Tail' });
        add('one', {}, { cap: 1 });
        add('three', {}, { cap: 3 });
      } else {
        add('noCarry', { carry: 'None' });
        add('tieCredit', { carry: 'Tie credit' });
        add('noReturn', {}, { cap: 0 });
        add('two', {}, { cap: 2 });
        add('short', { finish: 'Two laps' });
      }
    }
    for (const label of ['fixed', 'rotate', 'balanced', 'redraw'])
      add(
        'repeat' + label,
        {},
        { assignment: label === 'balanced' ? 'Proficiency' : 'Random' },
        50,
        {},
        50,
        501,
        10,
      );
  }
  return grid;
}
export function winterRun(c: Config, o: Rules, example = false) {
  const m = new Parallel(c, o);
  m.advance(300000);
  const five = participation(m, o);
  const checkpoint = {
    summary: five.summary,
    counts: five.counts,
    wait: five.wait,
    competitive: five.competitive,
    observation: five.observation,
    transitions: five.transitions,
    byTempo: five.byTempo,
    byGroup: five.byGroup,
  };
  m.advance();
  const d = contest(m);
  const turns = m.opportunities;
  if (
    o.series?.promise &&
    m.seats.some((s) => s.cycles.some((c) => c.qualified !== undefined && c.opened === undefined))
  )
    throw Error('Unfulfilled turn in ' + c.seed);

  const students = m.seats.map((s, index) => {
    const l = m.bySeat.get(s)!;
    const ops = turns.filter((t) => t.name === s.p.name);
    const good = ops.filter((t) => t.correct);
    const times = [0, ...good.map((t) => t.resolved!), m.now];
    let streak = 0,
      bad = 0;
    for (const t of ops) {
      bad = t.correct ? 0 : bad + 1;
      streak = Math.max(streak, bad);
    }
    const out = s.cycles.find((c) => c.closed !== undefined)?.closed;
    const last = good.at(-1)?.resolved ?? null;
    return {
      index,
      name: s.p.name,
      team: l.id,
      group: s.p.group,
      npm: s.p.npm,
      patience: s.p.patience,
      start: l.members.indexOf(s),
      win: m.winners.includes(String(l.id)),
      turns: ops.length,
      correct: good.length,
      first: good[0]?.resolved ?? null,
      last,
      streak,
      gap: Math.max(...times.slice(1).map((v, i) => v - times[i]!)),
      late: good.some((t) => t.resolved! >= m.now / 2),
      finalTurn: ops.some((t) => t.at >= m.now - 60000),
      finalSuccess: good.some((t) => t.resolved! >= m.now - 60000),
      earlyOnly: last !== null && last < Math.min(120000, m.now / 2),
      helped: good.some((t) => {
        const row = d.rows[t.turn]!,
          prev = d.rows[t.turn - 1]!;
        return (
          row.top.includes(l.id) &&
          (!prev.top.includes(l.id) || (prev.top.length > 1 && row.top.length === 1))
        );
      }),
      out: out ?? null,
      spectator: out === undefined ? 0 : m.now - out,
      cycles: s.cycles,
      scores: s.scores,
      events: example
        ? m.events.filter((e) => e.name === s.p.name).map((e) => [Math.round(e.at), e.text])
        : undefined,
    };
  });
  return {
    seed: c.seed,
    trial: c.trial,
    until: m.now,
    end: m.end,
    outcome: m.outcome,
    winners: m.winners.map(Number),
    checkpoint,
    d,
    teams: m.teams.map((l) => ({
      size: l.members.length,
      npm: l.members.reduce((n, s) => n + s.p.npm, 0) / l.members.length,
      correct: l.correct,
      score: l.score,
      bonus: l.bonus,
      spent: l.spent,
      build: l.build,
      finished: l.finished,
    })),
    students,
    turns: turns.map((t) => [
      t.turn,
      m.seats.findIndex((s) => s.p.name === t.name),
      t.at,
      t.resolved,
      t.bpm,
      t.correct ? 1 : t.timeout ? -1 : 0,
    ]),
  };
}
if (import.meta.main) {
  const out = process.argv[2] ?? 'lab/results/winter',
    grid = matrix();
  mkdirSync(out, { recursive: true });
  const part = Number(process.argv[3] ?? 0),
    parts = Number(process.argv[4] ?? 1);
  if (part === 0) writeFileSync(out + '/matrix.json', JSON.stringify(grid, null, 2));
  for (const [index, [key, v]] of Object.entries(grid).entries()) {
    if (index % parts !== part) continue;
    const lines = [];
    for (let j = 0; j < v.count; j++)
      for (let trial = 0; trial < v.rounds; trial++) {
        const c = { ...v.config, seed: v.seed + j, trial },
          o = structuredClone(v.rules);
        if (o.series) {
          if (key.endsWith('rotate') || key.endsWith('redraw') || key.endsWith('repeatbalanced'))
            o.series.order = trial;
          if (key.endsWith('redraw')) o.series.draw = trial * 100003;
          if (key.endsWith('repeatbalanced')) o.series.draw = trial * 100003;
          lines.push(JSON.stringify(winterRun(c, o, key.endsWith('main50') && j < 10)));
        } else lines.push(JSON.stringify(runCase(c, o)));
      }
    writeFileSync(out + '/' + key + '.jsonl.gz', gzipSync(lines.join('\n'), { level: 2 }));
    console.log(key, lines.length);
  }
}
