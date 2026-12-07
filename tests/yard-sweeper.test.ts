import assert from 'node:assert/strict';
import test from 'node:test';
import { generateYard, YardSweeper, yards, type Difficulty, type Size } from '../src/apps/tunotes/engine/yard-sweeper.ts';

test('yard sizes and hazard counts match the nine Arcade settings', () => {
  assert.deepEqual(yards, {
    Small: { width: 9, Easy: 10, Normal: 14, Hard: 17 },
    Medium: { width: 12, Easy: 17, Normal: 24, Hard: 30 },
    Large: { width: 16, Easy: 31, Normal: 44, Hard: 54 },
  });
});

for (const size of Object.keys(yards) as Size[]) {
  const w = yards[size].width;
  for (const level of ['Easy', 'Normal', 'Hard'] as Difficulty[]) {
    test(size + ' ' + level + ' has exact clues and a clear opening, including fallback', () => {
      let seed = 12345;
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      for (let first = 0; first < w * w; first++) {
        for (const attempts of [0, 24]) {
          const board = generateYard(size, level, first, random, attempts);
          assert.equal(board.length, w * w);
          assert.equal(board[first], 0);
          assert.equal(board.filter(v => v === -1).length, yards[size][level]);
          for (const [index, value] of board.entries()) {
            if (value === -1) continue;
            let count = 0;
            for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
              const col = index % w + x;
              if (col >= 0 && col < w && board[index + y * w + x] === -1) count++;
            }
            assert.notEqual(count, 5);
            assert.equal(value, count);
          }
        }
      }
    });
  }
}

test('a mark protects the first square before generation and during flood fill', () => {
  const game = new YardSweeper('Small', 'Easy');
  game.mark(0);
  game.reveal(0);
  assert.equal(game.board, undefined);
  game.reveal(1);
  assert.ok(!game.revealed.has(0));
  game.mark(0);
  game.reveal(0);
  assert.ok(game.revealed.has(0));
});

function cornerHazards() {
  const game = new YardSweeper('Small', 'Easy');
  // Ten hazards fill the top row and the first square of the next row.
  game.board = new Int8Array(81);
  game.board.fill(-1, 0, 10);
  game.board.set([4,3,3,3,3,3,3,2], 10);
  game.board.set([1,1], 18);
  return game;
}

test('zero expansion reveals boundaries and wins without marking hazards', () => {
  const game = cornerHazards();
  game.reveal(10);
  game.reveal(80);
  assert.equal(game.phase, 'won');
  assert.equal(game.marks.size, 0);
  assert.equal(game.revealed.size, 71);
  game.reveal(0);
  assert.equal(game.phase, 'won');
});

test('matching markers chord, a mismatch does nothing, and a misplaced marker can lose', () => {
  for (const correct of [false, true]) {
    const game = cornerHazards();
    game.reveal(17);
    game.mark(7);
    game.reveal(17);
    assert.equal(game.revealed.size, 1);
    game.mark(correct ? 8 : 16);
    game.reveal(17);
    assert.equal(game.phase, correct ? 'won' : 'lost');
    if (correct) assert.ok(game.revealed.has(16));
    else {
      assert.ok(game.revealed.has(8));
      game.mark(80);
      assert.ok(!game.marks.has(80));
    }
  }
});
