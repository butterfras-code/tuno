import { parseArgs } from 'node:util';
import { resolveBindConfig } from './verifyd/network.mjs';
import { releaseDesk } from './verifyd/release.mjs';
import { loadPages, parsePages } from './verifyd/pages.mjs';
import { createVerifydServer } from './verifyd/server.mjs';
import { askCloudflare } from './verifyd/cloudflare.mjs';
import { resolveEvidenceStore, resolveVerifydHome } from './verifyd/store.mjs';
import { createVerifydWorker, resolveWorkerHome } from './verifyd/worker.mjs';

const HELP = `Usage: node scripts/verifyd.mjs [options]

Hub mode (default):
  --host <ip>                  Bind address (default: 127.0.0.1)
  --port <num>                 Daemon HTTP port (default: 7777)
  --tailscale                  Auto-detect local Tailscale IPv4 (100.64.0.0/10)
  --watch-dev                  Poll origin/dev and queue dev-train for new commits
  --watch-interval <seconds>   Poll interval for --watch-dev (default: 60)
  --lease-ms <ms>              Remote worker lease timeout (default: 30000)
  --preview-port-start <num>   First preview port (default: 7801)
  --preview-port-end <num>     Last preview port (default: 7820)
  --gh-status                  Report GitHub commit statuses via gh api

Remote worker mode:
  --worker                     Run as a pull-based remote worker
  --hub <url>                  Hub URL (e.g. http://100.125.52.13:7777; or TUNO_VERIFYD_URL)
  --ac-only                    Pause claiming jobs while on battery power
  --standby <minutes>          Only take jobs that waited this long while the hub was busy
  --name <label>               Human-readable worker name (default: hostname)
  --poll-ms <ms>               Claim poll interval in ms (default: 2000)

Shared options:
  --repo <path>                Source git repository path (default: cwd)
  --home <path>                State root (hub: ~/.cache/tuno-verifyd, worker: ~/.cache/tuno-verifyd-worker)
  --evidence <path>            Evidence cache store (default: ~/.cache/tuno-verification-evidence)
  --token <secret>             Optional bearer token for mutating/worker endpoints
  --help                       Show this help
`;

function parseIntOpt(name, raw, fallback) {
  if (raw === undefined) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`Invalid --${name}: ${raw}`);
  return n;
}

