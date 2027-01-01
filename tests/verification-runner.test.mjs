import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { readdirSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { runJobs, VerificationPool, TASK_RUNNERS, GLOBAL_RUNNERS, physicalCores, releaseRunners, requireLocks, defaultPool } from '../scripts/verification-runner.mjs';
import { shard } from '../scripts/shard.mjs';
import { browserChecks } from '../scripts/browser-checks.mjs';
import { selectedBrowserPlan, browserJobs, releaseBrowserJobs, releaseShards } from '../scripts/verification-browser.mjs';

requireLocks();
const fixture = fileURLToPath(new URL('./fixtures/verification-task.mjs', import.meta.url));
function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'tuno-runner-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, pool: join(root, 'pool'), events: join(root, 'events.jsonl') };
}
function events(path) { return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line)) : []; }
function job(env, task, index, { duration = 180, fail = false, exclusive = false, ignoreTermination = false, releaseFile } = {}) {
  const id = `${task}-${index}`;
  return { check: id, exclusive, command: process.execPath, args: ['-e', `
    const {appendFileSync,existsSync}=require('node:fs');
    const emit=phase=>appendFileSync(${JSON.stringify(env.events)},JSON.stringify({phase,id:${JSON.stringify(id)},task:${JSON.stringify(task)},exclusive:${exclusive},pid:process.pid})+'\\n');
    if (${ignoreTermination}) process.on('SIGTERM',()=>{});
    emit('start');
    const end=()=>{emit('end');process.exitCode=${fail ? 7 : 0};};
    const releaseFile=${JSON.stringify(releaseFile) || 'undefined'};
    if(releaseFile) { const timer=setInterval(()=>{if(existsSync(releaseFile)){clearInterval(timer);end();}},10); }
    else setTimeout(end,${duration});
  `] };
}
function task(env, name, jobs, extra = {}) {
  const directory = join(env.root, name); mkdirSync(directory);
  const config = { directory, pool: env.pool, jobs, report: join(directory, 'result.json'), ...extra };
  const path = join(directory, 'config.json'); writeFileSync(path, JSON.stringify(config));
  const child = spawn(process.execPath, [fixture, path], { cwd: directory, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', d => output += d); child.stderr.on('data', d => output += d);
  const done = new Promise(resolve => child.on('close', (code, signal) => resolve({ code, signal, output })));
  return { child, done, config };
}
async function waitFor(predicate) {
  for (let i = 0; i < 200; i++) { if (predicate()) return; await delay(20); }
  throw Error('Timed out waiting for fixture');
}
function measure(rows) {
  const active = new Map(); let maximum = 0;
  for (const row of rows) {
    if (row.phase === 'start') {
      active.set(row.id, row); maximum = Math.max(maximum, active.size);
      assert.ok(active.size <= GLOBAL_RUNNERS, 'global budget');
      for (const task of new Set([...active.values()].map(r => r.task))) assert.ok([...active.values()].filter(r => r.task === task).length <= TASK_RUNNERS, 'per-task budget');
      if ([...active.values()].some(r => r.exclusive)) assert.equal(active.size, 1, 'exclusive check overlaps another task');
    } else assert.ok(active.delete(row.id));
  }
  assert.equal(active.size, 0); return maximum;
}

test('three independent processes share six slots and each task stays within three', { timeout: 15000 }, async t => {
  const env = setup(t);
  const releaseFile = join(env.root, 'release');
  const tasks = ['a', 'b', 'c'].map(name => task(env, name, Array.from({ length: 6 }, (_, i) => job(env, name, i, { releaseFile }))));
  try { await waitFor(() => events(env.events).length >= 6); }
  finally { writeFileSync(releaseFile, 'go'); }
  const outcomes = await Promise.all(tasks.map(x => x.done));
  for (const outcome of outcomes) assert.equal(outcome.code, 0, outcome.output);
  assert.equal(measure(events(env.events)), 6, 'pool can be fully utilized');
  assert.equal(events(env.events).length, 36);
});

test('an exclusive waiter blocks new admissions while existing jobs drain', { timeout: 15000 }, async t => {
  const env = setup(t); const releaseFile = join(env.root, 'release');
  const first = task(env, 'normal', Array.from({ length: 3 }, (_, i) => job(env, 'normal', i, { releaseFile })));
  await waitFor(() => events(env.events).length >= 3);
  const second = task(env, 'exclusive', [job(env, 'exclusive', 0, { exclusive: true })]);
  try { await waitFor(() => existsSync(join(second.config.directory, '001-exclusive-0.started.json.waiting'))); }
  finally { writeFileSync(releaseFile, 'go'); }
  const third = task(env, 'late', [job(env, 'late', 0)]);
  for (const running of [first, second, third]) assert.equal((await running.done).code, 0);
  const rows = events(env.events); measure(rows);
  assert.ok(rows.findIndex(r => r.id === 'late-0' && r.phase === 'start') > rows.findIndex(r => r.id === 'exclusive-0' && r.phase === 'end'));
});

test('all failures are collected with separate logs and incremental results', async t => {
  const env = setup(t); const updates = [];
  const jobs = [job(env, 'failures', 0, { fail: true }), job(env, 'failures', 1), { check: 'missing executable', command: '/no/such/tuno-executable', args: [] }, { check: 'exit 200', command: process.execPath, args: ['-e', 'process.exit(200)'] }];
  const result = await runJobs(jobs, { directory: join(env.root, 'run'), pool: new VerificationPool({ directory: env.pool }), progress: () => {}, onUpdate: r => updates.push(structuredClone(r)) });
  assert.deepEqual(result.map(r => r.result), ['failed', 'passed', 'failed', 'failed']);
  assert.deepEqual(result.map(r => r.exitCode), [7, 0, 127, 200]);
  assert.equal(new Set(result.map(r => r.log)).size, 4);
  assert.ok(result.every(r => existsSync(r.log)));
  assert.ok(updates.some(r => r.some(x => x.result === 'failed') && r.some(x => x.result === 'pending' || x.result === 'queued')));
});

test('cancellation terminates children, reports pending jobs and releases locks', { timeout: 15000 }, async t => {
  const env = setup(t);
  const running = task(env, 'cancel', Array.from({ length: 5 }, (_, i) => job(env, 'cancel', i, { duration: 10000 })));
  await waitFor(() => events(env.events).length >= 3);
  const pids = events(env.events).map(r => r.pid);
  running.child.kill('SIGTERM');
  assert.equal((await running.done).code, 1);
  const result = JSON.parse(readFileSync(running.config.report));
  assert.equal(result.length, 5); assert.ok(result.every(r => r.result === 'cancelled'));
  await delay(1100);
  for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  const next = task(env, 'after-cancel', [job(env, 'after-cancel', 0, { exclusive: true })]);
  assert.equal((await next.done).code, 0);
});


test('a child ignoring TERM retains its lease until forced termination', { timeout: 15000 }, async t => {
  const env = setup(t);
  const first = task(env, 'stubborn', [job(env, 'stubborn', 0, { duration: 10000, ignoreTermination: true })]);
  await waitFor(() => events(env.events).length === 1);
  const pid = events(env.events)[0].pid;
  first.child.kill('SIGTERM');
  const second = task(env, 'after-stubborn', [{
    check: 'exclusive after stubborn child', exclusive: true,
    command: process.execPath, args: ['-e', `try { process.kill(${pid}, 0); process.exit(9); } catch(e) { if(e.code !== 'ESRCH') throw e; }`],
  }]);
  assert.equal((await first.done).code, 1);
  assert.equal((await second.done).code, 0, 'exclusive job started while a terminated child still ran');
});

test('killing a scheduler does not free the slots of its still-running children', { timeout: 15000 }, async t => {
  const env = setup(t);
  const first = task(env, 'killed', Array.from({ length: 3 }, (_, i) => job(env, 'killed', i, { duration: 700 })));
  await waitFor(() => events(env.events).length >= 3);
  first.child.kill('SIGKILL'); await first.done;
  const second = task(env, 'survivor', [job(env, 'survivor', 0, { exclusive: true })]);
  assert.equal((await second.done).code, 0);
  measure(events(env.events));
});

test('timeouts fail a check and release its lease', { timeout: 15000 }, async t => {
  const env = setup(t);
  const first = task(env, 'timeout', [job(env, 'timeout', 0, { duration: 10000 })], { timeoutMs: 150 });
  assert.equal((await first.done).code, 1);
  const result = JSON.parse(readFileSync(first.config.report)); assert.equal(result[0].timedOut, true); assert.equal(result[0].result, 'failed');
  const second = task(env, 'after-timeout', [job(env, 'after-timeout', 0, { exclusive: true })]);
  assert.equal((await second.done).code, 0);
});

test('same-checkout guard refuses a second verification before it writes artifacts', { timeout: 15000 }, async t => {
  const env = setup(t); const directory = join(env.root, 'checkout'); mkdirSync(directory);
  const ready = join(directory, 'ready'); const config = join(directory, 'config.json'); writeFileSync(config, JSON.stringify({ checkout: true, ready }));
  const launch = () => { const child = spawn(process.execPath, [fixture, config], { cwd: directory, stdio: 'ignore' }); return new Promise(resolve => child.on('exit', resolve)); };
  const first = launch(); await waitFor(() => existsSync(ready));
  assert.equal(await launch(), 200); assert.equal(await first, 0);
  assert.equal(await launch(), 0, 'lock can be reacquired');
});

test('focused selection is explicit, validates typos, and keeps sensitive checks isolated', () => {
  const expected = browserChecks.filter(check => check.status === 'active')
    .flatMap(({ file, engines }) => engines.map(engine => `${engine}: ${file}`));
  const { plan, fresh, focused } = selectedBrowserPlan([], {});
  assert.equal(focused, false);
  assert.equal(fresh, false);
  assert.deepEqual(plan.map(({ engine, file }) => `${engine}: ${file}`).sort(), expected.sort());
  const freshOnly = selectedBrowserPlan(['--fresh'], {});
  assert.equal(freshOnly.fresh, true);
  assert.equal(freshOnly.focused, false);
  const freshFocused = selectedBrowserPlan(['--build', '--fresh', '--engine', 'chromium', '--check', 'site-browser-check.mjs'], {});
  assert.equal(freshFocused.build, true);
  assert.equal(freshFocused.fresh, true);
  assert.equal(freshFocused.focused, true);
  assert.deepEqual(freshFocused.plan, [{ engine: 'chromium', file: 'site-browser-check.mjs' }]);
  assert.deepEqual(selectedBrowserPlan(['--check', 'ollie-browser-check.mjs'], {}).plan.map(job => job.engine), ['chromium', 'firefox']);
  assert.deepEqual(selectedBrowserPlan(['--check', 'board-browser-check.mjs'], {}).plan.map(job => job.engine), ['chromium', 'firefox']);
  assert.deepEqual(selectedBrowserPlan(['--check', 'board-day-browser-check.mjs'], {}).plan.map(job => job.engine), ['chromium', 'firefox']);
  assert.deepEqual(selectedBrowserPlan(['--check', 'board-spatial-browser-check.mjs'], {}).plan.map(job => job.engine), ['chromium', 'firefox']);
  const selection = selectedBrowserPlan(['--check', 'notes-fingering-browser-check.mjs', '--engine', 'firefox'], {});
  assert.equal(selection.focused, true); assert.equal(selection.plan.length, 1);
  const both = selectedBrowserPlan(['--engine', 'chromium', '--check', 'site-browser-check.mjs', '--check', 'board-browser-check.mjs', '--also-firefox', 'board-browser-check.mjs'], {}).plan;
  assert.deepEqual(both.map(job => `${job.engine} ${job.file}`).sort(), ['chromium board-browser-check.mjs', 'chromium site-browser-check.mjs', 'firefox board-browser-check.mjs']);
  assert.throws(() => selectedBrowserPlan(['--check', 'typo'], {}), /Unknown/);
  assert.throws(() => selectedBrowserPlan(['--engine', 'webkit'], {}), /Unsupported/);
  assert.throws(() => selectedBrowserPlan(['--check'], {}), /Missing/);
  for (const file of ['performance-check.mjs', 'animation-browser-check.mjs', 'browser-check.mjs', 'mic-lab-browser-check.mjs']) assert.ok(browserJobs().filter(j => j.file === file).every(j => j.exclusive));
});

test('release schedules every browser check and each split section exactly once', () => {
  const plan = selectedBrowserPlan([], {}).plan;
  const jobs = releaseBrowserJobs(plan);
  const splitSections = {
    'notes-fingering-browser-check.mjs': ['shared', 'horn-f', 'trumpet-bb', 'euphonium', 'violin'],
    'notes-viewport-browser-check.mjs': ['Practice', 'Challenge', 'Pass and Play', 'Side by Side', 'Head to Head', 'display'],
  };
  assert.equal(new Set(jobs.map(job => job.check)).size, jobs.length);
  for (const { engine, file } of plan) {
    const scheduled = jobs.filter(job => job.engine === engine && job.file === file);
    const parts = releaseShards[file];
    if (parts) {
      assert.deepEqual(scheduled.map(job => job.env.TUNO_SHARD).sort(), Array.from({ length: parts }, (_, i) => `${i + 1}/${parts}`));
      // A check that ignored its part would only do the same work several times over.
      assert.match(readFileSync(new URL(`../scripts/${file}`, import.meta.url), 'utf8'), /mine/);
      continue;
    }
    const expected = splitSections[file] ?? [undefined];
    assert.deepEqual(scheduled.map(job => job.args[1]), expected, `${engine}: ${file}`);
  }
});

test('release rejects local browser overrides before creating a run and browser-only runs mark them focused', async t => {
  const { root } = setup(t);
  const verify = fileURLToPath(new URL('../scripts/verify.mjs', import.meta.url));
  for (const [name, value] of Object.entries({
    COUNT_WRITING_URL: 'http://localhost/example',
    TUNO_FINGERING_INSTRUMENTS: 'violin',
    TUNO_FINGERING_FIXTURE_ONLY: '1',
  })) {
    assert.equal(selectedBrowserPlan([], { [name]: value }).focused, true);
    const child = spawn(process.execPath, [verify], { cwd: root, env: { ...process.env, [name]: value }, stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', data => { stderr += data; });
    const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    assert.equal(code, 1, stderr);
    assert.match(stderr, new RegExp(name));
    assert.equal(existsSync(join(root, '.verification-runs')), false);
  }
});

test('only designated release suites pair engines and keep the exclusive lock', () => {
  const jobs = releaseBrowserJobs(undefined, { pairEngines: true });
  assert.deepEqual(jobs.map(({ pair, ...job }) => job), releaseBrowserJobs());
  const paired = jobs.filter(job => job.pair);
  assert.equal(paired.length, 14);
  for (const file of ['browser-check.mjs', 'animation-browser-check.mjs', 'audio-render-check.mjs', 'performance-follow-browser-check.mjs', 'mic-lab-browser-check.mjs', 'rhythm-delay-browser-check.mjs', 'rhythm-craft-perform-browser-check.mjs']) {
    const group = paired.filter(job => job.pair === file);
    assert.ok(group.every(job => job.exclusive && job.file === file));
    assert.deepEqual(group.map(job => job.engine).sort(), ['chromium', 'firefox']);
  }
});

test('a failed peer keeps its own exit status and log while the other engine completes', async t => {
  const env = setup(t);
  const releaseFile = join(env.root, 'release');
  const jobs = [0, 1].map(i => ({
    ...job(env, 'pair', i, { exclusive: true, fail: i === 0, releaseFile }), pair: 'suite',
  }));
  const options = { pool: new VerificationPool({ directory: env.pool }), progress: () => {} };
  const pair = runJobs(jobs, { ...options, directory: join(env.root, 'pair') });
  try {
    await waitFor(() => events(env.events).length === 2);
    const other = runJobs([job(env, 'other', 0)], { ...options, directory: join(env.root, 'other') });
    await delay(150);
    assert.equal(events(env.events).length, 2);
    writeFileSync(releaseFile, 'go');
    assert.equal((await other)[0].result, 'passed');
  } finally { writeFileSync(releaseFile, 'go'); }
  const results = await pair;
  assert.deepEqual(results.map(r => r.result), ['failed', 'passed']);
  assert.deepEqual(results.map(r => r.exitCode), [7, 0]);
  assert.notEqual(results[0].log, results[1].log);
  assert.ok(results.every(r => existsSync(r.log)));
  assert.equal(events(env.events)[4].task, 'other');
});

test('paired checks honour cancellation and still report the pending queue', async t => {
  const env = setup(t);
  const controller = new AbortController();
  const pool = new VerificationPool({ directory: env.pool, signal: controller.signal });
  const jobs = [0, 1].map(i => ({
    ...job(env, 'pair', i, { exclusive: true, duration: 10000 }), pair: 'suite',
  }));
  const running = runJobs([...jobs, job(env, 'later', 0)], {
    directory: join(env.root, 'run'), pool, progress: () => {},
  });
  try { await waitFor(() => events(env.events).length === 2); }
  finally { controller.abort(); }
  const results = await running;
  assert.deepEqual(results.map(r => r.result), ['cancelled', 'cancelled', 'cancelled']);
  assert.deepEqual(events(env.events).map(e => e.task), ['pair', 'pair']);
});

test('the parts of a split check hold every scene exactly once', () => {
  const scenes = Array.from({ length: 11 }, (_, i) => i);
  const parts = [1, 2, 3].map(part => { const { mine } = shard(`${part}/3`); return scenes.filter(mine); });
  assert.deepEqual(parts.flat().sort((a, b) => a - b), scenes);
  assert.deepEqual(scenes.filter(shard('1/1').mine), scenes);
  for (const wrong of ['0/3', '4/3', 'x', '1']) assert.throws(() => shard(wrong), /TUNO_SHARD/);
});

test('a task with its own temporary folder still shares the same queue', { skip: !existsSync('/tmp') }, async () => {
  const child = spawn(process.execPath, ['--input-type=module', '-e', `import { defaultPool } from ${JSON.stringify(new URL('../scripts/verification-runner.mjs', import.meta.url).href)}; console.log(defaultPool)`], { env: { ...process.env, TMPDIR: '/var/tmp' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let output = ''; child.stdout.on('data', data => output += data);
  await new Promise(resolve => child.on('close', resolve));
  assert.equal(output.trim(), defaultPool);
});

test('all independent timing cases run even if one fails', async () => {
  const { runIsolatedCases } = await import('../scripts/test-browsers.mjs');
  const seen = [];
  await assert.rejects(runIsolatedCases([1, 2, 3, 4, 5], async item => {
    seen.push(item);
    if (item === 1 || item === 3) throw Error('failed ' + item);
  }), error => error instanceof AggregateError && error.errors.length === 2);
  assert.deepEqual(seen.sort(), [1, 2, 3, 4, 5]);
});

test('release runners follow physical cores, then leave room for memory and small machines', () => {
  const GiB = 1024 ** 3;
  assert.equal(releaseRunners({ threads: 20, cores: 10, memory: 30.5 * GiB }), 10);
  assert.equal(releaseRunners({ threads: 16, cores: 8, memory: 32 * GiB }), 8);
  assert.equal(releaseRunners({ threads: 64, cores: 32, memory: 128 * GiB }), 14);
  assert.equal(releaseRunners({ threads: 16, cores: 8, memory: 8 * GiB }), 4);
  assert.equal(releaseRunners({ threads: 4, cores: 4, memory: 16 * GiB }), 2);
  assert.equal(releaseRunners({ threads: 2, cores: 1, memory: 4 * GiB }), 1);
});

test('slow cores do not count as room for another browser', t => {
  const devices = mkdtempSync(join(tmpdir(), 'tuno-cores-'));
  t.after(() => rmSync(devices, { recursive: true, force: true }));
  // Two fast cores with two threads each, then three slow ones.
  for (const [cpu, siblings] of ['0-1', '0-1', '2-3', '2-3', '4', '5', '6'].entries()) {
    const topology = join(devices, `system/cpu/cpu${cpu}/topology`);
    mkdirSync(topology, { recursive: true });
    writeFileSync(join(topology, 'thread_siblings_list'), siblings + '\n');
  }
  assert.equal(physicalCores(devices), 5, 'one kind of core');
  mkdirSync(join(devices, 'cpu_core'));
  for (const list of ['0-3', '0-1,2,3']) {
    writeFileSync(join(devices, 'cpu_core/cpus'), list + '\n');
    assert.equal(physicalCores(devices), 2, list);
  }
});

test('browser checks never give waitForFunction an async predicate, which it accepts without waiting', () => {
  const folders = ['../scripts/', '../classroom/'].map(path => fileURLToPath(new URL(path, import.meta.url)));
  const files = folders.flatMap(folder => readdirSync(folder, { recursive: true })
    .filter(name => /\.m?js$/.test(name) && !name.includes('node_modules')).map(name => join(folder, name)));
  assert.ok(files.length > 100);
  assert.deepEqual(files.filter(file => /waitForFunction\(\s*async\b/.test(readFileSync(file, 'utf8'))), [], 'Use waitForAsync from test-host.mjs');
});

test('the checks closest to a change run before the ones that must run alone', async t => {
  const env = setup(t);
  const jobs = [job(env, 'order', 'alone', { exclusive: true, duration: 20 }), job(env, 'order', 'other', { duration: 20 }), { ...job(env, 'order', 'close', { duration: 20 }), first: true }];
  const result = await runJobs(jobs, { directory: join(env.root, 'run'), pool: new VerificationPool({ directory: env.pool }), progress: () => {} });
  assert.deepEqual(result.map(item => item.check), jobs.map(item => item.check));
  assert.deepEqual(events(env.events).filter(row => row.phase === 'start').map(row => row.id), ['order-close', 'order-alone', 'order-other']);
});
