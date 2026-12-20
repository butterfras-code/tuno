import test from 'node:test';
import assert from 'node:assert/strict';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { Session, replay } from './session.ts';
import { classroom } from './classroom.ts';
import { preset } from './config.ts';
import { Pulse } from './pulse.ts';
import { ranges } from './controller.ts';

const tuba = 'tuba-one-and-half-octaves';
function create(n = 50, position = 0, range = tuba) {
  const config = preset(n),
    band = classroom(config);
  const index = band.indexOf(band.toSorted((a, b) => a.ready - b.ready)[position]!);
  return new Session(config, index, range);
}
function open(s: Session) {
  const m = s.sim;
  while (!m.end && m.active !== s.seat) s.advance(m.clock.relay);
  assert.equal(m.end, null);
  assert.equal(s.seat.due, Infinity);
  const { turn } = m.r;
  s.advance(m.now + 33.25);
  assert.ok(s.act({ kind: 'relayCue', turn }));
  s.advance(m.now + 35);
  assert.ok(s.act({ kind: 'relaySeen', turn }));
  s.advance(m.r.opens);
  assert.equal(s.seat.lastTurn, m.now);
  assert.equal(s.act({ kind: 'skip' }), false);
  return turn;
}
function answer(s: Session, correct: boolean) {
  const turn = open(s);
  s.advance(s.sim.now + 1250.75);
  const expected = spelling(s.sim.r.note.pitch);
  assert.ok(s.act({ kind: 'answer', turn, answer: correct ? expected : expected === 'C' ? 'D' : 'C' }));
}
function identical(s: Session) {
  const result = s.export();
  const copy = replay(JSON.parse(JSON.stringify(result.recording))).export();
  assert.deepEqual(copy.classroom, result.classroom);
  assert.deepEqual(copy.observed, result.observed);
}
test('one replacement preserves peers, ready order and all supported written ranges', () => {
  for (const n of [6, 15, 50, 64]) {
    const s = create(n, 2, n === 15 ? 'flute-starter' : tuba);
    const base = classroom(s.sim.config);
    assert.equal(s.sim.seats.length, n);
    assert.equal(s.sim.seats.filter((seat) => s.device.controls(seat)).length, 1);
    s.sim.seats.forEach((seat, i) => {
      if (seat !== s.seat) assert.equal(JSON.stringify(seat.p), JSON.stringify(base[i]));
    });
    assert.deepEqual(
      s.sim.r.remaining,
      base.sort((a, b) => a.ready - b.ready).map((p) => p.name),
    );
  }
  for (const r of ranges) assert.equal(create(6, 0, r.id).seat.p.range.id, r.id);
});
test('paint handshake, stale turns, no fabricated response and four-beat boundary', () => {
  const s = create(),
    m = s.sim;
  s.advance(6000);
  assert.equal(m.r.phase, 'cue');
  assert.equal(s.seat.turns, 0);
  assert.equal(s.act({ kind: 'relayCue', turn: 1 }), false);
  const turn = open(s);
  assert.equal(s.act({ kind: 'control', enabled: false }), false);
  assert.equal(s.act({ kind: 'practice', answer: m.r.note.pitch }), false);
  s.advance(m.now + 4000);
  assert.equal(s.act({ kind: 'answer', turn, answer: spelling(m.r.note.pitch) }), false);
  s.advance(m.r.wake);
  assert.equal(s.turns[0]!.timeout, true);
  assert.equal(s.seat.slow + s.seat.missed + s.seat.scores.play.attempts, 0);
  identical(s);
});
test('wrong answer, required work, ten correct, continued play, admission and next opening', () => {
  const s = create();
  answer(s, false);
  assert.equal(s.seat.status, 'recovering');
  assert.equal(s.act({ kind: 'skip' }), false);
  const p = s.seat.game!.pitch;
  assert.equal(
    s.act({ kind: 'practice', answer: { letter: p.letter === 'C' ? 'D' : 'C', accidental: 0 } }),
    false,
  );
  for (let i = 0; i < 12; i++) {
    s.advance(s.sim.now + 890);
    assert.ok(s.act({ kind: 'practice', answer: s.seat.game!.pitch }));
    if (i === 8) assert.equal(s.act({ kind: 'skip' }), false);
  }
  assert.equal(s.seat.status, 'eligible');
  assert.equal(s.recovery[0]!.extra, 2);
  assert.ok(s.act({ kind: 'skip' }));
  assert.equal(s.seat.status, 'ready');
  assert.ok(s.recovery[0]!.admitted! > s.recovery[0]!.qualified!);
  answer(s, true);
  assert.equal(s.turns[1]!.latency, 1250.75);
  assert.equal(s.recovery[0]!.next, s.turns[1]!.opens);
  assert.ok(s.turns[1]!.advanceMs! > 0);
  assert.equal(s.seat.scores.play.correct, 1);
  identical(s);
});
test('private response and cancellation, accelerated and authentic share intervening events', () => {
  const quick = create(64, 37),
    live = create(64, 37);
  for (const s of [quick, live]) {
    s.advance(300.125);
    assert.ok(s.act({ kind: 'practice', answer: s.seat.game!.pitch }));
  }
  assert.ok(quick.act({ kind: 'skip' }));
  live.advance(quick.sim.now);
  assert.equal(quick.sim.r.queue[1], quick.seat.p.name);
  assert.deepEqual(quick.sim.r, live.sim.r);
  for (const s of [quick, live]) {
    s.advance(s.sim.clock.relay);
    while (s.seat.status !== 'next') s.advance(s.sim.clock.relay);
    assert.equal(s.seat.game, undefined);
    assert.equal(s.act({ kind: 'skip' }), false);
    answer(s, true);
    assert.equal(s.turns[0]!.interrupted, true);
    assert.equal(s.turns[0]!.lastPrivate, 300.125);
    identical(s);
  }
  assert.deepEqual(quick.export().classroom, live.export().classroom);
  assert.ok(quick.waits[0]!.skipped > 0);
  assert.equal(live.waits[0]!.skipped, 0);
});
test('final three close re-entry and optional answers cannot reopen it', () => {
  const s = create(4);
  answer(s, false);
  assert.equal(s.seat.status, 'out');
  for (let i = 0; i < 12; i++) s.act({ kind: 'practice', answer: s.seat.game!.pitch });
  assert.equal(s.sim.r.pending.length, 0);
  assert.equal(s.act({ kind: 'skip' }), false);
  s.advance(600000);
  assert.equal(s.sim.end, 'natural');
  identical(s);
});
test('observer handoff separates synthetic actions and safe return', () => {
  const s = create(50, 4);
  assert.ok(s.act({ kind: 'control', enabled: false }));
  while (s.seat.turns === 0 || s.seat.status !== 'ready') {
    assert.equal(s.sim.end, null);
    s.advance(s.sim.clock.relay);
  }
  assert.equal(s.turns.length + s.practice.length, 0);
  assert.ok(s.act({ kind: 'control', enabled: true }));
  assert.equal(s.seat.due, Infinity);
  answer(s, true);
  assert.equal(s.turns.length, 1);
  identical(s);
});
test('one projector, no accumulated drift or duplicate pulses, cancellation and rebase', () => {
  const pulse = new Pulse();
  let opens = 700,
    count = 0,
    cancelled = 0;
  for (let turn = 1; turn <= 1200; turn++) {
    const bpm = 60 + (turn % 13) * 10,
      grid = { turn, opens, bpm };
    for (let beat = 0; beat < 4; beat++) {
      const at = opens + (beat * 60000) / bpm;
      const emit = (n: number, delay: number) => {
        assert.equal(beat, n);
        assert.ok(Math.abs(delay - 45) < 1e-6);
        count++;
        return {
          stop() {
            cancelled++;
          },
        };
      };
      pulse.update(at - 45, grid, emit);
      pulse.update(at - 45, grid, emit);
    }
    opens += 240000 / bpm;
  }
  assert.equal(count, 4800);
  pulse.cancel(opens);
  assert.equal(cancelled, count);
  const grid = { turn: 1201, opens, bpm: 60 };
  const emit = () => {
    count++;
    return {
      stop() {
        cancelled++;
      },
    };
  };
  pulse.update(opens - 30, grid, emit);
  pulse.cancel(opens - 20);
  pulse.update(opens - 10, grid, emit);
  pulse.cancel(opens + 1);
  pulse.update(opens + 2, grid, emit);
  assert.equal(count, 4802);
  assert.equal(cancelled, count);
});

test('skip stops at horizon without fabricating a return or any device work', () => {
  const s = new Session({ ...preset(50), horizon: 1 }, 0, tuba);
  assert.ok(s.act({ kind: 'skip' }));
  assert.equal(s.sim.end, 'horizon');
  assert.equal(s.turns.length + s.practice.length, 0);
  assert.equal(s.export().observed.waits[0]!.realTimeMs, 0);
  identical(s);
});
test('Doghouse disabled means no recovery game, and an interrupted opening stays invalid', () => {
  const s = new Session({ ...preset(6), doghouse: false }, 0, tuba);
  const turn = open(s);
  s.record('Focus lost', '', true);
  s.advance(s.sim.now + 400);
  const answer = spelling(s.sim.r.note.pitch) === 'C' ? 'D' : 'C';
  assert.ok(s.act({ kind: 'answer', turn, answer }));
  assert.deepEqual(s.turns[0]?.invalid, ['Focus lost']);
  assert.equal(s.seat.game, undefined);
  assert.equal(s.seat.status, 'out');
  assert.equal(s.act({ kind: 'skip' }), false);
  assert.deepEqual(replay(s.export().recording).export().classroom, s.export().classroom);
});
