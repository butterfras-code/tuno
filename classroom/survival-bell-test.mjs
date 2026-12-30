// A real five-minute round. No mocked time, scheduled opens or privileged messages.
import { room, localPort, settings, until } from './team-rehearsal.mjs';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
const { teacher, wall, connect, stats } = await room(Number(process.argv[2] ?? localPort()));
try {
  const seats = [];
  for (let i = 0; i < 3; i++) seats.push(await connect('student'));
  teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'assigned', settings, collective: true });
  await until(() => seats.every((c) => c.r));
  for (const c of seats) c.send('relayReady');
  await until(() => teacher.r.ready.length === 3);
  teacher.send('relayStart', { cap: 3 });
  await until(() => seats.every((c) => c.r.self?.status === 'recovering'));
  const c = seats[0],
    stop = c.r.stop;
  console.log('Three timeouts, empty lanes. Waiting for the bell.');
  for (let i = 1; i <= 5; i++) {
    if (i === 5) await wait(stop - Date.now() - 800);
    c.send('relayPractice', { prompt: c.r.self.prompt, answer: c.r.note });
    await until(() => c.r.self.progress === i);
  }
  const margin = stop - c.r.self.qualified;
  assert.ok(margin > 0 && margin <= 1000);
  await until(() => wall.r.phase === 'over' && c.r.phase === 'over');
  assert.deepEqual(wall.r.leaders, [c.r.self.team]);
  assert.equal(c.r.self.returns, 0);
  assert.equal(stats.errors, 0);
  console.log(
    'Final note accepted',
    margin,
    'ms before the bell. Correct winner, no invented turn. Final frame arrived',
    Date.now() - stop,
    'ms after the bell.',
  );
} finally {
  teacher.send('end');
  await until(() => wall.closed === 4001);
}
