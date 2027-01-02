/** The class server's promise: a page never receives music in a format that it did not say it reads. */
import { participating } from '../src/shared/classroom/connection.ts';
import { responseStatus, updatingNote, updatingStatus } from '../src/shared/classroom/teacher-roster.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classRoom, ordinaryClass, type Examples, type Frame, type Page } from './class-room.ts';
import { range } from './musical-model-support.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { pitchLabel, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { defaultPreset, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { openSaved, storedForm } from '../src/apps/tunotes/domain/saved-range.ts';
import { captureRange, notesAdapter } from '../src/apps/tunotes/sharing.ts';
import { captureYardRange } from '../src/apps/tunotes/yard-sharing.ts';
import { sending } from '../src/shared/sharing/sending.ts';
import { classFormats } from '../src/shared/classroom/formats.ts';
import { canRead, requiredFormats } from '../src/shared/classroom/format-needs.ts';
// @ts-expect-error classroom/worker.js is plain JS without a declaration file.
import { Room } from '../classroom/worker.js';
// @ts-expect-error classroom/hot-dog.js is plain JS without a declaration file.
import { newRelay, relayCommand, relayTimeout, relayView } from '../classroom/hot-dog.js';

const baseline = JSON.parse(readFileSync(new URL('./fixtures/classroom/baseline-82e9a5a.json', import.meta.url), 'utf8')) as
  { activities: Examples; messages: Record<string, string[]> };
