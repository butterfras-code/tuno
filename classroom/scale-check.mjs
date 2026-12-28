// What one class costs: messages, bytes, database rows and class server time for 1, 32 and 64 students.
// Starts its own local class servers and takes about a minute. Never contacts a hosted room.
//
//   npm run build:official && node classroom/scale-check.mjs [--students 1,32,64] [--range largest] [--json <file>]
//
// `--range largest` sends four octaves with both names of every black key, an octave more than the largest size on Chromatic Tug's ruler.
// Counts are exact for this script. Milliseconds are from this computer and only show how work grows.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import WebSocket from 'ws';
import { gameNotes } from '../src/apps/tunotes/arcade-sharing.ts';
import { keySignature, spelling } from '../src/apps/tunotes/domain/notation.ts';
import { defaultPreset, normalizePreset } from '../src/apps/tunotes/domain/presets.ts';
import { defaultTimed } from '../src/apps/tunotes/engine/challenge.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { classFormats, formatsParam } from '../src/shared/classroom/formats.ts';

const { values: options } = parseArgs({ options: { students: { type: 'string', default: '1,32,64' }, range: { type: 'string', default: 'starter' }, json: { type: 'string' } } });
assert.ok(['starter', 'largest'].includes(options.range), 'Choose starter or largest.');
const preset = options.range === 'starter' ? defaultPreset : normalizePreset({ id: 'custom-largest', name: 'Largest', clef: 'bass', range: ['C2', 'C6'], content: 'lines-and-spaces', key: keySignature('C'), accidentals: 'key-only',
  collection: { version: 1, linked: true, bulk: [-1, 0, 1], include: [], exclude: [] } });
const here = import.meta.dirname, relaySeconds = 24;
const bytes = text => Buffer.byteLength(text);
const freePort = () => new Promise(resolve => { const server = net.createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); }); });
const until = async (done, what, ms = 20_000) => { for (const start = performance.now(); !done(); await delay(4)) if (performance.now() - start > ms) throw Error('Waited for ' + what); };
async function classServer(state) {
  const port = await freePort(), child = spawn('./node_modules/.bin/wrangler', ['dev', 'capacity-meter.js', '--assets', '../dist/hosted', '--port', String(port), '--inspector-port', '0', '--persist-to', state], { cwd: here, detached: true, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } });
  let log = ''; for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { log += data; });
  for (const start = Date.now(); !await fetch(`http://localhost:${port}/class-api/none`).then(response => response.status === 404, () => false); await delay(150)) if (Date.now() - start > 40_000) throw Error('Class server did not start\n' + log);
  /** CPU time of the class server process on Linux. The process also proxies, so it is an upper bound. */
  const cpu = () => {
    try {
      let ticks = 0;
      for (const id of readdirSync('/proc').filter(name => /^\d+$/.test(name))) {
        try { const stat = readFileSync(`/proc/${id}/stat`, 'utf8'), fields = stat.slice(stat.lastIndexOf(')') + 2).split(' '); if (stat.includes('(workerd)') && Number(fields[2]) === child.pid) ticks += Number(fields[11]) + Number(fields[12]); } catch { /* It ended. */ }
      }
      return ticks * 10;
    } catch { return NaN; }
  };
  return { port, cpu, stop: () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* It ended. */ } } };
}

