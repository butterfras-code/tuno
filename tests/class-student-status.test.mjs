import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../classroom/worker.js';

function fixture() {
  const state = { round: 'current', expires: Date.now() + 60000 };
  const socket = (role, name) => {
    let actor = { role, name };
    const errors = [];
    return { readyState: WebSocket.OPEN, errors, deserializeAttachment: () => actor,
      serializeAttachment: value => { actor = value; }, send: value => errors.push(JSON.parse(value)) };
  };
  const a = socket('student', 'A'), secondTab = socket('student', 'A'), b = socket('student', 'B');
  const broadcasts = [];
  const room = Object.assign(Object.create(Room.prototype), {
    load: () => state,
    ctx: { getWebSockets: () => [a, secondTab, b] },
    query: () => [{ name: 'A', answer: null }, { name: 'B', answer: null }],
    broadcast: (_state, include) => broadcasts.push(['teacher', 'student', 'projector'].filter(role => include({ role }))),
  });
  const send = (ws, status, round = state.round) => room.webSocketMessage(ws, JSON.stringify({ action: 'studentStatus', status, round }));
  return { room, state, a, secondTab, b, socket, broadcasts, send };
}

test('readiness is isolated by student and round, and sent only to teachers', async () => {
  const { room, state, a, b, broadcasts, send } = fixture();
  await send(a, 'choosing-range');
  assert.deepEqual(room.roster(state).map(seat => seat.readiness), ['choosing-range', 'loading']);
  assert.deepEqual(broadcasts, [['teacher']]);
  await send(a, 'choosing-range');
  assert.equal(broadcasts.length, 1, 'Duplicate status does not broadcast again');
  await send(b, 'ready');
  state.round = 'replacement';
  await send(a, 'ready', 'current');
  assert.equal(a.errors.length, 1, 'A delayed old setup cannot mark the new round ready');
  assert.deepEqual(room.roster(state).map(seat => seat.readiness), ['loading', 'loading']);
});

test('another tab loading does not erase a working student; invalid roles and statuses are rejected', async () => {
  const { room, state, a, secondTab, socket, send } = fixture();
  await send(a, 'working');
  await send(secondTab, 'loading');
  assert.equal(room.roster(state)[0].readiness, 'working');
  await send(a, 'submitted');
  assert.equal(a.errors.length, 1);
  const projector = socket('projector');
  await send(projector, 'ready');
  assert.equal(projector.errors.length, 1);
});