const collected = normalizePreset(range('C', { collection: { version: 1, linked: true, include: ['F♯'], exclude: ['B'] } })), sharp = normalizePreset(range('F#')), flat = normalizePreset(range('Cb'));
const doubles = openSaved(storedForm(range('F#', { id: 'custom-shared', range: ['F#4', 'F#5'], collection: { version: 1, linked: true, include: ['F𝄪'], exclude: ['B'] } })));
const notes = (preset: typeof collected, mode = 'practice') => ({ mode, ranges: [captureRange(preset, false, true)], pace: 'instant', intro: false, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns' });
const relay = (preset: typeof collected) => ({ players: 2, seats: [{ ...gameNotes(preset, 'names'), instrument: '' }], showKeySignature: false, speed: 'Steady' });
const memory = (preset: typeof collected) => ({ range: gameNotes(preset, 'names'), showKeySignature: false, micOffset: '0' });
const needsOf = (view: Frame) => [...requiredFormats(view), ...(view.classMode?.relay ? ['team-survival-1' as const] : [])];
const music = ['notes', 'arcade', 'yard', 'tools', 'rhythmCraft', 'independentRhythm', 'prompt', 'relay', 'projectorDemo', 'rangePolicy'];

test('ordinary classes send baseline pages exactly the messages that they already know, and hold nobody', async () => {
  const messages = await ordinaryClass(Room, baseline.activities, (activity, page, role) => {
    assert.equal(page.view.classMode.mode, activity, role);
    assert.equal(page.frames.some(frame => frame.classMode.held || frame.roster?.some((seat: Frame) => seat.held)), false, role);
    assert.equal(page.errors.some(text => text.includes('Refresh')), false);
  });
  // A field that is new, renamed or gone is a change in format, even if no setting changed.
  for (const [role, fields] of Object.entries(messages)) assert.deepEqual(fields, [...baseline.messages[role]!, '.classMode.reads', ...(role === 'teacher' ? ['.classMode.sends'] : [])].sort(), role);
});

/** Puts a round in the room without a launch, as if another release had started it. */
async function plant(room: any, round: object) {
  const state = { ...room.load(), mode: 'practice', collective: false, prompt: null, relay: null, settings: null, yard: null, exercise: null, rangePolicy: 'assigned', open: false, round: crypto.randomUUID(), ...round };
  room.save(state);
  room.broadcast(state, () => true, true);
  return state;
}
const rounds: Record<string, object> = {
  'range with note choices': { settings: notes(collected) },
  'live practice with note choices': { settings: notes(collected), collective: true, prompt: { id: 1, pitch: collected.pool[0], clef: 'treble', key: collected.key, keyless: false, signature: true, answer: 'C' } },
  'range with double sharps': { settings: notes(doubles) },
  'live challenge in F♯ major': { mode: 'challenge', settings: notes(sharp, 'challenge'), collective: true },
  'Uno Says in F♯ major': { mode: 'memory', settings: memory(sharp) },
  'Uno Says with note choices': { mode: 'memory', settings: memory(collected) },
  'Yard Guard in F♯ major': { mode: 'yard-guard', yard: { timerMode: '2m', input: 'names', muted: false, range: captureRange(sharp, false, true) } },
  'Team Survival': { mode: 'hot-dog', settings: relay(defaultPreset), collective: true, relay: newRelay() },
  'Team Survival with note choices': { mode: 'hot-dog', settings: relay(collected), collective: true, relay: newRelay() },
  'a format from the future': { settings: { mode: 'practice', ranges: [{ source: { collection: { version: 9 } } }] } },
};
test('no page receives a format that it did not declare: launch, reconnect, late join, pause, reveal, demo, relay or teacher tab', async () => {
  for (const [name, round] of Object.entries(rounds)) {
    const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), wall = await c.projector();
    const pages: { page: Page; role: string; reads?: readonly string[] }[] = [{ page: teacher, role: 'teacher', reads: classFormats }];
    const declarations = [undefined, ...classFormats.map(format => [format]), classFormats];
    const join = async (role: string, reads?: readonly string[], token?: string) => { const page = await c.connect(role, token, reads); pages.push({ page, role, reads }); return page; };
    for (const role of ['student', 'projector', 'teacher']) for (const reads of declarations) await join(role, reads, role === 'teacher' ? c.token : role === 'projector' ? wall : undefined);
    await plant(c.room, round);
    const students = pages.filter(p => p.role === 'student');
    for (const { page } of students) if (page.view.classMode.relay) await page.send('relayReady', { range: gameNotes(collected, 'names') });
    if (teacher.view.classMode.relay) await teacher.send('relayStart', { cap: 1 });
    for (const action of ['pause', 'resume', 'joinInfo', 'projectorDemo', 'clearProjectorDemo', 'revealNote', 'nextNote'])
      await teacher.send(action, action === 'projectorDemo' ? { activity: 'challenge', settings: notes(defaultPreset, 'challenge') } : { visible: true, prompt: 1 });
    // The same seat comes back on an older page, and an older seat comes back updated.
    const updated = await join('student', classFormats, students[0]!.page.token), older = await join('student', undefined, students.at(-1)!.page.token);
    for (const reads of declarations) for (const role of ['student', 'projector']) await join(role, reads, role === 'projector' ? wall : undefined);
    const required = needsOf({ ...round, classMode: { relay: (round as Frame).relay } });
    assert.ok(required.length, name);
    for (const { page, role, reads } of pages) {
      for (const frame of page.frames) {
        assert.ok(canRead(reads, needsOf(frame)), `${name}: ${role} reading ${reads} received ${needsOf(frame)}`);
        if (!frame.classMode.held) continue;
        assert.deepEqual(Object.keys(frame.classMode).filter(key => music.includes(key)), [], name);
        assert.equal(frame.exercise, null);
      }
      assert.equal(!!page.view.classMode.held, !canRead(reads, required), `${name}: ${role} reading ${reads}`);
    }
    assert.equal(updated.view.name, students[0]!.page.view.name);
    assert.equal(!!updated.view.classMode.held, name === 'a format from the future');
    assert.ok(older.view.classMode.held);
    // Any page that can show the activity keeps the seat out of the held list.
    for (const seat of teacher.view.roster ?? []) assert.equal(!!seat.held, !pages.some(p => p.role === 'student' && p.page.view.name === seat.name && canRead(p.reads, required)), `${name}: ${seat.name}`);
    await teacher.send('end'); // Stops the relay clock.
  }
});
test('with each student’s own range, nobody waits for a teacher’s range that they would not play', async () => {
  for (const preset of [collected, doubles, sharp]) for (const mode of ['practice', 'challenge'] as const) for (const extra of [{}, { solfege: 'movable' }]) for (const rangePolicy of ['personal', 'assigned']) {
    const about = `${preset.name} ${mode} ${rangePolicy}`, settings = { ...notes(preset, mode), ...extra };
    const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), wall = await c.projector();
    const old = await c.connect('student'), current = await c.connect('student', undefined, classFormats), projector = await c.connect('projector', wall);
    await plant(c.room, { mode, settings, rangePolicy, collective: mode === 'challenge' });
    const late = await c.connect('student');
    assert.deepEqual(current.view.classMode.notes, settings, about); assert.deepEqual(teacher.view.classMode.notes, settings, about);
    for (const page of [old, late]) {
      assert.equal(!!page.view.classMode.held, rangePolicy === 'assigned', about);
      assert.equal(!!teacher.view.roster.find((seat: Frame) => seat.name === page.view.name).held, rangePolicy === 'assigned', about);
      if (rangePolicy === 'assigned') continue;
      const { ranges: [given], ...rest } = notesAdapter.validate(page.view.classMode.notes), { ranges: [sent], ...kept } = settings;
      assert.deepEqual(rest, kept, 'the rest of the activity is the teacher’s'); assert.deepEqual([given!.adaptive, given!.showKeySignature], [sent!.adaptive, sent!.showKeySignature]);
      assert.deepEqual(requiredFormats(page.view.classMode), []); assert.equal(page.view.classMode.rangePolicy, 'personal');
    }
    assert.ok(projector.view.classMode.held || !projector.view.classMode.notes, about);
  }
  // A game still needs the formats of its own settings.
  const c = await classRoom(Room), old = await c.connect('student');
  await plant(c.room, { mode: 'memory', settings: memory(collected), rangePolicy: 'personal' }); assert.ok(old.view.classMode.held);
});
test('a held demo and a student’s own relay range follow the same rule', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), wall = await c.projector();
  const oldTab = await c.connect('teacher', c.token), old = await c.connect('projector', wall), current = await c.connect('projector', wall, classFormats);
  const state = { ...c.room.load(), projectorDemo: { id: 'demo', activity: 'practice', settings: notes(collected) } };
  c.room.save(state); c.room.broadcast(state, () => true);
  assert.equal(current.view.classMode.projectorDemo.id, 'demo');
  assert.deepEqual(old.view.classMode.held, { mode: 'practice' });
  assert.match(old.errors.at(-1)!, /Refresh this page/);
  assert.equal(oldTab.view.classMode.projectorDemo, null);
  assert.equal(oldTab.view.classMode.held, undefined, 'the lobby itself is no problem for it');
  await teacher.send('clearProjectorDemo');
  await teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay(defaultPreset) });
  const own = await c.connect('student', undefined, ['team-survival-1', 'range-collection-1']), other = await c.connect('student', undefined, ['team-survival-1']);
  await own.send('relayReady', { range: gameNotes(collected, 'names') });
  assert.ok(own.view.classMode.relay.range);
  const secondTab = await c.connect('student', own.token, ['team-survival-1']);
  assert.ok(secondTab.view.classMode.held, 'another tab of this student cannot open the range');
  assert.equal(teacher.view.roster.find((seat: Frame) => seat.name === own.view.name).held, undefined, 'one good tab is enough');
  assert.equal([other, teacher, current].some(page => JSON.stringify(page.view).includes('"exclude":["B"]')), false, 'the range goes back to its owner only');
});
test('released pages get a view they know, a reason in words, and somewhere to practice', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), old = await c.connect('student'), quiet = await c.connect('student', undefined, ['uncommon-names-1']);
  await teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay(defaultPreset) });
  // First the activity's own name, which makes the page open that address and load the newest version.
  assert.equal(old.view.classMode.mode, 'hot-dog'); assert.deepEqual(old.errors, []);
  old.close();
  const back = await c.connect('student', old.token);
  assert.equal(back.view.name, old.view.name); assert.equal(back.view.classMode.mode, 'lobby'); assert.equal(back.view.classMode.warmup, true);
  assert.deepEqual(back.errors, ['Your class has started. Refresh this page to join in. Your place is saved.']);
  assert.deepEqual(quiet.errors, [], 'a page that declares has its own screen for this');
  assert.equal(teacher.view.roster.length, 2);
  // Another teacher tab must ask before it replaces the activity, so it needs to know that one is running.
  const tab = await c.connect('teacher', c.token);
  assert.equal(tab.view.classMode.mode, 'hot-dog'); assert.equal(tab.view.roster.length, 2); assert.ok(tab.view.projector);
  // The next ordinary activity takes everyone along again.
  await teacher.send('launch', { activity: 'challenge', rangePolicy: 'assigned', collective: true, settings: notes(defaultPreset, 'challenge') });
  assert.equal(back.view.classMode.mode, 'challenge'); assert.equal(back.view.classMode.held, undefined);
});
test('an older teacher page cannot start what it could not run, and keeps its class', async () => {
  const c = await classRoom(Room), old = await c.connect('teacher', c.token), student = await c.connect('student', undefined, classFormats), round = old.view.round, before = c.writes.length;
  const message = { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay(defaultPreset) };
  await old.send('launch', message);
  assert.deepEqual(old.errors, ['Refresh this page, then start the activity again. Your class is still connected.']);
  assert.equal(c.writes.length, before); assert.equal(c.room.load().round, round); assert.equal(student.view.classMode.mode, 'lobby');
  const teacher = await c.connect('teacher', c.token, classFormats);
  await teacher.send('launch', message);
  assert.equal(student.view.classMode.mode, 'hot-dog');
  assert.equal(old.view.classMode.mode, 'hot-dog'); assert.deepEqual(old.view.classMode.held, { mode: 'hot-dog', collective: true }, 'enough to end the round from here'); assert.equal(student.view.classMode.held, undefined); assert.equal(old.view.roster.length, 1);
  await old.send('pause'); assert.equal(student.view.classMode.paused, true); await old.send('resume');
  await old.send('endRound'); assert.equal(student.view.classMode.mode, 'lobby'); assert.equal(old.view.classMode.held, undefined);
  await teacher.send('launch', message);
  await old.send('launch', { activity: 'practice', rangePolicy: 'assigned', settings: notes(defaultPreset), closeCurrent: true });
  assert.equal(student.view.classMode.mode, 'practice'); assert.equal(old.view.classMode.held, undefined);
  await old.send('end'); assert.equal(student.closed, 4001);
});
const yard = (preset: typeof collected) => ({ timerMode: '2m', input: 'names', expansionModel: 'yard-v1', muted: false, range: captureYardRange(preset, 'names', false, true) });
const launches: [string, string, object, boolean][] = [
  ['practice', 'notes', notes(collected), false], ['practice', 'notes', notes(collected), true], ['practice', 'notes', notes(sharp), true], ['practice', 'notes', notes(flat), false],
  ['practice', 'notes', notes(doubles), true], ['challenge', 'notes', notes(doubles, 'challenge'), false],
  ['challenge', 'notes', notes(collected, 'challenge'), true], ['challenge', 'notes', notes(flat, 'challenge'), true],
  ['memory', 'arcade', memory(collected), false], ['memory', 'arcade', memory(flat), false], ['yard-guard', 'yard', yard(collected), false], ['yard-guard', 'yard', yard(sharp), false],
  ['hot-dog', 'arcade', relay(collected), false], ['hot-dog', 'arcade', relay(sharp), true],
];
const has = (view: Frame, field: string) => view.classMode[field];
test('launches and demos deliver complete keys and note choices to every page that reads them, now, after a reconnect and to a late joiner', async () => {
  for (const [activity, field, settings, collective] of launches) {
    const about = `${activity} ${JSON.stringify(settings).slice(0, 120)}`;
    const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), wall = await c.projector(), projector = await c.connect('projector', wall, classFormats);
    const student = await c.connect('student', undefined, classFormats), stale = await c.connect('student');
    await teacher.send('projectorDemo', { activity, settings });
    assert.deepEqual(projector.view.classMode.projectorDemo.settings, settings, about);
    await teacher.send('clearProjectorDemo');
    await teacher.send('launch', { activity, rangePolicy: 'assigned', collective, settings });
    assert.deepEqual(teacher.errors, [], about);
    student.close(); const back = await c.connect('student', student.token, classFormats), late = await c.connect('student', undefined, classFormats), tab = await c.connect('teacher', c.token, classFormats);
    for (const page of [teacher, tab, student, back, late]) assert.deepEqual(has(page.view, field), settings, about);
    // In live rounds the projector shows the question or the scoreboard.
    if (!collective || activity === 'challenge') assert.deepEqual(has(projector.view, field), settings, about);
    else if (activity === 'practice') assert.deepEqual(projector.view.classMode.prompt.pitch, c.room.load().prompt.pitch);
    assert.equal(back.view.name, student.view.name);
    if (collective && activity === 'practice') assert.ok((settings as ReturnType<typeof notes>).ranges[0]!.pool.includes(pitchLabel(c.room.load().prompt.pitch)));
    // The stale page keeps its seat, gets no music, and nobody calls it absent.
    const seat = teacher.view.roster.find((item: Frame) => item.name === stale.view.name);
    if (requiredFormats(settings).length) { assert.ok(seat.held, about); assert.equal(has(stale.view, field), undefined); assert.equal(seat.connected, true); }
    const updated = await c.connect('student', stale.token, classFormats);
    assert.deepEqual(has(updated.view, field), settings); assert.equal(updated.view.name, stale.view.name);
    await teacher.send('end');
  }
});
test('the teacher’s page learns what this class server sends, and nobody else is told', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), old = await c.connect('teacher', c.token), student = await c.connect('student', undefined, classFormats);
  assert.deepEqual(teacher.view.classMode.sends, ['uncommon-names-1', 'range-collection-1', 'range-collection-2']);
  await teacher.send('launch', { activity: 'practice', rangePolicy: 'assigned', settings: notes(collected) });
  assert.ok(old.view.classMode.held); assert.deepEqual(old.view.classMode.sends, teacher.view.classMode.sends, 'a held tab too');
  assert.equal(student.view.classMode.sends, undefined);
});
test('turning sending off stops new launches with a reason, and an open room goes on', async t => {
  t.after(() => { sending.completeKeys = sending.noteChoices = sending.doubles = true; });
  for (const [activity, field, settings, collective] of launches) {
    sending.completeKeys = sending.noteChoices = sending.doubles = true;
    const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), student = await c.connect('student', undefined, classFormats), stale = await c.connect('student');
    await teacher.send('launch', { activity, rangePolicy: 'assigned', collective, settings });
    sending.completeKeys = sending.noteChoices = sending.doubles = false; // The next release starts while this room is open.
    const back = await c.connect('student', student.token, classFormats), late = await c.connect('student', undefined, classFormats), old = await c.connect('student', stale.token);
    await teacher.send('pause'); await teacher.send('resume');
    for (const page of [teacher, student, back, late]) assert.deepEqual(has(page.view, field), settings, activity);
    assert.equal(!!old.view.classMode.held, requiredFormats(settings).length > 0 || activity === 'hot-dog' && collective, 'the gate stays');
    if (collective && activity === 'practice') { const { id } = c.room.load().prompt; await teacher.send('nextNote', { prompt: id }); assert.equal(student.view.classMode.prompt.id, id + 1); }
    const round = c.room.load().round, refused = field === 'notes' || requiredFormats(settings).includes('range-collection-1');
    for (const action of ['launch', 'projectorDemo']) {
      const before = teacher.errors.length;
      await teacher.send(action, { activity, rangePolicy: 'assigned', collective, closeCurrent: true, settings });
      if (requiredFormats(settings).includes('range-collection-2')) assert.match(teacher.errors.slice(before).join(), /can’t be shared yet/);
      else if (refused) assert.match(teacher.errors.slice(before).join(), /right now\. Choose another range\./, activity);
      else assert.equal(teacher.errors.length, before, 'games always sent these keys');
      if (refused) assert.equal(c.room.load().round, round, 'the class keeps its activity');
    }
    await teacher.send('launch', { activity: 'practice', rangePolicy: 'assigned', closeCurrent: true, settings: notes(defaultPreset) });
    assert.equal(old.view.classMode.mode, 'practice'); assert.equal(old.view.classMode.held, undefined);
    await teacher.send('end');
  }
});
test('turning doubles off blocks launches and demos', async t => {
  const original = sending.doubles; t.after(() => { sending.doubles = original; });
  sending.doubles = false;
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), round = teacher.view.round;
  for (const action of ['launch', 'projectorDemo']) await teacher.send(action, { activity: 'practice', rangePolicy: 'assigned', settings: notes(doubles) });
  assert.deepEqual(teacher.errors, Array(2).fill('These notes can’t be shared yet. Choose a range without double sharps or flats.'));
  assert.equal(c.room.load().round, round); assert.equal(c.room.load().projectorDemo, null);
});
test('checking formats writes nothing to the room', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), old = await c.connect('student');
  await plant(c.room, rounds['Team Survival']!);
  const before = c.writes.length;
  old.close(); await c.connect('student', old.token); await c.connect('student', old.token, classFormats);
  assert.equal(teacher.view.roster.length, 1);
  assert.deepEqual(c.writes.slice(before).filter(sql => !/CREATE TABLE IF NOT EXISTS retired/.test(sql)), []);
});

