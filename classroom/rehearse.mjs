// Runs class rehearsals against class servers on this machine, a few side by side. Each has its own server.
//
//   npm run build:official
//   npm ci --prefix classroom
//   node classroom/rehearse.mjs [words from a rehearsal's name ...]
//
// Never contacts a hosted room: it starts its own server and drops CLASSROOM_URL.
import { spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const home = 8787;
// These only know that port, so they share the first server.
const homeOnly = new Set(['hot-dog-browser-test.mjs --band', 'survival-lifecycle-test.mjs', 'survival-bell-test.mjs']);
// Two processors for each: a rehearsal is several browsers and a server.
const lanes = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
const limit = 8 * 60_000; // One rehearsal plays a real five-minute round.

// Slowest first, so the long ones do not finish last.
export const rehearsals = [
  'survival-bell-test.mjs',
  'class-actions-test.mjs',
  'seasonal-contrast-browser-test.mjs',
  'continued-practice-browser-test.mjs turns',
  'continued-practice-browser-test.mjs recovery',
  'continued-practice-browser-test.mjs lessons',
  'continued-practice-browser-test.mjs sole',
  'continued-practice-browser-test.mjs out',
  'refinement-test.mjs',
  'continued-practice-browser-test.mjs handoff',
  'suite-browser-test.mjs',
  'continued-practice-browser-test.mjs methods',
  'continued-practice-browser-test.mjs hands',
  'continued-practice-browser-test.mjs held',
  'continued-practice-browser-test.mjs inputs',
  'hot-dog-browser-test.mjs',
  'mixed-version-rehearsal.mjs --previous 82e9a5ab3a625404ace68cc2cfcba1c9fe3af023',
  'survival-lifecycle-test.mjs',
  'continued-practice-browser-test.mjs traffic',
  'teacher-clarity-browser-test.mjs',
  'continued-practice-browser-test.mjs ending',
  'teacher-ux-browser-test.mjs',
  'lesson-browser-test.mjs',
  'receipt-browser-test.mjs',
  'roster-browser-test.mjs',
  'watch-browser-test.mjs',
  'waiting-practice-browser-test.mjs',
  'update-recovery-browser-test.mjs',
  'browser-test.mjs',
  'rhythm-craft-browser-test.mjs',
  'student-practice-browser-test.mjs',
  'hot-dog-browser-test.mjs --band',
  'uncommon-range-browser-test.mjs',
  'teacher-input-browser-test.mjs',
  'leave-browser-test.mjs',
  'lesson-matrix-test.mjs',
  'entry-browser-test.mjs',
  'teacher-back-browser-test.mjs',
  'shared-shell-browser-test.mjs',
  'projector-lobby-browser-test.mjs',
  'round-readiness-browser-test.mjs',
  'time-signature-browser-test.mjs',
  'collection-range-browser-test.mjs',
  'tug-class-browser-test.mjs',
  'lesson-survival-test.mjs',
  'practice-invitation-browser-test.mjs',
  'hand-browser-test.mjs',
  'board-browser-test.mjs',
  'submission-smoke.mjs',
  'doghouse-staff-browser-test.mjs',
];

const freePort = () => new Promise(resolve => { const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); }); });
const listening = port => new Promise(resolve => {
  const socket = connect({ port, host: '127.0.0.1' });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

const { CLASSROOM_URL, EXPECTED_REVISION, CLOUDFLARE_API_TOKEN, ...env } = process.env;
const children = new Set();
let state;
function start(command, args, options) {
  // Each command gets its own process group, so its browsers and servers stop with it.
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, ...options });
  children.add(child);
  child.stop = signal => { try { process.kill(-child.pid, signal); } catch { /* Already gone. */ } };
  return child;
}

async function rehearse(name, port, folder) {
  const [file, ...args] = name.split(' ');
  const log = path.join(folder, name.replace(/[^a-z0-9.-]+/gi, '-') + '.log');
  const output = createWriteStream(log);
  const started = Date.now();
  const child = start(process.execPath, ['classroom/' + file, ...args], { cwd: root, env: { ...env, CLASSROOM_URL: `http://${name.endsWith('--band') ? '127.0.0.1' : 'localhost'}:${port}` } });
  let tail = '', timedOut = false;
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output.write(data); tail = (tail + data).slice(-8000); });
  const timer = setTimeout(() => { timedOut = true; child.stop('SIGKILL'); }, limit);
  const code = await new Promise(resolve => { child.once('error', () => resolve(1)); child.once('close', resolve); });
  clearTimeout(timer); child.stop('SIGKILL'); children.delete(child); output.end();
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const result = timedOut ? 'timed out' : code === 0 ? 'passed' : 'failed';
  console.log(`${result.padEnd(9)} ${String(seconds).padStart(6)}s  ${name}`);
  if (result !== 'passed') console.log(tail.replace(/^/gm, '    '));
  return { name, result, seconds };
}

async function classServer(port, folder, state) {
  const server = start('./node_modules/.bin/wrangler', ['dev', '--assets', '../dist/hosted', '--port', String(port), '--inspector-port', '0', '--persist-to', path.join(state, String(port))], { cwd: path.join(root, 'classroom') });
  const log = path.join(folder, `class-server-${port}.log`);
  writeFileSync(log, '');
  for (const stream of [server.stdout, server.stderr]) stream.on('data', data => appendFileSync(log, data));
  for (let i = 0; !await listening(port); i++) {
    if (i > 240 || server.exitCode !== null) throw Error(`The class server did not start. See ${log}`);
    await delay(250);
  }
}

async function main(args) {
  const { positionals: words } = parseArgs({ args, allowPositionals: true });
  const chosen = words.length ? rehearsals.filter(name => words.some(word => name.includes(word))) : rehearsals;
  if (!chosen.length) throw Error('No rehearsal has that name.');
  if (!existsSync(path.join(root, 'dist/hosted'))) throw Error('Run npm run build:official first.');
  if (await listening(home)) throw Error(`Port ${home} is in use. Stop the other class server first.`);
  const folder = path.join(root, 'dist/validation/rehearsals');
  mkdirSync(folder, { recursive: true });
  state = mkdtempSync(path.join(tmpdir(), 'tuno-class-'));
  const started = Date.now(), results = [];
  const queue = chosen.filter(name => !homeOnly.has(name)), atHome = chosen.filter(name => homeOnly.has(name));
  try {
    const ports = [home];
    while (ports.length < Math.min(lanes, chosen.length)) { const port = await freePort(); if (!ports.includes(port)) ports.push(port); }
    await Promise.all(ports.map(port => classServer(port, folder, state)));
    await Promise.all(ports.map(async port => {
      for (let name; (name = (port === home && atHome.shift()) || queue.shift());) results.push(await rehearse(name, port, folder));
    }));
  } finally {
    for (const child of children) child.stop('SIGKILL');
    await delay(200);
    rmSync(state, { recursive: true, force: true });
    writeFileSync(path.join(folder, 'summary.json'), JSON.stringify(results, null, 2) + '\n');
  }
  const bad = results.filter(item => item.result !== 'passed');
  console.log(`${results.length - bad.length} of ${chosen.length} rehearsals passed in ${Math.round((Date.now() - started) / 1000)}s, ${lanes} at a time.`);
  if (bad.length || results.length !== chosen.length) { console.log(`Did not pass: ${bad.map(item => item.name).join(', ')}`); process.exitCode = 1; }
}

if (import.meta.main) {
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { for (const child of children) child.stop('SIGKILL'); if (state) rmSync(state, { recursive: true, force: true, maxRetries: 5 }); process.exit(130); });
  await main(process.argv.slice(2));
}
