import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { resolveEvidenceStore, validateEvidenceSegment } from './verifyd/store.mjs';

const DEFAULT_URL = 'http://127.0.0.1:7777';

function normalizeBaseUrl(raw) {
  return String(raw || DEFAULT_URL).replace(/\/+$/, '');
}

function authHeaders(token, extra = {}) {
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
}

function detectGitContext(cwd = process.cwd()) {
  const git = args => {
    try {
      return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch { return ''; }
  };
  const branch = git(['branch', '--show-current']) || '';
  const sha = git(['rev-parse', 'HEAD']) || '';
  const repoPath = git(['rev-parse', '--show-toplevel']) || cwd;
  return { branch: branch || null, sha: sha || null, repoPath };
}

function writeJsonAtomic(filePath, value) {
  mkdirSync(join(filePath, '..'), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  renameSync(tmp, filePath);
}

function listLocalEvidence(store) {
  const map = new Map();
  if (!existsSync(store)) return map;
  for (const checkEntry of readdirSync(store, { withFileTypes: true })) {
    if (!checkEntry.isDirectory() || !validateEvidenceSegment(checkEntry.name)) continue;
    const checkDir = join(store, checkEntry.name);
    for (const fileEntry of readdirSync(checkDir, { withFileTypes: true })) {
      if (!fileEntry.isFile() || !fileEntry.name.endsWith('.json') || !validateEvidenceSegment(fileEntry.name)) continue;
      const key = `${checkEntry.name}/${fileEntry.name}`;
      const logFile = fileEntry.name.replace(/\.json$/, '.log');
      map.set(key, {
        check: checkEntry.name,
        file: fileEntry.name,
        logFile,
        path: join(checkDir, fileEntry.name),
        logPath: join(checkDir, logFile),
        hasLog: existsSync(join(checkDir, logFile)),
      });
    }
  }
  return map;
}

/**
 * Syncs local `TUNO_EVIDENCE` records with a remote `tuno-verifyd` daemon.
 */
export async function syncEvidenceCache({
  url = process.env.TUNO_VERIFYD_URL || DEFAULT_URL,
  token = process.env.TUNO_VERIFYD_TOKEN || '',
  store = resolveEvidenceStore(process.env),
  direction = 'both',
  dryRun = false,
  fetchImpl = fetch,
} = {}) {
  const baseUrl = normalizeBaseUrl(url);
  if (!['both', 'pull', 'push'].includes(direction)) {
    throw new Error(`Invalid sync direction "${direction}". Expected both, pull, or push.`);
  }

  const indexRes = await fetchImpl(`${baseUrl}/api/evidence/index`, { headers: authHeaders(token) });
  if (!indexRes.ok) {
    throw new Error(`Failed to fetch remote evidence index (${indexRes.status})`);
  }
  const indexData = await indexRes.json();
  const remoteMap = new Map();
  for (const rec of indexData.records || []) {
    if (!validateEvidenceSegment(rec.check) || !validateEvidenceSegment(rec.file)) continue;
    remoteMap.set(`${rec.check}/${rec.file}`, rec);
  }
  const localMap = listLocalEvidence(store);

  const summary = { url: baseUrl, store, direction, dryRun, pulled: 0, pushed: 0, skipped: 0 };

  if (direction === 'both' || direction === 'pull') {
    for (const [key, rec] of remoteMap) {
      if (localMap.has(key)) { summary.skipped += 1; continue; }
      if (dryRun) { summary.pulled += 1; continue; }
      const jsonUrl = `${baseUrl}/api/evidence/record/${encodeURIComponent(rec.check)}/${encodeURIComponent(rec.file)}`;
      const res = await fetchImpl(jsonUrl, { headers: authHeaders(token) });
      if (!res.ok) continue;
      const parsed = await res.json();
      const destDir = join(store, rec.check);
      mkdirSync(destDir, { recursive: true });
      const logFile = rec.logFile || rec.file.replace(/\.json$/, '.log');
      const localLogPath = join(destDir, logFile);
      parsed.log = localLogPath;
      writeJsonAtomic(join(destDir, rec.file), parsed);
      if (rec.hasLog && validateEvidenceSegment(logFile)) {
        const logUrl = `${baseUrl}/api/evidence/record/${encodeURIComponent(rec.check)}/${encodeURIComponent(logFile)}`;
        const logRes = await fetchImpl(logUrl, { headers: authHeaders(token) });
        if (logRes.ok) {
          const buf = Buffer.from(await logRes.arrayBuffer());
          writeFileSync(localLogPath, buf);
        }
      }
      summary.pulled += 1;
    }
  }

  if (direction === 'both' || direction === 'push') {
    for (const [key, local] of localMap) {
      if (remoteMap.has(key)) { summary.skipped += 1; continue; }
      if (dryRun) { summary.pushed += 1; continue; }
      const rawJson = readFileSync(local.path, 'utf8');
      const jsonUrl = `${baseUrl}/api/evidence/record/${encodeURIComponent(local.check)}/${encodeURIComponent(local.file)}`;
      const res = await fetchImpl(jsonUrl, {
        method: 'PUT',
        headers: authHeaders(token, { 'Content-Type': 'application/json' }),
        body: rawJson,
      });
      if (!res.ok) throw new Error(`Failed to push ${key} (${res.status})`);
      if (local.hasLog && validateEvidenceSegment(local.logFile)) {
        const logUrl = `${baseUrl}/api/evidence/record/${encodeURIComponent(local.check)}/${encodeURIComponent(local.logFile)}`;
        await fetchImpl(logUrl, {
          method: 'PUT',
          headers: authHeaders(token, { 'Content-Type': 'text/plain; charset=utf-8' }),
          body: readFileSync(local.logPath),
        });
      }
      summary.pushed += 1;
    }
  }

  return summary;
}

/**
 * Executes a `verifyd-client` command (`enqueue`, `status`, `cancel`, `sync-cache`).
 */
export async function runClient(argv = [], {
  env = process.env,
  cwd = process.cwd(),
  fetchImpl = fetch,
  stdout = line => console.log(line),
} = {}) {
  const [command = 'status', ...rest] = argv;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      url: { type: 'string' },
      token: { type: 'string' },
      kind: { type: 'string' },
      branch: { type: 'string' },
      sha: { type: 'string' },
      ref: { type: 'string' },
      repo: { type: 'string' },
      pr: { type: 'string' },
      fresh: { type: 'boolean', default: false },
      direction: { type: 'string', default: 'both' },
      store: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
    strict: true,
  });

  const baseUrl = normalizeBaseUrl(values.url || env.TUNO_VERIFYD_URL || DEFAULT_URL);
  const token = values.token ?? env.TUNO_VERIFYD_TOKEN ?? '';

  if (command === 'enqueue') {
    const git = detectGitContext(cwd);
    const payload = {
      kind: values.kind || 'preview',
      branch: values.branch ?? git.branch ?? undefined,
      sha: values.sha ?? git.sha ?? undefined,
      ref: values.ref || undefined,
      repoPath: values.repo || git.repoPath || undefined,
      pr: values.pr ? Number(values.pr) : undefined,
      fresh: values.fresh || undefined,
    };
    const res = await fetchImpl(`${baseUrl}/api/jobs`, {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Enqueue failed (${res.status})`);
    if (values.json) {
      stdout(JSON.stringify(data, null, 2));
    } else {
      stdout(`Queued ${data.jobId} (${data.kind}${data.split ? ', split' : ''}) for ${data.branch || data.slug}${data.sha ? ` @ ${data.sha.slice(0, 10)}` : ''}`);
      if (data.split && Array.isArray(data.legs)) {
        stdout(`  Group:     ${data.groupId} (${data.legs.map(l => `${l.leg}:${l.jobId}`).join(', ')})`);
      }
      stdout(`  Dashboard: ${data.dashboardUrl}`);
      stdout(`  Preview:   ${data.previewUrl}`);
      if (data.supersededJobIds?.length) stdout(`  Superseded: ${data.supersededJobIds.join(', ')}`);
    }
    return data;
  }

  if (command === 'status') {
    const res = await fetchImpl(`${baseUrl}/api/state`, { headers: authHeaders(token) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Status failed (${res.status})`);
    if (values.json) {
      stdout(JSON.stringify(data, null, 2));
    } else {
      const g = data.lastGreenDev;
      stdout(`tuno-verifyd @ ${data.daemon?.url || baseUrl}`);
      stdout(`  Last green dev: ${g ? `${g.sha?.slice(0, 10)} (${g.verifiedAt})` : 'none'}`);
      stdout(`  Active: ${data.activeJob ? `${data.activeJob.id} (${data.activeJob.kind} ${data.activeJob.branch || data.activeJob.slug}, ${data.activeJob.phase})` : 'idle'}`);
      stdout(`  Queued: ${data.queuedJobs?.length ?? 0}`);
      const workers = data.workers || [];
      stdout(`  Workers: ${workers.length}`);
      for (const w of workers) {
        const stateLabel = w.status === 'paused' ? `paused (${w.pauseReason || 'battery'})` : w.status;
        stdout(`    - ${w.name || w.id} (${w.role}): ${stateLabel}${w.activeJobId ? ` [running ${w.activeJobId}]` : ''}`);
      }
      stdout(`  Previews: ${(data.previews || []).length}`);
      for (const p of data.previews || []) {
        stdout(`    - ${p.branch || p.slug}: ${p.url} [${p.status}]`);
      }
    }
    return data;
  }

  if (command === 'cancel') {
    const id = positionals[0];
    if (!id) throw new Error('Usage: verifyd-client.mjs cancel <jobId>');
    const res = await fetchImpl(`${baseUrl}/api/jobs/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: authHeaders(token),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Cancel failed (${res.status})`);
    stdout(values.json ? JSON.stringify(data, null, 2) : `Cancelled ${id}: ${data.job?.status}`);
    return data;
  }

  if (command === 'sync-cache') {
    const result = await syncEvidenceCache({
      url: baseUrl,
      token,
      store: values.store || resolveEvidenceStore(env),
      direction: values.direction,
      dryRun: values['dry-run'],
      fetchImpl,
    });
    if (values.json) {
      stdout(JSON.stringify(result, null, 2));
    } else {
      stdout(`Evidence sync (${result.direction}${result.dryRun ? ', dry-run' : ''}): ${result.pulled} pulled, ${result.pushed} pushed, ${result.skipped} already present`);
    }
    return result;
  }

  throw new Error(`Unknown command "${command}". Expected: enqueue | status | cancel | sync-cache`);
}

if (import.meta.main) {
  try {
    await runClient(process.argv.slice(2));
  } catch (err) {
    console.error(err.message || err);
    process.exitCode = 1;
  }
}
