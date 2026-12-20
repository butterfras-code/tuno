import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { preset } from './config.ts';
import { Parallel, replayParallel } from './parallel.ts';
import { formats, rules, type Rules } from './formats.ts';
import { participation, investment, runCase } from './participation.ts';
import { Pulse } from './pulse.ts';

function game(format: Rules['format'], n = 50, opts: Partial<Rules> = {}) {
  return new Parallel(preset(n), { ...rules, format, ...opts });
}
function answerAll(m: Parallel, correct: boolean) {
  while (!m.attempts.length && !m.end) m.step();
  const turn = m.turn;
  for (const a of m.attempts) {
    a.at = m.now + 10;
    a.correct = correct;
    a.missed = false;
  }
  m.clock.relay = m.now + 10;
  while (m.turn === turn && !m.end && m.attempts.length) m.step();
}
test('all assignment policies preserve balance, membership, order and underlying musicians', () => {
  for (const assignment of ['Random', 'Preference', 'Section', 'Proficiency'] as const)
    for (const n of [6, 9, 15, 24, 35, 50, 64]) {
      const m = game('Teams', n, { assignment });
      const sizes = m.teams.map((l) => l.members.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
      assert.equal(new Set(m.teams.flatMap((l) => l.members)).size, n);
      assert.deepEqual(
        m.seats.map((s) => s.p.median),
        game('Heats', n).seats.map((s) => s.p.median),
      );
    }
});
test('one active seat per lane, no drift, exact shared windows, equal scoring chances', () => {
  for (const handoff of ['Fixed', 'Responsive', 'Transition'] as const)
    for (const tempo of ['Time', 'Windows', 'Rotation'] as const) {
      const m = game('Team Relay', 50, { handoff, tempo });
      m.advance();
      assert.equal(m.now, 300000);
      assert.ok(m.bpm > 60);
      assert.equal(m.opportunities.length, 6 * m.turn);
      for (let i = 0; i < m.turn; i++) {
        const block = m.opportunities.slice(i * 6, i * 6 + 6);
        assert.equal(new Set(block.map((x) => x.at)).size, 1);
        assert.equal(new Set(block.map((x) => x.bpm)).size, 1);
        for (const x of block) assert.ok(x.resolved! <= x.at + 240000 / x.bpm + 1e-6);
        const next = m.opportunities[i * 6 + 6];
        if (next) {
          const beats = ((next.at - block[0]!.at) * block[0]!.bpm) / 60000;
          assert.ok(Math.abs(beats - Math.round(beats)) < 1e-7);
          assert.ok(
            handoff === 'Responsive'
              ? beats >= 1.99 && beats <= 4.01
              : Math.abs(beats - (handoff === 'Fixed' ? 4 : 5)) < 1e-7,
          );
        }
      }
      for (const l of m.teams) {
        const turns = l.members.map((s) => s.turns);
        assert.ok(Math.max(...turns) - Math.min(...turns) <= 1);
        assert.equal(l.score, l.correct);
        assert.equal(l.opportunities, m.turn);
      }
    }
});
test('heats retire independently and only winners compete in championship', () => {
  const m = game('Heats');
  m.advance();
  assert.ok(m.finalAt);
  assert.equal(m.winners.length, 1);
  assert.ok(new Set(m.teams.map((t) => t.finished)).size > 1);
  for (const op of m.opportunities.filter((x) => x.team === 6))
    assert.ok(m.teams.some((l) => l.live[0]!.p.name === op.name));
  assert.ok(m.teams.every((t) => t.finished! <= m.finalAt!));
});
test('simultaneous final eliminations share the win, no pending ghost team', () => {
  const m = game('Teams', 6, { teams: 3, cap: 0 });
  answerAll(m, false);
  answerAll(m, false);
  assert.equal(m.end, 'natural');
  assert.equal(m.winners.length, 3);
  assert.equal(m.r.remaining.length, 0);
});
test('recovery caps, local/time closure and protected priority placement', () => {
  for (const cap of [0, 1, 2, 3, -1]) {
    const m = game('Teams', 50, { closure: 'Open', placement: 'Priority', cap });
    m.advance();
    for (const s of m.seats)
      if (cap !== -1) assert.ok(s.cycles.filter((c) => c.returned !== undefined).length <= cap);
    for (const l of m.teams) {
      const turns = m.opportunities.filter((x) => x.team === l.id);
      assert.equal(new Set(turns.slice(0, l.members.length).map((x) => x.name)).size, l.members.length);
    }
  }
  const closed = game('Teams', 50, { closure: 'Four minutes', start: 35, increase: 0 });
  closed.advance();
  assert.ok(closed.seats.every((s) => s.cycles.every((c) => (c.qualified ?? 0) < 240000)));
  const small = game('Teams', 6, { teams: 2 });
  answerAll(small, false);
  assert.equal(small.seats.filter((s) => s.status === 'recovering').length, 0);
});
test('one bonus per shared rotation requires distinct contributors', () => {
  const m = game('Team Relay', 50, { bonus: true });
  const l = m.teams[0]!;
  for (let j = 0; j < 100; j++) l.contribute(l.members[0]!);
  assert.equal(l.bonus, 0);
  for (const s of l.members) l.contribute(s);
  assert.equal(l.bonus, 1);
  for (const s of l.members) l.contribute(s);
  assert.equal(l.bonus, 1);
});
test('two-stage horizons and speculative investment never change scores', () => {
  for (const format of formats) {
    const a = runCase(preset(), { ...rules, format });
    assert.ok(a.five.summary.elapsed <= 300000);
    assert.ok(a.five.seats.every((s) => s.cycles.every((x) => !x.opened || x.opened <= 300000)));
  }
  const m = game('Team Relay');
  m.advance();
  const high = investment(m, { ...rules, investment: { ...rules.investment, team: 0.6 } });
  assert.ok(high.mean! > investment(m, rules).mean!);
  assert.deepEqual(participation(m, rules).counts, runCase(preset(), rules).five.counts);
});
test('human input, strict deadlines, safe acceleration, replay and no required work skipped', () => {
  for (const format of ['Heats', 'Teams', 'Team Relay'] as const) {
    const m = new Parallel(
      preset(),
      { ...rules, format },
      { index: 0, range: 'tuba-one-and-half-octaves', team: 1 },
    );
    const s = m.human!;
    assert.equal(m.bySeat.get(s)!.id, 1);
    if (!m.skipReason) m.act({ kind: 'skip' });
    while (s.status !== 'active' && !m.end) m.step();
    assert.ok(!m.end);
    assert.equal(m.act({ kind: 'skip' }), false);
    const a = m.attempts.find((x) => x.human)!;
    assert.equal(a.at, m.deadline);
    assert.equal(s.scores.play.attempts, 0);
    m.advance(m.now + 998);
    const expected = spelling(s.p.range.pool[a.index]!);
    assert.ok(m.act({ kind: 'answer', turn: m.turn, answer: expected === 'C' ? 'D' : 'C' }));
    m.advance(m.deadline);
    if (format !== 'Team Relay') {
      assert.equal(s.status, 'recovering');
      assert.equal(m.act({ kind: 'skip' }), false);
      for (let i = 0; i < 11; i++) assert.ok(m.act({ kind: 'practice', answer: s.game!.pitch }));
      assert.equal(s.cycle!.extra, 1);
    }
    if (!m.skipReason) m.act({ kind: 'skip' });
    m.advance(m.now + 18000);
    const copy = replayParallel(JSON.parse(JSON.stringify(m.recording())));
    assert.deepEqual(copy.opportunities, m.opportunities);
    assert.deepEqual(
      copy.teams.map((l) => l.score),
      m.teams.map((l) => l.score),
    );
  }
});
test('transition beat belongs to one shared projector', () => {
  const pulse = new Pulse();
  let count = 0;
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 6; j++)
      pulse.update(1000 + i * 1000, { turn: 1, bpm: 60, opens: 1000, beats: 5 }, () => {
        count++;
        return { stop() {} };
      });
  assert.equal(count, 5);
});
test('three admissions permit three fresh openings, then the fourth elimination is final', () => {
  const options = {
    ...rules,
    format: 'Teams' as const,
    teams: 2,
    closure: 'Open' as const,
    cap: 3,
    placement: 'Priority' as const,
  };
  const m = new Parallel({ ...preset(15), horizon: 1800 }, options, {
    index: 0,
    range: 'tuba-one-and-half-octaves',
    team: 1,
  });
  const s = m.human!;
  for (let i = 0; i < 4; i++) {
    while (s.status !== 'active' && !m.end) answerAll(m, true);
    assert.equal(s.status, 'active');
    if (i) assert.equal(s.cycle?.opened, m.now);
    const a = m.attempts.find((a) => a.human)!;
    const note = spelling(s.p.range.pool[a.index]!);
    for (const peer of m.attempts)
      if (!peer.human) {
        peer.correct = true;
        peer.at = m.now + 5;
        peer.missed = false;
      }
    assert.ok(m.act({ kind: 'answer', turn: m.turn, answer: note === 'A' ? 'B' : 'A' }));
    m.advance(m.deadline);
    if (i < 3) {
      assert.equal(String(s.status), 'recovering');
      for (let j = 0; j < 10; j++) assert.ok(m.act({ kind: 'practice', answer: s.game!.pitch }));
      assert.equal(String(s.status), 'eligible');
    }
  }
  assert.equal(s.cycles.length, 4);
  assert.equal(s.cycles.filter((c) => c.opened).length, 3);
  assert.equal(s.status, 'out');
  assert.ok(m.act({ kind: 'cheer', value: 'Bravo' }));
  assert.ok(!m.act({ kind: 'cheer', value: 'Encore' }));
});
test('optional scoring keeps equal team windows and never eliminates a player', () => {
  for (const scoring of ['Streak', 'Lives', 'Accuracy', 'Cooperative'] as const) {
    const m = game('Team Relay', 15, { teams: 4, scoring, duration: 30 });
    for (let i = 0; i < 7; i++) answerAll(m, i < 3);
    m.advance();
    assert.equal(m.r.remaining.length, 15);
    assert.equal(m.teams[0]!.opportunities, 7);
    for (const l of m.teams) {
      assert.equal(l.correct, 3);
      assert.equal(l.points(m.rules), scoring === 'Streak' ? 4 : scoring === 'Accuracy' ? 42.86 : 3);
      if (scoring === 'Lives') assert.equal(l.lives, 1);
    }
    if (scoring === 'Cooperative') assert.equal(m.outcome, 'Class goal missed');
    else assert.equal(m.winners.length, 4);
  }
});
test('no recovery does not erase original eliminations from the comparison', () => {
  const { five } = runCase({ ...preset(9), doghouse: false }, { ...rules, format: 'Original' });
  assert.ok(five.counts.eliminated > 0);
  assert.equal(five.counts.earned, 0);
  assert.equal(five.counts.returned, 0);
});
test('responsive lookahead schedules each audible beat once, including early group changes', () => {
  const m = game('Team Relay', 9, { teams: 2, handoff: 'Responsive' });
  const pulse = new Pulse();
  const times: number[] = [];
  for (let at = 0; at < m.stop; at += 17) {
    m.advance(at);
    pulse.update(at, m.grid, (_beat, delay) => {
      times.push(at + delay);
      return { stop() {} };
    });
  }
  assert.ok(times.length < m.turn * 4, 'exercise shortened windows');
  assert.ok(times.every((t, i) => !i || t - times[i - 1]! > 300), 'no duplicate clicks');
  const openings = m.opportunities.filter((t) => t.team === 0);
  for (const t of openings) assert.ok(times.some((at) => Math.abs(t.at - at) < 18));
});
