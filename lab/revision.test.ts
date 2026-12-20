import test from 'node:test';
import assert from 'node:assert/strict';
import { preset, validate } from './config.ts';
import { classroom } from './classroom.ts';
import { Simulation } from './engine.ts';
import { aggregate, results } from './metrics.ts';
import { classify } from './observation.ts';
import { response } from './music.ts';
import { prepared, comparisons } from './experiments.ts';
import { notice, transition } from './switching.ts';
import { Student } from './behavior.ts';
import { stream } from './random.ts';
import { interruption, measure, schedule, trialSummary, type Trial } from './trials.ts';

test('version 1 import and legacy 100-class equity match archived raw runs', () => {
  const old = Object.fromEntries(
    Object.entries(preset()).filter(
      ([k]) =>
        ![
          'medians',
          'personSD',
          'attemptSD',
          'switchMax',
          'switchMin',
          'switchScale',
          'correlation',
          'legacy',
        ].includes(k),
    ),
  );
  const c = validate({ ...old, version: 1 } as ReturnType<typeof preset>);
  assert.ok(c.legacy);
  const rows = Array.from({ length: 100 }, (_, i) => {
    const s = new Simulation({ ...c, seed: c.seed + i });
    s.advance();
    return results(s);
  });
  const stats = aggregate(rows);
  assert.deepEqual(
    stats.competitive.map((g) => g.zero),
    [210, 71, 29, 11, 3],
  );
  assert.deepEqual(stats.competitive[0]!.counts, [0, 186, 24, 270]);
  assert.equal(stats.waits.median, 153871.54761904763);
  assert.equal(stats.statistics.returns!.mean, 26.43);
});
test('prepared times have overlapping tails, representative medians and strictly timed submission', () => {
  const c = preset(),
    rows = prepared(c, 200);
  rows.slice(0, 5).forEach(({ timing, windows }, i) => {
    assert.ok(Math.abs(timing.median! / c.medians[i]! - 1) < 0.05);
    assert.ok(timing.p90! - timing.median! > timing.median! - timing.p10!);
    if (i) assert.ok(timing.p90! > rows[i - 1]!.timing.p10!);
    windows.forEach((w, j) => {
      assert.ok(w.correct <= w.timely);
      if (j) assert.ok(w.timely <= windows[j - 1]!.timely);
    });
  });
  assert.ok(rows[5]!.windows[0]!.timely / rows[5]!.timing.n > 0.9);
});
test('stable characteristics and independent knowledge, timing, practice and cue draws', () => {
  const c = preset(),
    a = classroom(c),
    b = classroom({ ...c, attemptSD: 0.4 }),
    d = classroom({ ...c, trial: 1 });
  assert.deepEqual(
    a.map((p) => p.median),
    d.map((p) => p.median),
  );
  const p = a[0]!,
    q = b[0]!;
  for (let i = 0; i < 40; i++) {
    const x = response(p, c, 0, 60),
      y = response(q, { ...c, attemptSD: 0.4 }, 0, 60);
    assert.equal(x.correct, y.correct);
    assert.deepEqual(response(p, c, 0), response(q, c, 0));
    assert.equal(p.noticing(), q.noticing());
  }
  const [zero, one] = [0, 1].map((accuracy) => response({ ...classroom(c)[0]!, accuracy }, c, 0, 60, 1));
  assert.equal(zero!.elapsed, one!.elapsed);
  assert.notEqual(zero!.correct, one!.correct);
  assert.throws(() => validate({ ...c, medians: [1, 2] }));
  assert.throws(() => validate({ ...c, switchScale: -1 }));
});
test('preparation uses actual lead, no second recovery charge, practice canceled at announcement', () => {
  const c = preset();
  const s = new Student(classroom(c)[0]!);
  s.activity = 'practice';
  s.due = 4200;
  s.p.awareness = 1;
  const n = notice(s, 2000, c, true);
  assert.ok(n.interrupted && n.recognized);
  assert.equal(transition(n, 2100, false).residual, n.cost - 100);
  assert.equal(transition(n, 4000, false).residual, 0);
  assert.equal(transition({ ...n, recognized: false }, 4000, false).residual, n.cost);
  assert.equal(notice(s, 2000, { ...c, switchScale: 0 }, true).cost, 0);
  s.activity = 'away';
  const distracted = notice(s, 0, c, true);
  assert.equal(distracted.task, 4);
  assert.equal(transition(distracted, 500, false).residual, distracted.cost - 500);
  const sim = new Simulation({ ...c, waiting: [100, 0, 0] });
  sim.turn();
  assert.equal(sim.next.notice!.task, 2);
  assert.equal(sim.next.due, Infinity);
  assert.equal(sim.next.activity, 'watch');
  sim.advance();
  for (const x of sim.handoffs) assert.equal(x.residual + x.credit <= x.cost, true);
});
test('four populations, first success and wait censoring through five minutes', () => {
  const c = { ...preset(), horizon: 300 };
  const sim = new Simulation(c, () => ({ elapsed: 2000, correct: true }));
  sim.advance(60000);
  const early = results(sim);
  assert.ok(early.transitions.initial.outstanding.length > 0);
  assert.equal(early.observation[0]!.data!.play.correct, sim.completed);
  sim.advance();
  const r = results(sim);
  assert.equal(r.observation.length, 5);
  assert.equal(r.observation[4]!.data!.successful, 50);
  assert.deepEqual(r.observation[4]!.data!.play, r.play);
  assert.equal(r.transitions.initial.completed.length, 50);
  assert.ok(r.transitions.competitive.outstanding.length >= 49);
  assert.equal(r.transitions.competitive.completed.length, r.waits.n);
  assert.ok(r.students.every((s) => s.firstSuccess !== null));
  assert.deepEqual(
    [0, 1, 2, 3].map((i) =>
      classify({
        turns: Number(i > 0),
        scores: { play: { attempts: Number(i > 1), correct: Number(i > 2) } },
      }),
    ),
    [0, 1, 2, 3],
  );
  const quick = new Simulation({ ...preset(9), doghouse: false }, () => ({ elapsed: 100, correct: false }));
  quick.advance();
  assert.ok(results(quick).observation.every((x) => !x.data && x.status === 'finished'));
  assert.equal(results(quick).transitions.competitive.outstanding.length, 0);
});
test('matched rosters, measured delay decomposition and aggregate snapshot denominators', () => {
  const rows = comparisons(preset()).map(({ config }) => {
    const s = new Simulation(config);
    s.advance();
    return results(s);
  });
  for (const r of rows) {
    assert.deepEqual(
      r.students.map((s) => s.npm),
      rows[0]!.students.map((s) => s.npm),
    );
    for (const s of r.competitive) {
      assert.equal(s.first.n + s.unreached.n, s.n);
      assert.equal(
        s.counts.reduce((a, b) => a + b, 0),
        s.n,
      );
    }
    for (const { data: d } of r.observation) {
      assert.equal(d!.active + d!.doghouse + d!.out, 50);
      assert.equal(d!.practicing + d!.away + d!.playing + d!.watching, 50);
    }
    assert.equal(r.transitions.queue.outstanding.length, r.summary.pending);
  }
  assert.ok(rows[1]!.handoffs.every((x) => x.residual === 0));
  assert.ok(rows[2]!.handoffs.some((x) => x.residual > 0));
  assert.equal(aggregate(rows).observation[4]!.observed, 5);
});
test('personal calibration blocks, strict four beats, invalid observations excluded', () => {
  const plan = schedule(35, 60, 5, stream(1));
  for (let i = 0; i < 35; i += 5)
    assert.equal(new Set(plan.slice(i, i + 5).map((x) => x.condition)).size, 5);
  const t: Trial = {
    ...plan[0]!,
    method: 'Buttons',
    previous: 'practice',
    interrupted: true,
    started: 0,
    notice: 750,
    opened: 1750,
    pitch: 'C',
    privateAttempts: 1,
    privateCorrect: 1,
  };
  const timely = measure(t, 5749, 'C'),
    late = measure(t, 5750, 'C');
  assert.equal(timely.latency, 3999);
  assert.equal(timely.advanceMs, 1000);
  assert.ok(timely.correct && late.timeout && !late.correct);
  const stats = trialSummary([
    timely,
    late,
    measure(t, 2000, 'C', interruption(true, 10)),
    measure(t, 3000, 'C', interruption(false, 155)),
  ]);
  assert.equal(stats.invalid, 2);
  assert.equal(stats.byTempo[0]!.times.median, 3999);
  assert.equal(stats.byTempo[0]!.valid, 2);
});
