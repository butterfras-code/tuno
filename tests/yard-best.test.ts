import assert from 'node:assert/strict';
import test from 'node:test';
import { yardBestRecords } from '../src/apps/tunotes/persistence/yard-best.ts';

const win = { phase: 'victory', treatsEarned: 80, wave: 5, elapsedMs: 120000.2 } as const;
const loss = { phase: 'over', treatsEarned: 10, wave: 1, elapsedMs: 2000 } as const;

test('blocked storage retains wins and endless records independently for this tab', () => {
  const save = yardBestRecords(() => { throw Error('blocked'); });
  save('2m', win);
  assert.deepEqual(save('2m', { ...win, treatsEarned: 10 }), {
    wins: 2, bestTreats: 80, bestWave: 5, bestElapsedMs: 120000, persisted: false,
  });
  save('endless', { ...loss, wave: 7, elapsedMs: 190000 });
  assert.equal(save('endless', loss).bestWave, 7);
  assert.equal(save('5m', loss).bestTreats, 10);
});

test('a failed read never overwrites storage and failed writes retry once per pending result', () => {
  let raw = JSON.stringify({ wins: 3, bestTreats: 90, bestWave: 5, bestElapsedMs: 120000 });
  let read = false, write = true, writes = 0;
  const save = yardBestRecords(() => ({
    getItem() { if (!read) throw Error('blocked'); return raw; },
    setItem(key, value) {
      writes++;
      if (!write) throw Error('full');
      assert.equal(key, 'tunotes:yard-guard-best:2m');
      raw = value;
    },
  }));
  assert.equal(save('2m', win).persisted, false);
  assert.equal(writes, 0);
  read = true;
  write = false;
  assert.equal(save('2m', win).wins, 5);
  assert.equal(save('2m', { ...loss, treatsEarned: 110 }).persisted, false);
  raw = JSON.stringify({ ...JSON.parse(raw), wins: 4 });
  write = true;
  assert.deepEqual(save('2m', loss), {
    wins: 6, bestTreats: 110, bestWave: 5, bestElapsedMs: 120000, persisted: true,
  });
  assert.equal(save('2m', loss).wins, 6);
  assert.equal(JSON.parse(raw).bestTreats, 110);
});

test('damaged records keep only valid counters', () => {
  for (const raw of ['{', 'null', '{}', '{"wins":"3","bestTreats":-1,"bestWave":2.5,"bestElapsedMs":1e999}']) {
    const save = yardBestRecords(() => ({ getItem: () => raw, setItem() {} }));
    assert.deepEqual(save('2m', loss), {
      wins: 0, bestTreats: 10, bestWave: 1, bestElapsedMs: 2000, persisted: true,
    });
  }
  const save = yardBestRecords(() => ({ getItem: () => '{"bestTreats":95}', setItem() {} }));
  assert.equal(save('2m', loss).bestTreats, 95);
});
