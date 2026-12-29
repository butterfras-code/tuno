import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';

const online = new Set(['A','B','C']);
const teacher = {role: 'teacher'};
const seat = name => ({role: 'student', name});

test('the room alarm advances the relay and preserves the room until its own expiry', async () => {
  const {Room} = await import('../classroom/worker.js');
  const production = await import('../classroom/hot-dog.js');
  const s = {relay:production.newRelay(),settings:{seats:[gameNotes(defaultPreset,'names')]}};
  for(const name of online)production.relayCommand(s,seat(name),{action:'relayReady'});
  production.relayCommand(s,teacher,{action:'relayStart',cap:3},online);
  const scheduled = [];
  let erased = false;
  const room = Object.assign(Object.create(Room.prototype), {
    load: () => s, save() {}, broadcast() {}, onlineStudents: () => new Set(['B','C']),
    erase() { erased = true; }, ctx: {getWebSockets: () => [], storage: {setAlarm(time) { scheduled.push(time); }}},
  });
  s.expires = Date.now() + 3600000;
  s.relay.wake = Date.now() - 1000;
  await room.alarm();
  assert.equal(erased, false);
  assert.equal(s.relay.turn, 2);
  assert.equal(scheduled.at(-1), Math.ceil(s.relay.wake)+500);
  s.paused = true;
  await room.alarm();
  assert.equal(scheduled.at(-1), s.expires);
  s.expires = Date.now() - 1;
  await room.alarm();
  assert.equal(erased, true);
});
