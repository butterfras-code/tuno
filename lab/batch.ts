import { parseArgs } from 'node:util';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { preset, validate, sizes, type Config } from './config.ts';
import { grid, prepared } from './experiments.ts';
import { Simulation } from './engine.ts';
import { results, aggregate, type Result } from './metrics.ts';

const { values: v } = parseArgs({
  options: {
    runs: { type: 'string', default: '100' },
    out: { type: 'string', default: 'lab/results' },
    config: { type: 'string' },
    seed: { type: 'string' },
    matrix: { type: 'boolean' },
    study: { type: 'boolean' },
    fixed: { type: 'boolean' },
  },
});
const runs = Number(v.runs);
if (!Number.isSafeInteger(runs) || runs < 1) throw Error('Choose a positive run count');
const base: Config = v.config ? validate(JSON.parse(readFileSync(v.config, 'utf8'))) : preset();
if (v.seed !== undefined) base.seed = Number(v.seed);
validate(base);
if (v.study) base.legacy = true;
const cases: Record<string, Config> = v.matrix
  ? grid()
  : v.study
    ? {
        ...Object.fromEntries(sizes.map((n) => ['band-' + n, { ...preset(n), legacy: true }])),
        watch: { ...base, waiting: [20, 20, 60] },
        patient: { ...base, thresholds: base.thresholds.map((x) => 1.5 * x) },
        fast: { ...base, latency: 0.45 },
        continuous: { ...base, latency: 1 },
        accurate: { ...base, accuracy: 0.97 },
        reluctant: { ...base, startRecovery: 0.15 },
        closed: { ...base, doghouse: false },
        steady: { ...base, speed: 'Steady' },
        long: { ...base, horizon: 1800 },
        longClosed: { ...base, doghouse: false, horizon: 1800 },
        longSteady: { ...base, speed: 'Steady', horizon: 1800 },
      }
    : { baseline: base };
if ((v.matrix && (v.config || v.study)) || (v.study && v.config))
  throw Error('Use --config for individual batches, --study for the standard grid');
mkdirSync(v.out, { recursive: true });
if (v.matrix) writeFileSync(join(v.out, 'prepared.json'), JSON.stringify(prepared(base, 1000), null, 2));
for (const [name, config] of Object.entries(cases)) {
  const start = performance.now();
  const rows: Result[] = [];
  for (let i = 0; i < runs; i++) {
    const sim = new Simulation({
      ...config,
      seed: (base.seed + (v.fixed ? 0 : i)) >>> 0,
      trial: (base.trial + (v.fixed ? i : 0)) >>> 0,
    });
    sim.advance();
    rows.push(results(sim));
  }
  const write = (ext: string, data: string) => writeFileSync(join(v.out, name + '.' + ext), data);
  write('json', JSON.stringify(rows));
  write('config.json', JSON.stringify(rows[0]!.config, null, 2));
  const stats = aggregate(rows);
  write('stats.json', JSON.stringify(stats, null, 2));
  const csv = (rows: object[]) =>
    [Object.keys(rows[0]!), ...rows.map(Object.values)].map((row) => row.join(',')).join('\n') + '\n';
  write(
    'csv',
    csv(rows.map(({ config, summary }) => ({ seed: config.seed, trial: config.trial, ...summary }))),
  );
  write(
    'students.csv',
    csv(
      rows.flatMap(({ config, students }) =>
        students.map(
          ({
            name,
            group,
            npm,
            turns,
            scores,
            firstSuccess,
            beforeOut,
            attempts,
            correct,
            missed,
            slow,
            longest,
            returns,
          }) => ({
            seed: config.seed,
            trial: config.trial,
            name,
            group,
            npm,
            turns,
            playSubmitted: scores.play.attempts,
            playCorrect: scores.play.correct,
            firstSuccess,
            beforeOut,
            attempts,
            correct,
            missed,
            slow,
            longest,
            returns,
          }),
        ),
      ),
    ),
  );
  console.log(
    name,
    runs,
    'runs',
    Math.round(performance.now() - start) + 'ms',
    stats.statistics.finished?.mean,
    'finished',
    stats.waits.median,
    'ms pooled median wait',
  );
}