async function measure(students) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'tuno-scale-')), server = await classServer(scratch), base = `localhost:${server.port}`;
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
  const total = { http: 0, in: 0, inBytes: 0, out: 0, outBytes: 0 }, largest = {}, rows = [];
  const post = async (action, token, body = {}) => {
    total.http++;
    const response = await fetch(`http://${base}/class-api/${code}/${action}`, { method: 'POST', body: JSON.stringify(body), headers: { Origin: 'http://' + base, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } });
    assert.ok(response.ok, action + ' ' + response.status); return response.json();
  };
  let metered;
  async function connect(role, token = crypto.randomUUID()) {
    // The same requests as the real page: one POST, then the upgrade.
    if (role !== 'projector') await post(role === 'student' ? 'join?connect=1' : 'resume', token);
    total.http++;
    const ws = new WebSocket(`ws://${base}/class-api/${code}/live?${role === 'student' ? 'student=1&' : ''}${formatsParam}=${classFormats}`, ['room', token], { origin: 'http://' + base });
    const page = { token, ws, role, send(action, extra = {}) { const text = JSON.stringify({ action, round: page.view.round, ...extra }); total.in++; total.inBytes += bytes(text); ws.send(text); } };
    ws.on('message', data => {
      const text = String(data), view = JSON.parse(text);
      if (view.meter) return metered(view.meter);
      total.out++; total.outBytes += bytes(text); largest[role] = Math.max(largest[role] ?? 0, bytes(text));
      if (view.error) return assert.fail(view.error);
      page.view = view; page.heard?.(view);
    });
    await until(() => page.view, role + ' to connect'); return page;
  }
  const token = crypto.randomUUID();
  // A local server that has just started can fail its first request. Creating a room twice is harmless.
  for (let tries = 0; ; tries++) {
    try { await post('create', token, { mode: 'lobby', warmup: true }); break; }
    catch (error) { if (tries === 4 || !/ 5\d\d$/.test(error.message)) throw error; await delay(200); }
  }
  const teacher = await connect('teacher', token), wall = await connect('projector', await post('projector', crypto.randomUUID()));
  let class_ = [];
  const meter = () => new Promise(resolve => { metered = resolve; teacher.ws.send('meter'); });
  async function scene(name, act, each = 1) {
    const before = { ...total, ...await meter() }, cpu = server.cpu(), start = performance.now();
    await act(); const ms = performance.now() - start; const after = { ...total, ...await meter() };
    const row = { name, students, ms: Math.round(ms), cpuMs: server.cpu() - cpu };
    for (const key of ['http', 'in', 'inBytes', 'out', 'outBytes', 'rowsRead', 'rowsWritten', 'alarms']) row[key] = Math.round((after[key] - before[key]) / each);
    rows.push(row);
  }
  const everyone = () => [teacher, wall, ...class_], round = () => teacher.view.round;
  const launch = async message => { const before = round(); teacher.send('launch', { closeCurrent: !!teacher.view.open, ...message }); await until(() => round() !== before && everyone().every(page => page.view.round === round()), 'the launch'); };
  const notes = mode => ({ activity: mode, rangePolicy: 'assigned', settings: { mode, ranges: [captureRange(preset, false, false)], pace: 'instant', intro: false, rules: defaultTimed, format: 'turns' } });
  const status = async value => { for (const page of class_) page.send('studentStatus', { status: value }); await until(() => teacher.view.roster.every(seat => seat.readiness === value), value); };
  const quiet = async () => { let seen; do { seen = total.out; await delay(80); } while (seen !== total.out); };

  await scene('Everyone joins', async () => { class_ = await Promise.all(Array.from({ length: students }, () => connect('student'))); await until(() => teacher.view.roster.length === students && wall.view.connected === students, 'the roster'); });
  await scene('Idle for 3 seconds', () => delay(3000));
  // Real pages open a new address at a launch, so they connect again. That part is counted under reconnect.
  await scene('Launch independent practice', async () => { await launch(notes('practice')); await status('ready'); await status('working'); });
  await scene('Practice alone for 3 seconds', () => delay(3000));
  await launch({ ...notes('practice'), collective: true });
  await scene('One live note', async () => {
    for (let i = 0; i < 3; i++) {
      const { id, answer } = teacher.view.classMode.prompt;
      for (const page of class_) page.send('noteAnswer', { prompt: id, answer }); await until(() => teacher.view.roster.every(seat => seat.submitted), 'the answers');
      teacher.send('revealNote', { prompt: id }); await until(() => wall.view.classMode.revealed, 'the answer'); teacher.send('nextNote', { prompt: id }); await until(() => everyone().every(page => page.view.classMode.prompt.id !== id), 'the next note');
    }
  }, 3);
  await launch({ ...notes('challenge'), collective: true });
  await scene('One-minute live Challenge', async () => {
    const result = { range: 'Treble', attempts: 0, correct: 0, score: 0, qualified: false, end: 'working', activeMs: 0 };
    // Pages report every five seconds. The server does not care how fast they come, so this sends them without the wait.
    for (let i = 1; i < 12; i++) { for (const page of class_) page.send('challengeProgress', { result: { ...result, attempts: i * 4, correct: i * 4, score: i * 4, activeMs: i * 5000 } }); await until(() => teacher.view.roster.every(seat => seat.progress?.attempts === i * 4), 'progress'); }
    for (const page of class_) page.send('challengeResult', { result: { ...result, attempts: 48, correct: 48, score: 48, qualified: true, end: 'completed', activeMs: 60_000 } });
    await until(() => teacher.view.roster.every(seat => seat.submitted), 'results');
  });
  await scene('Everyone reconnects', async () => {
    for (const page of class_) page.ws.terminate(); await until(() => teacher.view.roster.every(seat => !seat.connected), 'the disconnect');
    class_ = await Promise.all(class_.map(page => connect('student', page.token))); await until(() => teacher.view.roster.every(seat => seat.connected), 'the return');
  });
  if (students > 1) {
    await launch({ activity: 'hot-dog', collective: true, rangePolicy: 'personal', settings: { players: 2, seats: [{ ...gameNotes(preset, 'names'), instrument: '' }], showKeySignature: false, speed: 'Steady' } });
    for (const page of class_) page.send('relayReady', { range: gameNotes(preset, 'names') });
    await until(() => teacher.view.classMode.relay.ready.length === students, 'everyone ready');
    class_.forEach((page, index) => { page.heard = view => {
      const relay = view.classMode.relay, key = `${relay?.self?.status}/${relay?.self?.prompt}`;
      if (!relay?.note || relay.phase !== 'playing' || page.key === key) return;
      page.key = key; const playing = relay.self.status === 'playing', miss = playing && (index * 7 + relay.turn * 3) % 10 < 3, note = relay.note, turn = relay.turn, prompt = relay.self.prompt;
      setTimeout(() => page.send(playing ? 'relayAnswer' : 'relayPractice', playing ? { turn, answer: spelling(miss ? { letter: note.letter === 'A' ? 'B' : 'A', accidental: 0 } : note) } : { prompt, answer: { letter: note.letter, accidental: note.accidental } }), playing ? Math.max(0, relay.opens - view.now) + 900 : 2500);
    }; });
    await scene(`Team Survival, ${relaySeconds} seconds`, async () => { teacher.send('relayStart', { cap: 3 }); await delay(relaySeconds * 1000); });
    for (const page of class_) page.heard = undefined; teacher.send('pause'); await quiet();
  }
  teacher.send('end'); await until(() => teacher.ws.readyState === 3, 'the end'); server.stop(); rmSync(scratch, { recursive: true, force: true });
  return { students, rows, largest };
}
const started = Date.now(), sizes = options.students.split(',').map(Number); assert.ok(sizes.every(n => Number.isInteger(n) && n > 0 && n <= 64), 'Choose 1 to 64 students.');
const results = await Promise.all(sizes.map(measure));
const kb = value => (value / 1024).toFixed(value < 10_240 ? 1 : 0);
for (const { students, rows, largest } of results) {
  console.log(`\n${students} student${students === 1 ? '' : 's'}, teacher and projector. Largest message: teacher ${kb(largest.teacher)} KB, student ${kb(largest.student)} KB, projector ${kb(largest.projector)} KB`);
  console.table(Object.fromEntries(rows.map(row => [row.name, { requests: row.http, 'messages in': row.in, 'messages out': row.out, 'KB out': Number(kb(row.outBytes)), 'rows read': row.rowsRead, 'rows written': row.rowsWritten, alarms: row.alarms, 'server ms': row.cpuMs }])));
}
// A busy 45-minute lesson, put together from the measured parts. An estimate, not a measurement.
const lesson = { 'Everyone joins': 1, 'Launch independent practice': 6, 'Everyone reconnects': 6, 'One live note': 10, 'One-minute live Challenge': 2, [`Team Survival, ${relaySeconds} seconds`]: 300 / relaySeconds };
/** Billing rules from the Cloudflare pricing pages, read 2026-12-24. Check them again before you rely on them. */
const paidMonth = { requests: 1e6, 'GB-s': 4e5, 'rows read': 25e9, 'rows written': 5e7 }, freeDay = { requests: 1e5, 'GB-s': 13e3, 'rows read': 5e6, 'rows written': 1e5 };
const estimate = Object.fromEntries(results.map(({ students, rows }) => {
  const sum = key => rows.reduce((total, row) => total + (lesson[row.name] ?? 0) * row[key], 0), relay = rows.some(row => row.name.startsWith('Team Survival'));
  // 20 incoming messages count as one request. A relay keeps its room awake. Otherwise only the work itself counts.
  const use = { requests: sum('http') + sum('in') / 20 + sum('alarms'), 'GB-s': 0.128 * ((relay ? 300 : 0) + sum('cpuMs') / 1000), 'rows read': sum('rowsRead'), 'rows written': sum('rowsWritten') + sum('alarms') };
  const fit = allowance => Math.floor(Math.min(...Object.entries(use).map(([key, value]) => allowance[key] / value)));
  return [students + ' students', { ...Object.fromEntries(Object.entries(use).map(([key, value]) => [key, Math.round(value)])), 'MB out': Math.round(sum('outBytes') / 1e6), 'lessons a day, Free': fit(freeDay), 'lessons a month, Paid': fit(paidMonth) }];
}));
console.log('\nEstimate for a busy 45-minute lesson: 6 launches with a full reconnect each, 10 live notes, 2 live Challenges and a 5-minute relay'); console.table(estimate);
const file = path.resolve(here, options.json ?? '../dist/validation/class-scale.json'); mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify({ relaySeconds, range: options.range, results, estimate }, null, 1) + '\n'); console.log(`\n${file} · ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(0);
