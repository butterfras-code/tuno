import test from 'node:test';
import assert from 'node:assert/strict';
import { round, seek, setup, scenes, hybridScenes, leaders, distance, rotationProgress } from './scenes.ts';
import { replayParallel } from './parallel.ts';

for (const format of ['Relay', 'Hybrid'] as const)
  test(format + ' design specimens follow the reference game and replay', () => {
    for (const scene of [...scenes, ...(format === 'Hybrid' ? hybridScenes : [])]) {
      if (scene === 'Final minute' && format === 'Hybrid') continue;
      const m = round({ ...setup, format, trial: scene === 'Win' && format === 'Relay' ? 2 : 0 });
      assert.equal(m.seats.length, 50);
      assert.equal(m.teams.length, 6);
      assert.equal(m.rules.beats, 4);
      assert.equal(m.rules.increase, 5);
      assert.ok(seek(m, scene), scene);
      const s = m.human!,
        l = m.bySeat.get(s)!;
      if (scene === 'Approaching') assert.equal(distance(m), 2);
      if (scene === 'Up next') assert.equal(distance(m), 1);
      if (scene === 'Doghouse') assert.equal(s.game?.correct, 2);
      if (scene === 'Recovery earned') assert.equal(s.status, 'eligible');
      if (scene === 'Returning') assert.equal(s.status, 'next');
      if (scene === 'Shield used') assert.ok(l.spent);
      if (scene === 'Shield earned') assert.ok(l.shields);
      if (scene === 'Timeout') assert.ok(m.opportunities.findLast((t) => t.human)?.timeout);
      if (scene === 'Sidelines') assert.equal(s.status, 'out');
      if (m.end) assert.deepEqual(leaders(m), m.winners.map(Number));
      assert.ok(rotationProgress(m) >= 0 && rotationProgress(m) <= 1);
      const replay = replayParallel(m.recording());
      assert.deepEqual(replay.opportunities, m.opportunities);
      assert.deepEqual(
        replay.seats.map((x) => x.cycles),
        m.seats.map((x) => x.cycles),
      );
      assert.deepEqual(replay.winners, m.winners);
    }
  });
test('small lineups can lack recovery and double time stays optional', () => {
  const m = round({ ...setup, format: 'Hybrid', size: 6, teams: 2 });
  assert.equal(seek(m, 'Doghouse'), false);
  const b = round({ ...setup, double: true });
  b.advance(275000);
  assert.equal(b.stage, 'Double points');
  assert.equal(round(setup).rules.series!.score, 'Point');
});