const { values } = parseArgs({
  options: {
    host: { type: 'string' },
    port: { type: 'string' },
    tailscale: { type: 'boolean', default: false },
    'watch-dev': { type: 'boolean', default: false },
    'watch-interval': { type: 'string' },
    'lease-ms': { type: 'string' },
    worker: { type: 'boolean', default: false },
    hub: { type: 'string' },
    'ac-only': { type: 'boolean', default: false },
    standby: { type: 'string' },
    name: { type: 'string' },
    'poll-ms': { type: 'string' },
    repo: { type: 'string' },
    home: { type: 'string' },
    evidence: { type: 'string' },
    'preview-port-start': { type: 'string' },
    'preview-port-end': { type: 'string' },
    token: { type: 'string' },
    'gh-status': { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
  strict: true,
});

if (values.help) {
  process.stdout.write(HELP);
  process.exit(0);
}

const evidenceStore = values.evidence || resolveEvidenceStore(process.env);
const repoPath = values.repo || process.cwd();
const token = values.token ?? process.env.TUNO_VERIFYD_TOKEN ?? '';

if (values.worker) {
  const hubUrl = values.hub || process.env.TUNO_VERIFYD_URL || '';
  if (!hubUrl) {
    console.error('Worker mode requires --hub <url> (or TUNO_VERIFYD_URL).');
    process.exit(1);
  }
  const home = values.home || resolveWorkerHome(process.env);
  const pollMs = parseIntOpt('poll-ms', values['poll-ms'], 2000);
  const standby = parseIntOpt('standby', values.standby, 0);
  if (values.standby !== undefined && !standby) throw new Error('--standby needs at least 1 minute');
  const worker = createVerifydWorker({
    hubUrl,
    name: values.name,
    token,
    acOnly: values['ac-only'],
    standbyMs: standby * 60_000,
    pollMs: Math.max(100, pollMs),
    home,
    evidenceStore,
    repoPath,
    onEvent: (event, info) => {
      if (event === 'power') console.log(`[worker] power: onAc=${info.onAc}${info.paused ? ` (paused: ${info.pauseReason})` : ''}`);
      else if (event === 'job:claimed') console.log(`[worker] claimed ${info.jobId} (${info.kind} ${info.branch || ''})`);
      else if (event === 'job:completed') console.log(`[worker] completed ${info.jobId}: ${info.status}`);
      else if (event === 'error') console.error(`[worker] ${info.phase}: ${info.error}`);
    },
  });

  const started = await worker.start();
  const keepAlive = setInterval(() => {}, 60_000);
  console.log(`tuno-verifyd worker "${started.name}" (${started.workerId}) connected to ${started.hubUrl}`);
  console.log(`  state: ${home}`);
  console.log(`  evidence: ${evidenceStore}`);
  console.log(`  poll: ${Math.max(100, pollMs)}ms${values['ac-only'] ? ' · ac-only' : ''}${standby ? ` · standby (${standby} min)` : ''}`);
  if (token) console.log('  auth: bearer token configured');

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nReceived ${signal}, stopping tuno-verifyd worker…`);
    clearInterval(keepAlive);
    await started.stop();
    process.exit(0);
  }
  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
} else {
  const bind = resolveBindConfig({
    host: values.host,
    port: values.port,
    tailscale: values.tailscale,
    env: process.env,
  });

  const home = values.home || resolveVerifydHome(process.env);
  const watchIntervalSeconds = parseIntOpt('watch-interval', values['watch-interval'], 60);
  const leaseMs = parseIntOpt('lease-ms', values['lease-ms'], Number(process.env.TUNO_VERIFYD_LEASE_MS || 30_000));
  const previewPortStart = parseIntOpt('preview-port-start', values['preview-port-start'], 7801);
  const previewPortEnd = parseIntOpt('preview-port-end', values['preview-port-end'], 7820);
  const ghStatus = values['gh-status'] || process.env.TUNO_VERIFYD_GH_STATUS === '1';

  const pages = await loadPages(parsePages(process.env.TUNO_VERIFYD_PAGES), { repoPath });
  const daemon = createVerifydServer({
    pages,
    host: bind.host,
    port: bind.port,
    home,
    evidenceStore,
    repoPath,
    token,
    watchDev: values['watch-dev'],
    desk: values['watch-dev'] ? releaseDesk({ repoPath }) : null,
    cloudflare: values['watch-dev'] ? sha => askCloudflare(repoPath, sha) : null,
    watchIntervalMs: Math.max(5, watchIntervalSeconds) * 1000,
    leaseMs,
    ghStatus,
    previewPortStart,
    previewPortEnd,
  });

  const started = await daemon.start();
  console.log(`tuno-verifyd listening at ${started.dashboardUrl}`);
  console.log(`  state: ${home}`);
  console.log(`  evidence: ${evidenceStore}`);
  console.log(`  previews: ports ${previewPortStart}-${previewPortEnd} on ${started.host}`);
  console.log(`  lease timeout: ${leaseMs}ms`);
  for (const page of pages) console.log(`  page: ${started.dashboardUrl.replace(/\/$/, '')}${page.prefix}/`);
  if (values['watch-dev']) console.log(`  watch-dev: polling origin/dev every ${Math.max(5, watchIntervalSeconds)}s`);
  if (token) console.log('  auth: bearer token required on mutating/worker endpoints');
  if (ghStatus) console.log('  github: reporting commit statuses via gh api');

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nReceived ${signal}, shutting down tuno-verifyd…`);
    await started.close();
    process.exit(0);
  }

  process.on('SIGINT', () => { void shutdown('SIGINT'); });
  process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
}
