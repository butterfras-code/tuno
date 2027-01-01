import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, openSync, closeSync, existsSync, readFileSync, readdirSync, writeFileSync, renameSync, realpathSync } from 'node:fs';
import { availableParallelism, tmpdir, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export const GLOBAL_RUNNERS = 6;
export const TASK_RUNNERS = 3;

// Each runner keeps about one core busy with a browser. A second thread on the same core adds
// little speed but delays timers and frames, which fails checks that depend on real time.
// Intel's efficiency cores do not count: a browser on one is slower, and a 14700K with 8 fast and 12 slow cores
// failed checks at 10 and 14 runners that passed at 8, and finished no sooner.
export function physicalCores(devices = '/sys/devices') {
  try {
    const fast = join(devices, 'cpu_core/cpus'); // Only on a processor with both kinds, as a list like 0-15.
    const ranges = existsSync(fast) ? readFileSync(fast, 'utf8').trim().split(',').map(range => range.split('-').map(Number)) : null;
    const counts = cpu => !ranges || ranges.some(([first, last = first]) => cpu >= first && cpu <= last);
    const cpus = readdirSync(join(devices, 'system/cpu')).filter(name => /^cpu\d+$/.test(name) && counts(Number(name.slice(3))));
    const cores = new Set(cpus.flatMap(cpu => {
      const siblings = join(devices, 'system/cpu', cpu, 'topology/thread_siblings_list');
      return existsSync(siblings) ? [readFileSync(siblings, 'utf8').trim()] : []; // Absent for an offline CPU.
    }));
    if (cores.size) return cores.size;
  } catch { /* No topology information: assume two threads per core. */ }
  return Math.ceil(availableParallelism() / 2);
}
export function releaseRunners({ threads, cores, memory }) {
  return Math.max(1, Math.min(14, cores, threads - 2, Math.floor(memory / (2 * 1024 ** 3))));
}
export const RELEASE_RUNNERS = releaseRunners({ threads: availableParallelism(), cores: physicalCores(), memory: totalmem() });
// Room for both engines of one exclusive suite at once.
export const PAIR_ENGINES = availableParallelism() >= 14 && totalmem() >= 24 * 1024 ** 3;
const commandRunner = fileURLToPath(new URL('./verification-command.mjs', import.meta.url));
const pairRunner = fileURLToPath(new URL('./verification-pair.mjs', import.meta.url));
// Always the same folder. A task with its own TMPDIR must still take turns with every other one.
export const defaultPool = join(existsSync('/tmp') ? '/tmp' : tmpdir(), `tuno-verification-v1-${process.getuid?.() ?? 'user'}`);
const contention = 200;

export function requireLocks() {
  if (process.platform === 'win32') throw Error('Verification requires util-linux flock (use Linux/WSL). App builds do not require flock.');
  try { execFileSync('flock', ['--version'], { stdio: 'ignore' }); }
  catch { throw Error('Verification requires util-linux flock on PATH. Install it before running verify/test:browser.'); }
}

export function writeReport(path, value) {
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n');
  renameSync(temporary, path);
}

// One process group per command, so cancellation reaches npm, Node and children.
function launch(command, args, { cwd, env, output, signal, timeoutMs = 900_000 } = {}) {
  return new Promise(resolveResult => {
    if (signal?.aborted) return resolveResult({ code: null, cancelled: true });
    const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', output ?? 'inherit', output ?? 'inherit'] });
    let cancelled = false, timedOut = false, escalation;
    const kill = sig => { try { process.kill(-child.pid, sig); } catch (error) { if (error.code !== 'ESRCH') throw error; } };
    const stop = () => { kill('SIGTERM'); escalation ??= setTimeout(() => kill('SIGKILL'), 1000); };
    const abort = () => { cancelled = true; stop(); };
    signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
    child.once('error', error => finish({ code: null, error: error.message }));
    child.once('close', (code, childSignal) => finish({ code, signal: childSignal }));
    let finished = false;
    function finish(result) {
      if (finished) return; finished = true;
      clearTimeout(timer);
      // Keep escalation alive after the wrapper exits: its descendants may still run.
      signal?.removeEventListener('abort', abort);
      resolveResult({ ...result, cancelled, timedOut });
    }
  });
}

// flock releases locks even after a killed process. Never unlink lock files:
// replacing their inode would create a second independent pool.
export class VerificationPool {
  constructor({ directory = defaultPool, cwd = process.cwd(), signal, timeoutMs = 900_000, slots = GLOBAL_RUNNERS } = {}) {
    this.slots = slots;
    this.directory = directory; this.cwd = cwd; this.signal = signal; this.timeoutMs = timeoutMs;
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  }
  async run(job, log, marker, preferredSlot) {
    const queuedAt = Date.now();
    const fd = openSync(log, 'a');
    let outcome;
    try {
      let offset = preferredSlot ?? Math.floor(Math.random() * this.slots);
      do {
        if (this.signal?.aborted) return { result: 'cancelled', elapsedMs: 0, waitMs: Date.now() - queuedAt, log };
        const slot = offset++ % this.slots;
        outcome = await launch(process.execPath, [commandRunner, this.directory, job.exclusive ? 'exclusive' : String(slot), String(this.timeoutMs), marker, job.command, ...job.args], {
          cwd: this.cwd, env: { ...process.env, ...job.env }, output: fd, signal: this.signal,
          // Execution timeout starts inside the wrapper, after acquiring leases.
          timeoutMs: 24 * 60 * 60 * 1000,
        });
        if (outcome.code !== contention || existsSync(marker)) break;
        await delay(40, undefined, { signal: this.signal }).catch(() => {});
      } while (!this.signal?.aborted);
      const startedAt = existsSync(marker) ? JSON.parse(readFileSync(marker, 'utf8')).startedAt : Date.now();
      return {
        result: outcome.cancelled || this.signal?.aborted ? 'cancelled' : outcome.code === 0 ? 'passed' : 'failed',
        exitCode: outcome.code, signal: outcome.signal, error: outcome.error, timedOut: outcome.timedOut || existsSync(`${marker}.timeout`),
        elapsedMs: Date.now() - startedAt, waitMs: startedAt - queuedAt, log,
      };
    } finally { closeSync(fd); }
  }
}

export async function runJobs(jobs, { directory, pool = new VerificationPool(), workers = TASK_RUNNERS, evidence, onUpdate = () => {}, progress = console.log } = {}) {
  if (!Number.isInteger(workers) || workers < 1 || workers > pool.slots) throw Error(`Workers must be 1–${pool.slots}`);
  mkdirSync(directory, { recursive: true });
  const results = jobs.map(job => ({ check: job.check, ...(job.engine ? { engine: job.engine, file: job.file } : {}), exclusive: Boolean(job.exclusive), result: 'pending' }));
  jobs.forEach((job, index) => {
    const { pass, failures } = evidence?.find(job) ?? {};
    if (failures) results[index].earlierFailures = failures;
    if (pass) Object.assign(results[index], { result: 'passed', elapsedMs: 0, waitMs: 0, log: pass.log,
      reused: { passedAt: new Date(pass.finishedAt).toISOString(), revision: pass.revision, elapsedMs: pass.elapsedMs } });
  });
  const waiting = index => !results[index].reused;
  onUpdate(results);
  function prefix(index) {
    const name = jobs[index].check.replace(/[^a-zA-Z0-9_.-]/g, '-');
    return join(directory, `${String(index + 1).padStart(3, '0')}-${name}`);
  }
  async function run(indices, preferredSlot) {
    const base = prefix(indices[0]);
    const paired = indices.length === 2;
    const report = base + '.pair.json';
    for (const index of indices) results[index].result = 'queued';
    onUpdate(results);
    let outcomes;
    const traced = index => ({ ...jobs[index], env: { ...jobs[index].env, ...evidence?.env(prefix(index) + '.trace') } });
    try {
      const job = paired ? {
        exclusive: true, command: process.execPath,
        args: [pairRunner, report, ...indices.map(i => JSON.stringify({ ...traced(i), log: prefix(i) + '.log' }))],
      } : traced(indices[0]);
      const log = base + (paired ? '.pair.log' : '.log');
      const outcome = await pool.run(job, log, base + '.started.json', preferredSlot);
      if (paired && outcome.result === 'passed') {
        const children = JSON.parse(readFileSync(report, 'utf8'));
        if (children.length !== indices.length) throw Error('Incomplete browser pair report');
        outcomes = children.map(child => ({ ...child, waitMs: outcome.waitMs, timedOut: false }));
      } else outcomes = indices.map(() => outcome);
    } catch (error) {
      outcomes = indices.map(i => ({ result: 'failed', error: error.message, elapsedMs: 0, waitMs: 0, log: prefix(i) + '.log' }));
    }
    indices.forEach((index, i) => {
      const result = outcomes[i];
      Object.assign(results[index], result); onUpdate(results);
      evidence?.save(jobs[index], result, prefix(index) + '.trace');
      progress(`${results.filter(r => !['pending', 'queued'].includes(r.result)).length}/${jobs.length} ${jobs[index].check}: ${result.result} (${(result.elapsedMs / 1000).toFixed(1)}s; waited ${(result.waitMs / 1000).toFixed(1)}s)`);
    });
  }
  async function share(pending) {
    await Promise.all(Array.from({ length: Math.min(workers, pending.length) }, async (_, slot) => {
      while (pending.length) await run([pending.shift()], slot);
    }));
  }
  // The checks closest to a change answer soonest when they do not wait for the ones that must run alone.
  const early = job => Boolean(job.first && !job.exclusive);
  await share(jobs.flatMap((job, i) => early(job) && waiting(i) ? [i] : []));
  // Both engines of a designated suite can share one exclusive lease. No
  // other suite or worktree can start until both have exited.
  const isolated = jobs.flatMap((job, i) => job.exclusive && waiting(i) ? [i] : []).sort((a, b) => Boolean(jobs[b].first) - Boolean(jobs[a].first));
  while (isolated.length) {
    const first = isolated.shift();
    const group = jobs[first].pair;
    const peer = group && workers >= 2 ? isolated.findIndex(i => jobs[i].pair === group) : -1;
    await run(peer < 0 ? [first] : [first, isolated.splice(peer, 1)[0]]);
  }
  await share(jobs.flatMap((job, i) => job.exclusive || early(job) || !waiting(i) ? [] : [i]));
  return results;
}

export function createRun(kind) {
  const directory = resolve('.verification-runs', `${new Date().toISOString().replaceAll(':', '-')}-${kind}-${randomUUID().slice(0, 8)}`);
  mkdirSync(directory, { recursive: true });
  return directory;
}

// Guard a checkout before any build can delete dist or two suites overwrite the
// same screenshots. Different worktrees have different locks but share slots.
export async function withCheckoutLock(main) {
  requireLocks();
  const cwd = realpathSync(process.cwd());
  if (process.env.TUNO_VERIFICATION_CHECKOUT === cwd) {
    delete process.env.TUNO_VERIFICATION_CHECKOUT;
    const controller = new AbortController();
    const abort = () => controller.abort();
    process.on('SIGINT', abort); process.on('SIGTERM', abort);
    try { await main(controller.signal); }
    finally { process.off('SIGINT', abort); process.off('SIGTERM', abort); if (controller.signal.aborted) process.exitCode = 130; }
    return;
  }
  mkdirSync(defaultPool, { recursive: true, mode: 0o700 });
  const lock = join(defaultPool, `checkout-${createHash('sha256').update(cwd).digest('hex')}.lock`);
  const controller = new AbortController();
  const abort = () => controller.abort();
  process.on('SIGINT', abort); process.on('SIGTERM', abort);
  try {
    const outcome = await launch('flock', ['--exclusive', '--nonblock', '--conflict-exit-code', String(contention), lock, process.execPath, ...process.argv.slice(1)], {
      env: { ...process.env, TUNO_VERIFICATION_CHECKOUT: cwd }, signal: controller.signal, timeoutMs: 24 * 60 * 60 * 1000,
    });
    if (outcome.code === contention) console.error('Another verification is using this checkout. Use a separate worktree or wait for it to finish.');
    process.exitCode = outcome.cancelled ? 130 : outcome.code ?? 1;
  } finally { process.off('SIGINT', abort); process.off('SIGTERM', abort); }
}
