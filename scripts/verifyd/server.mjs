import { execFile, execFileSync } from 'node:child_process';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, readSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createServer as httpServer } from 'node:http';
import { availableParallelism, hostname, totalmem } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { countSecondTries, deservesRerun, failedChecks, fixPrompt, fromDashboard, isDevRun, isNightlyRun, keepStumbling, knownFix, launchT3Thread, mergedIntoDev, mergesSince } from './fixes.mjs';
import { createCloudflareWatch } from './cloudflare.mjs';
import { formatBaseUrl } from './network.mjs';
import { closePages, pageFor, switcher } from './pages.mjs';
import { createPreviewLane } from './preview-lane.mjs';
import { contentType, PreviewHub } from './previews.mjs';
import { ownFolder, refuseOtherSites, safeRef, safeSha } from './guard.mjs';
import { packCommit } from './handover.mjs';
import { checkPin, pinIsSet, pushedCommit, SLOW_MS, standing } from './release.mjs';
import { createDefaultRunner } from './runner.mjs';
import { estimateSmartMinutes, holdMs, inTurn, lastPassedSha, usualMinutes, VALID_KINDS } from './turns.mjs';
import {
  atomicWriteFile,
  atomicWriteJson,
  ensureLayout,
  hasTraversalSequence,
  loadState,
  MAX_JOB_HISTORY,
  resolveEvidenceStore,
  resolveVerifydHome,
  safeResolveWithin,
  saveState,
  slugifyBranch,
  validateEvidenceSegment,
} from './store.mjs';


