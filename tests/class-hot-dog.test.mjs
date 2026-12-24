import test from 'node:test';
import assert from 'node:assert/strict';
import { leaveRelay, newRelay, relayCommand, relayTimeout, relayView, resumeRelay } from '../lab/original-relay.js';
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
  assert.deepEqual(relayView(r, {role: 'projector'}).note, r.note);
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

function classroom(count=9, doghouse=true) {
  const connected = new Set(Array.from({length:count},(_,i) => 'Student '+i));
  const range = gameNotes(defaultPreset,'names');
  const s = {relay:newRelay(),settings:{doghouse,speed:'Gentle',pace:{start:60,rounds:1,increase:5},seats:[range]},rangePolicy:'assigned'};
  const send = (actor,action,extra={}) => relayCommand(s,actor,{action,turn:s.relay.turn,...extra},connected,1000);
  for (const name of connected) send(seat(name),'relayReady');
  send(teacher,'relayStart');
  const pass = () => {
    const name = s.relay.active;
    send(seat(name),'relayCue'); send(seat(name),'relaySeen');
    relayCommand(s,seat(name),{action:'relayAnswer',turn:s.relay.turn,elapsed:0,answer:spelling(s.relay.note.pitch)},connected,s.relay.opens);
  };
  return {s,send,pass,connected};
}
test('nine seats: duplicate requests, round-boundary admission, repeated elimination and stale tokens', () => {
  const {s,send,pass} = classroom(); const r=s.relay, name=r.active;
  send(teacher,'relaySkip'); const elimination=r.practicing[name];
  assert.equal(r.remaining.length,8);
  send(seat(name),'relayReenter',{elimination}); send(seat(name),'relayReenter',{elimination});
  assert.deepEqual(r.pending,[name]); assert.equal(r.remaining.includes(name),false);
  for(let i=0;i<8;i++) pass();
  assert.equal(r.remaining.length,9); assert.equal(new Set(r.remaining).size,9);
  assert.equal(r.cycle,2); assert.equal(r.bpm,65);
  while(r.active !== name) pass();
  send(teacher,'relaySkip'); assert.notEqual(r.practicing[name],elimination);
  assert.throws(() => send(seat(name),'relayReenter',{elimination}));
  send(seat(name),'relayReenter',{elimination:r.practicing[name]});
});
test('final-three transition cancels pending requests permanently, preserves practice and ranks finalists', () => {
  const {s,send}=classroom(5); const r=s.relay;
  send(teacher,'relaySkip'); const first=Object.keys(r.practicing)[0];
  send(seat(first),'relayReenter',{elimination:r.practicing[first]});
  send(teacher,'relaySkip');
  assert.equal(r.championship,true); assert.deepEqual(r.pending,[]);
  assert.throws(() => send(seat(first),'relayReenter',{elimination:r.practicing[first]}));
  const third=r.active; send(teacher,'relaySkip'); const second=r.active; send(teacher,'relaySkip');
  const view=relayView(r,teacher);
  assert.equal(view.phase,'over'); assert.deepEqual(view.placements.slice(1,3),[second,third]);
  assert.equal(Object.keys(view.practicing).length,4);
});
test('disabled Doghouse and games starting in the championship reject reentry', () => {
  for(const [count,enabled] of [[9,false],[3,true]]) {
    const {s,send}=classroom(count,enabled), name=s.relay.active;
    send(teacher,'relaySkip');
    assert.throws(() => send(seat(name),'relayReenter',{elimination:s.relay.practicing[name]}));
    assert.equal(Object.keys(s.relay.practicing).length,enabled?1:0);
  }
});
test('queued offline seats wait for a later boundary and persisted state retains the queue', () => {
  const {s,send,pass,connected}=classroom(); const r=s.relay,name=r.active;
  send(teacher,'relaySkip'); send(seat(name),'relayReenter',{elimination:r.practicing[name]});
  connected.delete(name);
  for(let i=0;i<8;i++) pass();
  assert.deepEqual(r.pending,[name]); assert.equal(r.remaining.length,8);
  assert.deepEqual(relayView(JSON.parse(JSON.stringify(r)),seat(name)).pending,[name]);
  connected.add(name);
  for(let i=0;i<8;i++) pass();
  assert.equal(r.remaining.length,9); assert.deepEqual(r.pending,[]);
});

test('unregistered seats cannot fabricate a Doghouse request without an elimination token', () => {
  const {send}=classroom();
  assert.throws(() => send(seat('Visitor'),'relayReenter'));
  assert.throws(() => send(teacher,'relayReenter',{elimination:1}));
});

test('projector sees exact prompt and bounded public progression, without private practice state', () => {
  const {s,send,pass}=classroom(); const r=s.relay;
  let view=relayView(r,{role:'projector'});
  assert.deepEqual(view.note,r.note);
  assert.deepEqual(view.upcoming,r.queue.slice(0,4));
  assert.equal(view.cycle,1); assert.equal(view.tempoIn,1);
  assert.equal(view.range,undefined); assert.equal(view.feedback,undefined);
  assert.equal(view.note.answer,undefined);
  const eliminated=r.active; send(teacher,'relaySkip');
  send(seat(eliminated),'relayReenter',{elimination:r.practicing[eliminated]});
  view=relayView(r,{role:'projector'});
  assert.equal(view.doghouseCount,1); assert.deepEqual(view.practicing,{}); assert.deepEqual(view.pending,[]);
  for(let i=0;i<8;i++) pass();
  view=relayView(r,{role:'projector'});
  assert.equal(view.doghouseCount,0); assert.equal(view.cycle,2); assert.equal(view.bpm,65);
  send(teacher,'relaySkip');
  while(r.phase!=='over') send(teacher,'relaySkip');
  assert.equal(relayView(r,{role:'projector'}).note,undefined);
});
test('projection never grants projector permission to acknowledge or answer',()=>{
  const {s,send}=classroom(); const before=JSON.stringify(s.relay);
  for(const action of ['relayCue','relaySeen','relayAnswer','relayAway','relayReenter'])
    assert.throws(()=>send({role:'projector'},action,{elapsed:0,answer:'C'}));
  assert.equal(JSON.stringify(s.relay),before);
});

test('leaving advances the active turn without a placement and releases waiting seats', () => {
  const {s, send} = setup();
  send(seat('A'), 'relayCue');
  leaveRelay(s, 'A', online, 100);
  assert.equal(s.relay.active, 'B');
  assert.equal(s.relay.phase, 'cue');
  assert.deepEqual(s.relay.placements, []);
  assert(!s.relay.ranges.A);
  leaveRelay(s, 'C', online);
  assert.equal(s.relay.phase, 'over');
  assert.deepEqual(relayView(s.relay, teacher).placements, ['B']);
});

test('departures clear Doghouse requests and lock the final three before re-entry', () => {
  const {s} = setup();
  const r = s.relay;
  Object.assign(r, {remaining:['A','B','C','D'], queue:[], championship:false, doghouse:true,
    practicing:{E:1,F:2}, placements:['E','F'], pending:['E','F']});
  const connected = new Set(['B','C','D','E']);
  leaveRelay(s, 'F', connected);
  assert.deepEqual(r.pending, ['E']);
  assert.deepEqual(r.practicing, {E:1});
  leaveRelay(s, 'A', connected);
  assert(r.championship);
  assert.deepEqual(r.pending, []);
  assert.deepEqual(r.remaining, ['B','C','D']);
});