// ── Fairness in Team Survival ──
function game(names: string[], cap = 3) {
  const r = newRelay(), s = { relay: r, settings: { seats: [gameNotes(defaultPreset, 'names')] } };
  const send = (name: string, action: string, extra = {}, now = r.opens + 200) => relayCommand(s, { role: 'student', name }, { action, turn: r.turn, ...extra }, null, now);
  for (const name of names) send(name, 'relayReady');
  relayCommand(s, { role: 'teacher' }, { action: 'relayStart', cap }, new Set(names), 0, () => 0.99999);
  return { r, s, send, answer: (name: string) => send(name, 'relayAnswer', { answer: spelling(r.players[name].note) }), wrong: (name: string) => send(name, 'relayAnswer', { answer: r.players[name].note.letter === 'A' ? 'B' : 'A' }),
    tick: (held?: Set<string>) => relayTimeout(s, held, r.wake) };
}
test('a page that stops reading in its own turn costs no miss, no return and no place', () => {
  const { r, s, tick } = game(['A', 'B', 'C', 'D']);
  const team = r.teams[0], name = team.active, before = structuredClone(r.players[name]), held = new Set([name]);
  tick(held);
  const { status, points, returns, errors } = r.players[name];
  assert.deepEqual({ status, points, returns, errors, note: r.players[name].note }, { status: 'waiting', points: 0, returns: 0, errors: 0, note: undefined });
  assert.equal(before.status, 'playing'); assert.ok(team.live.includes(name));
  assert.notEqual(team.active, name); assert.ok(team.active, 'a teammate plays instead');
  assert.equal(relayView(r, { role: 'projector' }, held).sides[0].eligible, 2);
  assert.notEqual(relayView(r, { role: 'projector' }, held).sides[0].next, name, 'nobody announces a player who cannot come');
  tick(new Set()); // Updated. The place in the line is still there.
  assert.ok([team.active, ...team.queue].includes(name));
  // Without the rule this is what happens to everyone else who lets time run out.
  const plain = game(['A', 'B', 'C', 'D']), late = plain.r.teams[0].active; plain.tick();
  assert.equal(plain.r.players[late].status, 'recovering'); void s;
});
test('a returning student keeps the return that a held turn would have used', () => {
  const { r, tick, answer, wrong, send } = game(['A', 'B', 'C', 'D'], 1), team = r.teams[0], name = team.active;
  wrong(name); for (const t of r.teams.slice(1)) answer(t.active);
  for (let i = 0; i < 5; i++) { const { note, prompt } = r.players[name]; send(name, 'relayPractice', { prompt, answer: note }); }
  assert.equal(r.players[name].status, 'earned');
  for (let i = 0; r.players[name].status !== 'playing'; i++) { assert.ok(i < 9); for (const t of r.teams) if (t.active && r.players[t.active].status === 'playing') answer(t.active); tick(); }
  assert.equal(r.players[name].returns, 1);
  for (const t of r.teams.slice(1)) if (t.active) answer(t.active);
  tick(new Set([name]));
  assert.equal(r.players[name].returns, 0); assert.equal(r.players[name].status, 'returning');
});
test('a returning student never takes the turn that was already announced, wherever a held teammate stands', () => {
  for (const cap of [1, 3]) for (let seat = 0; seat < 4; seat++) {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], { r, tick, answer, wrong, send } = game(names, cap), team = r.teams[0];
    const held = new Set<string>([team.members[seat]]);
    let returned = 0;
    for (let turn = 0; turn < 24 && r.phase === 'playing'; turn++) {
      for (const t of r.teams) if (t.active && !held.has(t.active)) (t === team && turn % 4 < 2 ? wrong : answer)(t.active);
      // Practice ends right before the handoff, when the next player already sees that the turn is coming.
      for (const name of team.members) while (r.players[name].status === 'recovering') { const { note, prompt } = r.players[name]; send(name, 'relayPractice', { prompt, answer: note }, r.wake - 50); }
      const { next } = relayView(r, { role: 'projector' }, held).sides[0], pending = team.pending.length;
      tick(held);
      if (pending) returned++;
      if (next && r.phase === 'playing') assert.equal(team.active, next, `cap ${cap}, seat ${seat}, turn ${turn}`);
      if (team.active) assert.ok(!held.has(team.active));
    }
    assert.ok(returned);
  }
});
test('the only student who can play still gets a beat between finishing practice and the next turn', () => {
  const { r, tick, answer, wrong, send } = game(['A', 'B', 'C', 'D']), team = r.teams[0], name = team.active;
  const held = new Set<string>(team.members.filter((member: string) => member !== name));
  wrong(name);
  while (r.players[name].status === 'recovering') { const { note, prompt } = r.players[name]; send(name, 'relayPractice', { prompt, answer: note }, r.wake - 50); }
  answer(r.teams[1].active); tick(held);
  assert.equal(r.players[name].status, 'earned'); assert.equal(team.active, undefined);
  answer(r.teams[1].active); tick(held);
  assert.equal(team.active, name);
});
test('a whole held team waits without losing anyone, and the other teams keep playing', () => {
  const { r, tick, answer } = game(['A', 'B', 'C', 'D']), [mine, other] = r.teams, held = new Set<string>(mine.members), tempo = r.bpm;
  for (let i = 0; i < 8; i++) { if (other.active) answer(other.active); tick(held); assert.equal(mine.active, undefined); }
  assert.equal(r.phase, 'playing'); assert.equal(mine.live.length, mine.size); assert.ok(other.points >= 8); assert.ok(r.bpm > tempo, 'laps go on');
  if (other.active) answer(other.active);
  tick(); assert.ok(mine.active, 'back as soon as one page is ready');
});
test('at the bell a held student in the Doghouse is not counted as missing', () => {
  const { r, tick, answer, wrong } = game(['A', 'B', 'C', 'D']), [mine, other] = r.teams, name = mine.active;
  wrong(name); const rival = other.active; wrong(rival);
  const held = new Set([name]);
  for (let i = 0; r.phase === 'playing'; i++) { assert.ok(i < 400); for (const t of r.teams) if (t.active && r.players[t.active].status === 'playing') answer(t.active); tick(held); }
  assert.deepEqual(r.winners, [mine.id]); assert.equal(r.reason, 'Fewest players missing');
});
test('the relay passes over a student while their page updates, until it reports ready', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 });
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), students = await Promise.all([0, 1, 2, 3].map(() => c.connect('student', undefined, classFormats)));
  await teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay(defaultPreset) });
  for (const page of students) await page.send('relayReady', { range: gameNotes(defaultPreset, 'names') });
  await teacher.send('relayStart', { cap: 0 }); // No returns: a miss would be final.
  let updated: Page | undefined;
  const state = () => c.room.load().relay, name = state().teams[0].active, page = students.find(p => p.view.name === name)!;
  page.close(); const cached = await c.connect('student', page.token); // The network was slow, so an old copy opened.
  assert.ok(cached.view.classMode.held);
  const next = async () => {
    t.mock.timers.setTime(state().opens + 100);
    for (const p of students.filter(p => p.view.name !== name)) if (p.view.classMode.relay?.note) await p.send('relayAnswer', { turn: state().turn, answer: spelling(p.view.classMode.relay.note) });
    t.mock.timers.setTime(state().wake + 1); await c.room.alarm();
  };
  await next(); assert.equal(state().players[name].status, 'waiting');
  cached.close(); await next(); assert.equal(state().players[name].status, 'waiting', 'gone for a moment to load again');
  updated = await c.connect('student', page.token, classFormats);
  assert.equal(updated.view.name, name); await next(); assert.notEqual(state().players[name].status, 'out', 'still opening');
  await updated.send('studentStatus', { status: 'ready' });
  for (let i = 0; state().teams[0].active !== name; i++) { assert.ok(i < 6, 'gets a turn again'); await next(); }
  assert.equal(state().phase === 'playing' && state().players[name].status, 'playing');
  await next(); assert.equal(state().players[name].status, 'out', 'an updated page follows the ordinary rules');
});

