import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { RELEASE_RUNNERS } from '../verification-runner.mjs';
import { OUT_OF_TIME, PASSING_MINUTES } from './quick.mjs';
import { atomicWriteJson } from './store.mjs';

const MORE_RUNNERS = fileURLToPath(new URL('./more-runners.mjs', import.meta.url));
const QUICK = fileURLToPath(new URL('./quick.mjs', import.meta.url));
const CLASS_RELEASES = fileURLToPath(new URL('./class-releases.mjs', import.meta.url));
const STRIPPED_ENV_PREFIXES = ['TUNO_FINGERING_'];
const STRIPPED_ENV_KEYS = new Set([
  'TUNO_BROWSER',
  'TUNO_HOSTED',
  'TUNO_URL',
  'TUNO_VERIFICATION_CHECKOUT',
  'TUNO_TRACE',
  'TUNO_TRACE_ROOT',
  'COUNT_WRITING_URL',
  'CLASSROOM_URL',
  'CLOUDFLARE_API_TOKEN',
  'TUNO_VERIFYD_TOKEN',
  'EXPECTED_REVISION',
]);

function sha256File(filePath) {
  if (!existsSync(filePath)) return null;
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function readJsonSafe(filePath) {
  if (!existsSync(filePath)) return null;
  try { return JSON.parse(readFileSync(filePath, 'utf8')); } catch { return null; }
}

/**
 * Normalizes progress across `summary.json`, `browser-summary.json`, and
 * `rehearsals/summary.json` (supporting both Array and Object rehearsal formats).
 */
export function parseValidationProgress(worktreeDir) {
  const counts = {
    total: 0,
    passed: 0,
    reused: 0,
    failed: 0,
    pending: 0,
    running: 0,
    sources: [],
  };

  const countResults = items => {
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      counts.total += 1;
      const status = String(item.result || '').toLowerCase();
      if (status === 'passed') {
        counts.passed += 1;
        if (item.reused) counts.reused += 1;
      } else if (status === 'failed' || status === 'timed out' || status === 'cancelled') {
        counts.failed += 1;
      } else if (status === 'queued' || status === 'running') {
        counts.running += 1;
      } else {
        counts.pending += 1;
      }
    }
  };

  const releaseSummary = readJsonSafe(join(worktreeDir, 'dist/validation/summary.json'));
  if (releaseSummary && Array.isArray(releaseSummary.results)) {
    counts.sources.push('release');
    countResults(releaseSummary.results);
  }

  const browserSummary = readJsonSafe(join(worktreeDir, 'dist/validation/browser-summary.json'));
  if (browserSummary && Array.isArray(browserSummary.results) && !releaseSummary) {
    counts.sources.push('browser');
    countResults(browserSummary.results);
    if (Array.isArray(browserSummary.pending)) {
      // Waiting checks can appear in both lists.
      const listed = new Set(browserSummary.results.map(item => item?.check).filter(Boolean));
      const unlisted = browserSummary.pending.filter(item => !listed.has(item?.check)).length;
      counts.total += unlisted;
      counts.pending += unlisted;
    }
  }

  const rehearsalSummary = readJsonSafe(join(worktreeDir, 'dist/validation/rehearsals/summary.json'));
  if (rehearsalSummary) {
    counts.sources.push('classroom');
    if (Array.isArray(rehearsalSummary)) {
      // Legacy origin/dev format: [{ name, result, seconds }]
      countResults(rehearsalSummary);
    } else if (Array.isArray(rehearsalSummary.results)) {
      // Summary object: { passed, total, executed, reused, results: [...] }
      countResults(rehearsalSummary.results);
    } else if (typeof rehearsalSummary.total === 'number') {
      const passed = Number(rehearsalSummary.passed ?? 0);
      const reused = Number(rehearsalSummary.reused ?? 0);
      const total = Number(rehearsalSummary.total);
      counts.total += total;
      counts.passed += passed;
      counts.reused += reused;
      counts.failed += Math.max(0, total - passed);
    }
  }

  return counts;
}

function listFilesRecursive(dir, baseDir = dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      results.push(relative(baseDir, full).split(sep).join('/'));
    }
  }
  return results;
}

/**
 * Copies validation summaries and failure screenshots/logs into the job artifact directory.
 */
