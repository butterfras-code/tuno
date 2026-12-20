import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preset } from './config.ts';
import { Parallel, replayParallel } from './parallel.ts';
import { finalist, finalists, options, phase, type Frame } from './finalists.ts';
import { contest, dynamics } from './dynamics.ts';
import { winterRun } from './winter-study.ts';
import { Pulse } from './pulse.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';

test('all stages change together at first eligible opening and share a single audible grid', () => {
  const m = new Parallel(preset(), finalist('Hybrid'));
  const pulse = new Pulse(),
    times: number[] = [];
  for (let t = 0; !m.end; t += 17) {
    m.advance(t);
    if (!m.end)
      pulse.update(t, m.grid, (_, delay) => {
        times.push(t + delay);
        return { stop() {} };
      });
  }
  assert.equal(times.length, m.turn * 4);
  assert.ok(times.every((t, i) => !i || t - times[i - 1]! > 300));
  const rows = contest(m).rows.slice(1);
  assert.deepEqual([...new Set(rows.map((r) => r.stage))], ['Build', 'Survive', 'Showdown']);
  for (const r of rows)
    assert.equal(r.stage, r.opening! < 120000 ? 'Build' : r.opening! < 240000 ? 'Survive' : 'Showdown');
  assert.ok(m.teams.every((t) => t.spent + t.shields === Math.min(2, Math.floor(t.build / 15))));
  assert.ok(m.seats.every((s) => s.cycles.every((c) => c.out >= 120000)));
});
test('lead changes across ties, uninterrupted lead and exact points clinch', () => {
  const frames: Frame[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [1, 2],
    [1, 3],
    [2, 3],
  ].map((values, i) => ({
    values,
    at: i * 1000,
    opening: i ? (i - 1) * 1000 : undefined,
    bpm: 60,
    live: [1, 1],
    shields: [0, 0],
    stage: 'Team Relay',
  }));
  const d = dynamics(frames, [1], 5000, options);
  assert.deepEqual(d.changes, [3000]);
  assert.equal(d.certainty, 4000);
  assert.equal(d.finalLead, 3000);
  assert.equal(d.teams[1]!.leadMs, 2000);
  assert.deepEqual(d.ties, [2000]);
  assert.equal(d.rows[3]!.alive, 2);
});
test('protected rounds award resources, no early eliminations, uneven roster cushion', () => {
  for (const protection of ['One lap', 'Two laps', '60 seconds'] as const) {
    const m = new Parallel(preset(), finalist('Survival', 50, { protection, small: true }));
    assert.deepEqual(
      m.lanes.map((l) => l.shields),
      [0, 0, 1, 1, 1, 1],
    );
    m.advance(30000);
    assert.ok(m.seats.every((s) => !s.cycles.length));
    m.advance();
    assert.ok(m.teams.some((t) => t.spent));
  }
  assert.equal(
    phase({ ...options, kind: 'Survival', protection: 'Two laps' }, 47000, 1, 360000),
    'Protected',
  );
});
test('same Relay turns and private effort under direct scoring variants, with caps', () => {
  const c = preset(),
    r = winterRun(c, finalist('Relay'));
  for (const score of ['Streak', 'Double 30', 'Double 60', 'Practice'] as const) {
    const b = winterRun(c, finalist('Relay', 50, { score }));
    assert.deepEqual(b.turns, r.turns);
    assert.deepEqual(
      b.students.map((s) => s.scores),
      r.students.map((s) => s.scores),
    );
    if (score === 'Streak') assert.ok(b.teams.every((l) => l.bonus <= 5));
    if (score === 'Double 30')
      assert.equal(
        b.teams.reduce((n, l) => n + l.bonus, 0),
        b.turns.filter((x) => x[2]! >= 270000 && x[5] === 1).length,
      );
  }
});
test('guaranteed recovery crosses closure without displacing the announced representative', () => {
  const o = {
    ...finalist('Survival', 50, { promise: true, goal: 5 }),
    closure: 'Four minutes' as const,
    maximum: 60,
  };
  const index = new Parallel(preset(), o).teams[0]!.active!;
  const m = new Parallel(preset(), o, {
    index: new Parallel(preset(), o).seats.findIndex((s) => s.p.name === index.p.name),
    range: 'tuba-one-and-half-octaves',
    team: 0,
  });
  m.advance(239999);
  const s = m.human!,
    l = m.bySeat.get(s)!;
  assert.equal(s.status, 'recovering');
  const expected = l.next;
  for (let i = 0; i < 5; i++) assert.ok(m.act({ kind: 'practice', answer: s.game!.pitch }));
  assert.equal(s.cycle?.qualified, 239999);
  m.advance(240001);
  assert.equal(s.status as string, 'eligible');
  m.advance(241000);
  assert.equal(l.active, expected);
  m.advance();
  assert.equal(s.cycles[0]?.opened, 245000);
  assert.equal(s.cycles[0]?.returned, 241000);
  assert.ok(m.now <= 360000);
});
test('last full window, simultaneous exits and the hard limit resolve once', () => {
  const o = { ...finalist('Relay', 6), duration: 33, maximum: 60 };
  const m = new Parallel(preset(6), o);
  m.advance();
  assert.equal(m.turn, 8);
  assert.ok(m.opportunities.every((t) => t.resolved !== undefined));
  assert.equal(m.now, 33000);
  const b = new Parallel(preset(), { ...finalist('Survival'), duration: 33, maximum: 60 });
  b.advance();
  assert.equal(b.now, 33000);
  assert.match(b.outcome, /limit/);
  const tie = new Parallel(preset(6), { ...finalist('Survival', 6), teams: 6 });
  tie.advance(1000);
  for (const a of tie.attempts) a.correct = false;
  tie.advance();
  assert.equal(tie.winners.length, 6);
  assert.equal(tie.outcome, 'Shared win');
});
test('human openings never auto-answer, recorded human actions replay across all three formats', () => {
  for (const k of finalists) {
    const m = new Parallel(preset(), finalist(k), {
      index: 0,
      range: 'tuba-one-and-half-octaves',
      team: 3,
    });
    if (!m.skipReason) m.act({ kind: 'skip' });
    while (!m.attempts.some((a) => a.human)) m.step();
    const a = m.attempts.find((a) => a.human)!;
    assert.equal(a.at, m.deadline);
    assert.ok(m.skipReason);
    m.flag('Interruption');
    m.advance(m.now + 300);
    m.act({ kind: 'answer', turn: m.turn, answer: spelling(a.seat.p.range.pool[a.index]!) });
    m.advance();
    const copy = replayParallel(JSON.parse(JSON.stringify(m.recording())));
    assert.deepEqual(copy.standings, m.standings);
    assert.deepEqual(copy.winners, m.winners);
    assert.ok(m.opportunities.find((x) => x.human)?.invalid.length);
    assert.equal(copy.integrity.length, 0);
    assert.equal(m.human!.scores.play.correct, 1);
  }
});
test('new trials retain traits, rotate representatives and preserve selectable event timelines', () => {
  const r = finalist('Hybrid'),
    c = preset();
  const a = winterRun(c, r, true),
    b = winterRun({ ...c, trial: 1 }, finalist('Hybrid', 50, { order: 1 }));
  assert.deepEqual(
    a.students.map((s) => [s.npm, s.patience, s.team]),
    b.students.map((s) => [s.npm, s.patience, s.team]),
  );
  assert.notDeepEqual(a.turns, b.turns);
  for (const s of a.students) {
    assert.equal(s.events!.filter((e) => String(e[1]).startsWith('Open ·')).length, s.turns);
    assert.ok(s.cycles.every((c) => c.qualified === undefined || c.opened !== undefined));
  }
});

test('unfinished observation keeps certainty out of the export and stores reflection separately', async () => {
  const { groupData } = await import('./group-report.ts');
  const m = new Parallel(preset(), finalist('Relay'));
  m.advance(60000);
  assert.equal(groupData(m).dynamics, undefined);
  assert.ok(!('reflection' in m.recording()));
});
