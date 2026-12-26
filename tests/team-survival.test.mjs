import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newRelay,
  relayCommand,
  relayTimeout,
  leaveRelay,
  resumeRelay,
  relayView,
} from '../classroom/hot-dog.js';
import { chromatic, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { fingeringFor } from '../src/apps/tunotes/domain/fingering.ts';
import { syllableFor } from '../src/apps/tunotes/domain/solfege.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { defaultPreset, presets } from '../src/apps/tunotes/domain/presets.ts';
import { teamCount, ranking } from '../src/shared/classroom/survival.ts';
import { preset } from '../lab/config.ts';
import { Parallel } from '../lab/parallel.ts';
import { survival } from '../lab/survival.ts';

function round(n, cap = 3, range = defaultPreset) {
  const r = newRelay(),
    s = { relay: r, settings: { seats: [gameNotes(range, 'names')] } };
  const names = Array.from({ length: n }, (_, i) => 'Player ' + i);
  const send = (name, action, params = {}, time = r.opens + 200) =>
    relayCommand(s, { role: 'student', name }, { action, ...params }, null, time);
  for (const name of names) send(name, 'relayReady');
  relayCommand(s, { role: 'teacher' }, { action: 'relayStart', cap }, new Set(names), 0, () => 0.99999);
  const submit = (name, correct = true, at) =>
    send(
      name,
      'relayAnswer',
      {
        turn: r.turn,
        answer: correct ? spelling(r.players[name].note) : r.players[name].note.letter === 'A' ? 'C' : 'A',
      },
      at,
    );
  const practice = (name, at = r.opens + 500) => {
    const { note, prompt } = r.players[name];
    send(name, 'relayPractice', { prompt, answer: note }, at);
  };
  return { r, s, submit, practice, send, tick: () => relayTimeout(s, null, r.wake) };
}

test('all 64 seats, fixed membership, public projection and immutable scoring denominators', () => {
  for (let n = 2; n <= 64; n++) {
    const { s, r } = round(n);
    assert.equal(r.teams.length, teamCount(n));
    assert.equal(new Set(r.teams.flatMap((t) => t.members)).size, n);
    const sizes = r.teams.map((t) => t.size);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    const view = relayView(r, { role: 'projector' });
    for (const key of ['roster', 'note', 'self', 'range']) assert.ok(!(key in view));
    leaveRelay(s, 'Player 0');
    assert.equal(r.teams[0].size, sizes[0]);
  }
  const a = { size: 9, eligible: 8, points: 3, alive: true },
    b = { size: 8, eligible: 7, points: 3, alive: true };
  assert.equal(ranking(a, b), 0);
  assert.equal(ranking(a, { ...b, points: 4 }), 1);
});
test('paired Phase 4 fixed-window fixture, six lanes, same tempo, order, points and rotation boundaries', () => {
  const m = new Parallel(preset(50), survival(50));
  const { r, tick, submit } = round(50);
  const map = new Map(m.teams.flatMap((l, i) => l.queue.map((x, j) => [x, r.teams[i].queue[j]])));
  for (let window = 0; window < 28; window++) {
    while (!m.attempts.length && !m.end) m.step();
    assert.equal(m.bpm, r.bpm);
    assert.ok(Math.abs(m.deadline - m.now - 240000 / r.bpm) < 0.001);
    for (const a of m.attempts) {
      const t = r.teams[a.lane.id];
      assert.equal(map.get(a.seat), t.active);
      submit(t.active);
      a.correct = true;
      a.at = m.now + 10;
      a.missed = false;
    }
    m.clock.relay = m.now + 10;
    const turn = m.turn;
    while (m.attempts.length && m.turn === turn) m.step();
    tick();
    assert.deepEqual(
      m.teams.map((l) => l.score),
      r.teams.map((t) => t.points),
    );
  }
});
test('server owns prompts and deadlines, wrong remediation preserves credit, three returns then out', () => {
  const { r, s, send, submit, practice, tick } = round(3);
  const name = 'Player 0',
    p = r.players[name];
  assert.throws(() => submit(name, true, 999));
  assert.throws(() => submit(name, true, r.wake));
  for (let j = 0; j < 3; j++) {
    submit(name, false);
    assert.equal(p.status, 'recovering');
    practice(name);
    const old = { prompt: p.prompt, answer: { letter: p.note.letter === 'C' ? 'D' : 'C', accidental: 0 } };
    send(name, 'relayPractice', old);
    assert.equal(p.progress, 1);
    assert.throws(() => send(name, 'relayPractice', old));
    for (let i = 0; i < 4; i++) practice(name);
    assert.equal(p.status, 'earned');
    assert.equal(p.returns, j);
    assert.throws(() => send(name, 'relayPractice', old));
    tick();
    assert.equal(p.status, 'playing');
    assert.equal(p.returns, j + 1);
  }
  submit(name, false);
  assert.equal(p.status, 'out');
  tick();
  assert.equal(r.phase, 'playing');
  relayTimeout(s, null, r.stop);
  assert.equal(r.phase, 'over');
});
test('paused empty lanes can return together after safe cue, including after serialization', () => {
  const { r, s, tick, practice } = round(3);
  tick();
  assert.ok(r.teams.every((t) => !t.active));
  for (const n of Object.keys(r.players)) for (let i = 0; i < 5; i++) practice(n, r.wake - 200);
  s.paused = true;
  assert.equal(tick(), false);
  resumeRelay(r, 9000, 8000);
  s.paused = false;
  tick();
  assert.ok(r.teams.every((t) => !t.active));
  const copy = structuredClone(s);
  tick();
  relayTimeout(copy, null, copy.relay.wake);
  assert.deepEqual(copy.relay.teams, r.teams);
  assert.ok(r.teams.every((t) => t.active));
});
test('one point per turn, simultaneous exits share victory, stalled recoveries are bounded', () => {
  const { r, submit, send } = round(6);
  const n = r.teams[0].active;
  submit(n);
  assert.throws(() => send(n, 'relayAnswer', { turn: r.turn, answer: 'C' }));
  assert.equal(r.teams[0].points, 1);
  const f = round(3, 0);
  f.tick();
  assert.deepEqual(f.r.winners, [0, 1, 2]);
  const g = round(50);
  relayTimeout(g.s, null, 300100);
  assert.equal(g.r.wake, null);
  assert.equal(g.r.phase, 'over');
});
test('last complete opening includes claims at the bell without inventing an extra turn', () => {
  const { s, r, practice } = round(3);
  relayTimeout(s, null, 299900);
  for (let i = 0; i < 5; i++) practice('Player 0', 299999);
  relayTimeout(s, null, 300000);
  assert.deepEqual(r.winners, [0]);
  assert.equal(r.players['Player 0'].returns, 0);
});

test('removed teams cannot claim a later shared exit in the same window', () => {
  const { s, r, tick } = round(3, 0);
  leaveRelay(s, 'Player 0');
  tick();
  assert.deepEqual(r.winners, [1, 2]);
});

// Pages from before December 26, 2026 send the student's own fingering, solfège or piano answers from the Doghouse.
test('the class server still takes Doghouse answers from older pages', () => {
  const range = presets.find((p) => p.id.includes('trumpet'));
  const { r, submit, send } = round(6, 3, range);
  const [name] = Object.keys(r.players).filter((n) => r.players[n].status === 'playing');
  submit(name, false);
  const chart = fingeringFor('trumpet-bb');
  const wrong = { kind: 'keyboard', note: 0 };
  const ways = [
    (note) => ({ kind: 'fingering', code: chart.pitches[chromatic(note)][0], instrument: 'trumpet-bb' }),
    (note) => ({ kind: 'keyboard', note: chromatic(note) }),
    (note) => ({ kind: 'solfege', syllable: syllableFor(note.letter, 'C'), doLetter: 'C' }),
    (note) => note,
    (note) => ({ kind: 'fingering', code: chart.pitches[chromatic(note)][0], instrument: 'trumpet-bb' }),
  ];
  const answer = (value) => send(name, 'relayPractice', { prompt: r.players[name].prompt, answer: value }, r.opens + 500);
  answer(wrong);
  assert.equal(r.players[name].progress, 0);
  for (const [i, way] of ways.entries()) {
    answer(way(r.players[name].note));
    assert.equal(r.players[name].progress, i + 1);
  }
  assert.equal(r.players[name].status, 'earned');
});
