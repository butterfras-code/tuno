import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { preset, sum, type Config } from './config.ts';
import { distribution } from './distribution.ts';
import { formats, rules, checkRules, type Rules } from './formats.ts';
import { runCase } from './participation.ts';

export function design() {
  const cases: Record<string, { config: Config; rules: Rules }> = {};
  for (const format of formats) {
    const id = format.replace(' ', '');
    const add = (name: string, changes: Partial<Rules> = {}, n = 50, c: Partial<Config> = {}) => {
      cases[name + '-' + id] = {
        config: { ...preset(n), ...c },
        rules: { ...rules, format, teams: Math.min(6, Math.max(2, Math.floor(n / 3))), ...changes },
      };
    };
    for (const size of [6, 9, 15, 24, 35, 50, 64]) add('A-' + size, {}, size);
    if (format !== 'Original') {
      for (const tempo of ['Time', 'Windows', 'Rotation'] as const)
        for (const handoff of ['Fixed', 'Transition', 'Responsive'] as const)
          if (tempo !== 'Rotation' || handoff !== 'Fixed')
            add('B-' + tempo + '-' + handoff, { tempo, handoff });
      add('B-gentle', { increase: 5 });
      if (format !== 'Team Relay') {
        for (const cap of [0, 1, 2, 3]) add('C-cap' + cap, { cap });
        for (const closure of ['Either', 'Open', 'Four minutes'] as const)
          add('C-' + closure.replace(' ', ''), { closure });
        for (const placement of ['Front', 'Priority'] as const) add('C-' + placement, { placement });
        add('C-combined', { placement: 'Priority', closure: 'Either', cap: 2, increase: 5 });
      }
      for (const assignment of ['Section', 'Proficiency', 'Preference'] as const)
        add('D-' + assignment, { assignment });
      if (format !== 'Heats') {
        for (const team of [0.08, 0.2, 0.4])
          add('D-team' + team, { investment: { ...rules.investment, team } });
        add('D-sectionEffect', {
          assignment: 'Section',
          investment: { ...rules.investment, section: 0.2 },
        });
      }
      if (format === 'Team Relay') {
        for (const scoring of ['Accuracy', 'Lives', 'Cooperative', 'Streak'] as const)
          add('D-' + scoring, { scoring });
        add('D-practice', { bonus: true });
      }
    }
    add('D-patient', {}, 50, { thresholds: [68, 150, 180] });
    add('D-lessFluent', {}, 50, { fluency: [20, 35, 30, 12, 3] });
    add('D-doubleSwitch', {}, 50, { switchScale: 2 });
  }
  return cases;
}
type Row = ReturnType<typeof runCase>;
export function summarize(rows: Row[]) {
  const bands = rows.map((r) => r.five);
  const total = (fn: (x: Row['five']) => number) => sum(bands.map(fn));
  const pct = (n: number, d: number) => (d ? (100 * n) / d : null);
  function pooled(i = -1) {
    const b = bands.map((x) => (i === -1 ? x.counts : x.byGroup[i]!));
    const count = (key: Exclude<keyof (typeof b)[number], 'successAt'>) => sum(b.map((c) => c[key]));
    const n = count('n'),
      early = count('early'),
      back = count('back'),
      earned = count('earned'),
      returned = count('returned');
    return {
      n,
      first: pct(count('firstMinute'), n),
      success: [0, 1, 2].map((k) => pct(sum(b.map((c) => c.successAt[k]!)), n)),
      noTurn: pct(count('noTurn'), n),
      noSuccess: pct(count('noSuccess'), n),
      turns: count('turns') / n,
      correct: count('successes') / n,
      early,
      back,
      recovery: pct(back, early),
      eliminated: count('eliminated'),
      earned,
      returned,
      returnedOfEliminated: pct(returned, count('eliminated')),
      earnPct: pct(earned, count('eliminated')),
      returnPct: pct(returned, earned),
    };
  }
  const metric = (f: (r: Row['five']) => number | null) => distribution(bands.flatMap((x) => f(x) ?? []));
  const stats = bands.flatMap((b) => b.teamStats);
  const qualified = total((b) => b.qualified);
  const teams = [...new Set(stats.map((t) => t.size))].map((size) => {
    const group = stats.filter((g) => g.size === size);
    return {
      size,
      n: group.length,
      win: pct(group.filter((g) => g.won).length, group.length),
      turns: distribution(group.map((g) => g.perMember!)),
      spread: distribution(group.map((g) => g.spread)),
    };
  });
  const seconds = (xs: number[]) => distribution(xs.map((x) => x / 1000));
  const byTempo = [...new Set(bands.flatMap((b) => b.byTempo.map((t) => t.bpm)))].map((bpm) => ({
    bpm,
    groups: Array.from({ length: 5 }, (_, i) => {
      const g = bands.flatMap((b) => b.byTempo.filter((t) => t.bpm === bpm).map((t) => t.groups[i]!));
      const n = sum(g.map((t) => t.n));
      return {
        n,
        correct: pct(sum(g.map((t) => t.correct)), n),
        timeout: pct(sum(g.map((t) => t.timeouts)), n),
      };
    }),
  }));
  return {
    runs: bands.length,
    all: pooled(),
    groups: Array.from({ length: 5 }, (_, i) => pooled(i)),
    byTempo,
    teams,
    wait: seconds(bands.flatMap((x) => x.seats.flatMap((s) => s.waits))),
    classWait: metric((b) => (b.wait.median === null ? null : b.wait.median / 1000)),
    success3: metric((b) => (100 * b.counts.successAt[1]!) / b.counts.n),
    turnRate: metric((b) => b.perMinute),
    first: seconds(bands.flatMap((x) => x.seats.flatMap((s) => s.first ?? []))),
    firstSuccess: seconds(bands.flatMap((x) => x.seats.flatMap((s) => s.success ?? []))),
    longest: metric((b) => b.longest.median! / 1000),
    attemptRate: metric((b) => b.summary.attemptRate),
    correctRate: metric((b) => b.summary.correctRate),
    away: metric((b) => 100 * b.summary.away),
    watch: metric((b) => 100 * b.summary.watching),
    practice: metric((b) => 100 * b.summary.practicing),
    attention: metric((b) => b.attention),
    investment: metric((b) => b.investment.mean),
    trigger: metric((b) => b.summary.triggers),
    missed: metric((b) => b.summary.missed),
    timeout: pct(
      total((b) => b.summary.missed + b.summary.slow),
      total((b) => b.summary.turns),
    ),
    earnedCycles: qualified,
    returnWithin: [0, 1, 2, 3].map((i) =>
      pct(
        total((b) => b.returnAt[i]!),
        qualified,
      ),
    ),
    queue: seconds(bands.flatMap((b) => b.transitions.queue.completed)),
    admitted: seconds(bands.flatMap((b) => b.transitions.admitted.completed)),
    finished5: pct(rows.filter((r) => r.duration !== null && r.duration <= 300000).length, rows.length),
    unfinished: pct(rows.filter((r) => r.unfinished).length, rows.length),
    duration: seconds(rows.flatMap((r) => r.duration ?? [])),
    top: metric((b) => b.shareTop),
    bonus: metric((b) => b.bonus),
    bonusReach: metric((b) => b.bonusReach),
    heatGap: seconds(
      rows.flatMap((r) =>
        r.heatEnds.length && r.finalAt != null ? [r.finalAt - Math.min(...r.heatEnds.map((t) => t!))] : [],
      ),
    ),
    finals: seconds(
      rows.flatMap((r) => (r.finalAt != null && r.duration !== null ? [r.duration - r.finalAt] : [])),
    ),
    spectator: seconds(bands.flatMap((b) => b.seats.filter((s) => s.postMs > 0).map((s) => s.postMs))),
    sideAttempts: metric((b) => sum(b.seats.map((s) => s.postAttempts))),
  };
}
if (import.meta.main) {
  const { values: v } = parseArgs({
    options: {
      runs: { type: 'string', default: '100' },
      seed: { type: 'string' },
      out: { type: 'string', default: 'lab/results/competition' },
      stage: { type: 'string' },
      config: { type: 'string' },
    },
  });
  const count = Number(v.runs),
    out = v.out!;
  if (!Number.isSafeInteger(count) || count < 1) throw Error('Use a positive integer run count');
  const grid = v.config
    ? { custom: JSON.parse(readFileSync(v.config, 'utf8')) as { config: Config; rules: Rules } }
    : design();
  const seed = Number(v.seed ?? (v.config ? grid.custom!.config.seed : 147));
  if (!Number.isSafeInteger(seed)) throw Error('Use an integer seed');
  const all: Record<string, ReturnType<typeof summarize>> = {};
  mkdirSync(out, { recursive: true });
  const csv = [
    'condition,seed,minutes,waitSeconds,turnRate,opportunity1,success3,early,back,attemptRate,disengaged,investment,teacherFlags,finishMs,unfinished',
  ];
  for (const [key, { config, rules: o }] of Object.entries(grid)) {
    if (v.stage && !key.startsWith(v.stage)) continue;
    checkRules(o);
    const rows = Array.from({ length: count }, (_, i) => runCase({ ...config, seed: seed + i }, o));
    writeFileSync(
      out + '/' + key + '.json.gz',
      gzipSync(JSON.stringify({ config, rules: o, rows }), { level: 2 }),
    );
    const b = (all[key] = summarize(rows));
    for (const { seed, five: f, duration, unfinished } of rows)
      csv.push(
        [
          key,
          seed,
          f.summary.elapsed / 60000,
          f.wait.median === null ? '' : f.wait.median / 1000,
          f.perMinute,
          f.counts.firstMinute / f.counts.n,
          f.counts.successAt[1]! / f.counts.n,
          f.counts.early,
          f.counts.back,
          f.summary.attemptRate,
          f.summary.away,
          f.investment.mean,
          f.summary.triggers,
          duration,
          unfinished,
        ].join(','),
      );
    console.log(key, count, b.wait.median, b.all.success[1], b.all.recovery, b.finished5);
  }
  writeFileSync(out + '/summary.json', JSON.stringify(all, null, 2));
  writeFileSync(out + '/classes.csv', csv.join('\n'));
  writeFileSync(
    out + '/design.json',
    JSON.stringify(
      { seed, count, grid: Object.fromEntries(Object.entries(grid).filter(([k]) => k in all)) },
      null,
      2,
    ),
  );
}
