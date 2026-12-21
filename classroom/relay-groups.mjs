// Live equivalent of the historical one-lap trial. No lab engine or timing override.
import assert from 'node:assert/strict';
import { room, settings, until } from './team-rehearsal.mjs';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { teamCount } from '../src/shared/classroom/survival.ts';
import { setTimeout as wait } from 'node:timers/promises';
async function lap(size) {
  const { teacher, wall, connect, stats } = await room(8787);
  try {
    const seats = [];
    for (let i = 0; i < size; i++) seats.push(await connect('student'));
    teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'assigned', settings, collective: true });
    await until(() => seats.every((c) => c.r));
    for (const c of seats) c.send('relayReady');
    await until(() => teacher.r.ready.length === size);
    teacher.send('relayStart', { cap: 3 });
    let previous;
    const teams = teamCount(size),
      turns = Math.ceil(size / teams);
    const seen = new Set();
    for (let i = 1; i <= turns + 1; i++) {
      await until(() => wall.r?.turn === i && seats.every((c) => c.r?.turn === i));
      const r = wall.r;
      assert.equal(r.bpm, i > turns ? 65 : 60);
      assert.equal(r.sides.length, teams);
      if (previous)
        assert.deepEqual(
          r.sides.map((t) => t.active),
          previous,
        );
      previous = r.sides.map((t) => t.next);
      if (i > turns) break;
      await wait(Math.max(0, r.opens + 180 - Date.now()));
      for (const c of seats)
        if (c.r.self.status === 'playing') {
          seen.add(c.state.name);
          c.send('relayAnswer', { turn: i, answer: spelling(c.r.note) });
        }
    }
    assert.equal(seen.size, size);
    assert.equal(stats.errors, 0);
    assert.ok(wall.r.sides.every((t) => t.points === turns));
    console.log(size, 'independent seats passed one lap and wraparound,', teams, 'teams, 60 → 65 BPM');
  } finally {
    teacher.send('end');
    await until(() => wall.closed === 4001);
  }
}
await Promise.all([9, 15, 24, 35].map(lap));
