// Against Wrangler only. Each participant has a distinct room credential.
import { room, settings, until } from './team-rehearsal.mjs';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
const f = await room(8787);
let { teacher, wall } = f;
const seats = [];
async function restart(c, role) {
  c.ws.close();
  await until(() => c.closed);
  return f.connect(role, c.token);
}
async function pause() {
  teacher.send('pause');
  await until(() => wall.state.classMode.paused && seats[0].state.classMode.paused);
  const { turn, stop } = teacher.r;
  await delay(125);
  teacher.send('resume');
  await until(() => !wall.state.classMode.paused && !seats[0].state.classMode.paused);
  assert.equal(teacher.r.turn, turn);
  assert.ok(teacher.r.stop - stop >= 110);
}
const launch = async (cap) => {
  teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'assigned', settings, collective: true });
  await until(() => seats.every((s) => s.r?.phase === 'ready'));
  for (const c of seats) c.send('relayReady');
  await until(() => teacher.r.ready.length === 3);
  teacher.send('relayStart', { cap });
  await until(() => seats.every((c) => c.r?.phase === 'playing') && wall.r?.phase === 'playing');
};
try {
  for (let n = 0; n < 3; n++) seats.push(await f.connect('student'));
  await launch(3);
  const first = teacher.state.round;
  await pause();
  await delay(1100);
  for (const c of seats)
    c.send('relayAnswer', { turn: 1, answer: c.r.note.letter === 'A' ? 'C' : 'A', correct: true });
  await until(() => seats.every((c) => c.r.self.status === 'recovering'));
  await pause();
  seats[0] = await restart(seats[0], 'student');
  teacher = await restart(teacher, 'teacher');
  wall = await restart(wall, 'projector');
  await until(() => wall.r.turn === 2);
  assert.ok(wall.r.sides.every((t) => !t.active && t.alive));
  for (let i = 1; i <= 5; i++) {
    for (const c of seats) {
      const cmd = { prompt: c.r.self.prompt, answer: c.r.note };
      c.send('relayPractice', cmd);
      if (i === 3) c.send('relayPractice', cmd);
    }
    await until(() => seats.every((c) => c.r.self.progress === i));
  }
  await pause();
  assert.ok(seats.every((c) => c.errors === 1 && c.r.self.status === 'earned'));
  const late = await f.connect('student');
  assert.equal(late.r.self, undefined);
  late.send('relayReady');
  await until(() => late.errors === 1);
  await until(() => seats.every((c) => c.r.self.status === 'playing' && c.r.self.returns === 1));
  for (const c of seats) {
    const cmd = { turn: c.r.turn, answer: spelling(c.r.note) };
    c.send('relayAnswer', cmd);
    c.send('relayAnswer', cmd);
  }
  await until(() => seats.every((c) => c.r.self.points === 1 && c.errors === 2));
  await until(() => wall.r.turn === 4);
  assert.equal(
    wall.r.sides.reduce((a, b) => a + b.points, 0),
    3,
  );
  seats[0].send('relayAnswer', { turn: 3, answer: 'C' });
  await until(() => seats[0].errors === 3);
  teacher.send('endRound');
  await until(() => !wall.r);
  await launch(0);
  seats[0].send('relayAnswer', { round: first, turn: 1, answer: 'C' });
  await until(() => seats[0].errors === 4);
  await delay(1100);
  const c = seats[0];
  c.send('relayAnswer', { turn: 1, answer: c.r.note.letter === 'C' ? 'A' : 'C' });
  await until(() => c.r.self.status === 'out');
  await pause();
  teacher.send('removeStudent', { id: teacher.state.roster.find((x) => x.name === c.state.name).id });
  await until(() => c.closed === 4003);
  await until(() => wall.r.phase === 'over');
  assert.equal(wall.r.leaders.length, 2);
  assert.equal(f.stats.privacy, 0);
  assert.equal(f.stats.errors, 9);
  console.log(
    'All lanes vacant, qualification, simultaneous returns, reconnect by role, pauses, duplicate/stale rejections, late join, removal and tied exits passed.',
  );
} finally {
  teacher.send('end');
  await until(() => wall.closed === 4001);
}
