import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preset } from './config.ts';
import { Parallel, replayParallel } from './parallel.ts';
import { round, setup, seek } from './scenes.ts';
import { survival, best, contending, remaining, place } from './survival.ts';
import { Pulse } from './pulse.ts';

const session = (patch: Partial<typeof setup> = {}) =>
  round({ ...setup, format: 'Team Survival', ...patch });
function recover(m: Parallel, n = 5) {
  for (let i = 0; i < n; i++) assert.ok(m.act({ kind: 'practice', answer: m.human!.game!.pitch }));
}
test('Immediate miss, untimed correction, qualification lock, admission, opening and replay', () => {
  const m = session(),
    s = m.human!,
    l = m.bySeat.get(s)!;
  assert.ok(seek(m, 'Wrong note'));
  assert.equal(s.status, 'recovering');
  assert.ok(!l.live.includes(s));
  const at = m.now;
  recover(m, 1);
  const pitch = s.game!.pitch;
  assert.equal(
    m.act({ kind: 'practice', answer: { letter: pitch.letter === 'A' ? 'C' : 'A', accidental: 0 } }),
    false,
  );
  assert.equal(s.game!.correct, 1);
  m.advance(at + 20000);
  assert.deepEqual(s.game!.pitch, pitch);
  assert.equal(m.act({ kind: 'skip' }), false);
  recover(m, 4);
  assert.equal(s.status, 'eligible');
  assert.ok(!s.game);
  assert.ok(!m.act({ kind: 'practice', answer: pitch }));
  assert.ok(!m.act({ kind: 'skip' }));
  const announced = l.next;
  m.advance(m.deadline);
  assert.equal(l.active, announced);
  assert.ok(l.live.includes(s));
  assert.equal(s.status, 'next');
  m.advance(m.deadline);
  assert.equal(s.status, 'active');
  assert.ok(s.cycle!.opened! > s.cycle!.returned! && s.cycle!.returned! > s.cycle!.qualified!);
  const copy = replayParallel(m.recording());
  assert.deepEqual(copy.opportunities, m.opportunities);
  assert.deepEqual(copy.human!.cycles, s.cycles);
});
test('Zero through three actual returns, followed by a final miss and voluntary cheering only', () => {
  for (const returns of [0, 1, 2, 3]) {
    const m = session({ returns }),
      s = m.human!;
    assert.ok(seek(m, 'Sidelines'));
    assert.equal(s.status, 'out');
    assert.equal(s.cycles.filter((x) => x.opened !== undefined).length, returns);
    assert.equal(s.cycles.length, returns + 1);
    assert.equal(s.game, undefined);
    assert.ok(m.act({ kind: 'cheer', value: 'Bravo' }));
    assert.ok(!m.act({ kind: 'cheer', value: 'Bravo' }));
    m.advance();
    assert.equal(s.turns, returns + 1);
    assert.deepEqual(replayParallel(m.recording()).winners, m.winners);
  }
});
test('An empty lane can sit out windows and earn its way back with a real lead-in', () => {
  for (const late of [false, true]) {
    const m = session({ size: 6, teams: 6 }),
      s = m.human!,
      l = m.bySeat.get(s)!;
    seek(m, 'Wrong note');
    m.advance(5500);
    assert.ok(contending(l) && !l.active && m.idleWindows.get(l));
    const boundary = m.deadline;
    if (late) m.advance(boundary - 200);
    recover(m);
    m.advance(boundary);
    if (late) {
      assert.equal(s.status, 'eligible');
      m.advance(m.deadline);
    }
    assert.equal(s.status, 'active');
    assert.equal(s.cycle!.opened, m.now);
    assert.ok(m.opportunities.findLast((t) => t.human)!.advance >= 800);
  }
});
test('Simultaneous claims are FIFO, spaced behind announced seats and compressed only near the bell', () => {
  const m = session(),
    l = m.teams[0]!,
    [a, b, c, d, e] = l.members;
  for (const person of [d!, e!]) person.cycles.push({ out: 5, qualified: 10, returned: 20, extra: 0 });
  for (const slots of [20, 3, 1]) {
    l.queue = [a!, b!, c!];
    place(l, d!, 'Alternate', slots);
    place(l, e!, 'Alternate', slots);
    assert.deepEqual(l.queue, slots === 20 ? [a, d, b, e, c] : [a, d, e, b, c]);
  }
});
test('Solo teams win or share simultaneous exits at a synchronized handoff', () => {
  for (const stay of [true, false]) {
    const m = new Parallel(preset(6), { ...survival(6, { returns: 0 }), teams: 6 });
    m.advance(1000);
    for (const a of m.attempts) {
      a.at = 2000;
      a.correct = stay && a.lane.id === 0;
      a.missed = false;
    }
    m.clock.relay = 2000;
    m.advance();
    assert.equal(m.now, 5000);
    assert.equal(m.outcome, stay ? 'Last team' : 'Shared exit');
    assert.equal(m.winners.length, stay ? 1 : 6);
    assert.equal(m.teams[0]!.score, +stay);
  }
});
test('No shortened competitive windows, late qualification counts at the bell without inventing a turn', () => {
  const m = session(),
    s = m.human!,
    l = m.bySeat.get(s)!;
  seek(m, 'Timeout');
  assert.equal(s.cycle!.out, m.now);
  m.advance(299990);
  assert.equal(m.end, null);
  const before = remaining(l);
  recover(m);
  m.advance();
  assert.equal(m.now, 300000);
  assert.equal(m.outcome, 'Time limit');
  assert.equal(remaining(l), before + 1);
  assert.equal(s.cycle!.opened, undefined);
  assert.equal(s.cycle!.returned, undefined);
  assert.ok(m.opportunities.every((t) => t.at + 240000 / t.bpm <= 300000.00001));
});
test('Equal survivors break on points, share favors the smaller roster, genuine ties retained', () => {
  const m = session(),
    a = m.teams[0]!,
    b = m.teams[2]!;
  a.live.pop();
  a.score = 1;
  assert.deepEqual(best([a, b], 'Count'), [0]);
  assert.deepEqual(best([a, b], 'Share'), [2]);
  b.score = 1;
  assert.deepEqual(best([a, b], 'Count'), [0, 2]);
});
test('One click per beat across empty and recovering teams, no duplicate scheduling on pause', () => {
  const m = session({ size: 6, teams: 6 }),
    p = new Pulse();
  seek(m, 'Wrong note');
  let n = 0;
  for (let i = 0; i < 6; i++) {
    m.advance(m.deadline);
    const grid = m.grid;
    assert.ok(!m.attempts.some((t) => t.human));
    for (let j = 0; j < 4; j++) {
      const now = grid.opens + (j * 60000) / grid.bpm;
      const emit = () => {
        n++;
        return { stop() {} };
      };
      p.update(now, grid, emit);
      p.cancel(now);
      p.update(now, grid, emit);
    }
  }
  assert.equal(n, 24);
});
test('Same seed and placement have identical results for event steps and accelerated execution', () => {
  for (const placement of ['Alternate', 'Line', 'Priority'] as const) {
    const a = new Parallel(preset(), survival(50, { placement })),
      b = new Parallel(preset(), survival(50, { placement }));
    a.advance();
    while (!b.end) b.step();
    assert.deepEqual(a.opportunities, b.opportunities);
    assert.deepEqual(a.winners, b.winners);
    assert.equal(
      a.teams.reduce((n, l) => n + l.score, 0),
      a.opportunities.filter((t) => t.correct).length,
    );
    for (const s of a.seats)
      assert.ok(
        s.cycles.every(
          (c) => c.opened === undefined || (c.opened >= c.returned! && c.returned! >= c.qualified!),
        ),
      );
  }
});
