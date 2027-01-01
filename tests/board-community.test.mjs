import test from 'node:test';
import assert from 'node:assert/strict';

// The edition is read at module load. This file runs in its own Node test process.
globalThis.COMMUNITY_BUILD = true;
const { buddies, buddyName, chooseBuddy, getBuddy, resolveBuddy } = await import('../src/shared/theme/buddy.ts');
const { fresh, portable, restoreBoard, tools, validate } = await import('../src/board/model.ts');
const { imported } = await import('../src/board/library.ts');

test('Community keeps Official cast, placements and widget choices through import, restore and export', () => {
  assert.equal(buddyName(), 'Pip');
  assert.ok(!buddies.includes('Squirrels'));
  assert.equal(resolveBuddy('Squirrels'), 'Uno');
  chooseBuddy('Squirrels');
  assert.equal(getBuddy(), 'Uno');
  const board = fresh();
  board.cast = ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels'];
  board.spots = { Squirrels: { x: .28, y: .5 }, Uno: { x: .62, y: .8 } };
  board.items = ['timer', 'metronome', 'tuner', 'ticket'].map((kind, i) => ({
    box: { x: i / 4, y: 0, w: .25, h: .5 },
    data: { ...tools[kind].initial(), buddy: 'Squirrels' },
  }));
  const restored = restoreBoard(structuredClone(board));
  assert.deepEqual(restored, board);
  const file = { format: 'tuno.boards', version: 1, boards: [{ name: 'Strings', board }] };
  const [copy] = imported(JSON.parse(JSON.stringify(file)), 'backup.json');
  assert.deepEqual(portable(copy.board, false), board);
  assert.throws(() => validate({ ...board, cast: board.cast.slice(0, -1) }), 'only cast members may have a spot');
  assert.throws(() => validate({ ...board, cast: ['Uno', 'Unknown'], spots: {} }));
  for (const item of board.items) {
    const bad = { ...item, data: { ...item.data, buddy: 'Unknown' } };
    assert.throws(() => validate({ ...board, items: [bad] }), item.data.kind);
  }
});