test('a student who refreshes a page that could not open the relay loses no turn while it loads', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_800_000_000_000 });
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats), students = await Promise.all([0, 1, 2, 3].map(() => c.connect('student', undefined, classFormats)));
  await teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay(defaultPreset) });
  for (const page of students) await page.send('relayReady', { range: gameNotes(defaultPreset, 'names') });
  await teacher.send('relayStart', { cap: 0 });
  const state = () => c.room.load().relay, name = state().teams[0].active, page = students.find(p => p.view.name === name)!;
  await page.send('studentStatus', { status: 'cannot-open' }); page.close(); // They pressed Refresh.
  const next = async () => {
    t.mock.timers.setTime(state().opens + 100);
    for (const p of students.filter(p => p !== page)) if (p.view.classMode.relay?.note) await p.send('relayAnswer', { turn: state().turn, answer: spelling(p.view.classMode.relay.note) });
    t.mock.timers.setTime(state().wake + 1); await c.room.alarm();
  };
  await next(); assert.equal(state().players[name].status, 'waiting');
  // Leaving is not an escape: after half a minute the ordinary rules apply.
  for (let i = 0; i < 12; i++) await next();
  assert.equal(state().players[name].status, 'out');
});
test('a page that cannot open the relay is passed over like one that is updating', async () => {
  const c = await classRoom(Room), teacher = await c.connect('teacher', c.token, classFormats);
  const students = await Promise.all([0, 1, 2, 3].map(() => c.connect('student', undefined, classFormats)));
  await teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', collective: true, settings: relay(defaultPreset) });
  for (const student of students) await student.send('relayReady', { range: gameNotes(defaultPreset, 'names') });
  await students[0]!.send('studentStatus', { status: 'cannot-open' });
  await teacher.send('relayStart', { cap: 1 });
  const sides = teacher.view.classMode.relay.sides, seat = teacher.view.roster.find((seat: Frame) => seat.name === students[0]!.view.name);
  assert.equal(sides.some((side: Frame) => side.active === seat.name), false);
  assert.equal(teacher.view.classMode.relay.roster[seat.name].status, 'waiting');
  assert.equal(seat.readiness, 'cannot-open'); assert.equal(participating(seat), false);
  await students[0]!.send('studentStatus', { status: 'ready' });
  assert.equal(teacher.view.roster.find((item: Frame) => item.name === seat.name).readiness, 'ready');
  await teacher.send('end');
});
test('the teacher reads the truth about pages, not about students', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  const seats: any[] = [{ name: 'A', connected: true, submitted: 0, readiness: 'ready' }, { name: 'B', connected: true, submitted: 0, held: true, readiness: 'loading' }, { name: 'C', connected: true, submitted: 0, held: true, readiness: 'loading' }];
  const state: any = { role: 'teacher', round: 'one', roster: seats, classMode: { mode: 'practice', collective: true } };
  let asked = 0; const refresh = () => { asked++; };
  assert.equal(updatingNote(state, refresh), '2 students are updating. Everyone else can play.');
  assert.deepEqual(seats.map(seat => updatingStatus(seat, state)), [undefined, 'Updating page', 'Updating page']);
  assert.deepEqual(seats.map(seat => responseStatus(seat, state)), ['ready', 'updating', 'updating']);
  assert.equal(seats.filter(participating).length, 1, 'nobody waits for a page that has no question');
  delete seats[1].held; t.mock.timers.tick(5100); assert.equal(asked, 1);
  assert.equal(updatingNote(state, refresh), '1 student needs to refresh the page. Everyone else can play.');
  assert.equal(updatingStatus(seats[2], state), 'Needs a refresh');
  assert.equal(updatingNote({ ...state, classMode: { mode: 'hot-dog', relay: { phase: 'ready' } } }, refresh), '1 student needs to refresh the page. If you start now, they join the next relay.');
  assert.equal(updatingNote({ ...state, round: 'two' }, refresh), '1 student is updating. Everyone else can play.', 'a new round starts over');
  t.mock.timers.tick(6000);
});

test('either teacher tab can end class for old and current pages with the same command', async () => {
  for (const fromBoard of [true, false]) {
    const room = await classRoom(Room);
    const board = await room.connect('teacher', room.token, classFormats);
    const controls = await room.connect('teacher', room.token);
    const student = await room.connect('student');
    const projector = await room.connect('projector', await room.projector());
    await (fromBoard ? board : controls).send('end');
    for (const page of [board, controls, student, projector]) assert.equal(page.closed, 4001);
  }
});
