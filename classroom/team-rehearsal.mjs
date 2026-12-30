import WebSocket from 'ws';
// Loopback only. Ordinary, independent classroom clients. No privileged bot path.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { presets, defaultPreset } from '../src/apps/tunotes/domain/presets.ts';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { spelling } from '../src/apps/tunotes/domain/notation.ts';
import { declaredFormats, formatsParam } from '../src/shared/classroom/formats.ts';
export async function until(test, ms = 15000) {
  const end = Date.now() + ms;
  while (!test()) {
    if (Date.now() > end) throw Error('Expired waiting for ' + test);
    await delay(20);
  }
}
export function localPort(base = process.env.CLASSROOM_URL ?? 'http://127.0.0.1:8787') {
  const { port } = new URL(base);
  assert.match(base, /^http:\/\/(?:127\.0\.0\.1|localhost):[1-9]\d*$/);
  return Number(port || 80);
}

export function fixture(code, port = 8787) {
  assert.match(code, /^[A-Z2-9]{6}$/);
  const path = '127.0.0.1:' + Number(port) + '/class-api/' + code + '/';
  const stats = {
    frames: 0,
    inBytes: 0,
    outBytes: 0,
    commands: 0,
    errors: 0,
    answers: 0,
    practice: 0,
    max: {},
    late: [],
    privacy: 0,
  };
  async function post(action, token, body = {}) {
    const res = await fetch('http://' + path + action, {
      method: 'POST',
      headers: {
        Origin: 'http://127.0.0.1:' + port,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error',
    });
    assert.ok(res.ok, action + ' ' + res.status);
    return res.json();
  }
  async function connect(role, token = crypto.randomUUID(), index = -1) {
    const student = role === 'student';
    const ws = new WebSocket('ws://' + path + `live?${student ? 'student=1&' : ''}${formatsParam}=${declaredFormats()}`, ['room', token], {
      origin: 'http://127.0.0.1:' + port,
    });
    const c = {
      ws,
      token,
      errors: 0,
      send(action, extra = {}) {
        const raw = JSON.stringify({ action, round: c.state.round, ...extra });
        stats.commands++;
        stats.inBytes += Buffer.byteLength(raw);
        ws.send(raw);
      },
    };
    let key = '';
    ws.onclose = (e) => (c.closed = e.code);
    ws.onmessage = (e) => {
      const frame = JSON.parse(e.data),
        len = Buffer.byteLength(e.data);
      stats.outBytes += len;
      stats.frames++;
      stats.max[role] = Math.max(stats.max[role] ?? 0, len);
      if (frame.error) {
        stats.errors++;
        c.errors++;
        return;
      }
      const r = frame.classMode?.relay;
      c.state = frame;
      c.r = r;
      if (!r) return;
      if (role === 'projector') {
        if (frame.roster || r.roster || r.self || r.note || r.range || r.ready.length) stats.privacy++;
        if (r.phase === 'playing' && r.opens && key !== frame.round + '/' + r.turn) {
          key = frame.round + '/' + r.turn;
          stats.late.push({ turn: r.turn, opens: r.opens, delay: Date.now() - r.opens, bpm: r.bpm });
        }
      }
      if (index < 0) return;
      if (r.phase === 'ready' && !r.range && key !== frame.round) {
        key = frame.round;
        c.send('relayReady', { range: gameNotes(presets[index % presets.length] ?? defaultPreset, 'names') });
        return;
      }
      if (!r.note || frame.classMode.paused || r.phase !== 'playing') return;
      const prompt = r.self.prompt,
        id = frame.round + '/' + prompt;
      if (key === id) return;
      key = id;
      const play = r.self.status === 'playing',
        pitch = r.note;
      const seed = (index * 67 + prompt * 37) % 100;
      const ms = play ? r.opens - frame.now + 750 + seed * 25 : 1400 + seed * 22;
      setTimeout(
        () => {
          if (
            c.closed ||
            key !== id ||
            c.state.round !== frame.round ||
            !c.r?.note ||
            c.r.self.prompt !== prompt ||
            c.r.phase !== 'playing'
          )
            return;
          if (c.state.classMode.paused) {
            key = '';
            return;
          }
          const a =
            seed < (play ? 17 : 8) ? { letter: pitch.letter === 'A' ? 'C' : 'A', accidental: 0 } : pitch;
          if (play) {
            if (Date.now() >= r.opens + 240000 / r.bpm - 25) return;
            c.send('relayAnswer', { turn: r.turn, answer: spelling(a) });
            stats.answers++;
          } else {
            c.send('relayPractice', { prompt, answer: a });
            stats.practice++;
          }
        },
        Math.max(1, ms),
      );
    };
    await until(() => c.state || c.closed);
    assert.ok(c.state, 'Failed to connect ' + role);
    return c;
  }
  return { post, connect, stats };
}
export const settings = {
  players: 2,
  speed: 'Steady',
  showKeySignature: false,
  seats: [{ ...gameNotes(defaultPreset, 'names'), instrument: '' }],
};
export async function room(port = localPort()) {
  const code = Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (x) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32],
  ).join('');
  const f = fixture(code, port),
    id = crypto.randomUUID();
  await f.post('create', id, { mode: 'lobby', warmup: false });
  const teacher = await f.connect('teacher', id),
    wall = await f.connect('projector', teacher.state.projector);
  return { ...f, teacher, wall };
}
async function run(n) {
  const { teacher, wall, connect, stats } = await room(8895);
  const seats = [];
  for (let i = 0; i < n; i++) seats.push(await connect('student', undefined, i));
  const launch = async () => {
    teacher.send('launch', { activity: 'hot-dog', rangePolicy: 'personal', settings, collective: true });
    await until(() => teacher.r?.phase === 'ready' && teacher.r.ready.length === n);
    teacher.send('relayStart', { cap: 3 });
    await until(() => wall.r?.phase === 'playing');
  };
  await launch();
  console.error('Started', n);
  await until(() => wall.r?.phase === 'over', 316000);
  await until(() => seats.every((c) => c.r?.phase === 'over'));
  const r = wall.r;
  assert.deepEqual(teacher.r.sides, r.sides);
  for (const c of seats) assert.deepEqual(c.r.sides, r.sides);
  assert.equal(stats.privacy, 0);
  const drift = stats.late
    .slice(1)
    .map((v, i) => Math.abs(v.opens - stats.late[i].opens - 240000 / stats.late[i].bpm));
  const scores = r.sides.reduce((n, t) => n + t.points, 0);
  assert.equal(
    scores,
    seats.reduce((n, c) => n + c.r.self.points, 0),
  );
  console.log(
    JSON.stringify({
      n,
      ...stats,
      scores,
      reason: r.reason,
      returns: seats.reduce((n, c) => n + c.r.self.returns, 0),
      maxTimingError: Math.max(...drift),
      missing: r.turn - stats.late.length,
    }),
  );
  await launch();
  teacher.send('end');
  await until(() => seats.every((c) => c.closed === 4001));
  console.error('Restart and cleanup', n);
}
if (import.meta.main) {
  if (process.argv[2] === '--measure') await Promise.all(process.argv.slice(3).map((n) => run(+n)));
  else {
    const n = Number(process.argv[3] ?? 49);
    assert.ok(Number.isInteger(n) && n > 0 && n < 64);
    const f = fixture(process.argv[2]);
    for (let i = 0; i < n; i++) await f.connect('student', undefined, i);
    console.log(n + ' local musicians connected. End the room to disconnect.');
  }
}
