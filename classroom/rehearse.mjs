// Runs class rehearsals against class servers on this machine, a few side by side. Each has its own server.
// The classroom workflow runs this before it deploys, and pull requests run it too.
//
//   npm run build:official
//   npm ci --prefix classroom
//   node classroom/rehearse.mjs [words from a rehearsal's name ...]
//   node classroom/rehearse.mjs --part 1 --parts 2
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

// Measured seconds, slowest first. They only help to share the work.
const seconds = {
  'survival-bell-test.mjs': 308,
  'class-actions-test.mjs': 105,
  'continued-practice-browser-test.mjs turns': 55,
  'continued-practice-browser-test.mjs recovery': 55,
  'continued-practice-browser-test.mjs lessons': 43,
  'continued-practice-browser-test.mjs sole': 42,
  'continued-practice-browser-test.mjs out': 40,
  'refinement-test.mjs': 40,
  'continued-practice-browser-test.mjs handoff': 39,
  'suite-browser-test.mjs': 39,
  'continued-practice-browser-test.mjs hands': 37,
  'continued-practice-browser-test.mjs held': 36,
  'continued-practice-browser-test.mjs inputs': 31,
  'hot-dog-browser-test.mjs': 31,
  'mixed-version-rehearsal.mjs': 30,
  'survival-lifecycle-test.mjs': 29,
  'continued-practice-browser-test.mjs traffic': 28,
  'teacher-clarity-browser-test.mjs': 26,
  'continued-practice-browser-test.mjs ending': 22,
  'teacher-ux-browser-test.mjs': 21,
  'lesson-browser-test.mjs': 20,
  'receipt-browser-test.mjs': 19,
  'roster-browser-test.mjs': 15,
  'waiting-practice-browser-test.mjs': 15,
  'update-recovery-browser-test.mjs': 15,
  'browser-test.mjs': 14,
  'rhythm-craft-browser-test.mjs': 14,
  'student-practice-browser-test.mjs': 13,
  'hot-dog-browser-test.mjs --band': 12,
  'uncommon-range-browser-test.mjs': 12,
  'teacher-input-browser-test.mjs': 10,
  'leave-browser-test.mjs': 10,
  'lesson-matrix-test.mjs': 9,
  'entry-browser-test.mjs': 8,
  'teacher-back-browser-test.mjs': 7,
  'shared-shell-browser-test.mjs': 7,
  'projector-lobby-browser-test.mjs': 6,
  'round-readiness-browser-test.mjs': 5,
  'collection-range-browser-test.mjs': 5,
  'lesson-survival-test.mjs': 4,
  'practice-invitation-browser-test.mjs': 4,
  'board-browser-test.mjs': 2,
  'submission-smoke.mjs': 1,
  'doghouse-staff-browser-test.mjs': 1,
};
export const rehearsals = Object.keys(seconds);

/** Every part as a list of names. Each goes to the part with the least work so far. */
export function rehearsalParts(count) {
  if (!Number.isInteger(count) || count < 1 || count > rehearsals.length) throw Error('Unknown number of parts.');
  const parts = Array.from({ length: count }, () => ({ names: [], seconds: 0 }));
  for (const name of rehearsals) {
    const part = parts.reduce((least, item) => item.seconds < least.seconds ? item : least);
    part.names.push(name); part.seconds += seconds[name];
  }
  return parts.map(part => part.names);
}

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
  const { values, positionals: words } = parseArgs({ args, allowPositionals: true, options: { part: { type: 'string', default: '1' }, parts: { type: 'string', default: '1' } } });
  const part = rehearsalParts(Number(values.parts))[Number(values.part) - 1];
  if (!part) throw Error(`There is no part ${values.part} of ${values.parts}.`);
  const chosen = words.length ? part.filter(name => words.some(word => name.includes(word))) : part;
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
