import test from 'node:test';
import assert from 'node:assert/strict';
import { newRelay, relayCommand, relayTimeout, relayView, resumeRelay } from '../classroom/hot-dog.js';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';

const online = new Set(['A','B','C']);
const teacher = {role: 'teacher'};
const seat = name => ({role: 'student', name});
function setup() {
  const range = gameNotes(defaultPreset, 'names');
  range.notes.splice(1);
  const s = {relay: newRelay(), settings: {speed: 'Steady', seats: [range]}, rangePolicy: 'personal'};
  const send = (actor, action, extra = {}, now = 0) => relayCommand(s, actor, {action, turn: s.relay.turn, ...extra}, online, now);
  for (const name of online) send(seat(name), 'relayReady', {range});
  send(teacher, 'relayStart');
  return {s, send};
}

test('the active seat alone answers once with a bounded last-beat delivery allowance', () => {
  const {s, send} = setup();
  const r = s.relay;
  send(seat('A'), 'relayCue');
  send(seat('A'), 'relaySeen');
  const answer = spelling(r.note.pitch);
  assert.equal(relayView(r, {role: 'projector'}).note, undefined);
  assert.equal(relayView(r, seat('B')).note, undefined);
  const data = {elapsed: 3999, answer, turn: r.turn};
  assert.throws(() => send(seat('B'), 'relayAnswer', data, 4800));
  assert.throws(() => send(seat('A'), 'relayAnswer', data, 5500));
  send(seat('A'), 'relayAnswer', data, 4800);
  assert.equal(r.active, 'B');
  assert.equal(r.remaining.length, 3);
  assert.throws(() => send(seat('A'), 'relayAnswer', data, 4801));
});

test('a late cue restarts and pauses invalidate answers without changing the note', () => {
  const {s, send} = setup();
  const r = s.relay, pitch = r.note, initial = r.turn;
  send(seat('A'), 'relayCue');
  send(seat('A'), 'relaySeen', {}, 750);
  assert.equal(r.phase, 'cue');
  assert.ok(r.turn > initial);
  s.paused = true;
  relayTimeout(s, online, 10000);
  assert.equal(r.active, 'A');
  resumeRelay(r, 10000);
  assert.equal(r.note, pitch);
  assert.throws(() => send(seat('A'), 'relayAnswer', {turn: initial}));
});

test('a missing device is skipped and a confirmed timeout produces private feedback and a winner', () => {
  const {s, send} = setup();
  const r = s.relay;
  relayTimeout(s, new Set(['B','C']), 7000);
  assert.equal(relayView(r, seat('A')).feedback, 'Unavailable');
  send(seat('B'), 'relayCue', {}, 7000);
  send(seat('B'), 'relaySeen', {}, 7100);
  relayTimeout(s, online, r.wake);
  assert.match(relayView(r, seat('B')).feedback, /Time ran out/);
  assert.equal(relayView(r, seat('C')).feedback, undefined);
  assert.deepEqual(r.remaining, ['C']);
  assert.equal(r.phase, 'over');
});

test('skips require a teacher and a wrong note ends only the active seat’s run', () => {
  const {s, send} = setup();
  const r = s.relay;
  assert.throws(() => send(seat('B'), 'relaySkip'));
  assert.throws(() => send({role: 'projector'}, 'relayCue'));
  assert.throws(() => send(seat('C'), 'relayReady'));
  send(seat('A'), 'relayCue');
  send(seat('A'), 'relaySeen', {}, 100);
  send(seat('A'), 'relayAnswer', {elapsed: 500, answer: spelling(r.note.pitch) === 'C' ? 'D' : 'C'}, 1200);
  assert.deepEqual(r.remaining, ['B','C']);
  assert.match(relayView(r, seat('A')).feedback, /Wrong note/);
  send(teacher, 'relaySkip');
  assert.equal(r.phase, 'over');
});

test('the room alarm advances the relay and preserves the room until its own expiry', async () => {
  const {Room} = await import('../classroom/worker.js');
  const {s} = setup();
  const scheduled = [];
  let erased = false;
  const room = Object.assign(Object.create(Room.prototype), {
    load: () => s, save() {}, broadcast() {}, onlineStudents: () => new Set(['B','C']),
    erase() { erased = true; }, ctx: {storage: {setAlarm(time) { scheduled.push(time); }}},
  });
  s.expires = Date.now() + 3600000;
  s.relay.wake = Date.now() - 1000;
  await room.alarm();
  assert.equal(erased, false);
  assert.equal(s.relay.active, 'B');
  assert.equal(scheduled.at(-1), s.relay.wake);
  s.paused = true;
  await room.alarm();
  assert.equal(scheduled.at(-1), s.expires);
  s.expires = Date.now() - 1;
  await room.alarm();
  assert.equal(erased, true);
});

test('a hidden active device gets a new cue and an offline finalist cannot win', () => {
  const {s, send} = setup();
  send(seat('A'), 'relayCue');
  send(seat('A'), 'relaySeen');
  const oldTurn = s.relay.turn;
  send(seat('A'), 'relayAway');
  assert.equal(s.relay.phase, 'cue');
  assert.throws(() => send(seat('A'), 'relayAnswer', {turn: oldTurn}));
  relayTimeout(s, new Set(), s.relay.wake);
  relayTimeout(s, new Set(), s.relay.wake);
  assert.deepEqual(s.relay.remaining, []);
  assert.equal(s.relay.phase, 'over');
});


test('connected students cannot time out before confirming a rendered prompt', () => {
  const {s, send} = setup();
  const note = s.relay.note, turn = s.relay.turn;
  assert.deepEqual(relayView(s.relay, seat('A')).note, note);
  send(seat('A'), 'relayCue');
  assert.throws(() => send(seat('A'), 'relayAnswer', {elapsed: 100, answer: spelling(note.pitch)}, 800));
  relayTimeout(s, online, s.relay.wake);
  assert.equal(s.relay.active, 'A');
  assert.equal(s.relay.feedback.A, undefined);
  assert.deepEqual(s.relay.remaining, ['A','B','C']);
  assert.ok(s.relay.turn > turn);
  assert.equal(s.relay.note, note);
  assert.equal(s.relay.phase, 'cue');
});
