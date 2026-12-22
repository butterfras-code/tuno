import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checked,
  command,
  fromTeacher,
  lessonFor,
  nextRecent,
  summary,
  validFavorite,
  type Lesson,
} from '../src/shared/classroom/lessons.ts';
import type { View } from '../src/shared/classroom/connection.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { craftConfigForPreset } from '../src/apps/rhythm-craft/config.ts';
import { generateCraftPuzzle } from '../src/apps/rhythm-craft/generator.ts';
import { captureRhythmCraft } from '../src/apps/rhythm-craft/sharing.ts';

const notes = {
  mode: 'challenge',
  ranges: [captureRange(defaultPreset, true, true)],
  pace: 'correct',
  intro: false,
  rules: defaultTimed,
  format: 'turns',
};
test('only the instructional fields survive a confirmed teacher snapshot', () => {
  const state = {
    role: 'teacher',
    round: 'private',
    projector: 'private',
    roster: [{ name: 'private' }],
    classMode: {
      mode: 'challenge',
      collective: true,
      notes,
      rangePolicy: 'personal',
      relay: { active: 'private' },
    },
  } as unknown as View;
  const lesson = fromTeacher(state)!;
  assert.equal(fromTeacher({ ...state, role: 'student' }), undefined);
  assert.equal(fromTeacher({ ...state, role: 'projector' }), undefined);
  assert.deepEqual(command(lesson), {
    activity: 'challenge',
    collective: true,
    settings: notes,
    rangePolicy: 'personal',
  });
  assert.equal(JSON.stringify(lesson).includes('private'), false);
  const pin = { name: 'Reading', id: crypto.randomUUID(), lesson };
  assert(validFavorite(pin));
  for (const extra of [
    { adapter: 99 },
    { version: 2 },
    { roster: [] },
    { settings: { ...notes, token: 'private' } },
  ])
    assert(!validFavorite({ ...pin, lesson: { ...lesson, ...extra } as Lesson }));
  assert.throws(() => lessonFor('practice', { ...notes, mode: 'practice' }, true, 'personal'));
  const assigned = checked({ ...lesson, policy: 'assigned' });
  assert.deepEqual(nextRecent(assigned, [lesson, assigned]), [assigned, lesson]);
});
test('history is bounded and ignores generated material while retaining exact replay', () => {
  const config = craftConfigForPreset('uno-3');
  const make = (bpm: number) =>
    lessonFor('rhythm-craft', captureRhythmCraft(config, bpm, 'sweet', generateCraftPuzzle(config)), true);
  let list: Lesson[] = [];
  for (let bpm = 80; bpm < 95; bpm++) list = nextRecent(make(bpm), list);
  const again = make(88);
  list = nextRecent(again, list);
  assert.equal(list.length, 12);
  assert.equal(list[0], again);
  const exact = command(again, true);
  assert('settings' in exact);
  assert.deepEqual(exact.settings, again.settings);
  const fresh = command(again);
  assert('settings' in fresh);
  assert.deepEqual(lessonFor('rhythm-craft', fresh.settings, true).activity, 'rhythm-craft');
  assert.equal(list.filter((l) => (l.settings as { bpm: number }).bpm === 88).length, 1);
});

test('a legacy Hot Dog favorite reopens live without copying team or student progress', () => {
  const settings = {
    players: 4,
    speed: 'Classic',
    doghouse: false,
    seats: [{ ...gameNotes(defaultPreset, 'names'), instrument: '' }],
    showKeySignature: true,
  };
  const lesson = checked(lessonFor('hot-dog', settings, true, 'assigned'));
  assert.equal(lesson.adapter, 1);
  assert.match(summary(lesson), /Team Survival/);
  assert.doesNotMatch(summary(lesson), /Classic|4 players/);
  assert.match(summary({ ...lesson, collective: false }), /4 players · Classic/);
  const state = {
    role: 'teacher',
    classMode: {
      mode: 'hot-dog',
      arcade: settings,
      collective: true,
      rangePolicy: 'assigned',
      relay: { cap: 2, roster: { private: { points: 4 } } },
    },
  } as unknown as View;
  assert.deepEqual(fromTeacher(state), lesson);
  assert.deepEqual(command(lesson), {
    activity: 'hot-dog',
    settings,
    collective: true,
    rangePolicy: 'assigned',
  });
});
