import assert from 'node:assert/strict';
import test from 'node:test';
import { NoteMemory, memoryRoundTiming, memoryTiming } from '../src/apps/tunotes/engine/memory.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';

const pool = ['C4','F4','B5'].map(parsePitch);
const preset = {...defaultPreset, pool};

test('Simon retains its prefix, allows repeats and changes tempo after rounds 5, 9 and 13', () => {
  let draws = 0;
  const game = new NoteMemory(preset, () => [0, 0, 0.99, 0.5][draws++ % 4]!);
  game.start(0);
  let prefix: typeof pool = [];
  for (let n = 1; n <= 15; n++) {
    assert.equal(game.sequence.length, n);
    assert.deepEqual(game.sequence.slice(0,-1), prefix);
    assert.equal(draws, n);
    assert.ok(pool.includes(game.sequence[n-1]!));
    if (n === 2) assert.equal(game.sequence[0], game.sequence[1]);
    const durations = n <= 5 ? [800,250,5000] : n <= 9 ? [650,200,4000] : n <= 13 ? [500,150,3000] : [400,100,2500];
    assert.deepEqual([game.timing.note, game.timing.gap, game.timing.response], durations);
    prefix = [...game.sequence];
    for (let i = 0; i < n; i++) {
      assert.equal(game.phase, 'watch');
      assert.equal(game.pitch, prefix[i]);
      game.answer(parsePitch('D4'), game.deadline-1);
      game.advance(game.deadline);
      if (i+1 < n) { assert.equal(game.phase, 'gap'); game.advance(game.deadline); }
    }
    assert.equal(game.phase, 'response');
    for (const pitch of prefix) {
      assert.equal(game.phase, 'response');
      const now = game.deadline - 1;
      game.answer(pitch, now);
      assert.equal(game.deadline, now + (game.score === n ? memoryTiming.celebrate : game.timing.response));
    }
    assert.equal(game.score, n);
    game.advance(game.deadline);
  }
});

test('incorrect notes and deadlines finish the game, allowing an already-detected mic attack to settle', () => {
  for (const failure of ['wrong', 'timeout', 'late', 'in-time']) {
    const game = new NoteMemory(preset, () => 0, 'mic');
    game.start(0); game.advance(game.deadline);
    assert.equal(game.phase, 'prepare');
    game.advance(game.deadline);
    const deadline = game.deadline;
    if (failure === 'wrong') game.answer(pool[1]!, deadline-1);
    if (failure === 'timeout') game.advance(deadline);
    if (failure === 'late') game.answer(pool[0]!, deadline);
    if (failure === 'in-time') {
      game.advance(deadline, deadline-1);
      assert.equal(game.phase, 'response');
      game.answer(pool[0]!, deadline+300, deadline-1);
    }
    assert.equal(game.phase, failure === 'in-time' ? 'complete' : 'over');
    assert.equal(game.score, failure === 'in-time' ? 1 : 0);
  }
});

test('late rounds shorten each next-note window down to its input-specific floor', () => {
  for (const [input, floor] of [['direct', 1000], ['fingering', 1500], ['mic', 2000]] as const) {
    for (const [length, window] of [[14,2500], [17,2500], [18,2000], [22,1500], [26,1000], [400,1000]] as const) {
      const timing = memoryRoundTiming(length, input);
      assert.equal(timing.response, Math.max(floor, window));
      assert.deepEqual([timing.note, timing.gap], [400,100]);
    }
  }
});
