import assert from 'node:assert/strict';
import test from 'node:test';
import { craftPlaybackPlan, playbackSeconds } from '../src/apps/rhythm-craft/playback.ts';
import { defaultCraftConfig } from '../src/apps/rhythm-craft/config.ts';
import { deriveScore } from '../src/music/score.ts';
import { note, score } from '../src/music/measure.ts';
import type { CraftPuzzle, WorkspaceState } from '../src/apps/rhythm-craft/model.ts';

function example(): CraftPuzzle {
  const music = score([{ meter: [4, 4], notes: [
    note('quarter', { tieNext: true }), note('quarter'), note('quarter', { kind: 'rest' }), note('quarter'),
  ] }, { meter: [4, 4], notes: [note('half', { dots: 1 }), note('quarter')] }]);
  const ids = deriveScore(music).symbols.map(s => s.source.id);
  return { id: 'audio', config: defaultCraftConfig(), score: music, meter: '4/4',
    expressions: { [ids[0]!]: { dynamic: 'p', articulation: 'accent' }, [ids[1]!]: { dynamic: 'f' },
      [ids[2]!]: { dynamic: 'mp' }, [ids[3]!]: { articulation: 'staccato' } },
    pieces: [], reward: { structure: 0, detail: 0, connectors: 0, decor: 0 }, snapStep: [1, 4] };
}

test('blueprint playback preserves rests, dots, tied sustain and expression changes', () => {
  const plan = craftPlaybackPlan(example());
  assert.equal(plan.attacks.length, 4);
  assert.deepEqual(plan.length, [2, 1]);
  assert.deepEqual(plan.attacks[0]!.duration, [1, 2]);
  assert.equal(plan.attacks[0]!.articulation, 'accent');
  assert.deepEqual(plan.attacks[0]!.segments.map(s => s.dynamic), ['p', 'f']);
  assert.equal(plan.attacks[0]!.staccato, false);
  assert.deepEqual(plan.attacks[1]!.start, [3, 4]);
  assert.equal(plan.attacks[1]!.staccato, true);
  assert.equal(plan.attacks[1]!.segments[0]!.dynamic, 'mp');
  assert.deepEqual(plan.attacks[2]!.duration, [3, 4]);
});

test('partial response plays only placed notes with gaps and cross-bar ties', () => {
  const workspace: WorkspaceState = { nextId: 4, events: [
    { id: 'b', measure: 1, start: [0, 1], kind: 'note', type: 'quarter', dots: 0, dynamic: 'f' },
    { id: 'a', measure: 0, start: [3, 4], kind: 'note', type: 'quarter', dots: 0, dynamic: 'p' },
  ], ties: [{ id: 't', fromId: 'a', toId: 'b' }] };
  const plan = craftPlaybackPlan(example(), workspace);
  assert.equal(plan.attacks.length, 1);
  assert.deepEqual(plan.attacks[0]!.start, [3, 4]);
  assert.deepEqual(plan.attacks[0]!.duration, [1, 2]);
  assert.deepEqual(plan.attacks[0]!.segments.map(s => s.dynamic), ['p', 'f']);
  assert.equal(craftPlaybackPlan(example(), { events: [], ties: [], nextId: 1 }).attacks.length, 0);
});

test('playback tempo uses grouped pulses including compound time', () => {
  assert.equal(playbackSeconds([1, 4], '4/4', 120), 0.5);
  assert.equal(playbackSeconds([3, 8], '6/8', 120), 0.5);
  assert.equal(playbackSeconds([1, 8], '6/8', 60), 1 / 3);
});