export function collectArtifacts(worktreeDir, artifactDir, warn = console.warn) {
  const validationDir = join(worktreeDir, 'dist/validation');
  if (!existsSync(validationDir)) return { files: [], screenshots: [] };

  const copy = (src, target) => {
    try {
      cpSync(src, join(artifactDir, target), { recursive: true });
    } catch (error) {
      warn(target === 'failures' ? 'failure screenshots and files' : 'validation summaries', error);
    }
  };
  for (const entry of readdirSync(validationDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.json')) copy(join(validationDir, entry.name), entry.name);
  }

  const rehearsalSummaryPath = join(validationDir, 'rehearsals/summary.json');
  if (existsSync(rehearsalSummaryPath)) copy(rehearsalSummaryPath, 'rehearsals/summary.json');

  const failureSources = [join(validationDir, 'failures')];
  for (const summaryName of ['summary.json', 'browser-summary.json']) {
    const summary = readJsonSafe(join(validationDir, summaryName));
    if (summary?.runDirectory && typeof summary.runDirectory === 'string') {
      failureSources.push(join(summary.runDirectory, 'failures'));
    }
  }

  for (const src of failureSources) {
    if (!existsSync(src)) continue;
    try {
      if (!statSync(src).isDirectory()) continue;
      copy(src, 'failures');
    } catch (error) { warn('failure screenshots and files', error); }
  }

  const files = listFilesRecursive(artifactDir).sort();
  const screenshots = files.filter(name => /\.(png|webp|jpe?g)$/i.test(name));
  return { files, screenshots };
}

const failureName = name => name.replace(/[^a-zA-Z0-9_.-]+/g, '-');

/**
 * Copies the full log of every failed check into the job's artifacts. The next job clears the worktree, and the
 * originals with it. Returns the end of each log; `print` is false for rehearsals, which print their own. Checks in `seen`
 * are skipped, and new ones added to it, so that this can run while the job does.
 */
export function keepFailureLogs(worktreeDir, artifactDir, { lines = 60, seen = new Set(), warn = console.warn } = {}) {
  const validation = join(worktreeDir, 'dist/validation');
  const failed = item => item && ['failed', 'timed out'].includes(String(item.result));
  const checks = new Map();
  for (const name of ['summary.json', 'browser-summary.json']) {
    for (const item of readJsonSafe(join(validation, name))?.results ?? []) {
      if (failed(item) && typeof item.log === 'string') checks.set(item.check, { log: resolve(worktreeDir, item.log), print: true });
    }
  }
  const rehearsals = readJsonSafe(join(validation, 'rehearsals/summary.json'));
  for (const item of Array.isArray(rehearsals) ? rehearsals : rehearsals?.results ?? []) {
    if (failed(item)) checks.set(`classroom: ${item.name}`, { log: join(validation, 'rehearsals', item.name.replace(/[^a-z0-9.-]+/gi, '-') + '.log'), print: false });
  }
  const tails = [];
  for (const [check, { log, print }] of checks) {
    if (seen.has(check) || !log.startsWith(resolve(worktreeDir) + sep)) continue;
    const file = `logs/${failureName(check)}.log`;
    try {
      mkdirSync(join(artifactDir, 'logs'), { recursive: true });
      cpSync(log, join(artifactDir, file));
      const tail = readFileSync(log, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');
      tails.push({ check, file, print, tail });
      seen.add(check);
    } catch (error) { warn('failed check logs', error); }
  }
  return tails;
}

function buildChildEnv(evidenceStore) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (STRIPPED_ENV_KEYS.has(key)) continue;
    if (STRIPPED_ENV_PREFIXES.some(prefix => key.startsWith(prefix))) continue;
    env[key] = value;
  }
  env.TUNO_EVIDENCE = evidenceStore;
  env.CI = '1';
  env.WRANGLER_SEND_METRICS = 'false';
  return env;
}

function runGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function runCommand(command, args, { cwd, env, writeLog, signal }) {
  return new Promise(resolve => {
    if (signal?.aborted) {
      resolve({ code: null, cancelled: true });
      return;
    }
    const child = spawn(command, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', writeLog);
    let cancelled = false;
    let escalation = null;
    const killGroup = sig => {
      try { process.kill(-child.pid, sig); } catch (err) {
        if (err.code !== 'ESRCH') throw err;
      }
    };
    const abort = () => {
      cancelled = true;
      killGroup('SIGTERM');
      escalation ??= setTimeout(() => killGroup('SIGKILL'), 1500);
      escalation.unref?.();
    };
    signal?.addEventListener('abort', abort, { once: true });

    let done = false;
    const finish = result => {
      if (done) return;
      done = true;
      signal?.removeEventListener('abort', abort);
      resolve({ ...result, cancelled });
    };
    child.once('error', err => finish({ code: 1, error: err.message }));
    child.once('close', (code, exitSignal) => finish({ code, signal: exitSignal }));
  });
}

/**
 * Waits until nothing runs inside `dir`. A cancelled job's checks take a moment to stop after the job itself has, and
 * still write files that the next job is clearing away. Whatever remains after `graceMs` is ended.
 */
export async function waitUntilUnused(dir, { graceMs = 8000 } = {}) {
  if (!existsSync('/proc/self/cwd') || !existsSync(dir)) return;
  const root = realpathSync(dir), started = Date.now();
  const inside = () => readdirSync('/proc').filter(pid => {
    if (!/^\d+$/.test(pid) || Number(pid) === process.pid) return false;
    try { const cwd = readlinkSync(`/proc/${pid}/cwd`); return cwd === root || cwd.startsWith(root + sep); } catch { return false; }
  });
  for (let left = inside(); left.length; left = inside()) {
    const waited = Date.now() - started;
    if (waited > graceMs + 5000) throw new Error(`The previous job is still running (processes ${left.join(', ')})`);
    if (waited > graceMs) for (const pid of left) try { process.kill(Number(pid), 'SIGKILL'); } catch { /* Just ended. */ }
    await delay(100);
  }
}

/** Jobs can test commits from before an option existed. */
function supportsOption(filePath, option) {
  if (!existsSync(filePath)) return false;
  try { return readFileSync(filePath, 'utf8').includes(option); } catch { return false; }
}

function reportGithubStatus({ repoSlug, sha, state, description, targetUrl }) {
  if (!repoSlug || !/^[a-f0-9]{40}$/i.test(sha || '')) return;
  try {
    const args = [
      'api',
      '-X', 'POST',
      `repos/${repoSlug}/statuses/${sha}`,
      '-f', `state=${state}`,
      '-f', 'context=tuno-verifyd',
      '-f', `description=${String(description || '').slice(0, 140)}`,
    ];
    if (targetUrl) args.push('-f', `target_url=${targetUrl}`);
    execFileSync('gh', args, { stdio: 'ignore', timeout: 5000 });
  } catch {
    // GitHub status reporting is optional and never fails a job.
  }
}

function detectGithubRepoSlug(repoPath) {
  try {
    const remote = runGit(['remote', 'get-url', 'origin'], repoPath);
    const match = /github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/.exec(remote);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * Default isolated verifier runner backed by a single detached git worktree under
 * `<home>/worktree` with lockfile-hashed `node_modules` caching.
 */
export function createDefaultRunner({
  repoPath = process.cwd(),
  home,
  evidenceStore,
  previewHub,
  ghStatus = false,
  passing = false,
  previewLane = false,
} = {}) {
  // What runs beside a longer job has a folder of its own.
  const folder = passing ? 'worktree-passing' : previewLane ? 'worktree-preview' : 'worktree';
  const worktreeDir = join(home, folder);
  const depsFile = join(home, `${folder}-deps.json`);
  const logsDir = join(home, 'logs');
  const artifactsRoot = join(home, 'artifacts');
  const ghRepoSlug = ghStatus ? detectGithubRepoSlug(repoPath) : null;

  /**
   * The commit a job is about. A job that names one gets exactly that one or fails: this computer's copy of the branch
   * can be old, and a pass on another commit would count for the named one. Without a name, the newest pushed one counts.
   */
  function resolveCommitSha(job) {
    const sourceRepo = job.repoPath && existsSync(job.repoPath) ? job.repoPath : repoPath;
    const names = [job.ref, job.branch].filter(Boolean);
    const verify = rev => {
      try { return runGit(['rev-parse', '--verify', '--end-of-options', `${rev}^{commit}`], repoPath); } catch { return null; }
    };
    const fetchFrom = (source, name) => {
      try { runGit(['fetch', '--end-of-options', source, name], repoPath); } catch { return null; }
      return job.sha ? verify(job.sha) : verify('FETCH_HEAD');
    };
    // Prefer branch/ref before raw SHA so remotes that disallow raw-SHA fetches still deliver commits.
    const fromOrigin = () => {
      for (const name of [job.branch, job.ref, job.sha].filter(Boolean)) {
        const found = fetchFrom('origin', String(name).replace(/^origin\//, ''));
        if (found) return found;
      }
      return null;
    };
    const fromSource = () => {
      if (sourceRepo === repoPath) return null;
      for (const name of [job.sha, ...names].filter(Boolean)) {
        const found = fetchFrom(sourceRepo, name);
        if (found) return found;
      }
      return null;
    };

    const found = job.sha
      ? verify(job.sha) ?? fromSource() ?? fromOrigin()
      : names.length
        ? fromOrigin() ?? names.map(verify).find(Boolean) ?? fromSource()
        : verify('HEAD');
    if (found) return found;
    throw new Error(`Unable to resolve git commit for ${[job.sha, ...names].filter(Boolean).join(', ') || 'HEAD'}`);
  }

  function prepareWorktree(sha, emitLog) {
    const hasWorktree = existsSync(join(worktreeDir, '.git'));
    if (!hasWorktree) {
      rmSync(worktreeDir, { recursive: true, force: true });
      try { runGit(['worktree', 'prune'], repoPath); } catch { /* ignore */ }
      emitLog(`Creating detached worktree at ${worktreeDir} (${sha.slice(0, 12)})`);
      runGit(['worktree', 'add', '--detach', worktreeDir, sha], repoPath);
    } else {
      emitLog(`Checking out ${sha.slice(0, 12)} in isolated worktree`);
      runGit(['checkout', '--detach', '--force', sha], worktreeDir);
      runGit(['clean', '-fdx', '-e', '/node_modules/', '-e', '/classroom/node_modules/'], worktreeDir);
    }
  }

  async function ensureDependencies(kind, env, writeLog, emitLog, signal) {
    const cached = readJsonSafe(depsFile) ?? {};
    const rootLock = sha256File(join(worktreeDir, 'package-lock.json'));
    const needRootInstall = !rootLock || cached.rootLock !== rootLock || !existsSync(join(worktreeDir, 'node_modules/.bin/esbuild'));

    if (needRootInstall) {
      emitLog('Lockfile changed or node_modules missing: running npm ci');
      const outcome = await runCommand('npm', ['ci'], { cwd: worktreeDir, env, writeLog, signal });
      if (outcome.cancelled) return { cancelled: true };
      if (outcome.code !== 0) return { failed: 'npm ci failed' };
      cached.rootLock = rootLock;
      atomicWriteJson(depsFile, cached);
    } else {
      emitLog('Reusing cached root node_modules (lockfile unchanged)');
    }

    const needsClassroom = ['classroom', 'classroom-only', 'full', 'dev-train', 'smart', 'releases'].includes(kind);
    if (needsClassroom && existsSync(join(worktreeDir, 'classroom/package-lock.json'))) {
      const classLock = sha256File(join(worktreeDir, 'classroom/package-lock.json'));
      const needClassInstall = cached.classroomLock !== classLock || !existsSync(join(worktreeDir, 'classroom/node_modules/.bin/wrangler'));
      if (needClassInstall) {
        emitLog('Classroom lockfile changed or missing: running npm ci --prefix classroom');
        const outcome = await runCommand('npm', ['ci', '--prefix', 'classroom'], { cwd: worktreeDir, env, writeLog, signal });
        if (outcome.cancelled) return { cancelled: true };
        if (outcome.code !== 0) return { failed: 'npm ci --prefix classroom failed' };
        cached.classroomLock = classLock;
        atomicWriteJson(depsFile, cached);
      } else {
        emitLog('Reusing cached classroom/node_modules (lockfile unchanged)');
      }
    }

    return { ok: true };
  }

  async function publishPreviewIfBuilt(job, sha, emitLog) {
    const hostedDir = join(worktreeDir, 'dist/hosted');
    if (!existsSync(join(hostedDir, 'index.html'))) return null;
    if (!previewHub) return null;
    const shown = previewHub.get(job.slug);
    if (shown?.status === 'ready' && shown.sha === sha) return shown;
    emitLog(`Publishing live preview for ${job.slug}`);
    return previewHub.publish(job.slug, hostedDir, {
      branch: job.branch || job.slug,
      sha,
      jobId: job.id,
    });
  }

  return async function runJob(job, { signal, onPhase = () => {}, onProgress = () => {}, onLogChunk } = {}) {
    const logFile = join(logsDir, `${job.id}.log`);
    const artifactDir = join(artifactsRoot, job.id);
    const startedAt = Date.now();
    const env = buildChildEnv(evidenceStore);
    let sha = job.sha || null;
    let preview = null;
    let poller = null;
    let lastProgressJson = '';

    const missing = new Set();
    const warn = (part, error) => {
      if (missing.has(part)) return;
      missing.add(part);
      console.warn(`[verifyd] ${job.id}: incomplete ${part}: ${error.message}`);
    };
    const writeLog = text => {
      try { appendFileSync(logFile, text); } catch (error) { warn('job log', error); }
      try { onLogChunk?.(text); } catch { /* Live output is optional and independent of the saved log. */ }
    };
    const emitLog = line => writeLog(`[verifyd] ${line}\n`);
    const evidence = () => missing.size ? { incompleteEvidence: [...missing] } : {};

    const seenFailures = new Set(), failures = [];
    // The job's own log also reaches the hub from another computer, whose copied files do not.
    const reportFailures = final => {
      for (const { check, file, print, tail } of keepFailureLogs(worktreeDir, artifactDir, { seen: seenFailures, warn: final ? warn : () => {} })) {
        if (print) emitLog(`${check} failed. Full log: ${join(artifactDir, file)}\n${tail.replace(/^/gm, '    ')}`);
        // Enough for a waiting agent to start on it. The first few are plenty to carry with every update.
        failures.push({ check, ...(failures.length < 5 ? { tail: tail.split('\n').slice(-30).join('\n').slice(-3000) } : {}) });
      }
    };

    const pollProgress = (final = false) => {
      const progress = parseValidationProgress(worktreeDir);
      if (progress.failed) {
        try { reportFailures(final); } catch (error) { if (final) warn('failed check logs', error); }
        progress.failures = failures;
      }
      Object.assign(progress, evidence());
      const serialized = JSON.stringify(progress);
      if (serialized !== lastProgressJson) {
        lastProgressJson = serialized;
        onProgress(progress);
      }
      return progress;
    };

    try {
      try { mkdirSync(logsDir, { recursive: true }); } catch (error) { warn('job log', error); }
      onPhase('preparing');
      sha = resolveCommitSha(job);
      if (ghStatus) reportGithubStatus({ repoSlug: ghRepoSlug, sha, state: 'pending', description: `Running ${job.kind}`, targetUrl: job.dashboardUrl });

      await waitUntilUnused(worktreeDir);
      prepareWorktree(sha, emitLog);
      const deps = await ensureDependencies(job.kind, env, writeLog, emitLog, signal);
      if (deps.cancelled) return { status: 'cancelled', sha, elapsedMs: Date.now() - startedAt, progress: evidence() };
      if (deps.failed) return { status: 'failed', sha, error: deps.failed, elapsedMs: Date.now() - startedAt, progress: evidence() };

      poller = setInterval(pollProgress, 1500);
      poller.unref?.();

      const step = async (phase, command, args) => {
        onPhase(phase);
        emitLog(`Running: ${command} ${args.join(' ')}`);
        const outcome = await runCommand(command, args, { cwd: worktreeDir, env, writeLog, signal });
        pollProgress();
        return outcome;
      };

      if (!passing && ['quick', 'smart', 'browser'].includes(job.kind) && existsSync(join(worktreeDir, 'scripts/browser-suite.mjs'))
        && !supportsOption(join(worktreeDir, 'scripts/browser-suite.mjs'), 'wholeMachine')) {
        env.TUNO_VERIFYD_RUNNERS = String(RELEASE_RUNNERS);
        env.TUNO_VERIFYD_CHECKOUT = realpathSync(worktreeDir);
        env.NODE_OPTIONS = [env.NODE_OPTIONS, `--import=${MORE_RUNNERS}`].filter(Boolean).join(' ');
        emitLog(`This commit's check scripts are older: running ${RELEASE_RUNNERS} checks at a time anyway`);
      }

      const fresh = Boolean(job.fresh);
      let failed = null;
      let cancelled = false;

      if (job.kind === 'preview') {
        // Checks that measure time may be running. Leave them most of the processor.
        if (previewLane) env.GOMAXPROCS = '4';
        const res = await step('building', ...(previewLane ? ['nice', ['-n', '19', 'npm', 'run', 'build:official']] : ['npm', ['run', 'build:official']]));
        cancelled = res.cancelled;
        if (!cancelled && res.code !== 0) failed = 'Official build failed';
        else if (!cancelled) preview = await publishPreviewIfBuilt(job, sha, emitLog);
      } else if (job.kind === 'quick') {
        const res = await step('checking', process.execPath, [QUICK, ...(job.base ? ['--base', job.base] : []), ...(fresh ? ['--fresh'] : []), ...(passing ? ['--passing'] : [])]);
        cancelled = res.cancelled;
        if (!cancelled && res.code !== 0) failed = res.code === OUT_OF_TIME ? `Quick check ran out of time after ${PASSING_MINUTES} minutes beside a longer job` : 'Quick check failed';
        if (!cancelled) preview = await publishPreviewIfBuilt(job, sha, emitLog);
      } else if (job.kind === 'smart') {
        const smartScript = join(worktreeDir, 'scripts/smart-check.mjs');
        if (existsSync(smartScript)) {
          const args = ['scripts/smart-check.mjs'];
          if (fresh) args.push('--fresh');
          if (supportsOption(smartScript, '--whole-machine')) args.push('--whole-machine');
          if (job.branch && job.branch !== 'dev') {
            try {
              runGit(['rev-parse', '--verify', 'origin/dev'], worktreeDir);
              args.push('--base', 'origin/dev');
            } catch { /* no origin/dev ref */ }
          }
          const res = await step('checking', process.execPath, args);
          cancelled = res.cancelled;
          if (!cancelled && res.code !== 0) failed = 'smart-check failed';
          if (!cancelled && !failed && !existsSync(join(worktreeDir, 'dist/hosted/index.html'))) {
            const buildRes = await step('building', 'npm', ['run', 'build:official']);
            cancelled = buildRes.cancelled;
            if (!cancelled && buildRes.code !== 0) failed = 'Official build failed';
          }
        } else {
          emitLog('scripts/smart-check.mjs absent on this commit; running fallback typecheck + build + release:check');
          const tc = await step('typechecking', 'npm', ['run', 'typecheck']);
          cancelled = tc.cancelled;
          if (!cancelled && tc.code !== 0) failed = 'typecheck failed';
          if (!cancelled && !failed) {
            const b = await step('building', 'npm', ['run', 'build:official']);
            cancelled = b.cancelled;
            if (!cancelled && b.code !== 0) failed = 'Official build failed';
          }
          if (!cancelled && !failed) {
            const rc = await step('checking', 'npm', ['run', 'release:check']);
            cancelled = rc.cancelled;
            if (!cancelled && rc.code !== 0) failed = 'release:check failed';
          }
        }
        if (!cancelled && !failed) preview = await publishPreviewIfBuilt(job, sha, emitLog);
      } else if (job.kind === 'browser') {
        const b = await step('building', 'npm', ['run', 'build:official']);
        cancelled = b.cancelled;
        if (!cancelled && b.code !== 0) failed = 'Official build failed';
        if (!cancelled && !failed) preview = await publishPreviewIfBuilt(job, sha, emitLog);
        if (!cancelled && !failed) {
          const suiteArgs = ['scripts/browser-suite.mjs'];
          if (fresh && supportsOption(join(worktreeDir, 'scripts/browser-suite.mjs'), '--fresh')) suiteArgs.push('--fresh');
          if (supportsOption(join(worktreeDir, 'scripts/browser-suite.mjs'), '--whole-machine')) suiteArgs.push('--whole-machine');
          const res = await step('browser', process.execPath, suiteArgs);
          cancelled = res.cancelled;
          if (!cancelled && res.code !== 0) failed = 'Browser suite failed';
        }
      } else if (job.kind === 'classroom' || job.kind === 'classroom-only') {
        const b = await step('building', 'npm', ['run', 'build:official']);
        cancelled = b.cancelled;
        if (!cancelled && b.code !== 0) failed = 'Official build failed';
        if (!cancelled && !failed) preview = await publishPreviewIfBuilt(job, sha, emitLog);
        if (!cancelled && !failed) {
          const rehearseArgs = ['classroom/rehearse.mjs'];
          if (fresh && supportsOption(join(worktreeDir, 'classroom/rehearse.mjs'), '--fresh')) rehearseArgs.push('--fresh');
          const res = await step('classroom', process.execPath, rehearseArgs);
          cancelled = res.cancelled;
          if (!cancelled && res.code !== 0) failed = 'Classroom rehearsals failed';
        }
      } else if (job.kind === 'releases') {
        // The earlier releases it builds are kept here. The system's temporary folder is cleared piece by piece.
        const kept = join(home, 'class-releases');
        mkdirSync(kept, { recursive: true });
        // Only those: a slow disk must not hold up the browsers and the class data. Older commits keep everything there.
        if (supportsOption(join(worktreeDir, 'classroom/mixed-version-rehearsal.mjs'), 'TUNO_RELEASE_CACHE')) env.TUNO_RELEASE_CACHE = join(kept, 'tuno-releases');
        else env.TMPDIR = kept;
        const again = (job.firstFailures ?? []).flatMap(check => ['--only', check]);
        const res = await step('old and new', process.execPath, [CLASS_RELEASES, '--live', String(job.against), ...again]);
        cancelled = res.cancelled;
        if (!cancelled && res.code !== 0) failed = 'Classes with old and new pages failed';
      } else if (job.kind === 'verify-only') {
        const verifyArgs = ['scripts/verify.mjs'];
        if (fresh) verifyArgs.push('--fresh');
        const verifyRes = await step('verifying', process.execPath, verifyArgs);
        cancelled = verifyRes.cancelled;
        if (!cancelled) preview = await publishPreviewIfBuilt(job, sha, emitLog);
        if (!cancelled && verifyRes.code !== 0) failed = 'Release verification failed';
      } else if (job.kind === 'full' || job.kind === 'dev-train') {
        const verifyArgs = ['scripts/verify.mjs'];
        if (fresh) verifyArgs.push('--fresh');
        const verifyRes = await step('verifying', process.execPath, verifyArgs);
        cancelled = verifyRes.cancelled;
        if (!cancelled) preview = await publishPreviewIfBuilt(job, sha, emitLog);
        if (!cancelled && verifyRes.code !== 0) failed = 'Release verification failed';
        if (!cancelled && !failed && existsSync(join(worktreeDir, 'classroom/rehearse.mjs'))) {
          const rehearseArgs = ['classroom/rehearse.mjs'];
          if (fresh && supportsOption(join(worktreeDir, 'classroom/rehearse.mjs'), '--fresh')) rehearseArgs.push('--fresh');
          const clsRes = await step('classroom', process.execPath, rehearseArgs);
          cancelled = clsRes.cancelled;
          if (!cancelled && clsRes.code !== 0) failed = 'Classroom rehearsals failed';
        }
      } else {
        failed = `Unknown job kind: ${job.kind}`;
      }

      const progress = pollProgress(true);
      let artifacts;
      try { artifacts = collectArtifacts(worktreeDir, artifactDir, warn); }
      catch (error) { warn('validation files', error); }
      Object.assign(progress, evidence());
      const elapsedMs = Date.now() - startedAt;

      if (cancelled) {
        if (ghStatus) reportGithubStatus({ repoSlug: ghRepoSlug, sha, state: 'error', description: 'Cancelled', targetUrl: job.dashboardUrl });
        return { status: 'cancelled', sha, elapsedMs, progress, artifacts, preview };
      }
      if (failed) {
        if (ghStatus) reportGithubStatus({ repoSlug: ghRepoSlug, sha, state: 'failure', description: failed, targetUrl: job.dashboardUrl });
        return { status: 'failed', sha, error: failed, elapsedMs, progress, artifacts, preview };
      }

      if (ghStatus) reportGithubStatus({ repoSlug: ghRepoSlug, sha, state: 'success', description: `Passed ${job.kind}`, targetUrl: job.dashboardUrl });
      return {
        status: 'passed',
        sha,
        elapsedMs,
        progress,
        artifacts,
        preview,
        stampGreenDev: job.kind === 'dev-train' && !job.groupId,
      };
    } catch (err) {
      const elapsedMs = Date.now() - startedAt;
      emitLog(`Error: ${err.message}`);
      if (ghStatus && sha) reportGithubStatus({ repoSlug: ghRepoSlug, sha, state: 'error', description: err.message, targetUrl: job.dashboardUrl });
      return { status: 'failed', sha, error: err.message, elapsedMs, progress: evidence() };
    } finally {
      if (poller) clearInterval(poller);
    }
  };
}
