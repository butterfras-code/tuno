// Whose turn it is to celebrate: a surprise, but a fair one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shuffledTurns } from '../src/board/turns.ts';

/** A repeatable stand-in for Math.random. */
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const buddies = ['Uno', 'Trooper', 'Percy', 'Daisy', 'Ollie'];

test('everyone has a turn in each round and nobody comes twice in a row', () => {
  for (let seed = 0; seed < 200; seed++) {
    const next = shuffledTurns(buddies, seeded(seed));
    let last;
    for (let round = 0; round < 20; round++) {
      const turns = buddies.map(() => next());
      assert.deepEqual([...turns].sort(), [...buddies].sort());
      for (const id of turns) {
        assert.notEqual(id, last);
        last = id;
      }
    }
  }
});

test('the order changes, and anyone can be first', () => {
  const orders = new Set(), first = Object.fromEntries(buddies.map((id) => [id, 0]));
  for (let seed = 0; seed < 2000; seed++) {
    const next = shuffledTurns(buddies, seeded(seed));
    const turns = buddies.map(() => next());
    orders.add(turns.join());
    first[turns[0]]++;
  }
  assert.equal(orders.size, 120, 'every order turns up');
  for (const [id, times] of Object.entries(first)) assert.ok(times > 320 && times < 480, `${id} starts ${times} of 2000`);
});

test('one buddy alone always comes, and the list itself is left as it was', () => {
  const alone = shuffledTurns(['Uno']);
  assert.deepEqual([alone(), alone(), alone()], ['Uno', 'Uno', 'Uno']);
  const list = Object.freeze([...buddies]);
  shuffledTurns(list)();
  assert.deepEqual(list, buddies);
  assert.throws(() => shuffledTurns([]), /Nobody/);
});
