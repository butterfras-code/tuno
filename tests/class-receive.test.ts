/** A page checks what it receives with the class validators. Declared formats are a promise, and this is the check. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classRoom, ordinaryClass, type Examples, type Frame } from './class-room.ts';
import { receiveActivity, runsTeamSurvival } from '../src/shared/classroom/receive.ts';
import { classFormats } from '../src/shared/classroom/formats.ts';
import { classActivities, type ClassActivity } from '../src/shared/classroom/activities.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
// @ts-expect-error classroom/worker.js is plain JS without a declaration file.
import { Room } from '../classroom/worker.js';

const { activities } = JSON.parse(readFileSync(new URL('./fixtures/classroom/baseline-82e9a5a.json', import.meta.url), 'utf8')) as { activities: Examples };
const receive = (view: Frame) => receiveActivity(structuredClone(view) as any) as Frame;

test('every ordinary activity passes the check unchanged, for students and projectors', async () => {
  const seen = new Set<string>();
  await ordinaryClass(Room, activities, (activity, page, role) => { seen.add(activity); for (const frame of page.frames.splice(0, page.frames.length - 1)) assert.deepEqual(receive(frame), frame, activity + ' ' + role); assert.deepEqual(receive(page.view), page.view); });
  assert.deepEqual([...seen].sort(), Object.keys(activities).sort());
});
test('one field or value that the page does not know holds the whole activity, in every activity', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), student = await c.connect('student', undefined, classFormats), wall = await c.connect('projector', await c.projector(), classFormats);
  for (const [id, { examples }] of Object.entries(activities)) {
    await teacher.send('launch', { activity: id, rangePolicy: 'assigned', closeCurrent: true, [id === 'rhythm' ? 'exercise' : 'settings']: structuredClone(examples[0]) });
    for (const page of [student, wall]) {
      const kind = classActivities[id as ClassActivity].kind, view = structuredClone(page.view);
      assert.equal(view.classMode.mode, id);
      const settings = kind === 'live' ? view.exercise : view.classMode[kind];
      settings.fromTheFuture = true;
      const held = receive(view);
      assert.deepEqual(held.classMode.held, { mode: id, refused: true }, id);
      assert.equal(held.classMode.mode, 'lobby'); assert.equal(held.exercise, null); assert.equal(held.name, view.name); assert.equal(held.round, view.round);
      assert.equal(JSON.stringify(held).includes('fromTheFuture'), false);
      if (page === student) { const missing = structuredClone(page.view); delete missing.classMode[kind]; if (kind === 'live') missing.exercise = null; assert.ok(receive(missing).classMode.held, id + ' without data'); }
    }
    assert.equal(receive(teacher.view).classMode.held, undefined, 'the teacher keeps the controls');
  }
});
test('a student’s own relay range is checked too', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), student = await c.connect('student', undefined, classFormats);
  await teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: { players: 2, seats: [{ ...gameNotes(defaultPreset, 'names'), instrument: '' }], showKeySignature: false, speed: 'Steady' } });
  await student.send('relayReady', { range: gameNotes(defaultPreset, 'names') });
  assert.deepEqual(receive(student.view), student.view);
  const view = structuredClone(student.view); view.classMode.relay.range.notes.push('H9');
  assert.deepEqual(receive(view).classMode.held, { mode: 'hot-dog', refused: true });
  // The relay of a class server from before Team Survival. That server names no formats.
  for (const page of [teacher, student]) {
    const older = structuredClone(page.view); delete older.classMode.reads; older.classMode.relay = { phase: 'lobby', teams: [] };
    const held = receive(older); assert.equal(held.classMode.relay, undefined); assert.equal(held.classMode.held.mode, 'hot-dog');
    assert.equal(runsTeamSurvival(older as any), false); assert.equal(runsTeamSurvival(page.view as any), true);
  }
  assert.equal(receive({ ...structuredClone(teacher.view), classMode: { ...structuredClone(teacher.view.classMode), reads: undefined } }).roster.length, 1, 'the teacher keeps the roster');
});
