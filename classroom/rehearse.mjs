// Runs class rehearsals against class servers on this machine, a few side by side. Each has its own server.
//
//   npm run build:official
//   npm ci --prefix classroom
//   node classroom/rehearse.mjs [--fresh] [words from a rehearsal's name ...]
//
// Never contacts a hosted room: it starts its own server and drops CLASSROOM_URL.
import { spawn } from 'node:child_process';
import { appendFileSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { connect, createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { collectDependencies } from '../scripts/import-graph.mjs';
import { Evidence } from '../scripts/verification-evidence.mjs';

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

/** Mixed-version rehearsals build external commits, so keep them uncached unless those inputs are fingerprinted. */
export const isCacheableRehearsal = name => !name.startsWith('mixed-version-rehearsal.mjs');

/** Classroom worker runtime inputs that Wrangler executes in a separate child process. */
export function workerRuntimeFiles(projectRoot = root) {
  const extras = ['classroom/wrangler.jsonc', 'classroom/wrangler.toml', 'classroom/package.json', 'classroom/package-lock.json']
    .filter(rel => existsSync(path.join(projectRoot, rel)));
  const deps = collectDependencies(projectRoot, ['classroom/worker.js']);
  return [...new Set([...deps, ...extras])].sort();
}

/** Maps a requested pathname served by Wrangler's static assets layer to files under dist/hosted/. */
export function resolveHostedAsset(projectRoot, pathname, statusCode = 200) {
  if (pathname === '/class-api' || pathname.startsWith('/class-api/')) return { files: [], unmapped: false };
  const hostedRoot = path.resolve(projectRoot, 'dist/hosted');
  const existing = rel => {
    const abs = path.join(projectRoot, rel);
    return existsSync(abs) && statSync(abs).isFile() ? rel : undefined;
  };
  const files = ['dist/hosted/_redirects', 'dist/hosted/_headers'].map(existing).filter(Boolean);
  if (statusCode >= 300 && statusCode < 400) return { files, unmapped: false };
  if (statusCode === 404) {
    const notFound = existing('dist/hosted/404.html');
    if (notFound) files.push(notFound);
    return { files, unmapped: false };
  }
  let decoded = pathname;
  try { decoded = decodeURIComponent(pathname); } catch { return { files, unmapped: true }; }
  const rel = path.posix.normalize(decoded).replace(/^\/+/, '');
  if (rel.startsWith('..') || path.isAbsolute(rel)) return { files, unmapped: true };
  const candidates = !rel || decoded.endsWith('/')
    ? [`${rel}index.html`]
    : [rel, `${rel}/index.html`];
  for (const candidate of candidates) {
    const abs = path.resolve(hostedRoot, candidate);
    const relative = path.relative(hostedRoot, abs).split(path.sep).join('/');
    if (!relative || relative.startsWith('../') || path.isAbsolute(relative)) continue;
    const hit = existing(`dist/hosted/${relative}`);
    if (hit) {
      files.push(hit);
      return { files, unmapped: false };
    }
  }
  return { files, unmapped: true };
}

function allHostedFiles(projectRoot) {
  const hostedRoot = path.join(projectRoot, 'dist/hosted');
  if (!existsSync(hostedRoot)) return [];
  const files = [];
  for (const entry of readdirSync(hostedRoot, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const rel = path.relative(projectRoot, path.join(entry.parentPath, entry.name)).split(path.sep).join('/');
    files.push(rel);
  }
  return files.sort();
}

function rewriteHeaders(headers, origHost, upstreamHost) {
  const next = { ...headers, host: upstreamHost };
  if (headers.origin === `http://${origHost}`) next.origin = `http://${upstreamHost}`;
  return next;
}

/** Local request-recording HTTP + WebSocket proxy in front of Wrangler so served dist/hosted files enter Evidence. */
export async function startRecordingProxy({ projectRoot = root, listenPort = 0, upstreamPort }) {
  const served = new Set();
  const sockets = new Set();
  let unmapped = false;
  const record = (pathname, statusCode) => {
    const result = resolveHostedAsset(projectRoot, pathname, statusCode);
    for (const file of result.files) served.add(file);
    if (result.unmapped) unmapped = true;
  };
  const server = http.createServer((request, response) => {
    const origHost = request.headers.host || `127.0.0.1:${listenPort}`;
    const upstreamHost = `${origHost.startsWith('127.0.0.1') ? '127.0.0.1' : 'localhost'}:${upstreamPort}`;
    const url = new URL(request.url || '/', `http://${origHost}`);
    const upstream = http.request({
      host: '127.0.0.1',
      port: upstreamPort,
      method: request.method,
      path: request.url,
      headers: rewriteHeaders(request.headers, origHost, upstreamHost),
    }, reply => {
      record(url.pathname, reply.statusCode ?? 200);
      const headers = { ...reply.headers };
      if (typeof headers.location === 'string') {
        headers.location = headers.location.replace(new RegExp(`^http://(?:localhost|127\\.0\\.0\\.1):${upstreamPort}(?=/|$)`), `http://${origHost}`);
      }
      response.writeHead(reply.statusCode ?? 502, headers);
      reply.pipe(response);
    });
    upstream.on('error', () => {
      if (!response.headersSent) response.writeHead(502).end();
      else response.destroy();
    });
    request.pipe(upstream);
  });
  server.on('upgrade', (request, socket, head) => {
    const origHost = request.headers.host || `127.0.0.1:${listenPort}`;
    const upstreamHost = `${origHost.startsWith('127.0.0.1') ? '127.0.0.1' : 'localhost'}:${upstreamPort}`;
    const headers = rewriteHeaders(request.headers, origHost, upstreamHost);
    const upstream = connect(upstreamPort, '127.0.0.1', () => {
      const lines = [`${request.method} ${request.url} HTTP/1.1`];
      for (const [name, value] of Object.entries(headers)) {
        if (Array.isArray(value)) for (const item of value) lines.push(`${name}: ${item}`);
        else if (value !== undefined) lines.push(`${name}: ${value}`);
      }
      upstream.write(lines.join('\r\n') + '\r\n\r\n');
      if (head.length) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    });
    for (const item of [socket, upstream]) sockets.add(item);
    const cleanup = (end, other) => {
      end.on('error', () => other.destroy());
      end.on('close', () => { sockets.delete(end); other.destroy(); });
    };
    cleanup(upstream, socket);
    cleanup(socket, upstream);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(listenPort, '127.0.0.1', resolve);
  });
  return {
    port: server.address().port,
    reset() { served.clear(); unmapped = false; },
    servedFiles() { return unmapped ? allHostedFiles(projectRoot) : [...served].sort(); },
    async close() {
      for (const socket of sockets) socket.destroy();
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

const freePort = () => new Promise(resolve => { const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); }); });
const listening = port => new Promise(resolve => {
  const socket = connect({ port, host: '127.0.0.1' });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

const activeChildren = new Set();
const activeTempDirs = new Set();

function start(command, args, options, children) {
  // Each command gets its own process group, so its browsers and servers stop with it.
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true, ...options });
  children.add(child);
  activeChildren.add(child);
  child.stop = signal => { try { process.kill(-child.pid, signal); } catch { /* Already gone. */ } };
  return child;
}

async function classServer(port, folder, state, projectRoot, cleanEnv, children) {
  const server = start('./node_modules/.bin/wrangler', ['dev', '--assets', '../dist/hosted', '--port', String(port), '--inspector-port', '0', '--persist-to', path.join(state, String(port))], {
    cwd: path.join(projectRoot, 'classroom'),
    env: { ...cleanEnv, CI: '1', WRANGLER_SEND_METRICS: 'false' },
  }, children);
  const log = path.join(folder, `class-server-${port}.log`);
  writeFileSync(log, '');
  for (const stream of [server.stdout, server.stderr]) stream.on('data', data => appendFileSync(log, data));
  for (let i = 0; !await listening(port); i++) {
    if (i > 240 || server.exitCode !== null) throw Error(`The class server did not start. See ${log}`);
    await delay(250);
  }
  return {
    port,
    stop() {
      server.stop('SIGKILL');
      children.delete(server);
      activeChildren.delete(server);
    },
  };
}

export async function runRehearsals(args = [], options = {}) {
  const {
    root: projectRoot = root,
    list = rehearsals,
    homePort = home,
    store,
    env: rawEnv = process.env,
    serverFactory,
    laneCount = lanes,
    maxMs = limit,
    quiet = false,
  } = options;
  const logLine = line => { if (!quiet) console.log(line); };
  const { values, positionals: words } = parseArgs({ args, allowPositionals: true, options: { fresh: { type: 'boolean', default: false } } });
  const chosen = words.length ? list.filter(name => words.some(word => name.includes(word))) : [...list];
  if (!chosen.length) throw Error('No rehearsal has that name.');
  if (!existsSync(path.join(projectRoot, 'dist/hosted'))) throw Error('Run npm run build:official first.');

  const { CLASSROOM_URL, EXPECTED_REVISION, CLOUDFLARE_API_TOKEN, ...cleanEnv } = rawEnv;
  const screenshots = cleanEnv.TUNO_SCREENSHOTS === '1' ? 'all' : 'failures';
  const reuse = !values.fresh && screenshots !== 'all';
  const browser = cleanEnv.TUNO_BROWSER || 'chromium';
  const evidence = new Evidence({ root: projectRoot, reuse, env: cleanEnv, ...(store ? { store } : {}) });

  const jobFor = name => ({ check: `classroom: ${browser}: ${name}` });
  const started = Date.now();
  const reusedResults = new Map();
  const executedResults = new Map();
  const earlierFailures = new Map();

  for (const name of chosen) {
    if (!isCacheableRehearsal(name)) continue;
    const hit = evidence.find(jobFor(name));
    if (hit.failures) earlierFailures.set(name, hit.failures);
    if (hit.pass) {
      reusedResults.set(name, {
        name,
        result: 'passed',
        seconds: 0,
        ...(hit.failures ? { earlierFailures: hit.failures } : {}),
        reused: { passedAt: new Date(hit.pass.finishedAt).toISOString(), revision: hit.pass.revision, elapsedMs: hit.pass.elapsedMs },
      });
      logLine(`reused       0.0s  ${name}`);
    }
  }

  const folder = path.join(projectRoot, 'dist/validation/rehearsals');
  mkdirSync(folder, { recursive: true });
  const toRun = chosen.filter(name => !reusedResults.has(name));
  const children = new Set();
  const proxies = [];
  const servers = [];
  let state;

  if (toRun.length) {
    const queue = toRun.filter(name => !homeOnly.has(name));
    const atHome = toRun.filter(name => homeOnly.has(name));
    if (atHome.length && await listening(homePort)) throw Error(`Port ${homePort} is in use. Stop the other class server first.`);
    if (!serverFactory && !existsSync(path.join(projectRoot, 'classroom/node_modules/.bin/wrangler'))) {
      throw Error('Run npm ci --prefix classroom first.');
    }
    const runtimeFiles = workerRuntimeFiles(projectRoot);
    state = mkdtempSync(path.join(tmpdir(), 'tuno-class-'));
    activeTempDirs.add(state);
    try {
      const ports = [];
      if (atHome.length) ports.push(homePort);
      while (ports.length < Math.min(laneCount, toRun.length)) {
        const port = await freePort();
        if (!ports.includes(port)) ports.push(port);
      }
      const lanePairs = await Promise.all(ports.map(async listenPort => {
        const upstream = serverFactory
          ? await serverFactory({ port: listenPort, projectRoot, state, folder })
          : await classServer(await freePort(), folder, state, projectRoot, cleanEnv, children);
        servers.push(upstream);
        const proxy = await startRecordingProxy({ projectRoot, listenPort, upstreamPort: upstream.port });
        proxies.push(proxy);
        return { port: proxy.port, proxy, isHome: listenPort === homePort };
      }));
      await Promise.all(lanePairs.map(async lane => {
        for (let name; (name = (lane.isHome && atHome.shift()) || queue.shift());) {
          lane.proxy.reset();
          const [file, ...fileArgs] = name.split(' ');
          const log = path.join(folder, name.replace(/[^a-z0-9.-]+/gi, '-') + '.log');
          const output = createWriteStream(log);
          const cacheable = isCacheableRehearsal(name);
          const traceDir = cacheable ? mkdtempSync(path.join(state, 'trace-')) : undefined;
          const childStarted = Date.now();
          const childEnv = {
            ...cleanEnv,
            CI: '1',
            WRANGLER_SEND_METRICS: 'false',
            CLASSROOM_URL: `http://${name.endsWith('--band') ? '127.0.0.1' : 'localhost'}:${lane.port}`,
            ...(traceDir ? evidence.env(traceDir) : {}),
          };
          const child = start(process.execPath, ['classroom/' + file, ...fileArgs], { cwd: projectRoot, env: childEnv }, children);
          let tail = '', timedOut = false;
          for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output.write(data); tail = (tail + data).slice(-8000); });
          const timer = setTimeout(() => { timedOut = true; child.stop('SIGKILL'); }, maxMs);
          const code = await new Promise(resolve => { child.once('error', () => resolve(1)); child.once('close', resolve); });
          clearTimeout(timer);
          child.stop('SIGKILL');
          children.delete(child);
          activeChildren.delete(child);
          await new Promise(resolve => output.end(resolve));
          const elapsedMs = Date.now() - childStarted;
          const seconds = Math.round(elapsedMs / 100) / 10;
          const result = timedOut ? 'timed out' : code === 0 ? 'passed' : 'failed';
          if (cacheable && traceDir) {
            const extraFiles = [...runtimeFiles, ...lane.proxy.servedFiles()];
            evidence.save(jobFor(name), { result: timedOut ? 'failed' : result, timedOut, elapsedMs, log }, traceDir, extraFiles);
          }
          logLine(`${result.padEnd(9)} ${String(seconds).padStart(6)}s  ${name}`);
          if (result !== 'passed' && !quiet) console.log(tail.replace(/^/gm, '    '));
          const failures = earlierFailures.get(name);
          executedResults.set(name, { name, result, seconds, ...(failures ? { earlierFailures: failures } : {}) });
        }
      }));
    } finally {
      await Promise.all(proxies.map(proxy => proxy.close().catch(() => {})));
      for (const server of servers) {
        try { await server.stop?.(); } catch { /* Already stopped. */ }
      }
      for (const child of children) {
        child.stop('SIGKILL');
        activeChildren.delete(child);
      }
      await delay(200);
      rmSync(state, { recursive: true, force: true });
      activeTempDirs.delete(state);
    }
  }

  const results = chosen.map(name => reusedResults.get(name) ?? executedResults.get(name)).filter(Boolean);
  const bad = results.filter(item => item.result !== 'passed');
  const reusedCount = results.filter(item => item.reused).length;
  const executedCount = results.length - reusedCount;
  const unsteady = results.filter(item => item.earlierFailures).map(item => item.name);
  const summary = {
    checkedAt: new Date().toISOString(),
    elapsedMs: Date.now() - started,
    passed: results.length - bad.length,
    total: chosen.length,
    executed: executedCount,
    reused: reusedCount,
    unsteady,
    results,
  };
  writeFileSync(path.join(folder, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  if (reusedCount) {
    const oldest = results.filter(item => item.reused).map(item => item.reused.passedAt).sort()[0];
    logLine(`${reusedCount} of ${chosen.length} rehearsals were reused: each passed on exactly this code, the oldest on ${oldest}. --fresh runs them all.`);
  }
  for (const name of unsteady) {
    const item = results.find(entry => entry.name === name);
    logLine(`Unsteady: ${name} also failed ${item.earlierFailures} time${item.earlierFailures === 1 ? '' : 's'} on exactly this code.`);
  }
  logLine(`${summary.passed} of ${chosen.length} rehearsals passed (${executedCount} executed, ${reusedCount} reused) in ${Math.round(summary.elapsedMs / 1000)}s, ${laneCount} at a time.`);
  if (bad.length || results.length !== chosen.length) {
    logLine(`Did not pass: ${bad.map(item => item.name).join(', ')}`);
  }
  return summary;
}

if (import.meta.main) {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      for (const child of activeChildren) child.stop('SIGKILL');
      for (const dir of activeTempDirs) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
      process.exit(130);
    });
  }
  const summary = await runRehearsals(process.argv.slice(2));
  if (summary.passed !== summary.total) process.exitCode = 1;
}
