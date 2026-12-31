import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { availableParallelism, homedir, hostname, totalmem } from 'node:os';
import { join } from 'node:path';
import { syncEvidenceCache } from '../verifyd-client.mjs';
import { unpackCommit } from './handover.mjs';
import { createDefaultRunner } from './runner.mjs';
import { VALID_KINDS } from './turns.mjs';
import { ensureLayout, resolveEvidenceStore } from './store.mjs';

const MAX_LOG_TAIL = 16 * 1024;

export function resolveWorkerHome(env = process.env) {
  return env.TUNO_VERIFYD_WORKER_HOME || join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'tuno-verifyd-worker');
}

function readTrimmed(filePath) {
  if (!existsSync(filePath)) return null;
  try { return readFileSync(filePath, 'utf8').trim(); } catch { return null; }
}

/**
 * Checks Linux sysfs power supplies to determine whether the machine is on AC power.
 * Returns `true` when no power supply info exists (desktop/VM default).
 */
export function isOnAcPower(powerSupplyDir = '/sys/class/power_supply') {
  if (!existsSync(powerSupplyDir)) return true;
  let entries;
  try {
    entries = readdirSync(powerSupplyDir);
  } catch {
    return true;
  }
  if (!entries.length) return true;

  let sawMainsOnline = false;
  let anyMainsOnline = false;
  let sawBattery = false;
  let anyBatteryDischarging = false;

  for (const name of entries) {
    const dir = join(powerSupplyDir, name);
    const type = (readTrimmed(join(dir, 'type')) || '').toLowerCase();
    const online = readTrimmed(join(dir, 'online'));
    const status = (readTrimmed(join(dir, 'status')) || '').toLowerCase();

    const isMains = type === 'mains' || type === 'usb' || /^(ac|adp|mains|usb|ucsi)/i.test(name);
    const isBattery = type === 'battery' || /^bat/i.test(name);

    if (isMains && online !== null) {
      sawMainsOnline = true;
      if (online === '1') anyMainsOnline = true;
    }
    if (isBattery) {
      sawBattery = true;
      if (status === 'discharging') anyBatteryDischarging = true;
    }
  }

  if (anyMainsOnline) return true;
  if (sawBattery) {
    if (anyBatteryDischarging) return false;
    if (sawMainsOnline) return false;
    return true;
  }
  if (sawMainsOnline) return false;
  return true;
}

function normalizeUrl(raw) {
  return String(raw || '').replace(/\/+$/, '');
}

function sanitizeId(raw) {
  return String(raw || 'worker').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'worker';
}

/**
 * Pull-based remote verification worker for laptops or secondary machines over Tailscale.
 * Pulls jobs from the desktop hub, syncs Evidence records both ways, and supports --ac-only.
 */
