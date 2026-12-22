import assert from 'node:assert/strict';
import test from 'node:test';
import { classroom } from './classroom.ts';
import { concert, preset, sizes, sum, validate } from './config.ts';
import { Simulation } from './engine.ts';
import { results } from './metrics.ts';
import { gameNotes, validateGameNotes } from '../src/apps/tunotes/arcade-sharing.ts';

test('generation, personal written ranges, normalized difficulty and profile weights', () => {
  assert.equal(sum(concert), 50);
  for (const n of sizes) {
    const c = preset(n),
      band = classroom(c);
    assert.equal(band.length, n);
    assert.equal(new Set(band.map((p) => p.name)).size, n);
    if (n === 50) assert.deepEqual(c.counts, [7, 1, 9, 2, 1, 4, 2, 1, 3, 7, 5, 2, 2, 4]);
    for (const p of band) {
      assert.ok(p.npm >= c.low[p.group]! && p.npm <= c.high[p.group]!);
      assert.ok(Math.abs(sum(p.difficulty) / p.difficulty.length - 1) < 1e-10);
      assert.deepEqual(
        validateGameNotes(gameNotes(p.range, 'names')).notes,
        gameNotes(p.range, 'names').notes,
      );
      if (n === 15) assert.equal(p.range.pool.length, 5);
    }
  }
  const c = preset();
  const sample = Array.from({ length: 200 }, (_, seed) => classroom({ ...c, seed })).flat();
  for (const [i, w] of c.fluency.entries())
    assert.ok(Math.abs(sample.filter((p) => p.group === i).length / 100 - w) < 2);
  assert.throws(() => validate({ ...c, waiting: [0, 0, 2] }));
  assert.throws(() => validate({ ...c, counts: [1] }));
  assert.throws(() => validate({ ...c, seed: NaN }));
  assert.deepEqual(
    classroom(c).map((p) => p.npm),
    classroom({ ...c, trial: 2 }).map((p) => p.npm),
  );
});
for (const [n, median, max] of [
  [9, 25, 25],
  [15, 43, 44],
  [24, 70, 71],
  [35, 103, 104],
  [50, 148, 149],
  [64, 190, 191],
] as const) {
  test('Worker pacing, five Steady laps, ' + n + ' seats, ' + median + ' / ' + max + ' seconds', () => {
    const sim = new Simulation({ ...preset(n), speed: 'Steady', horizon: 1500 }, (turn) => ({
      correct: true,
      elapsed: [1000, 2000, 3000, 2000][(turn - 1) % 4]!,
    }));
    const order = sim.r.remaining.slice();
    for (let i = 0; i < n * 5; i++) {
      assert.equal(sim.active.p.name, order[i % n]);
      assert.equal(sim.next.p.name, order[(i + 1) % n]);
      assert.equal(sim.r.bpm, 60);
      assert.equal(sim.r.cycle, 1 + Math.floor(i / n));
      sim.turn();
    }
    const waits = results(sim).waits;
    assert.equal(waits.n, n * 4);
    assert.equal(waits.median, median * 1000);
    assert.equal(waits.max, max * 1000);
  });
}
test('timeout at four beats, wrong note, queued ten, rotation and Classic shared tempo', () => {
  const c = { ...preset(24), startRecovery: 1, resilience: 1, variation: 0, continuePractice: 1 };
  const sim = new Simulation(c, (t) => ({ correct: t !== 2, elapsed: t === 1 ? 4000 : 2000 }));
  const first = sim.active;
  sim.turn();
  assert.equal(sim.now, 5050);
  assert.equal(first.slow, 1);
  assert.equal(first.status, 'recovering');
  sim.turn();
  assert.equal(results(sim).summary.wrong, 1);
  while (!first.cycle?.qualified && !sim.end) sim.step();
  assert.equal(first.game?.correct, 10);
  assert.equal(first.status, 'eligible');
  assert.ok(sim.r.pending.includes(first.p.name));
  while (sim.r.cycle === 1 && !sim.end) sim.turn();
  assert.equal(sim.r.bpm, 70);
  assert.ok(first.cycle?.returned);
  assert.ok(first.cycle.extra > 0);
});
test('championship clears pending before admission, wins only with one left', () => {
  const sim = new Simulation(
    {
      ...preset(15),
      startRecovery: 1,
      resilience: 1,
      variation: 0,
      low: Array(5).fill(40),
      high: Array(5).fill(40),
    },
    () => ({ correct: false, elapsed: 3000 }),
  );
  sim.advance(30000);
  assert.ok(sim.r.pending.length > 0);
  while (!sim.r.championship) sim.turn();
  assert.equal(sim.r.remaining.length, 3);
  assert.equal(sim.r.pending.length, 0);
  sim.advance();
  assert.equal(sim.end, 'natural');
  assert.equal(sim.r.remaining.length, 1);
  const off = new Simulation({ ...preset(9), doghouse: false }, () => ({ correct: false, elapsed: 200 }));
  off.advance();
  assert.equal(results(off).summary.cycles, 0);
  assert.equal(off.completed, 8);
});
test('stable replay across stepping and time slices, inclusive horizon without winner', () => {
  const c = { ...preset(), speed: 'Steady' };
  const run = () => new Simulation(c, () => ({ elapsed: 2000, correct: true }));
  const a = run(),
    b = run(),
    d = run();
  a.advance();
  for (let t = 0; t < 601000; t += 500) b.advance(t);
  while (!d.end) d.turn();
  assert.deepEqual(results(a), results(b));
  assert.deepEqual(results(a), results(d));
  assert.equal(a.end, 'horizon');
  assert.equal(results(a).summary.duration, null);
});
test('exclusive activities, legal membership, nonnegative waits and exact accounting', () => {
  for (const n of sizes) {
    const sim = new Simulation(preset(n));
    while (!sim.end) {
      sim.step();
      if (sim.end) break;
      for (const s of sim.seats) {
        assert.equal(Number.isFinite(s.due), ['practice', 'doghouse'].includes(s.activity));
        assert.equal(sim.r.remaining.includes(s.p.name), ['next', 'active', 'ready'].includes(s.status));
        if (s.activity === 'play') assert.equal(s, sim.active);
        if (s.activity === 'practice') assert.equal(s.status, 'ready');
        if (s.status === 'eligible') assert.ok(sim.r.pending.includes(s.p.name));
      }
    }
    const r = results(sim);
    assert.equal(r.summary.attempts, r.play.attempts + r.practice.attempts + r.doghouse.attempts);
    assert.equal(sim.completed, r.play.attempts + r.summary.slow + r.summary.missed);
    for (const s of r.students) {
      assert.ok(s.waits.every((x) => x >= 0));
      assert.ok(Math.abs(sum(Object.values(s.time)) - sim.now) < 1e-5);
    }
  }
});
test('Eyes up at a handoff suspends music while inactivity continues', () => {
  const s = new Simulation({ ...preset(), pauseAfter: 1, pauseSeconds: 30 }, () => ({
    correct: true,
    elapsed: 300,
  }));
  s.turn();
  assert.ok(s.paused);
  const last = s.seats.map((x) => x.lastMusic);
  s.advance(30000);
  assert.deepEqual(
    s.seats.map((x) => x.lastMusic),
    last,
  );
  s.turn();
  assert.equal(s.paused, false);
  assert.equal(s.now, 32000);
});
test('shared classroom changes trial outcomes without changing traits or turn order', () => {
  const a = new Simulation(preset()),
    b = new Simulation({ ...preset(), trial: 1 });
  assert.deepEqual(a.r.remaining, b.r.remaining);
  a.advance();
  b.advance();
  assert.notDeepEqual(results(a).summary, results(b).summary);
});
test('custom clock, missed cue classification and no invented musical attempts', () => {
  const s = new Simulation(
    { ...preset(9), speed: 'Custom', start: 100, maximum: 105, rounds: 1, increase: 10 },
    (turn) => ({ correct: true, elapsed: 500, missed: turn === 1 }),
  );
  const first = s.active;
  s.turn();
  assert.equal(s.now, 3450);
  assert.equal(first.missed, 1);
  assert.equal(first.slow, 0);
  assert.equal(first.scores.play.attempts, 0);
  while (s.r.cycle === 1) s.turn();
  assert.equal(s.r.bpm, 105);
});