const REMOTE_ELIGIBLE_KINDS = new Set(['quick', 'smart', 'browser', 'classroom', 'verify-only', 'classroom-only']);
const MAX_JSON_BODY = 1024 * 1024;
const MAX_EVIDENCE_BODY = 5 * 1024 * 1024;
const DEFAULT_TAIL_BYTES = 16 * 1024;
const DASHBOARD_PATH = fileURLToPath(new URL('./dashboard.html', import.meta.url));

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > limitBytes) {
        const err = new Error('Payload Too Large');
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req, limitBytes = MAX_JSON_BODY) {
  const raw = await readBody(req, limitBytes);
  if (!raw.length) return {};
  try { return JSON.parse(raw.toString('utf8')); }
  catch {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

function readTail(filePath, maxBytes) {
  if (!existsSync(filePath)) return { text: '', size: 0, truncated: false };
  const stats = statSync(filePath);
  const size = stats.size;
  const limit = Math.max(0, Math.min(size, maxBytes));
  if (limit === 0) return { text: '', size, truncated: size > 0 };
  const start = size - limit;
  const buffer = Buffer.alloc(limit);
  const fd = openSync(filePath, 'r');
  try {
    readSync(fd, buffer, 0, limit, start);
  } finally {
    closeSync(fd);
  }
  return { text: buffer.toString('utf8'), size, truncated: start > 0 };
}

function safeDecode(segment) {
  try { return decodeURIComponent(segment); } catch { return null; }
}

// The fetch must not block: it now also runs during jobs, when other computers renew their leases here.
async function defaultGitPollDev(repoPath) {
  await promisify(execFile)('git', ['fetch', 'origin', 'dev'], { cwd: repoPath, timeout: 30_000 });
  const sha = execFileSync('git', ['rev-parse', '--verify', 'origin/dev^{commit}'], {
    cwd: repoPath,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  return /^[a-f0-9]{40}$/i.test(sha) ? sha : null;
}

/** Whether another computer can fetch this commit. One this repository has never seen may be that computer's own. */
export function commitIsPublished(repoPath, sha) {
  const git = args => execFileSync('git', args, { cwd: repoPath, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 });
  try { git(['cat-file', '-e', `${sha}^{commit}`]); } catch { return true; }
  try { return git(['branch', '--remotes', '--contains', sha]).trim() !== ''; } catch { return true; }
}

function tokenMatches(expected, authHeader) {
  if (!expected) return true;
  if (typeof authHeader !== 'string') return false;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(match[1], 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function validateEvidenceRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return 'Record must be a JSON object';
  if (typeof record.check !== 'string' || !record.check.length) return 'Missing check';
  if (record.result !== 'passed' && record.result !== 'failed') return 'Invalid result';
  if (typeof record.setup !== 'string' || !record.setup.length) return 'Missing setup';
  if (typeof record.finishedAt !== 'number' || !Number.isFinite(record.finishedAt)) return 'Invalid finishedAt';
  if (!record.files || typeof record.files !== 'object' || Array.isArray(record.files)) return 'Invalid files map';
  return null;
}

function listEvidenceRecords(evidenceStore, { setup, result } = {}) {
  if (!existsSync(evidenceStore)) return [];
  const records = [];
  for (const checkEntry of readdirSync(evidenceStore, { withFileTypes: true })) {
    if (!checkEntry.isDirectory() || !validateEvidenceSegment(checkEntry.name)) continue;
    const checkDir = join(evidenceStore, checkEntry.name);
    for (const fileEntry of readdirSync(checkDir, { withFileTypes: true })) {
      if (!fileEntry.isFile() || !fileEntry.name.endsWith('.json') || !validateEvidenceSegment(fileEntry.name)) continue;
      const fullPath = join(checkDir, fileEntry.name);
      try {
        const stats = statSync(fullPath);
        const parsed = JSON.parse(readFileSync(fullPath, 'utf8'));
        if (setup && parsed.setup !== setup) continue;
        if (result && parsed.result !== result) continue;
        const logFile = fileEntry.name.replace(/\.json$/, '.log');
        const hasLog = existsSync(join(checkDir, logFile));
        records.push({
          check: checkEntry.name,
          file: fileEntry.name,
          logFile,
          hasLog,
          result: parsed.result,
          finishedAt: parsed.finishedAt,
          elapsedMs: parsed.elapsedMs,
          revision: parsed.revision,
          setup: parsed.setup,
          size: stats.size,
        });
      } catch {
        // Skip unreadable or malformed evidence files.
      }
    }
  }
  records.sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  return records;
}

function sanitizeWorkerId(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return s || null;
}

/** How long a job must have waited before a standby computer may take it. 0 is an ordinary worker, also an older one. */
const standbyTime = body => Number(body.standbyMs) > 0 ? Number(body.standbyMs) : 0;

function publicWorker(worker) {
  return {
    id: worker.id,
    name: worker.name,
    role: worker.role,
    status: worker.status,
    cpus: worker.cpus,
    memoryGb: worker.memoryGb,
    onAc: worker.onAc,
    paused: worker.paused,
    pauseReason: worker.pauseReason ?? null,
    standbyMs: worker.standbyMs || 0,
    activeJobId: worker.activeJobId ?? null,
    lastSeenAt: worker.lastSeenAt,
  };
}

/**
 * Creates a `tuno-verifyd` HTTP + SSE daemon server with multi-port preview hub,
 * branch superseding queue, opportunistic remote workers, lease failover,
 * parallel full/dev-train splitting, lastGreenDev tracking, and Evidence cache sync.
 */
export function createVerifydServer({
  host = '127.0.0.1',
  port = 7777,
  home = resolveVerifydHome(),
  evidenceStore = resolveEvidenceStore(),
  repoPath = process.cwd(),
  token = process.env.TUNO_VERIFYD_TOKEN || '',
  watchDev = false,
  watchIntervalMs = 60_000,
  ghStatus = process.env.TUNO_VERIFYD_GH_STATUS === '1',
  previewPortStart = 7801,
  previewPortEnd = 7820,
  maxPreviews,
  leaseMs = Number(process.env.TUNO_VERIFYD_LEASE_MS || 30_000),
  maxJobAttempts = 2,
  remoteClaimGraceMs = 5_000,
  localWorkerName = hostname(),
  previewHub,
  runner,
  previewRunner, // Without one, a test's own runner also builds the previews, in turn.
  cloudflare = null, // Asks what Cloudflare has built of a commit. Without it there are no links to it.
  gitPollDev = defaultGitPollDev,
  isPublished = commitIsPublished,
  isMerged = mergedIntoDev,
  estimateMinutes = estimateSmartMinutes,
  launchThread = launchT3Thread,
  newestCommit = pushedCommit,
  desk = null, // What promoting dev to main needs from outside. Without it there is no button.
  pages = [],
  now = () => Date.now(),
} = {}) {
  const dirs = ensureLayout(home);
  const authToken = typeof token === 'string' && token.length ? token : null;
  const state = loadState(home);
  const sseClients = new Set();
  const remoteWorkers = new Map();
  const startedAt = new Date(now()).toISOString();
  const localCpus = availableParallelism();
  const localMemoryGb = Math.max(1, Math.round(totalmem() / (1024 ** 3)));
  const effectiveLeaseMs = Number.isFinite(leaseMs) && leaseMs > 0 ? leaseMs : 30_000;

  let actualHost = host;
  let actualPort = port;
  let baseUrl = formatBaseUrl(host, port);
  let activeJob = null;
  let passingJob = null; // A quick check that runs beside a longer job on this computer.
  const controllers = new Map(); // Of the jobs running here, by job id.
  let pumping = false;
  let closing = false;
  let pollingDev = false;
  let notingMerged = false;
  let watchTimer = null;
  let keepaliveTimer = null;
  let leaseTimer = null;
  let graceTimer = null;
  let passingTimer = null;
  let lastPolledDevSha = state.lastGreenDev?.sha ?? null;
  let release = null; // What the dashboard shows about promoting the last good dev.
  let looking = Promise.resolve();
  let promoting = false;
  let releaseTimer = null;

  const persist = () => {
    state.previews = hub.list();
    if (state.jobs.length > MAX_JOB_HISTORY) state.jobs.length = MAX_JOB_HISTORY;
    saveState(home, state);
  };

  const broadcast = (event, data) => {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try { res.write(payload); } catch { sseClients.delete(res); }
    }
  };

  const appendJobLog = (job, text, onlyIfEmpty = false) => {
    if (!text) return;
    try {
      mkdirSync(dirs.logs, { recursive: true });
      const logPath = safeResolveWithin(dirs.logs, `${job.id}.log`);
      if (!logPath || (onlyIfEmpty && existsSync(logPath) && statSync(logPath).size > 0)) return;
      appendFileSync(logPath, text);
    } catch (error) {
      if (!job.incompleteHubLog) console.warn(`[verifyd] ${job.id}: incomplete hub log: ${error.message}`);
      job.incompleteHubLog = true;
    }
  };

  const hub = previewHub ?? new PreviewHub({
    home,
    host,
    portStart: previewPortStart,
    portEnd: previewPortEnd,
    maxPreviews,
    onUpdate: (kind, entry) => {
      if (closing) return;
      persist();
      broadcast(kind === 'evicted' ? 'preview:evicted' : 'preview:updated', entry);
    },
  });

  const jobRunner = runner ?? createDefaultRunner({
    repoPath,
    home,
    evidenceStore,
    previewHub: hub,
    ghStatus,
  });
  const passingRunner = runner ?? createDefaultRunner({
    repoPath,
    home,
    evidenceStore,
    previewHub: hub,
    ghStatus,
    passing: true,
  });

  const buildPreview = previewRunner ?? (runner ? null : createDefaultRunner({ repoPath, home, evidenceStore, previewHub: hub, previewLane: true }));
  const lane = buildPreview && createPreviewLane({
    hub,
    build: ({ slug, branch, sha, repoPath: from }, signal) => {
      const id = `preview-${slug}`; // One log for each branch, about its newest build.
      rmSync(join(dirs.logs, `${id}.log`), { force: true });
      return buildPreview({ id, kind: 'preview', slug, branch, sha, repoPath: from }, { signal });
    },
    takeJob: () => {
      const job = inTurn(state.jobs).find(item => item.kind === 'preview');
      if (!job) return null;
      const { slug, sha } = job;
      return async () => {
        await hub.mark(slug, sha, 'building');
        await runHere(job, { lane: 'preview' });
        await hub.mark(slug, sha, job.status === 'failed' ? 'failed' : null);
        if (job.status === 'cancelled') await hub.releaseIfUnpublished(slug);
      };
    },
  });
  const cloud = cloudflare && createCloudflareWatch({ ask: cloudflare, links: state.cloudflare, now, onUpdate: link => { if (!closing) { persist(); broadcast('cloudflare:updated', link); } } });

  /** Has a commit's previews made: here at once, and Cloudflare's as soon as it is there. */
  async function showPreviews({ kind, slug, branch, sha, repoPath: from }) {
    if (['releases', 'classroom-only'].includes(kind)) return;
    const whole = /^[a-f0-9]{40}$/.test(sha ?? '') ? sha : null;
    try {
      if (lane && whole && kind !== 'preview') await lane.want({ slug, branch, sha: whole, repoPath: from });
      else if (lane) await hub.want(slug, { branch, sha: whole });
    } catch (error) { console.error(`No preview of ${slug}: ${error.message}`); }
    if (cloud && branch && whole && !isNightlyRun({ branch })) cloud.watch(branch, whole);
  }

  function getWorkersList() {
    const localWorker = {
      id: 'local',
      name: localWorkerName,
      role: 'local',
      status: 'online',
      cpus: localCpus,
      memoryGb: localMemoryGb,
      onAc: true,
      paused: false,
      pauseReason: null,
      activeJobId: activeJob?.id ?? null,
      lastSeenAt: new Date(now()).toISOString(),
    };
    const remotes = [...remoteWorkers.values()].map(publicWorker);
    return [localWorker, ...remotes];
  }

  // A standby computer only helps when the hub is behind, so nothing is planned around it.
  const canPlanWith = (worker, ts) => worker.status === 'online' && !worker.paused && !worker.standbyMs && ts - worker.lastSeenMs <= effectiveLeaseMs;

  function hasAvailableRemoteWorker({ idleOnly = false, handover = false } = {}) {
    const ts = now();
    for (const worker of remoteWorkers.values()) {
      if (!canPlanWith(worker, ts)) continue;
      if (idleOnly && worker.activeJobId) continue;
      if (handover && !worker.handover) continue;
      return true;
    }
    return false;
  }

  const computers = () => {
    const ts = now();
    return 1 + [...remoteWorkers.values()].filter(worker => canPlanWith(worker, ts)).length;
  };
  /** How long a job must still wait. A big job on a standby computer holds up no other: it leaves the hub as it was. */
  const holdFor = (job, ts) => holdMs(job, state.jobs.filter(item => !remoteWorkers.get(item.workerId)?.standbyMs), computers(), ts);

  const snapshot = () => {
    const runningJobs = state.jobs.filter(job => job.status === 'running');
    const remoteRunning = runningJobs.filter(job => job.workerId && job.workerId !== 'local');
    return {
      daemon: {
        pid: process.pid,
        host: actualHost,
        port: actualPort,
        url: baseUrl,
        startedAt,
        home,
        evidenceStore,
        repoPath,
        watchDev: Boolean(watchDev),
        authEnabled: Boolean(authToken),
        ghStatus: Boolean(ghStatus),
        leaseMs: effectiveLeaseMs,
      },
      lastGreenDev: state.lastGreenDev,
      release,
      stumbling: keepStumbling(state.secondTries, now()),
      activeJob: activeJob ?? remoteRunning[0] ?? null,
      activeJobs: runningJobs,
      queuedJobs: inTurn(state.jobs),
      recentJobs: state.jobs.slice(0, 50),
      previews: hub.list(),
      cloudflare: Object.values(state.cloudflare),
      workers: getWorkersList(),
    };
  };

  const makeJobId = () => {
    const stamp = new Date(now()).toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
    return `${stamp}-${randomUUID().slice(0, 8)}`;
  };

  function makeJobRecord({
    id,
    kind,
    slug,
    branch,
    ref,
    sha,
    repoOverride,
    pr,
    fresh,
    dashboardUrl,
    previewUrl,
    tsIso,
    groupId = null,
    groupKind = null,
    leg = null,
    pinnedToHub = false,
    remoteEligible = false,
    preferRemote = false,
    handover = false,
    against = null,
  }) {
    return {
      id,
      kind,
      status: 'queued',
      phase: 'queued',
      slug,
      branch,
      ref,
      sha,
      repoPath: repoOverride,
      pr: Number.isInteger(pr) ? pr : null,
      fresh,
      groupId,
      groupKind,
      leg,
      pinnedToHub: Boolean(pinnedToHub),
      remoteEligible: Boolean(remoteEligible),
      preferRemote: Boolean(preferRemote),
      handover: Boolean(handover),
      ...(against ? { against } : {}),
      passing: false,
      workerId: null,
      workerName: null,
      attempts: 0,
      maxAttempts: maxJobAttempts,
      leaseExpiresAt: null,
      failoverReason: null,
      dashboardUrl,
      previewUrl,
      queuedAt: tsIso,
      estimateMinutes: usualMinutes(kind),
      startedAt: null,
      finishedAt: null,
      elapsedMs: null,
      error: null,
      supersededBy: null,
      progress: { total: 0, passed: 0, reused: 0, failed: 0, pending: 0, running: 0, sources: [] },
      artifacts: { files: [], screenshots: [] },
    };
  }

  function supersedeBranchJobs({ branch, sha, newJobId, tsIso, supersedeRunning }) {
    const supersededJobIds = [];
    if (!branch) return supersededJobIds;

    for (const existing of state.jobs) {
      if (existing.branch !== branch) continue;
      if (existing.status === 'queued') {
        const differentSha = sha ? existing.sha !== sha : !existing.sha;
        if (differentSha) {
          existing.status = 'cancelled';
          existing.phase = 'cancelled';
          existing.finishedAt = tsIso;
          existing.leaseExpiresAt = null;
          existing.supersededBy = newJobId;
          existing.error = `Superseded by ${sha ? sha.slice(0, 10) : newJobId}`;
          supersededJobIds.push(existing.id);
          broadcast('job:cancelled', existing);
        }
      } else if (
        supersedeRunning
        && existing.status === 'running'
        && existing.kind !== 'dev-train'
        && existing.groupKind !== 'dev-train'
      ) {
        const differentSha = sha ? existing.sha !== sha : true;
        if (!differentSha) continue;
        existing.supersededBy = newJobId;
        supersededJobIds.push(existing.id);
        if (controllers.has(existing.id)) {
          controllers.get(existing.id).abort();
        } else if (existing.workerId && existing.workerId !== 'local') {
          existing.status = 'cancelled';
          existing.phase = 'cancelled';
          existing.finishedAt = tsIso;
          existing.leaseExpiresAt = null;
          existing.error = `Superseded by ${sha ? sha.slice(0, 10) : newJobId}`;
          const worker = remoteWorkers.get(existing.workerId);
          if (worker && worker.activeJobId === existing.id) {
            worker.activeJobId = null;
            broadcast('worker:updated', publicWorker(worker));
          }
          broadcast('job:cancelled', existing);
        }
      }
    }
    return supersededJobIds;
  }

  /** Keeps the pass before it, for when this commit fails after all. */
  function setGreen(stamp) {
    const { previous, ...last } = state.lastGreenDev ?? {};
    state.lastGreenDev = { ...stamp, previous: last.sha && last.sha !== stamp.sha ? last : previous ?? null };
    broadcast('green-dev:updated', state.lastGreenDev);
    void lookAtRelease();
  }

  /** An earlier pass no longer counts once a later full run of the same commit fails. */
  function withdrawGreen(job) {
    if (!job.sha || state.lastGreenDev?.sha !== job.sha || ![job.kind, job.groupKind].some(kind => ['full', 'dev-train', 'verify-only', 'classroom-only'].includes(kind))) return;
    state.lastGreenDev = state.lastGreenDev.previous ?? null;
    broadcast('green-dev:updated', state.lastGreenDev);
    void lookAtRelease();
  }

  function maybeStampGreenDev(job, outcome) {
    if (job.status !== 'passed') return;
    const whole = sha => /^[a-f0-9]{40}$/.test(sha ?? '');
    if (job.groupId && job.groupKind === 'dev-train') {
      const legs = state.jobs.filter(item => item.groupId === job.groupId);
      if (legs.length < 2 || !legs.every(item => item.status === 'passed')) return;
      // Both halves must be about the same commit.
      if (legs.some(item => item.sha !== legs[0].sha)) return;
      if (state.lastGreenDev?.groupId === job.groupId) return;
      const verifyLeg = legs.find(item => item.leg === 'verify') ?? job;
      const reused = legs.reduce((sum, item) => sum + Number(item.progress?.reused ?? 0), 0);
      const startTimes = legs.map(item => Date.parse(item.startedAt || '')).filter(Number.isFinite);
      const endTimes = legs.map(item => Date.parse(item.finishedAt || '')).filter(Number.isFinite);
      const elapsedMs = startTimes.length && endTimes.length
        ? Math.max(0, Math.max(...endTimes) - Math.min(...startTimes))
        : (verifyLeg.elapsedMs ?? 0);
      setGreen({
        sha: verifyLeg.sha || job.sha,
        exact: whole(verifyLeg.sha),
        verifiedAt: new Date(now()).toISOString(),
        elapsedMs,
        reused,
        previewUrl: verifyLeg.previewUrl || job.previewUrl,
        jobId: verifyLeg.id,
        groupId: job.groupId,
      });
      return;
    }

    const shouldStampGreen = !job.groupId && (
      outcome?.stampGreenDev === true || (job.kind === 'dev-train' && outcome?.stampGreenDev !== false)
    );
    if (shouldStampGreen) {
      setGreen({
        sha: job.sha,
        exact: whole(job.sha),
        verifiedAt: job.finishedAt,
        elapsedMs: job.elapsedMs ?? 0,
        reused: outcome?.reused ?? job.progress?.reused ?? 0,
        previewUrl: job.previewUrl,
        jobId: job.id,
      });
    }
  }

  async function enqueueJob(input = {}) {
    const kind = String(input.kind || 'quick');
    if (!VALID_KINDS.has(kind)) {
      const err = new Error(`Invalid job kind "${kind}". Expected one of: ${[...VALID_KINDS].join(', ')}`);
      err.statusCode = 400;
      throw err;
    }

    const branch = safeRef(input.branch, 'branch');
    const ref = safeRef(input.ref, 'ref');
    let sha = safeSha(input.sha);
    const repoOverride = ownFolder(input.repoPath, repoPath);
    const pr = input.pr !== undefined && input.pr !== null && input.pr !== '' ? Number(input.pr) : null;
    const fresh = Boolean(input.fresh);
    const supersedeRunning = input.supersedeRunning !== false;

    // Settle on the commit now. Otherwise each computer looks up the branch for itself, and one can have an old copy.
    if (!sha && (ref || branch)) sha = await newestCommit(repoPath, ref || branch);
    const against = kind === 'releases' ? (await desk?.sites())?.onLive : null;
    if (kind === 'releases' && (!against || !sha)) throw Object.assign(new Error('The class test needs a commit, and tuno.cc has to say which version it shows'), { statusCode: 409 });

    const slug = slugifyBranch(branch || ref || sha || 'default');
    const primaryId = makeJobId();
    const preview = await hub.reserve(slug, { branch: branch || slug, sha, jobId: primaryId });
    const dashboardUrl = `${baseUrl}/#job=${primaryId}`;
    const tsIso = new Date(now()).toISOString();

    // The class test is about the last good dev. It must not push a newer version out of the queue.
    const supersededJobIds = kind === 'releases' ? [] : supersedeBranchJobs({
      branch,
      sha,
      newJobId: primaryId,
      tsIso,
      supersedeRunning,
    });
    await showPreviews({ kind, slug, branch, sha, repoPath: repoOverride });

    const fetchable = !sha || isPublished(repoPath, sha);
    const canSplit = (kind === 'full' || kind === 'dev-train') && fetchable && hasAvailableRemoteWorker();
    if (canSplit) {
      const groupId = `grp-${primaryId}`;
      const classroomId = makeJobId();
      const verifyLeg = makeJobRecord({
        id: primaryId,
        kind: 'verify-only',
        slug,
        branch,
        ref,
        sha,
        repoOverride,
        pr,
        fresh,
        dashboardUrl,
        previewUrl: preview.url,
        tsIso,
        groupId,
        groupKind: kind,
        leg: 'verify',
        pinnedToHub: true,
        remoteEligible: false,
        preferRemote: false,
      });
      const classroomLeg = makeJobRecord({
        id: classroomId,
        kind: 'classroom-only',
        slug,
        branch,
        ref,
        sha,
        repoOverride,
        pr,
        fresh,
        dashboardUrl: `${baseUrl}/#job=${classroomId}`,
        previewUrl: preview.url,
        tsIso,
        groupId,
        groupKind: kind,
        leg: 'classroom',
        pinnedToHub: false,
        remoteEligible: true,
        preferRemote: true,
      });

      // Unshift verifyLeg first so reverse iteration schedules verifyLeg before classroomLeg on local fallback.
      state.jobs.unshift(verifyLeg);
      state.jobs.unshift(classroomLeg);
      persist();
      broadcast('job:queued', verifyLeg);
      broadcast('job:queued', classroomLeg);
      setImmediate(() => { void processQueue(); });

      return {
        jobId: verifyLeg.id,
        status: verifyLeg.status,
        slug,
        branch,
        sha,
        kind,
        split: true,
        groupId,
        jobIds: [verifyLeg.id, classroomLeg.id],
        legs: [
          { jobId: verifyLeg.id, kind: verifyLeg.kind, leg: verifyLeg.leg, pinnedToHub: true },
          { jobId: classroomLeg.id, kind: classroomLeg.kind, leg: classroomLeg.leg, remoteEligible: true },
        ],
        dashboardUrl,
        previewUrl: preview.url,
        supersededJobIds,
      };
    }

    const handover = !fetchable && REMOTE_ELIGIBLE_KINDS.has(kind) && /^[a-f0-9]{40}$/.test(sha);
    const pinnedToHub = (!fetchable && !handover) || kind === 'preview' || kind === 'full' || kind === 'dev-train' || kind === 'verify-only' || kind === 'releases';
    const remoteEligible = REMOTE_ELIGIBLE_KINDS.has(kind) && !pinnedToHub;
    const job = makeJobRecord({
      id: primaryId,
      kind,
      slug,
      branch,
      ref,
      sha,
      repoOverride,
      pr,
      fresh,
      dashboardUrl,
      previewUrl: preview.url,
      tsIso,
      pinnedToHub,
      remoteEligible,
      preferRemote: false,
      handover,
      against,
    });

    state.jobs.unshift(job);
    persist();
    broadcast('job:queued', job);
    setImmediate(() => { void processQueue(); });
    void improveEstimate(job);

    return {
      jobId: job.id,
      status: job.status,
      slug: job.slug,
      branch: job.branch,
      sha: job.sha,
      kind: job.kind,
      dashboardUrl: job.dashboardUrl,
      previewUrl: job.previewUrl,
      supersededJobIds,
    };
  }

  /** Runs beside the queue, so that queueing stays instant. The usual time for the kind of job counts until then. */
  async function improveEstimate(job) {
    const minutes = await estimateMinutes(job, repoPath);
    if (closing || minutes === null || job.status !== 'queued') return;
    job.estimateMinutes = minutes;
    persist();
    broadcast('job:queued', job);
  }

  function scheduleGraceWake(delayMs) {
    if (closing) return;
    clearTimeout(graceTimer); // The newest look at the queue knows the shortest wait.
    graceTimer = setTimeout(() => {
      graceTimer = null;
      void processQueue();
    }, Math.max(25, delayMs));
    graceTimer.unref?.();
  }

  function pickNextLocalJob() {
    const ts = now();
    const idleRemote = hasAvailableRemoteWorker({ idleOnly: true });
    let shortestWait = null;

    for (const job of inTurn(state.jobs)) {
      if (lane && job.kind === 'preview') continue;
      // Once it is its turn, the class test waits for the check beside the last job. Nothing starts meanwhile, so more quick checks cannot hold it up.
      if (job.kind === 'releases' && passingJob) return { job: null, waitMs: shortestWait };
      const held = holdFor(job, ts);
      if (held > 0) {
        shortestWait = shortestWait === null ? held : Math.min(shortestWait, held);
        continue;
      }
      if (job.preferRemote && (job.attempts || 0) === 0 && idleRemote) {
        const ageMs = ts - Date.parse(job.queuedAt || '');
        const remaining = Number.isFinite(ageMs) ? remoteClaimGraceMs - ageMs : remoteClaimGraceMs;
        if (remaining > 0) {
          shortestWait = shortestWait === null ? remaining : Math.min(shortestWait, remaining);
          continue;
        }
      }
      return { job, waitMs: null };
    }
    return { job: null, waitMs: shortestWait };
  }

  /**
   * A quick check passes a longer job that is running here: it runs beside it, in a folder of its own. One at a time,
   * and a free computer gets the first chance, because it would not have to share. The class test with old and new pages
   * runs alone: its steps have 12 seconds each, and a busy computer makes them fail by chance.
   */
  function pickPassingJob() {
    if (!activeJob || ['quick', 'releases'].includes(activeJob.kind) || passingJob) return { job: null, waitMs: null };
    const ts = now();
    let waitMs = null;
    for (const job of inTurn(state.jobs)) {
      if (job.kind !== 'quick') continue;
      const left = remoteClaimGraceMs - (ts - Date.parse(job.queuedAt || ''));
      if (left > 0 && job.remoteEligible && hasAvailableRemoteWorker({ idleOnly: true, handover: job.handover })) {
        waitMs = Math.min(waitMs ?? left, left);
        continue;
      }
      return { job, waitMs: null };
    }
    return { job: null, waitMs };
  }

  async function startPassing() {
    if (closing) return;
    const { job, waitMs } = pickPassingJob();
    clearTimeout(passingTimer);
    if (waitMs !== null) {
      passingTimer = setTimeout(() => { void startPassing(); }, Math.max(25, waitMs));
      passingTimer.unref?.();
    }
    if (!job) return;
    await runHere(job, { lane: 'passing' });
    setImmediate(() => { void processQueue(); });
  }

  async function processQueue() {
    void lane?.pump();
    void startPassing();
    if (pumping || closing) return;
    pumping = true;
    try {
      while (!closing) {
        const { job: next, waitMs } = pickNextLocalJob();
        if (!next) {
          if (waitMs !== null) scheduleGraceWake(waitMs);
          break;
        }
        const run = runHere(next);
        void startPassing(); // A quick check may have been waiting behind this one.
        await run;
      }
    } finally {
      pumping = false;
    }
  }

  async function runHere(next, { lane: place = 'main' } = {}) {
    const controller = new AbortController(), passing = place === 'passing';
    const leave = () => {
      controllers.delete(next.id);
      if (passingJob === next) passingJob = null;
      else if (activeJob === next) activeJob = null;
    };
    controllers.set(next.id, controller);
    if (passing) passingJob = next; else if (place === 'main') activeJob = next;
    try {
      next.base = lastPassedSha(next, state.jobs);
      next.status = 'running';
      next.phase = 'starting';
      next.passing = passing;
      next.workerId = 'local';
      next.workerName = localWorkerName;
      next.attempts = (next.attempts || 0) + 1;
      next.leaseExpiresAt = null;
      next.startedAt = new Date(now()).toISOString();
      persist();
      broadcast('job:started', next);

      const startedMs = now();
      let outcome;
      try {
        outcome = await (passing ? passingRunner : place === 'preview' ? buildPreview : jobRunner)(next, {
          signal: controller.signal,
          onPhase: phase => {
            if (next.status !== 'running') return;
            next.phase = phase;
            broadcast('job:progress', { id: next.id, phase, progress: next.progress });
          },
          onProgress: progress => {
            next.progress = progress;
            broadcast('job:progress', { id: next.id, phase: next.phase, progress });
          },
        });
      } catch (err) {
        outcome = {
          status: controller.signal.aborted ? 'cancelled' : 'failed',
          error: err?.message || String(err),
          elapsedMs: now() - startedMs,
        };
      }

      const wrong = otherCommit(next, outcome?.sha);
      if (wrong) outcome = { ...outcome, sha: next.sha, status: 'failed', error: wrong, stampGreenDev: false };

      const wasAborted = controller.signal.aborted;
      if (closing && wasAborted && !next.supersededBy && outcome?.status !== 'passed') {
        // Stopping the service interrupts the job; it does not answer it. It runs again after the restart.
        persist();
        return;
      }
      const finalStatus = wasAborted && outcome?.status !== 'passed'
        ? 'cancelled'
        : (outcome?.status || 'failed');

      next.status = finalStatus;
      next.phase = finalStatus;
      next.finishedAt = new Date(now()).toISOString();
      next.elapsedMs = outcome?.elapsedMs ?? (now() - startedMs);
      if (outcome?.sha) next.sha = outcome.sha;
      if (outcome?.progress) next.progress = outcome.progress;
      if (outcome?.artifacts) next.artifacts = outcome.artifacts;
      if (finalStatus === 'failed' && rerunOnce(next)) {
        persist();
        return;
      }
      if (outcome?.preview?.url) next.previewUrl = outcome.preview.url;
      next.error = finalStatus === 'passed'
        ? null
        : (outcome?.error || (next.supersededBy ? `Superseded by ${next.supersededBy}` : (finalStatus === 'cancelled' ? 'Cancelled' : 'Verification failed')));

      if (finalStatus !== 'passed' && !closing) {
        await hub.releaseIfUnpublished(next.slug);
      }

      noteResult(next);
      maybeStampGreenDev(next, outcome);

      leave();
      persist();
      if (next.kind === 'releases') void lookAtRelease();
      broadcast(finalStatus === 'cancelled' ? 'job:cancelled' : 'job:finished', next);
    } finally {
      leave();
    }
  }

  /** Why a result does not count: it is about another commit than the one the job names. */
  const otherCommit = (job, tested) => job.sha && tested && !String(tested).startsWith(job.sha) ? `Tested ${String(tested).slice(0, 10)} instead of ${job.sha.slice(0, 10)}` : null;

  /** Puts a failed dev job back once. The checks that passed are reused, so only its failures run again. */
  function rerunOnce(job) {
    if (closing || !deservesRerun(job)) return false;
    job.firstFailures = failedChecks(job);
    appendJobLog(job, `[verifyd] Running ${job.firstFailures.length} failed checks once more before reporting them: ${job.firstFailures.join(', ')}\n`);
    Object.assign(job, {
      status: 'queued', phase: 'rerunning', fresh: false, workerId: null, workerName: null, leaseExpiresAt: null, startedAt: null, finishedAt: null, elapsedMs: null, error: null, attempts: 0,
      progress: { total: 0, passed: 0, reused: 0, failed: 0, pending: 0, running: 0, sources: [] },
    });
    broadcast('job:queued', job);
    return true;
  }

  /** Sorts what failed twice from what only stumbled, and links a thread that is already on it. */
  function noteResult(job) {
    if (job.status === 'cancelled') return;
    const failing = failedChecks(job);
    if (job.firstFailures && (job.status === 'passed' || failing.length)) job.unsteady = job.firstFailures.filter(name => !failing.includes(name));
    if (job.unsteady?.length && isDevRun(job)) {
      countSecondTries(state.secondTries, job.unsteady, now());
      broadcast('stumbling:updated', keepStumbling(state.secondTries, now()));
    }
    if (job.status === 'failed') withdrawGreen(job);
    if (job.status === 'failed') job.fix = knownFix(job, state.jobs, state.lastGreenDev);
  }

  /** The failed parts of the run this job belongs to. */
  const failedParts = job => state.jobs.filter(item => item.status === 'failed' && (item === job || (job.groupId && item.groupId === job.groupId))).sort((a, b) => (b === job) - (a === job));

  /** Marks a branch's failure as past once the branch is in dev, whose own full check covers it from then on. */
  async function noteMerged() {
    if (closing || notingMerged) return;
    notingMerged = true;
    try {
      const newest = new Map();
      for (const job of state.jobs) if (job.branch && job.kind !== 'preview' && job.status !== 'cancelled' && !newest.has(job.branch)) newest.set(job.branch, job);
      for (const job of newest.values()) {
        // A run can be shared by two computers, and either part can be the one that failed.
        const parts = failedParts(job).filter(part => !part.merged);
        if (!parts.length || !job.sha || job.branch === 'dev' || isNightlyRun(job) || !await isMerged(repoPath, job.sha)) continue;
        if (closing) return;
        for (const part of parts) { part.merged = true; broadcast('job:finished', part); }
        persist();
      }
    } finally { notingMerged = false; }
  }

  async function promptFor(job) {
    const merges = isDevRun(job) ? await mergesSince(repoPath, state.lastGreenDev?.sha, job.sha) : [];
    return fixPrompt(failedParts(job), { baseUrl, lastGreenDev: state.lastGreenDev, merges, often: keepStumbling(state.secondTries, now()) });
  }

  async function startFixThread(job) {
    const refuse = (message, statusCode = 409) => Object.assign(new Error(message), { statusCode });
    if (job.status !== 'failed' || !(isDevRun(job) || isNightlyRun(job))) throw refuse('Only a failed check of dev or a nightly one can start a fix thread');
    const starting = job.fix?.status === 'starting' && now() - Date.parse(job.fix.startedAt) < 180_000;
    if (starting) throw refuse('A thread is already starting');
    if (job.fix?.status === 'started') return job.fix;
    const parts = failedParts(job), checks = parts.flatMap(failedChecks);
    const name = isNightlyRun(job) ? 'nightly' : 'dev', branch = `fix/${name}-${(job.sha ?? 'unknown').slice(0, 8)}-${randomUUID().slice(0, 4)}`;
    const title = `Fix ${name} ${(job.sha ?? '').slice(0, 8)}: ${checks.length ? `${checks.length} failed check${checks.length === 1 ? '' : 's'}` : 'failed run'}`;
    const set = fix => {
      for (const part of parts) { part.fix = fix; broadcast('job:finished', part); }
      persist();
    };
    set({ status: 'starting', startedAt: new Date(now()).toISOString() });
    try {
      const { threadId, link } = await launchThread({ title, branch, prompt: await promptFor(job), repoPath });
      set({ status: 'started', startedAt: new Date(now()).toISOString(), checks, threadId, link, title, branch });
      return job.fix;
    } catch (err) {
      set(null);
      throw refuse(`T3 could not start the thread: ${err.message}`, 502);
    }
  }

  /** Looks again at what the last good dev still needs before it can go to tuno.cc. One look at a time, in order. */
  function lookAtRelease() {
    if (!desk || closing) return Promise.resolve();
    looking = looking.then(async () => {
      if (closing) return;
      const seen = await readRelease().catch(error => ({ sha: state.lastGreenDev?.sha ?? null, state: 'waiting', waiting: `GitHub could not be asked: ${String(error.message).split('\n')[0]}`, changes: [] }));
      if (closing) return;
      const { test, ...rest } = seen ?? {}, shown = seen ? rest : null;
      if (JSON.stringify(shown) !== JSON.stringify(release)) { release = shown; broadcast('release:updated', release); }
      // The next look waits for this one, so this one must not wait for it.
      if (test) await enqueueJob({ kind: 'releases', branch: 'dev', sha: shown.sha }).then(() => { void lookAtRelease(); }, () => {});
    }).catch(error => { console.error(`Could not look at the release: ${error.message}`); });
    return looking;
  }

  async function readRelease() {
    const green = state.lastGreenDev, { promotion } = state.release;
    if (!green) return null;
    const { onLive, onBeta } = await desk.sites();
    const { dev, main, forward, changes } = await desk.branches(green.sha);
    const about = { sha: green.sha, main, onLive, changes, live: desk.live, beta: desk.beta };
    if (promotion && !promotion.liveAt && onLive === promotion.sha) {
      promotion.liveAt = new Date(now()).toISOString();
      persist();
    }
    if (main === green.sha) {
      if (onLive === green.sha) return { ...about, state: 'live', at: promotion?.sha === green.sha ? promotion.liveAt : null };
      return { ...about, state: 'building', at: promotion?.sha === green.sha ? promotion.at : null, slow: promotion?.sha === green.sha && now() - Date.parse(promotion.at) > SLOW_MS };
    }
    const missing = standing({ green, dev, main, forward, onLive, onBeta, jobs: state.jobs, hasPin: pinIsSet(desk.pin) });
    return missing ? { ...about, state: 'waiting', ...missing } : { ...about, state: 'ready' };
  }

  /** Moves main to exactly the commit that was confirmed, after looking at everything once more. */
  async function promote({ sha, pin, seen }) {
    const refuse = message => Object.assign(new Error(message), { statusCode: 409 });
    if (promoting) throw refuse('A promotion is already under way');
    promoting = true;
    try {
      try { checkPin(desk.pin, pin, state.release.tries, now()); } finally { persist(); }
      if (seen !== true) throw refuse('Look at beta.tuno.cc first');
      const look = await readRelease();
      if (look?.state !== 'ready') throw refuse(look?.waiting ?? 'There is nothing to promote');
      if (look.sha !== sha) throw refuse(`dev is at ${look.sha.slice(0, 8)} now, not ${String(sha).slice(0, 8)}. Look at that version first.`);
      try { await desk.push(sha); } catch (error) { throw Object.assign(new Error(`GitHub refused: ${String(error.stderr || error.message).trim().split('\n').at(-1)}`), { statusCode: 502 }); }
      state.release.promotion = { sha, from: look.main, at: new Date(now()).toISOString(), liveAt: null };
      persist();
      console.log(`Promoted ${look.main} -> ${sha} to main from the dashboard`);
    } finally { promoting = false; }
    await lookAtRelease();
    return release;
  }

  function returnToHub(job, reason) {
    job.status = 'queued';
    job.phase = 'requeued';
    job.workerId = null;
    job.workerName = null;
    job.leaseExpiresAt = null;
    job.pinnedToHub = true;
    job.preferRemote = false;
    job.remoteEligible = false;
    job.failoverReason = reason;
    appendJobLog(job, `[verifyd] Re-queuing job onto hub local worker (attempt ${job.attempts}/${job.maxAttempts ?? maxJobAttempts}).\n`);
    broadcast('job:queued', job);
  }

  function checkLeases() {
    const ts = now();
    let changed = false;
    let shouldWake = false;

    for (const worker of remoteWorkers.values()) {
      if (worker.status !== 'offline' && ts - worker.lastSeenMs > effectiveLeaseMs) {
        worker.status = 'offline';
        worker.activeJobId = null;
        changed = true;
        shouldWake = true;
        broadcast('worker:updated', publicWorker(worker));
      }
    }

    for (const job of state.jobs) {
      if (job.status !== 'running' || !job.workerId || job.workerId === 'local') continue;
      if (!job.leaseExpiresAt || ts < job.leaseExpiresAt) continue;

      const expiredWorker = job.workerName || job.workerId;
      appendJobLog(job, `[verifyd] Lease expired for remote worker ${expiredWorker}.\n`);
      const remote = remoteWorkers.get(job.workerId);
      if (remote && remote.activeJobId === job.id) {
        remote.activeJobId = null;
        remote.status = 'offline';
        broadcast('worker:updated', publicWorker(remote));
      }

      if ((job.attempts || 1) < (job.maxAttempts ?? maxJobAttempts)) {
        returnToHub(job, `Remote worker lease expired (${expiredWorker})`);
      } else {
        job.status = 'failed';
        job.phase = 'failed';
        job.finishedAt = new Date(ts).toISOString();
        job.leaseExpiresAt = null;
        job.error = 'Remote worker lease expired (max attempts reached)';
        broadcast('job:finished', job);
      }
      changed = true;
      shouldWake = true;
    }

    if (changed) persist();
    if (shouldWake) setImmediate(() => { void processQueue(); });
    return changed;
  }

  function claimJobForWorker(body = {}) {
    const workerId = sanitizeWorkerId(body.workerId || body.id);
    if (!workerId) {
      const err = new Error('Missing workerId');
      err.statusCode = 400;
      throw err;
    }
    const ts = now();
    let worker = remoteWorkers.get(workerId);
    const paused = Boolean(body.paused);
    const onAc = body.onAc !== undefined ? Boolean(body.onAc) : true;
    if (!worker) {
      worker = {
        id: workerId,
        name: String(body.name || workerId).slice(0, 80),
        role: 'remote',
        status: paused ? 'paused' : 'online',
        cpus: Number.isFinite(Number(body.cpus)) ? Number(body.cpus) : null,
        memoryGb: Number.isFinite(Number(body.memoryGb)) ? Number(body.memoryGb) : null,
        onAc,
        paused,
        pauseReason: paused ? (body.pauseReason || 'battery') : null,
        activeJobId: null,
        lastSeenMs: ts,
        lastSeenAt: new Date(ts).toISOString(),
      };
      remoteWorkers.set(workerId, worker);
    } else {
      worker.name = body.name ? String(body.name).slice(0, 80) : worker.name;
      if (Number.isFinite(Number(body.cpus))) worker.cpus = Number(body.cpus);
      if (Number.isFinite(Number(body.memoryGb))) worker.memoryGb = Number(body.memoryGb);
      worker.onAc = onAc;
      worker.paused = paused;
      worker.pauseReason = paused ? (body.pauseReason || 'battery') : null;
      worker.status = paused ? 'paused' : 'online';
      worker.lastSeenMs = ts;
      worker.lastSeenAt = new Date(ts).toISOString();
    }

    worker.handover = body.handover === true;
    worker.standbyMs = standbyTime(body);

    if (worker.paused || worker.activeJobId) {
      broadcast('worker:updated', publicWorker(worker));
      return { ok: true, job: null, leaseMs: effectiveLeaseMs };
    }

    const mayStart = job => worker.standbyMs
      ? Boolean(activeJob) && ts - Date.parse(job.queuedAt || '') >= worker.standbyMs
      : holdFor(job, ts) === 0;
    const candidates = inTurn(state.jobs).filter(job => job.remoteEligible && !job.pinnedToHub && mayStart(job)
      // A computer that has not been updated yet would fail a kind it does not know.
      && (job.kind !== 'quick' || body.kinds?.includes?.('quick')) && (!job.handover || worker.handover));
    // Prioritize split legs marked preferRemote before general PR jobs.
    const next = candidates.find(job => job.preferRemote) ?? candidates[0] ?? null;
    if (!next) {
      broadcast('worker:updated', publicWorker(worker));
      return { ok: true, job: null, leaseMs: effectiveLeaseMs };
    }

    next.base = lastPassedSha(next, state.jobs);
    next.status = 'running';
    next.phase = 'claimed';
    next.passing = false;
    next.workerId = worker.id;
    next.workerName = worker.name;
    next.attempts = (next.attempts || 0) + 1;
    next.leaseExpiresAt = ts + effectiveLeaseMs;
    next.startedAt = new Date(ts).toISOString();
    worker.activeJobId = next.id;

    persist();
    broadcast('job:started', next);
    broadcast('worker:updated', publicWorker(worker));
    return { ok: true, job: next, leaseMs: effectiveLeaseMs };
  }

  async function pollDevOnce() {
    // Queue dev beside other work so it gets its turn. One dev run at a time keeps its place in the queue;
    // whatever merged meanwhile is picked up when it ends.
    const devWaiting = state.jobs.some(job => ['queued', 'running'].includes(job.status) && [job.kind, job.groupKind].includes('dev-train'));
    if (closing || pollingDev || devWaiting) return false;
    let polledSha;
    pollingDev = true;
    try {
      polledSha = await gitPollDev(repoPath);
    } catch {
      return false;
    } finally { pollingDev = false; }
    if (closing) return false;
    if (!polledSha) return false;
    if (polledSha === state.lastGreenDev?.sha || polledSha === lastPolledDevSha) return false;
    lastPolledDevSha = polledSha;
    await enqueueJob({
      ref: 'origin/dev',
      sha: polledSha,
      branch: 'dev',
      kind: 'dev-train',
    });
    return true;
  }

  const server = httpServer(async (req, res) => {
    try {
      refuseOtherSites(req);
      const rawUrl = String(req.url || '/');
      const qIndex = rawUrl.indexOf('?');
      const rawPathname = qIndex >= 0 ? rawUrl.slice(0, qIndex) : rawUrl;
      const search = qIndex >= 0 ? rawUrl.slice(qIndex) : '';
      const params = new URLSearchParams(search);
      const method = req.method || 'GET';

      // Dashboard HTML
      if (method === 'GET' && rawPathname === '/') {
        const html = readFileSync(DASHBOARD_PATH);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Length': html.length,
        });
        res.end(html);
        return;
      }

      if (method === 'GET' && rawPathname === '/switcher.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' });
        res.end(switcher(pages));
        return;
      }

      const page = pageFor(pages, rawPathname);
      if (page) {
        await page.handle(req, res, rawPathname);
        return;
      }

      if (method === 'GET' && rawPathname === '/api/health') {
        sendJson(res, 200, { ok: true, pid: process.pid, host: actualHost, port: actualPort, startedAt });
        return;
      }

      if (method === 'GET' && rawPathname === '/api/state') {
        sendJson(res, 200, snapshot());
        return;
      }

      const previewLog = /^\/api\/previews\/([a-z0-9][a-z0-9._-]*)\/log$/.exec(rawPathname);
      if (method === 'GET' && previewLog) {
        const file = safeResolveWithin(dirs.logs, `preview-${previewLog[1]}.log`);
        if (!file || !existsSync(file)) { sendJson(res, 404, { error: 'No log' }); return; }
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
        res.end(readTail(file, 64 * 1024).text);
        return;
      }

      if (method === 'GET' && rawPathname === '/api/workers') {
        sendJson(res, 200, { workers: getWorkersList(), leaseMs: effectiveLeaseMs });
        return;
      }

      if (method === 'GET' && rawPathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.flushHeaders?.();
        res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot())}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (method === 'POST' && rawPathname === '/api/workers/heartbeat') {
        if (!tokenMatches(authToken, req.headers.authorization)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        const body = await readJsonBody(req);
        const workerId = sanitizeWorkerId(body.id || body.workerId);
        if (!workerId) {
          sendJson(res, 400, { error: 'Missing worker id' });
          return;
        }
        const ts = now();
        const paused = Boolean(body.paused);
        const onAc = body.onAc !== undefined ? Boolean(body.onAc) : true;
        const activeJobId = typeof body.activeJobId === 'string' && body.activeJobId ? body.activeJobId : null;
        const existing = remoteWorkers.get(workerId);
        const wasPaused = existing?.paused ?? false;
        const worker = {
          id: workerId,
          name: String(body.name || existing?.name || workerId).slice(0, 80),
          role: 'remote',
          status: paused ? 'paused' : 'online',
          cpus: Number.isFinite(Number(body.cpus)) ? Number(body.cpus) : (existing?.cpus ?? null),
          memoryGb: Number.isFinite(Number(body.memoryGb)) ? Number(body.memoryGb) : (existing?.memoryGb ?? null),
          onAc,
          paused,
          pauseReason: paused ? (body.pauseReason || 'battery') : null,
          activeJobId,
          handover: existing?.handover ?? false,
          standbyMs: standbyTime(body),
          lastSeenMs: ts,
          lastSeenAt: new Date(ts).toISOString(),
        };
        remoteWorkers.set(workerId, worker);

        let cancelJob = false;
        if (activeJobId) {
          const job = state.jobs.find(item => item.id === activeJobId);
          if (job && job.workerId === workerId && job.status === 'running') {
            job.leaseExpiresAt = ts + effectiveLeaseMs;
          } else if (job && (job.status === 'cancelled' || job.workerId !== workerId)) {
            cancelJob = true;
          }
        }
        if (paused && !wasPaused) setImmediate(() => { void processQueue(); });
        broadcast('worker:updated', publicWorker(worker));
        sendJson(res, 200, { ok: true, leaseMs: effectiveLeaseMs, cancelJob });
        return;
      }

      // Worker claim
      if (method === 'POST' && rawPathname === '/api/workers/claim') {
        if (!tokenMatches(authToken, req.headers.authorization)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        const body = await readJsonBody(req);
        const result = claimJobForWorker(body);
        sendJson(res, 200, result);
        return;
      }

      // Worker job progress
      const wProgMatch = /^\/api\/workers\/jobs\/([^/]+)\/progress$/.exec(rawPathname);
      if (method === 'POST' && wProgMatch) {
        if (!tokenMatches(authToken, req.headers.authorization)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        const id = safeDecode(wProgMatch[1]);
        if (!id || !validateEvidenceSegment(id)) {
          sendJson(res, 400, { error: 'Invalid job id' });
          return;
        }
        const body = await readJsonBody(req);
        const workerId = sanitizeWorkerId(body.workerId || body.id);
        const job = state.jobs.find(item => item.id === id);
        if (!job) { sendJson(res, 404, { error: 'Job not found' }); return; }
        if (job.status === 'cancelled') { sendJson(res, 200, { ok: true, cancelled: true }); return; }
        if (!workerId || job.workerId !== workerId || job.status !== 'running') {
          sendJson(res, 409, { error: 'Job lease is no longer held by this worker' });
          return;
        }
        const ts = now();
        job.leaseExpiresAt = ts + effectiveLeaseMs;
        if (typeof body.phase === 'string' && body.phase) job.phase = body.phase;
        if (body.progress && typeof body.progress === 'object') job.progress = body.progress;
        if (typeof body.logChunk === 'string' && body.logChunk.length) appendJobLog(job, body.logChunk);

        const worker = remoteWorkers.get(workerId);
        if (worker) {
          worker.lastSeenMs = ts;
          worker.lastSeenAt = new Date(ts).toISOString();
          worker.status = worker.paused ? 'paused' : 'online';
          worker.activeJobId = job.id;
        }
        broadcast('job:progress', { id: job.id, phase: job.phase, progress: job.progress });
        sendJson(res, 200, { ok: true, leaseMs: effectiveLeaseMs, cancelled: false });
        return;
      }

      // Worker job complete
      const wDoneMatch = /^\/api\/workers\/jobs\/([^/]+)\/complete$/.exec(rawPathname);
      if (method === 'POST' && wDoneMatch) {
        if (!tokenMatches(authToken, req.headers.authorization)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        const id = safeDecode(wDoneMatch[1]);
        if (!id || !validateEvidenceSegment(id)) {
          sendJson(res, 400, { error: 'Invalid job id' });
          return;
        }
        const body = await readJsonBody(req);
        const workerId = sanitizeWorkerId(body.workerId || body.id);
        const job = state.jobs.find(item => item.id === id);
        if (!job) { sendJson(res, 404, { error: 'Job not found' }); return; }
        if (!workerId || job.workerId !== workerId || job.status !== 'running') {
          sendJson(res, 409, { error: 'Job lease is no longer held by this worker' });
          return;
        }

        let finalStatus = ['passed', 'failed', 'cancelled'].includes(body.status) ? body.status : 'failed';
        const wrong = finalStatus === 'cancelled' ? null : otherCommit(job, body.sha);
        if ((wrong || (finalStatus === 'failed' && /^Unable to resolve git commit/.test(body.error || ''))) && job.attempts < (job.maxAttempts ?? maxJobAttempts)) {
          const remote = remoteWorkers.get(workerId);
          if (remote) {
            remote.activeJobId = null;
            broadcast('worker:updated', publicWorker(remote));
          }
          returnToHub(job, wrong ?? `${job.workerName || workerId} could not fetch the commit`);
          persist();
          setImmediate(() => { void processQueue(); });
          sendJson(res, 200, { ok: true, job });
          return;
        }
        if (wrong) finalStatus = 'failed';
        if (body.progress && typeof body.progress === 'object') job.progress = body.progress;
        if (finalStatus === 'failed' && rerunOnce(job)) {
          const remote = remoteWorkers.get(workerId);
          if (remote) {
            remote.activeJobId = null;
            broadcast('worker:updated', publicWorker(remote));
          }
          persist();
          setImmediate(() => { void processQueue(); });
          sendJson(res, 200, { ok: true, job });
          return;
        }
        job.status = finalStatus;
        job.phase = finalStatus;
        job.finishedAt = new Date(now()).toISOString();
        job.leaseExpiresAt = null;
        if (body.elapsedMs !== undefined && Number.isFinite(Number(body.elapsedMs))) {
          job.elapsedMs = Number(body.elapsedMs);
        } else if (job.startedAt) {
          job.elapsedMs = Math.max(0, now() - Date.parse(job.startedAt));
        }
        if (body.sha && !wrong) job.sha = String(body.sha);
        job.error = finalStatus === 'passed' ? null : (wrong || body.error || (finalStatus === 'cancelled' ? 'Cancelled' : 'Remote verification failed'));

        if (typeof body.logTail === 'string' && body.logTail.length) {
          appendJobLog(job, body.logTail, true);
        }

        const worker = remoteWorkers.get(workerId);
        if (worker) {
          worker.activeJobId = null;
          worker.lastSeenMs = now();
          worker.lastSeenAt = new Date(worker.lastSeenMs).toISOString();
          broadcast('worker:updated', publicWorker(worker));
        }

        if (finalStatus !== 'passed' && !closing) {
          await hub.releaseIfUnpublished(job.slug);
        }

        noteResult(job);
        maybeStampGreenDev(job, { reused: body.reused });
        persist();
        broadcast(finalStatus === 'cancelled' ? 'job:cancelled' : 'job:finished', job);
        setImmediate(() => { void processQueue(); });
        sendJson(res, 200, { ok: true, job });
        return;
      }

      // Enqueue job
      if (method === 'POST' && rawPathname === '/api/jobs') {
        if (!tokenMatches(authToken, req.headers.authorization)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        const body = await readJsonBody(req);
        const result = await enqueueJob(body);
        sendJson(res, 202, result);
        return;
      }

      if (method === 'GET' && rawPathname === '/api/jobs') {
        let jobs = state.jobs;
        const statusFilter = params.get('status');
        const branchFilter = params.get('branch');
        const limit = Number(params.get('limit') || 50);
        if (statusFilter) jobs = jobs.filter(job => job.status === statusFilter);
        if (branchFilter) jobs = jobs.filter(job => job.branch === branchFilter);
        const bounded = Number.isFinite(limit) && limit > 0 ? Math.min(limit, MAX_JOB_HISTORY) : 50;
        sendJson(res, 200, { jobs: jobs.slice(0, bounded), total: jobs.length });
        return;
      }

      // Artifacts route (check raw traversal before parsing segments)
      const artifactMatch = /^\/api\/jobs\/([^/]+)\/artifacts\/(.*)$/.exec(rawPathname);
      if (method === 'GET' && artifactMatch) {
        const [, rawId, rawSuffix] = artifactMatch;
        if (hasTraversalSequence(rawId) || hasTraversalSequence(rawSuffix)) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        const id = safeDecode(rawId);
        const suffix = safeDecode(rawSuffix);
        if (!id || !validateEvidenceSegment(id) || !suffix) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        const jobArtifactDir = safeResolveWithin(dirs.artifacts, id);
        if (!jobArtifactDir || !existsSync(jobArtifactDir)) {
          sendJson(res, 404, { error: 'Not Found' });
          return;
        }
        const target = safeResolveWithin(jobArtifactDir, suffix);
        if (!target || !existsSync(target)) {
          sendJson(res, 404, { error: 'Not Found' });
          return;
        }
        const rootReal = realpathSync(jobArtifactDir);
        const targetReal = realpathSync(target);
        if (!(targetReal === rootReal || targetReal.startsWith(rootReal + sep)) || !statSync(targetReal).isFile()) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        const bytes = readFileSync(targetReal);
        res.writeHead(200, {
          'Content-Type': contentType(targetReal),
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': bytes.length,
        });
        res.end(bytes);
        return;
      }

      const logMatch = /^\/api\/jobs\/([^/]+)\/log$/.exec(rawPathname);
      if (method === 'GET' && logMatch) {
        const id = safeDecode(logMatch[1]);
        if (!id || !validateEvidenceSegment(id)) {
          sendJson(res, 400, { error: 'Invalid job id' });
          return;
        }
        const job = state.jobs.find(item => item.id === id);
        if (!job) {
          sendJson(res, 404, { error: 'Job not found' });
          return;
        }
        const tailBytes = Number(params.get('tail') || DEFAULT_TAIL_BYTES);
        const logPath = safeResolveWithin(dirs.logs, `${id}.log`);
        const { text, size, truncated } = logPath
          ? readTail(logPath, Number.isFinite(tailBytes) && tailBytes > 0 ? tailBytes : DEFAULT_TAIL_BYTES)
          : { text: '', size: 0, truncated: false };
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-cache',
          'X-Log-Size': String(size),
          'X-Log-Truncated': truncated ? '1' : '0',
          'Content-Length': Buffer.byteLength(text),
        });
        res.end(text);
        return;
      }

      const cancelMatch = /^\/api\/jobs\/([^/]+)\/cancel$/.exec(rawPathname);
      if (method === 'POST' && cancelMatch) {
        if (!tokenMatches(authToken, req.headers.authorization)) {
          sendJson(res, 401, { error: 'Unauthorized' });
          return;
        }
        const id = safeDecode(cancelMatch[1]);
        if (!id || !validateEvidenceSegment(id)) {
          sendJson(res, 400, { error: 'Invalid job id' });
          return;
        }
        const job = state.jobs.find(item => item.id === id);
        if (!job) {
          sendJson(res, 404, { error: 'Job not found' });
          return;
        }
        if (job.status === 'queued') {
          job.status = 'cancelled';
          job.phase = 'cancelled';
          job.finishedAt = new Date(now()).toISOString();
          job.leaseExpiresAt = null;
          job.error = 'Cancelled by user';
          if (job.kind === 'preview') await hub.mark(job.slug, job.sha, null);
          await hub.releaseIfUnpublished(job.slug);
          persist();
          broadcast('job:cancelled', job);
          sendJson(res, 200, { ok: true, job });
          return;
        }
        if (job.status === 'running' && controllers.has(job.id)) {
          controllers.get(job.id).abort();
          sendJson(res, 200, { ok: true, job, cancelling: true });
          return;
        }
        if (job.status === 'running' && job.workerId && job.workerId !== 'local') {
          job.status = 'cancelled';
          job.phase = 'cancelled';
          job.finishedAt = new Date(now()).toISOString();
          job.leaseExpiresAt = null;
          job.error = 'Cancelled by user';
          const worker = remoteWorkers.get(job.workerId);
          if (worker && worker.activeJobId === job.id) {
            worker.activeJobId = null;
            broadcast('worker:updated', publicWorker(worker));
          }
          persist();
          broadcast('job:cancelled', job);
          sendJson(res, 200, { ok: true, job, cancelling: true });
          return;
        }
        sendJson(res, 200, { ok: true, job, unchanged: true });
        return;
      }

      // Hand a failed run to an agent
      const fixMatch = /^\/api\/jobs\/([^/]+)\/(fix-prompt|fix-thread)$/.exec(rawPathname);
      if (fixMatch && method === (fixMatch[2] === 'fix-prompt' ? 'GET' : 'POST')) {
        const job = state.jobs.find(item => item.id === safeDecode(fixMatch[1]));
        if (!job) { sendJson(res, 404, { error: 'Job not found' }); return; }
        if (fixMatch[2] === 'fix-prompt') {
          if (job.status !== 'failed') { sendJson(res, 409, { error: 'This job did not fail' }); return; }
          sendJson(res, 200, { prompt: await promptFor(job) });
          return;
        }
        if (!tokenMatches(authToken, req.headers.authorization)) { sendJson(res, 401, { error: 'Unauthorized' }); return; }
        if (!fromDashboard(req.headers)) { sendJson(res, 403, { error: 'Use the dashboard to start a thread' }); return; }
        sendJson(res, 200, { ok: true, fix: await startFixThread(job) });
        return;
      }

      // Publish the last good dev
      if (method === 'POST' && rawPathname === '/api/release/promote' && desk) {
        if (!tokenMatches(authToken, req.headers.authorization)) { sendJson(res, 401, { error: 'Unauthorized' }); return; }
        if (!req.headers.origin || !fromDashboard(req.headers)) { sendJson(res, 403, { error: 'Use the dashboard to promote' }); return; }
        const body = await readJsonBody(req);
        sendJson(res, 200, { ok: true, release: await promote({ sha: body.sha, pin: body.pin, seen: body.seen }) });
        return;
      }

      // A commit that is not on GitHub, for the computer that is checking it
      const commitMatch = /^\/api\/jobs\/([^/]+)\/commit$/.exec(rawPathname);
      if (method === 'GET' && commitMatch) {
        if (!tokenMatches(authToken, req.headers.authorization)) { sendJson(res, 401, { error: 'Unauthorized' }); return; }
        const job = state.jobs.find(item => item.id === safeDecode(commitMatch[1]));
        if (!job?.handover || job.status !== 'running') { sendJson(res, 404, { error: 'No commit to hand over' }); return; }
        const pack = await packCommit(repoPath, job.sha);
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': pack.length });
        res.end(pack);
        return;
      }

      const jobMatch = /^\/api\/jobs\/([^/]+)$/.exec(rawPathname);
      if (method === 'GET' && jobMatch) {
        const id = safeDecode(jobMatch[1]);
        if (!id || !validateEvidenceSegment(id)) {
          sendJson(res, 400, { error: 'Invalid job id' });
          return;
        }
        const job = state.jobs.find(item => item.id === id);
        if (!job) {
          sendJson(res, 404, { error: 'Job not found' });
          return;
        }
        sendJson(res, 200, job);
        return;
      }

      // Evidence index
      if (method === 'GET' && rawPathname === '/api/evidence/index') {
        const records = listEvidenceRecords(evidenceStore, {
          setup: params.get('setup') || undefined,
          result: params.get('result') || undefined,
        });
        sendJson(res, 200, { store: evidenceStore, count: records.length, records });
        return;
      }

      // Evidence record GET / PUT
      const evPrefix = '/api/evidence/record/';
      if (rawPathname.startsWith(evPrefix)) {
        const rest = rawPathname.slice(evPrefix.length);
        if (hasTraversalSequence(rest)) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        const parts = rest.split('/');
        if (parts.length !== 2) {
          sendJson(res, 400, { error: 'Invalid evidence path' });
          return;
        }
        const check = safeDecode(parts[0]);
        const file = safeDecode(parts[1]);
        if (!check || !file || !validateEvidenceSegment(check) || !validateEvidenceSegment(file)) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }
        if (!file.endsWith('.json') && !file.endsWith('.log')) {
          sendJson(res, 400, { error: 'Only .json and .log evidence files are allowed' });
          return;
        }
        const target = safeResolveWithin(evidenceStore, check, file);
        if (!target) {
          sendJson(res, 403, { error: 'Forbidden' });
          return;
        }

        if (method === 'GET') {
          if (!existsSync(target)) {
            sendJson(res, 404, { error: 'Evidence record not found' });
            return;
          }
          const rootReal = realpathSync(evidenceStore);
          const targetReal = realpathSync(target);
          if (!targetReal.startsWith(rootReal + sep) || !statSync(targetReal).isFile()) {
            sendJson(res, 403, { error: 'Forbidden' });
            return;
          }
          const bytes = readFileSync(targetReal);
          res.writeHead(200, {
            'Content-Type': file.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
            'Content-Length': bytes.length,
          });
          res.end(bytes);
          return;
        }

        if (method === 'PUT') {
          if (!tokenMatches(authToken, req.headers.authorization)) {
            sendJson(res, 401, { error: 'Unauthorized' });
            return;
          }
          const raw = await readBody(req, MAX_EVIDENCE_BODY);
          if (file.endsWith('.json')) {
            let parsed;
            try { parsed = JSON.parse(raw.toString('utf8')); }
            catch { sendJson(res, 400, { error: 'Invalid JSON payload' }); return; }
            const invalid = validateEvidenceRecord(parsed);
            if (invalid) { sendJson(res, 400, { error: invalid }); return; }
            atomicWriteJson(target, parsed);
          } else {
            atomicWriteFile(target, raw);
          }
          sendJson(res, 200, { ok: true, check, file, size: raw.length });
          return;
        }
      }

      if (hasTraversalSequence(rawPathname)) {
        sendJson(res, 403, { error: 'Forbidden' });
        return;
      }

      sendJson(res, 404, { error: 'Not Found' });
    } catch (err) {
      const code = err?.statusCode || 500;
      if (!res.headersSent) sendJson(res, code, { error: err?.message || 'Internal Server Error' });
      else res.end();
    }
  });

  async function start() {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        resolve();
      });
    });
    const addr = server.address();
    actualHost = typeof addr === 'object' && addr ? addr.address : host;
    actualPort = typeof addr === 'object' && addr ? addr.port : port;
    baseUrl = formatBaseUrl(actualHost, actualPort);

    if (state.previews.length) {
      await hub.restore(state.previews);
    }

    keepaliveTimer = setInterval(() => {
      for (const client of sseClients) {
        try { client.write(': ping\n\n'); } catch { sseClients.delete(client); }
      }
    }, 20_000);
    keepaliveTimer.unref?.();

    const leaseCheckInterval = Math.max(50, Math.min(2000, Math.floor(effectiveLeaseMs / 4)));
    leaseTimer = setInterval(() => { checkLeases(); }, leaseCheckInterval);
    leaseTimer.unref?.();

    // Another computer keeps working through a restart here. Give it time to report before taking its job back.
    for (const job of state.jobs) if (job.status === 'running') job.leaseExpiresAt = now() + effectiveLeaseMs;
    if (state.jobs.some(job => job.status === 'queued')) setImmediate(() => { void processQueue(); });

    // What a restart interrupted, and what an update of the daemon has not shown yet.
    const seen = new Set(), day = now() - 86_400_000;
    for (const job of state.jobs) {
      if (!job.branch || seen.has(job.branch) || job.status === 'cancelled' || ['releases', 'classroom-only'].includes(job.kind) || Date.parse(job.queuedAt) < day) continue;
      seen.add(job.branch);
      const shown = hub.get(job.slug);
      if (['queued', 'running'].includes(job.status) || (shown?.wanted === job.sha && shown.sha !== job.sha && shown.build !== 'failed')) void showPreviews(job);
      else if (cloud && /^[a-f0-9]{40}$/.test(job.sha ?? '') && !isNightlyRun(job)) cloud.watch(job.branch, job.sha);
    }

    if (watchDev) {
      watchTimer = setInterval(() => { void pollDevOnce().finally(noteMerged); }, watchIntervalMs);
      void noteMerged();
      watchTimer.unref?.();
    }
    if (desk) {
      void lookAtRelease();
      releaseTimer = setInterval(() => { void lookAtRelease(); }, watchIntervalMs);
      releaseTimer.unref?.();
    }

    return { host: actualHost, port: actualPort, dashboardUrl: `${baseUrl}/`, close };
  }

  async function close() {
    if (closing) return;
    closing = true;
    for (const job of state.jobs) if (controllers.has(job.id)) job.interrupted = true;
    persist();
    if (releaseTimer) { clearInterval(releaseTimer); releaseTimer = null; }
    if (watchTimer) { clearInterval(watchTimer); watchTimer = null; }
    if (keepaliveTimer) { clearInterval(keepaliveTimer); keepaliveTimer = null; }
    if (leaseTimer) { clearInterval(leaseTimer); leaseTimer = null; }
    if (graceTimer) { clearTimeout(graceTimer); graceTimer = null; }
    if (passingTimer) { clearTimeout(passingTimer); passingTimer = null; }
    lane?.close();
    cloud?.close();
    for (const controller of controllers.values()) controller.abort();
    for (const client of sseClients) {
      try { client.end(); } catch { /* ignore */ }
    }
    sseClients.clear();
    await closePages(pages);
    await hub.closeAll();
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(() => resolve()));
  }

  return { start, close, enqueueJob, pollDevOnce, checkLeases, getState: snapshot, previewHub: hub };
}