export function createVerifydWorker({
  hubUrl,
  id,
  name = hostname(),
  token = process.env.TUNO_VERIFYD_TOKEN || '',
  acOnly = false,
  standbyMs = 0,
  pollMs = 2000,
  heartbeatMs,
  home = resolveWorkerHome(),
  evidenceStore = resolveEvidenceStore(),
  repoPath = process.cwd(),
  powerSupplyDir = '/sys/class/power_supply',
  checkAcPower = () => isOnAcPower(powerSupplyDir),
  runner,
  syncCache = syncEvidenceCache,
  unpack = unpackCommit,
  fetchImpl = fetch,
  onEvent = () => {},
} = {}) {
  if (!hubUrl) throw new Error('Worker requires hubUrl (--hub <url>)');
  const baseUrl = normalizeUrl(hubUrl);
  const authToken = typeof token === 'string' && token.length ? token : null;
  const workerId = sanitizeId(id || `${name}-${process.pid}`);
  const cpus = availableParallelism();
  const memoryGb = Math.max(1, Math.round(totalmem() / (1024 ** 3)));
  const effectiveHeartbeatMs = heartbeatMs ?? Math.max(250, Math.min(8000, Math.floor(pollMs * 2)));

  ensureLayout(home);

  const jobRunner = runner ?? createDefaultRunner({
    repoPath,
    home,
    evidenceStore,
    previewHub: null,
    ghStatus: false,
  });

  let activeJobId = null;
  let activeController = null;
  let running = false;
  let stopped = false;
  let pollTimer = null;
  let heartbeatTimer = null;
  let lastPaused = null;

  const headers = (extra = {}) => {
    const out = { 'Content-Type': 'application/json', ...extra };
    if (authToken) out.Authorization = `Bearer ${authToken}`;
    return out;
  };

  async function postJson(path, body) {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function powerState() {
    const onAc = Boolean(checkAcPower());
    const paused = Boolean(acOnly && !onAc);
    const pauseReason = paused ? 'battery' : null;
    if (paused !== lastPaused) {
      lastPaused = paused;
      onEvent('power', { onAc, paused, pauseReason });
    }
    return { onAc, paused, pauseReason };
  }

  async function sendHeartbeat() {
    const { onAc, paused, pauseReason } = powerState();
    try {
      const { ok, data } = await postJson('/api/workers/heartbeat', {
        id: workerId,
        name,
        cpus,
        memoryGb,
        onAc,
        paused,
        pauseReason,
        standbyMs,
        activeJobId,
      });
      if (ok && data?.cancelJob && activeController && !activeController.signal.aborted) {
        activeController.abort();
      }
      return { ok, data, onAc, paused, pauseReason };
    } catch (err) {
      onEvent('error', { phase: 'heartbeat', error: err.message });
      return { ok: false, error: err.message, onAc, paused, pauseReason };
    }
  }

  /** Fetches a commit that is not on GitHub from the hub. The hub takes the job back when this error reaches it. */
  async function takeOver(job) {
    try {
      const res = await fetchImpl(`${baseUrl}/api/jobs/${encodeURIComponent(job.id)}/commit`, { headers: headers() });
      if (!res.ok) throw new Error(`the hub answered ${res.status}`);
      await unpack(repoPath, job.sha, Buffer.from(await res.arrayBuffer()));
    } catch (err) {
      throw new Error(`Unable to resolve git commit for ${job.sha}: ${err.message}`);
    }
  }

  async function executeJob(job, power) {
    activeJobId = job.id;
    activeController = new AbortController();
    let logBuffer = '';
    let logTail = '';
    let lastPhase = 'starting';
    let lastProgress = job.progress ?? { total: 0, passed: 0, reused: 0, failed: 0, pending: 0, running: 0, sources: [] };
    let flushChain = Promise.resolve();
    let progressTimer = null;

    const appendTail = chunk => {
      logTail = (logTail + chunk).slice(-MAX_LOG_TAIL);
      logBuffer += chunk;
    };

    const flushProgress = (force = false) => {
      if (!force && !logBuffer) return flushChain;
      const chunk = logBuffer;
      logBuffer = '';
      flushChain = flushChain.then(async () => {
        try {
          const { ok, data } = await postJson(`/api/workers/jobs/${encodeURIComponent(job.id)}/progress`, {
            workerId,
            phase: lastPhase,
            progress: lastProgress,
            ...(chunk ? { logChunk: chunk } : {}),
            onAc: power.onAc,
          });
          if (ok && data?.cancelled && activeController && !activeController.signal.aborted) {
            activeController.abort();
          }
        } catch (err) {
          onEvent('error', { phase: 'progress', jobId: job.id, error: err.message });
        }
      });
      return flushChain;
    };

    onEvent('job:claimed', { jobId: job.id, kind: job.kind, branch: job.branch });

    try {
      // Pull cached Evidence passes from the desktop hub before executing.
      try {
        await syncCache({
          url: baseUrl,
          token: authToken || '',
          store: evidenceStore,
          direction: 'pull',
          fetchImpl,
        });
      } catch (err) {
        appendTail(`[worker] Evidence pull skipped: ${err.message}\n`);
      }

      progressTimer = setInterval(() => { void flushProgress(true); }, Math.max(250, Math.min(5000, effectiveHeartbeatMs)));
      progressTimer.unref?.();

      const startedMs = Date.now();
      let outcome;
      try {
        if (job.handover) await takeOver(job);
        outcome = await jobRunner(job, {
          signal: activeController.signal,
          onPhase: phase => {
            lastPhase = phase;
            void flushProgress(true);
          },
          onProgress: progress => {
            lastProgress = progress;
            void flushProgress(true);
          },
          onLogChunk: chunk => {
            appendTail(String(chunk || ''));
            if (logBuffer.length >= 2048) void flushProgress(true);
          },
        });
      } catch (err) {
        outcome = {
          status: activeController.signal.aborted ? 'cancelled' : 'failed',
          error: err?.message || String(err),
          elapsedMs: Date.now() - startedMs,
        };
      }

      if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
      await flushProgress(true);

      // Push new Evidence records produced on this worker back to the hub.
      try {
        await syncCache({
          url: baseUrl,
          token: authToken || '',
          store: evidenceStore,
          direction: 'push',
          fetchImpl,
        });
      } catch (err) {
        appendTail(`[worker] Evidence push skipped: ${err.message}\n`);
      }

      const finalStatus = activeController.signal.aborted && outcome?.status !== 'passed'
        ? 'cancelled'
        : (outcome?.status || 'failed');

      await postJson(`/api/workers/jobs/${encodeURIComponent(job.id)}/complete`, {
        workerId,
        status: finalStatus,
        sha: outcome?.sha || job.sha || null,
        elapsedMs: outcome?.elapsedMs ?? (Date.now() - startedMs),
        error: finalStatus === 'passed' ? null : (outcome?.error || (finalStatus === 'cancelled' ? 'Cancelled' : 'Failed')),
        progress: outcome?.progress || lastProgress,
        reused: outcome?.reused ?? outcome?.progress?.reused ?? lastProgress?.reused ?? 0,
        logTail,
      });

      onEvent('job:completed', { jobId: job.id, status: finalStatus });
      return { claimed: true, jobId: job.id, status: finalStatus };
    } finally {
      if (progressTimer) clearInterval(progressTimer);
      activeJobId = null;
      activeController = null;
      await sendHeartbeat();
    }
  }

  async function pollOnce() {
    if (stopped) return { claimed: false, skipped: 'stopped' };
    if (running) return { claimed: false, skipped: 'busy' };

    const power = powerState();
    if (power.paused) {
      await sendHeartbeat();
      return { claimed: false, skipped: 'battery' };
    }

    running = true;
    try {
      const { ok, data } = await postJson('/api/workers/claim', {
        workerId,
        name,
        cpus,
        memoryGb,
        onAc: power.onAc,
        paused: false,
        standbyMs,
        kinds: [...VALID_KINDS],
        handover: true,
      });
      if (!ok || !data?.job) return { claimed: false };
      return await executeJob(data.job, power);
    } catch (err) {
      onEvent('error', { phase: 'poll', error: err.message });
      return { claimed: false, error: err.message };
    } finally {
      running = false;
    }
  }

  async function start() {
    stopped = false;
    await sendHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (!running) void sendHeartbeat();
    }, effectiveHeartbeatMs);
    heartbeatTimer.unref?.();

    pollTimer = setInterval(() => {
      void pollOnce();
    }, Math.max(50, pollMs));
    pollTimer.unref?.();

    // Kick off an immediate poll without blocking start().
    void pollOnce();
    return { workerId, name, hubUrl: baseUrl, stop };
  }

  async function stop() {
    if (stopped) return;
    stopped = true;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    activeController?.abort();
  }

  return { workerId, name, start, stop, sendHeartbeat, pollOnce, isPaused: () => powerState().paused };
}
