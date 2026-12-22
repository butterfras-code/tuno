// Repeatable pacing experiment with the Worker relay's injected clock.
// No missed notes, disconnects or teacher pauses. Wait = answer to next opening.
import assert from 'node:assert/strict';
import { newRelay, relayCommand, relayView } from '../lab/original-relay.js';
import { defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';

function simulate(size, speed, responseBeats) {
  const seats = Array.from({length:size}, (_, i) => ({role:'student', name:'Seat ' + (i + 1)}));
  const online = new Set(seats.map(p => p.name));
  const relay = newRelay();
  const settings = {speed, seats:[gameNotes(defaultPreset, 'names')]};
  const state = {relay, settings, rangePolicy:'assigned'};
  let now = 0;
  const send = (actor, action, data) =>
    relayCommand(state, actor, {action, turn:relay.turn, ...data}, online, now);
  for (const seat of seats) send(seat, 'relayReady');
  send({role:'teacher'}, 'relayStart');
  const last = new Map(), waits = [], tempos = [];
  for (let i = 0; i < size * 5; i++) {
    const seat = seats[i % size];
    const next = seats[(i + 1) % size];
    assert.equal(relay.active, seat.name);
    assert.equal(relayView(relay, next).next, next.name);
    assert.equal(relayView(relay, {role:'projector'}).upcoming[0], next.name);
    if (!(i % size)) tempos.push(relay.bpm);
    send(seat, 'relayCue');
    send(seat, 'relaySeen');
    if (last.has(seat)) waits.push(relay.opens - last.get(seat));
    const elapsed = Math.round(responseBeats[i % responseBeats.length] * 60000 / relay.bpm);
    now = relay.opens + elapsed;
    send(seat, 'relayAnswer', {elapsed, answer:spelling(relay.note.pitch)});
    last.set(seat, now);
  }
  waits.sort((a,b) => a-b);
  const middle = waits.length / 2;
  assert.equal(waits.length, size * 4);
  return {tempos, medianSeconds:(waits[middle-1]+waits[middle])/2000, maxSeconds:waits.at(-1)/1000};
}

for (const size of [9, 15, 24, 35]) {
  for (const speed of ['Steady', 'Classic']) {
    console.log(size, speed, simulate(size, speed, [1, 2, 3, 2]), 'late answers', simulate(size, speed, [3.75]));
  }
}
