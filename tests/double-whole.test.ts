import assert from 'node:assert/strict';
import test from 'node:test';
import { add } from '../src/music/fraction.ts';
import { boardStatus, deployRest, mergeSentences, noteNames, noteValue, restRanks, move, openingBoard, slide, valueText } from '../src/apps/tunotes/engine/double-whole.ts';

const board = (...first: number[]) => [...first, ...Array<number>(16 - first.length).fill(0)];

test('the opening pair can always merge horizontally', () => {
  for (const random of [0, 0.25, 0.5, 0.75, 0.999]) {
    const start = openingBoard(() => random);
    assert.equal(start.filter(Boolean).length, 2);
    assert.ok(slide(start, 'left').cells.includes(2));
  }
});

test('merges compact through gaps, from the leading edge, once per tile', () => {
  assert.deepEqual(slide(board(1, 1, 1, 1), 'left').cells, board(2, 2));
  assert.deepEqual(slide(board(2, 0, 2, 3), 'right').cells, board(0, 0, 3, 3));
  assert.deepEqual(slide(board(1, 1, 1), 'right').cells, board(0, 0, 1, 2));
  assert.deepEqual(slide(board(2, 0, 0, 0, 2), 'down').cells, board(...Array(12).fill(0), 3));
});

test('each value is the sum of the pair that makes it', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(valueText), ['1/32', '1/16', '1/8', '1/4', '1/2', '1', '2']);
  for (let rank = 1; rank < 7; rank++) {
    assert.deepEqual(add(noteValue(rank), noteValue(rank)), noteValue(rank + 1));
    assert.ok(mergeSentences[rank]!.endsWith(' ' + noteNames[rank + 1]!.toLowerCase() + '.'));
  }
  assert.equal(mergeSentences.length, 7);
});

test('a slide reports every pair it merged', () => {
  assert.deepEqual(slide(board(1, 1, 3, 3), 'left').merged, [1, 3]);
  assert.deepEqual(slide(board(1, 2, 1, 2), 'left').merged, []);
  assert.deepEqual(slide(board(7, 7), 'left').merged, []);
});

test('only a changed non-winning slide spawns a tile', () => {
  const never = () => { throw Error('unexpected spawn'); };
  assert.equal(move(board(1), 'left', never), undefined);
  assert.deepEqual(move(board(1, 1), 'left', () => 0)?.cells, board(2, 1));
  assert.deepEqual(move(board(6, 6), 'left', never)?.cells, board(7));
  assert.equal(boardStatus(board(7)), 'won');
  assert.equal(move(board(7), 'down', never), undefined);
  const full = [1,2,1,2, 2,1,2,1, 1,2,1,2, 2,1,2,1];
  assert.equal(boardStatus(full), 'lost');
  full[15] = 2;
  assert.equal(boardStatus(full), 'playing');
});

test('Challenge uses three columns for vertical merges and ends on a breve', () => {
  const start = openingBoard(() => 0.999, 3);
  assert.equal(start.length, 9);
  assert.equal(start[8], 1);
  assert.deepEqual(slide([0,6,0, 0,0,0, 0,6,0], 'down').cells, [0,0,0, 0,0,0, 0,7,0]);
  assert.equal(boardStatus([1,2,1, 2,1,2, 1,2,1]), 'lost');
  assert.equal(boardStatus([0,0,0, 0,0,0, 0,7,0]), 'won');
});

test('a matching unspent rest can rescue a jammed board without spawning or moving notes', () => {
  const board = [4,2,4, 2,5,2, 1,2,6];
  assert.equal(boardStatus(board), 'lost');
  assert.equal(boardStatus(board, restRanks), 'needs-rest');
  for (const rank of restRanks) {
    const index = board.indexOf(rank);
    assert.equal(deployRest(board, restRanks, rank, 1), undefined);
    const result = deployRest(board, restRanks, rank, index)!;
    assert.deepEqual(result.cells, board.map((v, i) => i === index ? 0 : v));
    assert.equal(result.remaining.length, 2);
    assert.equal(deployRest(board, result.remaining, rank, index), undefined);
    assert.equal(boardStatus(result.cells, result.remaining), 'playing');
  }
  assert.equal(boardStatus(board.map(v => v >= 4 ? 3 : v), restRanks), 'lost');
  assert.equal(deployRest([7, ...board.slice(1)], restRanks, 6, 8), undefined);
});
