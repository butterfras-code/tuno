import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixPrompt, fromDashboard, launchT3Thread, mergedIntoDev } from '../scripts/verifyd/fixes.mjs';
import { ownFolder, safeRef, safeSha } from '../scripts/verifyd/guard.mjs';
import { detectTailscaleIpv4, formatBaseUrl, isTailscaleIpv4, resolveBindConfig } from '../scripts/verifyd/network.mjs';
import { loadPages, pageFor, parsePages, switcher } from '../scripts/verifyd/pages.mjs';
import { PreviewHub } from '../scripts/verifyd/previews.mjs';
import { createDefaultRunner, keepFailureLogs, parseValidationProgress, waitUntilUnused } from '../scripts/verifyd/runner.mjs';
import { commitIsPublished, createVerifydServer } from '../scripts/verifyd/server.mjs';
import { loadState, slugifyBranch, validateEvidenceSegment, hasTraversalSequence } from '../scripts/verifyd/store.mjs';
import { VerificationPool } from '../scripts/verification-runner.mjs';
import { canMovePool, movePool } from '../scripts/verifyd/more-runners.mjs';
import { changedSince, quickChecks, quickNotes, takeTurn } from '../scripts/verifyd/quick.mjs';
import { holdMs, inTurn, lastPassedSha, LONGEST_HOLD_MS } from '../scripts/verifyd/turns.mjs';
import { createVerifydWorker, isOnAcPower } from '../scripts/verifyd/worker.mjs';
import { configuredToken, configuredUrl, runClient, syncEvidenceCache } from '../scripts/verifyd-client.mjs';
import { countSecondTries, keepStumbling } from '../scripts/verifyd/fixes.mjs';

const execFileAsync = promisify(execFile);
// The daemon runs these tests too. Its own password must not reach the ones started here.
delete process.env.TUNO_VERIFYD_TOKEN;

function makeTempDir(t, prefix = 'tuno-verifyd-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function rawGet(urlStr) {
  const parsed = new URL(urlStr);
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: urlStr.slice(parsed.origin.length),
      method: 'GET',
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

function writeSampleHosted(dir, {
  title = 'tUno Test',
  cssContent = 'body { font-family: Nunito; }',
  redirects = '/notes /notes/ 301\n/watch /watch/ 301\n',
  headers = '/tune/*\n  Cache-Control: no-cache\n/watch/*\n  Cache-Control: no-cache\n  X-Robots-Tag: noindex\n  Permissions-Policy: microphone=(), autoplay=()\n',
} = {}) {
  mkdirSync(join(dir, 'notes'), { recursive: true });
  mkdirSync(join(dir, 'watch'), { recursive: true });
  mkdirSync(join(dir, 'fonts'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), `<!doctype html><title>${title}</title><link rel="stylesheet" href="/fonts/text-abc123.css">`);
  writeFileSync(join(dir, 'notes/index.html'), `<!doctype html><title>Notes - ${title}</title>`);
  writeFileSync(join(dir, 'watch/index.html'), `<!doctype html><title>Watch - ${title}</title>`);
  writeFileSync(join(dir, 'fonts/text-abc123.css'), cssContent);
  writeFileSync(join(dir, '404.html'), '<!doctype html><title>Missing</title>');
  writeFileSync(join(dir, '_redirects'), redirects);
  writeFileSync(join(dir, '_headers'), headers);
}

function waitFor(predicate, { timeoutMs = 4000, intervalMs = 15 } = {}) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tick = () => {
      try {
        const value = predicate();
        if (value) return resolve(value);
      } catch (err) {
        return reject(err);
      }
      if (Date.now() > deadline) return reject(new Error('Timed out waiting for condition'));
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}

test('network bind config defaults safely to loopback and handles Tailscale detection', () => {
  assert.equal(isTailscaleIpv4('100.89.149.71'), true);
  assert.equal(isTailscaleIpv4('100.64.0.1'), true);
  assert.equal(isTailscaleIpv4('100.127.255.254'), true);
  assert.equal(isTailscaleIpv4('100.63.255.255'), false);
  assert.equal(isTailscaleIpv4('100.128.0.1'), false);
  assert.equal(isTailscaleIpv4('192.168.1.5'), false);
  assert.equal(isTailscaleIpv4('0.0.0.0'), false);

  assert.deepEqual(resolveBindConfig({ env: {} }), { host: '127.0.0.1', port: 7777, tailscale: false });
  assert.deepEqual(
    resolveBindConfig({ tailscale: true, env: {}, detectTailscale: () => '100.89.149.71' }),
    { host: '100.89.149.71', port: 7777, tailscale: true },
  );
  assert.deepEqual(
    resolveBindConfig({ tailscale: true, env: { TUNO_VERIFYD_HOST: '127.0.0.1', TUNO_VERIFYD_PORT: '0' }, detectTailscale: () => { throw new Error('should not call'); } }),
    { host: '127.0.0.1', port: 0, tailscale: false },
  );
  assert.equal(formatBaseUrl('127.0.0.1', 7777), 'http://127.0.0.1:7777');
  assert.equal(formatBaseUrl('::1', 7777), 'http://[::1]:7777');

  // CLI path succeeds
  assert.equal(
    detectTailscaleIpv4({ exec: () => '100.89.149.71\n', interfaces: () => ({}) }),
    '100.89.149.71',
  );
  // Interface fallback prefers tailscale0
  assert.equal(
    detectTailscaleIpv4({
      exec: () => { throw new Error('missing'); },
      interfaces: () => ({
        eth0: [{ family: 'IPv4', internal: false, address: '192.168.1.10' }],
        tun0: [{ family: 'IPv4', internal: false, address: '100.70.1.2' }],
        tailscale0: [{ family: 'IPv4', internal: false, address: '100.89.149.71' }],
      }),
    }),
    '100.89.149.71',
  );
  // Throws instead of falling back to 0.0.0.0
  assert.throws(
    () => detectTailscaleIpv4({ exec: () => { throw new Error('missing'); }, interfaces: () => ({}) }),
    /Tailscale IPv4/,
  );
});

test('store helpers sanitize branch slugs and reject traversal', () => {
  assert.equal(slugifyBranch('origin/feature/My Branch!'), 'feature-my-branch');
  assert.equal(slugifyBranch('refs/heads/dev'), 'dev');
  const longSlug = slugifyBranch('feature/' + 'a'.repeat(80));
  assert.ok(longSlug.length <= 48);
  assert.equal(validateEvidenceSegment('chromium-test.mjs'), true);
  assert.equal(validateEvidenceSegment('..'), false);
  assert.equal(validateEvidenceSegment('.hidden'), false);
  assert.equal(validateEvidenceSegment('a/b'), false);
  assert.equal(hasTraversalSequence('/api/jobs/1/artifacts/%2e%2e/state.json'), true);
  assert.equal(hasTraversalSequence('/api/jobs/1/artifacts/../../state.json'), true);
  assert.equal(hasTraversalSequence('/api/jobs/1/artifacts/a\\b'), true);
  assert.equal(hasTraversalSequence('/api/jobs/1/artifacts/failures/shot.png'), false);
});

test('parseValidationProgress supports release, browser, legacy array, and object rehearsal formats', t => {
  const dir = makeTempDir(t);
  mkdirSync(join(dir, 'dist/validation/rehearsals'), { recursive: true });
  writeFileSync(join(dir, 'dist/validation/summary.json'), JSON.stringify({
    results: [
      { check: 'a', result: 'passed' },
      { check: 'b', result: 'passed', reused: { passedAt: '2026-12-27T00:00:00Z' } },
      { check: 'c', result: 'failed' },
      { check: 'd', result: 'queued' },
    ],
  }));
  writeFileSync(join(dir, 'dist/validation/rehearsals/summary.json'), JSON.stringify([
    { name: 'r1', result: 'passed', seconds: 1 },
    { name: 'r2', result: 'failed', seconds: 2 },
  ]));
  const legacy = parseValidationProgress(dir);
  assert.deepEqual(legacy, {
    total: 6,
    passed: 3,
    reused: 1,
    failed: 2,
    pending: 0,
    running: 1,
    sources: ['release', 'classroom'],
  });

  writeFileSync(join(dir, 'dist/validation/rehearsals/summary.json'), JSON.stringify({
    total: 3,
    passed: 2,
    reused: 1,
    results: [
      { name: 'r1', result: 'passed' },
      { name: 'r2', result: 'passed', reused: { passedAt: '2026-12-27T00:00:00Z' } },
      { name: 'r3', result: 'timed out' },
    ],
  }));
  const modern = parseValidationProgress(dir);
  assert.equal(modern.total, 7);
  assert.equal(modern.passed, 4);
  assert.equal(modern.reused, 2);
  assert.equal(modern.failed, 2);
});

test('PreviewHub serves root-relative assets, _redirects, _headers, atomic swaps, and LRU eviction', async t => {
  const home = makeTempDir(t);
  const srcA = makeTempDir(t, 'hosted-a-');
  const srcB = makeTempDir(t, 'hosted-b-');
  const srcC = makeTempDir(t, 'hosted-c-');
  writeSampleHosted(srcA, { title: 'Version A' });
  writeSampleHosted(srcB, { title: 'Version B' });
  writeSampleHosted(srcC, { title: 'Version C' });

  const events = [];
  const hub = new PreviewHub({
    home,
    host: '127.0.0.1',
    portStart: 0,
    maxPreviews: 2,
    onUpdate: (kind, entry) => events.push({ kind, slug: entry.slug }),
  });
  t.after(() => hub.closeAll());

  const devEntry = await hub.publish('dev', srcA, { branch: 'dev', sha: '1'.repeat(40) });
  const feat1 = await hub.publish('feat-1', srcB, { branch: 'feat/1', sha: '2'.repeat(40) });

  // Root-relative assets, _redirects, /index.html 308, _headers, blocked _* files, traversal
  const rootRes = await fetch(devEntry.url);
  assert.equal(rootRes.status, 200);
  assert.match(await rootRes.text(), /Version A/);
  assert.equal(rootRes.headers.get('cache-control'), 'no-cache');

  const cssRes = await fetch(`${devEntry.url}fonts/text-abc123.css`);
  assert.equal(cssRes.status, 200);
  assert.match(cssRes.headers.get('content-type') || '', /text\/css/);

  const redirRes = await fetch(`${devEntry.url}notes?foo=1`, { redirect: 'manual' });
  assert.equal(redirRes.status, 301);
  assert.equal(redirRes.headers.get('location'), '/notes/?foo=1');

  const indexRedir = await fetch(`${devEntry.url}notes/index.html`, { redirect: 'manual' });
  assert.equal(indexRedir.status, 308);
  assert.equal(indexRedir.headers.get('location'), '/notes/');

  const watchRes = await fetch(`${devEntry.url}watch/`);
  assert.equal(watchRes.status, 200);
  assert.equal(watchRes.headers.get('x-robots-tag'), 'noindex');
  assert.equal(watchRes.headers.get('permissions-policy'), 'microphone=(), autoplay=()');

  assert.equal((await fetch(`${devEntry.url}_redirects`)).status, 404);
  assert.equal((await fetch(`${devEntry.url}_headers`)).status, 404);
  assert.equal((await rawGet(`${devEntry.url}../state.json`)).status, 403);
  assert.equal((await rawGet(`${devEntry.url}%2e%2e/state.json`)).status, 403);

  // Atomic swap keeps the exact same port and updates content
  const updated = await hub.publish('dev', srcC, { branch: 'dev', sha: '3'.repeat(40) });
  assert.equal(updated.port, devEntry.port);
  assert.match(await (await fetch(devEntry.url)).text(), /Version C/);

  // Publishing a 3rd preview evicts non-dev LRU (`feat-1`) rather than `dev`
  const feat2 = await hub.publish('feat-2', srcB, { branch: 'feat/2', sha: '4'.repeat(40) });
  assert.ok(feat2.port > 0);
  assert.equal(hub.get('feat-1'), null);
  assert.ok(hub.get('dev'));
  assert.ok(hub.get('feat-2'));
  assert.ok(events.some(ev => ev.kind === 'evicted' && ev.slug === 'feat-1'));
  assert.notEqual(feat1.port, 0);
});

test('queue superseding cancels stale queued and running non-dev-train jobs while preserving dev-train and same-SHA', async t => {
  const home = makeTempDir(t);
  const evidenceStore = makeTempDir(t, 'ev-');
  const gates = new Map();
  const started = [];

  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    runner: async (job, { signal }) => {
      started.push({ id: job.id, branch: job.branch, sha: job.sha, kind: job.kind });
      return new Promise(resolve => {
        const timer = setTimeout(() => resolve({ status: 'passed', sha: job.sha, elapsedMs: 10 }), 2500);
        const release = () => { clearTimeout(timer); resolve({ status: 'passed', sha: job.sha, elapsedMs: 10 }); };
        gates.set(job.id, release);
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          resolve({ status: 'cancelled', sha: job.sha, elapsedMs: 5 });
        }, { once: true });
      });
    },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());

  const post = async body => {
    const t0 = Date.now();
    const res = await fetch(`${srv.dashboardUrl}api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const elapsed = Date.now() - t0;
    const data = await res.json();
    return { status: res.status, elapsed, data };
  };

  // Start feature job A (sha 1111)
  const j1 = await post({ kind: 'smart', branch: 'feat/x', sha: '1'.repeat(40) });
  assert.equal(j1.status, 202);
  assert.ok(j1.elapsed < 500);
  await waitFor(() => started.some(s => s.id === j1.data.jobId));

  // Same SHA does NOT supersede running job A
  const jSame = await post({ kind: 'preview', branch: 'feat/x', sha: '1'.repeat(40) });
  assert.deepEqual(jSame.data.supersededJobIds, []);

  // Different SHA on same branch supersedes both running j1 and queued jSame
  const j2 = await post({ kind: 'smart', branch: 'feat/x', sha: '2'.repeat(40) });
  assert.ok(j2.data.supersededJobIds.includes(j1.data.jobId));
  assert.ok(j2.data.supersededJobIds.includes(jSame.data.jobId));
  await waitFor(() => started.some(s => s.id === j2.data.jobId));
  gates.get(j2.data.jobId)();
  await waitFor(() => daemon.getState().activeJob === null);

  // Manual cancel of a running job
  const jCancel = await post({ kind: 'browser', branch: 'feat/y', sha: '3'.repeat(40) });
  await waitFor(() => started.some(s => s.id === jCancel.data.jobId));
  const cancelRes = await fetch(`${srv.dashboardUrl}api/jobs/${jCancel.data.jobId}/cancel`, { method: 'POST' });
  assert.equal(cancelRes.status, 200);
  await waitFor(() => daemon.getState().recentJobs.find(j => j.id === jCancel.data.jobId)?.status === 'cancelled');

  // Running dev-train is NOT superseded by a newer push on dev
  const dt1 = await post({ kind: 'dev-train', branch: 'dev', sha: '4'.repeat(40) });
  await waitFor(() => started.some(s => s.id === dt1.data.jobId));
  const dt2 = await post({ kind: 'dev-train', branch: 'dev', sha: '5'.repeat(40) });
  assert.equal(dt2.data.supersededJobIds.includes(dt1.data.jobId), false);
  gates.get(dt1.data.jobId)();
  await waitFor(() => started.some(s => s.id === dt2.data.jobId));
  gates.get(dt2.data.jobId)();
  await waitFor(() => daemon.getState().activeJob === null);
});

test('SSE events, lastGreenDev stamping, persistence across restart, and watch-dev idle polling', async t => {
  const home = makeTempDir(t);
  const evidenceStore = makeTempDir(t, 'ev-');
  const hosted = makeTempDir(t, 'hosted-');
  writeSampleHosted(hosted, { title: 'Green Dev' });

  let pollSha = 'a'.repeat(40);
  const daemon1 = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    watchDev: true,
    watchIntervalMs: 60_000,
    gitPollDev: () => pollSha,
    runner: async (job, { onPhase, onProgress }) => {
      onPhase('verifying');
      onProgress({ total: 2, passed: 1, reused: 1, failed: 0, pending: 1, running: 0, sources: ['release'] });
      if (job.sha === 'b'.repeat(40)) {
        return { status: 'failed', sha: job.sha, error: 'boom', elapsedMs: 12 };
      }
      const preview = await daemon1.previewHub.publish(job.slug, hosted, { branch: job.branch, sha: job.sha, jobId: job.id });
      return {
        status: 'passed',
        sha: job.sha,
        elapsedMs: 42,
        reused: 1,
        progress: { total: 2, passed: 2, reused: 1, failed: 0, pending: 0, running: 0, sources: ['release'] },
        preview,
        stampGreenDev: job.kind === 'dev-train',
      };
    },
  });
  const srv1 = await daemon1.start();

  // Connect to SSE stream
  const abort = new AbortController();
  // Also after a failed assertion: an open server or stream keeps the whole test run from ending.
  t.after(async () => { abort.abort(); await srv1.close(); });
  const sseRes = await fetch(`${srv1.dashboardUrl}api/events`, { signal: abort.signal });
  assert.equal(sseRes.status, 200);
  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';
  const events = [];
  const pump = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = sseBuffer.indexOf('\n\n')) >= 0) {
          const block = sseBuffer.slice(0, idx);
          sseBuffer = sseBuffer.slice(idx + 2);
          const evMatch = /^event:\s*(.+)$/m.exec(block);
          const dataMatch = /^data:\s*(.+)$/m.exec(block);
          if (evMatch && dataMatch) events.push({ event: evMatch[1], data: JSON.parse(dataMatch[1]) });
        }
      }
    } catch { /* aborted */ }
  })();

  await waitFor(() => events.some(e => e.event === 'snapshot'));

  // Non-dev-train passing job must NOT stamp lastGreenDev
  await daemon1.enqueueJob({ kind: 'preview', branch: 'feat/demo', sha: 'c'.repeat(40) });
  await waitFor(() => daemon1.getState().activeJob === null && daemon1.getState().recentJobs.some(j => j.status === 'passed'));
  assert.equal(daemon1.getState().lastGreenDev, null);

  // watch-dev auto-enqueues dev-train on new origin/dev SHA and stamps lastGreenDev
  assert.equal(await daemon1.pollDevOnce(), true);
  assert.equal(await daemon1.pollDevOnce(), false, 'same polled SHA should not enqueue twice');
  await waitFor(() => daemon1.getState().lastGreenDev?.sha === 'a'.repeat(40));
  // The state changes before its events have crossed the connection.
  for (const name of ['green-dev:updated', 'job:progress', 'preview:updated']) await waitFor(() => events.some(e => e.event === name));

  // Failing dev-train must NOT overwrite lastGreenDev
  pollSha = 'b'.repeat(40);
  assert.equal(await daemon1.pollDevOnce(), true);
  await waitFor(() => daemon1.getState().recentJobs.some(j => j.sha === 'b'.repeat(40) && j.status === 'failed'));
  assert.equal(daemon1.getState().lastGreenDev.sha, 'a'.repeat(40));

  abort.abort();
  await pump.catch(() => {});
  await srv1.close();

  // Simulate crash leaving a running job in state.json
  const stateFile = join(home, 'state.json');
  const persisted = JSON.parse(readFileSync(stateFile, 'utf8'));
  persisted.jobs.unshift({ id: 'stale-1', kind: 'preview', status: 'running', phase: 'building', slug: 'dev' });
  writeFileSync(stateFile, JSON.stringify(persisted, null, 2));

  const recovered = loadState(home);
  assert.equal(recovered.jobs.find(j => j.id === 'stale-1')?.status, 'queued');
  assert.equal(recovered.lastGreenDev?.sha, 'a'.repeat(40));

  // Restart restores lastGreenDev and preview snapshot
  const daemon2 = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    runner: async () => ({ status: 'passed' }),
  });
  const srv2 = await daemon2.start();
  t.after(() => srv2.close());
  assert.equal(daemon2.getState().lastGreenDev?.sha, 'a'.repeat(40));
  assert.ok(daemon2.getState().previews.some(p => p.slug === 'dev' && p.status === 'ready'));
});

test('bearer auth, artifact traversal protection, Evidence API, and verifyd-client CLI sync-cache', async t => {
  const home = makeTempDir(t);
  const remoteStore = makeTempDir(t, 'remote-ev-');
  const localStore = makeTempDir(t, 'local-ev-');
  const token = 'super-secret-test-token';

  // Seed a remote evidence record + log
  const checkName = 'chromium-sample-browser-check.mjs';
  mkdirSync(join(remoteStore, checkName), { recursive: true });
  writeFileSync(join(remoteStore, checkName, 'rec-1.json'), JSON.stringify({
    check: 'chromium: sample-browser-check.mjs',
    result: 'passed',
    finishedAt: Date.now(),
    elapsedMs: 1200,
    revision: 'a'.repeat(40),
    setup: 'setup-hash-1',
    log: join(remoteStore, checkName, 'rec-1.log'),
    files: { 'dist/hosted/index.html': 'deadbeef' },
  }));
  writeFileSync(join(remoteStore, checkName, 'rec-1.log'), 'remote pass log\n');

  // Seed a local evidence record + log to push
  mkdirSync(join(localStore, checkName), { recursive: true });
  writeFileSync(join(localStore, checkName, 'rec-2.json'), JSON.stringify({
    check: 'chromium: sample-browser-check.mjs',
    result: 'passed',
    finishedAt: Date.now() + 1000,
    elapsedMs: 900,
    revision: 'b'.repeat(40),
    setup: 'setup-hash-1',
    log: join(localStore, checkName, 'rec-2.log'),
    files: { 'dist/hosted/index.html': 'cafebabe' },
  }));
  writeFileSync(join(localStore, checkName, 'rec-2.log'), 'local pass log\n');

  // Seed a job artifact
  const jobId = '20261227000000-artifact1';
  mkdirSync(join(home, 'artifacts', jobId, 'failures'), { recursive: true });
  writeFileSync(join(home, 'artifacts', jobId, 'failures', 'fail.txt'), 'failure details');

  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore: remoteStore,
    token,
    previewPortStart: 0,
    runner: async job => ({ status: 'passed', sha: job.sha, elapsedMs: 5 }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const base = srv.dashboardUrl.replace(/\/$/, '');

  // Auth enforcement on mutating endpoints
  assert.equal((await fetch(`${base}/api/jobs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
  assert.equal((await fetch(`${base}/api/evidence/record/${checkName}/x.json`, { method: 'PUT', body: '{}' })).status, 401);

  // Artifact serving + traversal checks
  const okArt = await fetch(`${base}/api/jobs/${jobId}/artifacts/failures/fail.txt`);
  assert.equal(okArt.status, 200);
  assert.equal(await okArt.text(), 'failure details');
  assert.equal((await rawGet(`${base}/api/jobs/${jobId}/artifacts/../../state.json`)).status, 403);
  assert.equal((await rawGet(`${base}/api/jobs/${jobId}/artifacts/%2e%2e/%2e%2e/state.json`)).status, 403);
  assert.equal((await rawGet(`${base}/api/evidence/record/${checkName}/%2e%2e/secret.json`)).status, 403);
  assert.equal((await rawGet(`${base}/api/evidence/record/../rec-1.json`)).status, 403);

  // Bidirectional sync-cache pulls rec-1 and pushes rec-2
  const syncResult = await syncEvidenceCache({ url: base, token, store: localStore, direction: 'both' });
  assert.equal(syncResult.pulled, 1);
  assert.equal(syncResult.pushed, 1);
  assert.equal(existsSync(join(localStore, checkName, 'rec-1.json')), true);
  assert.equal(readFileSync(join(localStore, checkName, 'rec-1.log'), 'utf8'), 'remote pass log\n');
  assert.equal(JSON.parse(readFileSync(join(localStore, checkName, 'rec-1.json'), 'utf8')).log, join(localStore, checkName, 'rec-1.log'));
  assert.equal(existsSync(join(remoteStore, checkName, 'rec-2.json')), true);
  assert.equal(readFileSync(join(remoteStore, checkName, 'rec-2.log'), 'utf8'), 'local pass log\n');

  // verifyd-client runClient + subprocess invocation
  const lines = [];
  const enqueued = await runClient(['enqueue', '--kind', 'preview', '--branch', 'feat/cli', '--sha', 'f'.repeat(40), '--url', base, '--token', token], { stdout: l => lines.push(l) });
  assert.ok(enqueued.jobId);
  assert.ok(lines.some(l => l.includes('Preview:')));

  const { stdout } = await execFileAsync(process.execPath, ['scripts/verifyd-client.mjs', 'status', '--url', base, '--json']);
  const statusJson = JSON.parse(stdout);
  assert.equal(statusJson.daemon.authEnabled, true);
});

test('worker heartbeat, auth, claim/progress/complete, pinned preview, and Evidence round-trip sync', async t => {
  const home = makeTempDir(t);
  const hubStore = makeTempDir(t, 'hub-ev-');
  const workerHome = makeTempDir(t, 'worker-home-');
  const workerStore = makeTempDir(t, 'worker-ev-');
  const token = 'worker-secret-token';
  const checkName = 'chromium-worker-check.mjs';

  // Seed a record on the hub to verify the worker pulls it before running.
  mkdirSync(join(hubStore, checkName), { recursive: true });
  writeFileSync(join(hubStore, checkName, 'from-hub.json'), JSON.stringify({
    check: 'chromium: worker-check.mjs',
    result: 'passed',
    finishedAt: Date.now(),
    elapsedMs: 500,
    revision: '1'.repeat(40),
    setup: 'setup-w1',
    log: join(hubStore, checkName, 'from-hub.log'),
    files: { 'dist/hosted/index.html': 'aaa' },
  }));
  writeFileSync(join(hubStore, checkName, 'from-hub.log'), 'hub log\n');

  const localRan = [];
  let releaseLocal;
  const localHold = new Promise(resolve => { releaseLocal = resolve; });

  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore: hubStore,
    token,
    previewPortStart: 0,
    runner: async job => {
      localRan.push(job.id);
      if (job.kind === 'preview') await localHold;
      return { status: 'passed', sha: job.sha, elapsedMs: 10 };
    },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const base = srv.dashboardUrl.replace(/\/$/, '');

  // Auth enforcement on worker mutating endpoints
  for (const path of ['/api/workers/heartbeat', '/api/workers/claim', '/api/workers/jobs/x/progress', '/api/workers/jobs/x/complete']) {
    const res = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(res.status, 401, `expected 401 on ${path}`);
  }

  // Enqueue a preview job (pinned to hub) and a smart job (remote-eligible)
  const previewJob = await daemon.enqueueJob({ kind: 'preview', branch: 'feat/pin', sha: 'a'.repeat(40) });
  await waitFor(() => localRan.includes(previewJob.jobId));
  const smartJob = await daemon.enqueueJob({ kind: 'smart', branch: 'feat/remote', sha: 'b'.repeat(40) });

  // Preview job cannot be claimed; smart job is claimed by remote worker.
  const worker = createVerifydWorker({
    hubUrl: base,
    id: 'laptop-1',
    name: 'My Laptop',
    token,
    home: workerHome,
    evidenceStore: workerStore,
    pollMs: 10_000,
    heartbeatMs: 10_000,
    runner: async (job, { onPhase, onProgress, onLogChunk }) => {
      assert.equal(job.id, smartJob.jobId);
      assert.equal(existsSync(join(workerStore, checkName, 'from-hub.json')), true, 'worker pulled hub evidence');
      onPhase('checking');
      onProgress({ total: 2, passed: 1, reused: 1, failed: 0, pending: 1, running: 0, sources: ['browser'] });
      onLogChunk('remote worker line 1\n');
      onLogChunk('remote worker line 2\n');
      // Produce a new Evidence record on the worker to push back to the hub.
      mkdirSync(join(workerStore, checkName), { recursive: true });
      writeFileSync(join(workerStore, checkName, 'from-worker.json'), JSON.stringify({
        check: 'chromium: worker-check.mjs',
        result: 'passed',
        finishedAt: Date.now() + 1000,
        elapsedMs: 300,
        revision: job.sha,
        setup: 'setup-w1',
        log: join(workerStore, checkName, 'from-worker.log'),
        files: { 'dist/hosted/index.html': 'bbb' },
      }));
      writeFileSync(join(workerStore, checkName, 'from-worker.log'), 'worker log\n');
      return {
        status: 'passed',
        sha: job.sha,
        elapsedMs: 45,
        reused: 1,
        progress: { total: 2, passed: 2, reused: 1, failed: 0, pending: 0, running: 0, sources: ['browser'] },
      };
    },
  });

  await worker.sendHeartbeat();
  const workersRes = await (await fetch(`${base}/api/workers`)).json();
  assert.ok(workersRes.workers.some(w => w.id === 'local' && w.role === 'local'));
  assert.ok(workersRes.workers.some(w => w.id === 'laptop-1' && w.name === 'My Laptop' && w.status === 'online'));

  const pollResult = await worker.pollOnce();
  assert.equal(pollResult.claimed, true);
  assert.equal(pollResult.status, 'passed');

  // Verify hub received progress, streamed log, completion metadata, and pushed Evidence record.
  const finished = daemon.getState().recentJobs.find(j => j.id === smartJob.jobId);
  assert.equal(finished.status, 'passed');
  assert.equal(finished.workerName, 'My Laptop');
  assert.equal(finished.progress.reused, 1);
  const logText = await (await fetch(`${base}/api/jobs/${smartJob.jobId}/log`)).text();
  assert.match(logText, /remote worker line 1/);
  assert.match(logText, /remote worker line 2/);
  assert.equal(existsSync(join(hubStore, checkName, 'from-worker.json')), true, 'hub received worker evidence');
  assert.equal(readFileSync(join(hubStore, checkName, 'from-worker.log'), 'utf8'), 'worker log\n');

  releaseLocal();
  await waitFor(() => daemon.getState().activeJob === null);
});

test('lease expiry automatically fails over in-flight remote job back to desktop and honors maxAttempts', async t => {
  const home = makeTempDir(t);
  const evidenceStore = makeTempDir(t, 'ev-');
  let clock = 1_000_000;
  let releaseLocalHold;
  const localHold = new Promise(resolve => { releaseLocalHold = resolve; });
  const localExecuted = [];

  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    leaseMs: 1_000,
    maxJobAttempts: 2,
    now: () => clock,
    runner: async job => {
      localExecuted.push({ id: job.id, pinnedToHub: job.pinnedToHub, failoverReason: job.failoverReason });
      if (job.kind === 'preview') await localHold;
      return { status: 'passed', sha: job.sha, elapsedMs: 15 };
    },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const base = srv.dashboardUrl.replace(/\/$/, '');

  // Hold local worker busy with a preview job so remote laptop claims the smart job.
  const hold = await daemon.enqueueJob({ kind: 'preview', branch: 'hold', sha: '0'.repeat(40) });
  await waitFor(() => localExecuted.some(j => j.id === hold.jobId));

  const job = await daemon.enqueueJob({ kind: 'smart', branch: 'feat/failover', sha: 'c'.repeat(40) });
  const claimRes = await (await fetch(`${base}/api/workers/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'flaky-laptop', name: 'Flaky Laptop', cpus: 8, memoryGb: 16 }),
  })).json();
  assert.equal(claimRes.job.id, job.jobId);

  // Worker disappears past leaseMs -> checkLeases marks it offline and fails job over to hub.
  releaseLocalHold();
  clock += 1_500;
  assert.equal(daemon.checkLeases(), true);

  const workers = (await (await fetch(`${base}/api/workers`)).json()).workers;
  assert.equal(workers.find(w => w.id === 'flaky-laptop')?.status, 'offline');

  await waitFor(() => daemon.getState().recentJobs.find(j => j.id === job.jobId)?.status === 'passed');
  const recovered = daemon.getState().recentJobs.find(j => j.id === job.jobId);
  assert.equal(recovered.workerId, 'local');
  assert.equal(recovered.attempts, 2);
  assert.match(recovered.failoverReason || '', /lease expired/i);
  const failoverLog = await (await fetch(`${base}/api/jobs/${job.jobId}/log`)).text();
  assert.match(failoverLog, /Lease expired/);
  assert.match(failoverLog, /Re-queuing job/);

  // Exhausted maxAttempts marks job failed instead of re-queuing forever.
  const daemonMax = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home: makeTempDir(t, 'max-'),
    evidenceStore,
    previewPortStart: 0,
    leaseMs: 1_000,
    maxJobAttempts: 1,
    now: () => clock,
    runner: async () => new Promise(() => {}),
  });
  const srvMax = await daemonMax.start();
  t.after(() => srvMax.close());
  const baseMax = srvMax.dashboardUrl.replace(/\/$/, '');
  const holdMax = await daemonMax.enqueueJob({ kind: 'preview', branch: 'hold2', sha: '1'.repeat(40) });
  await waitFor(() => daemonMax.getState().activeJob?.id === holdMax.jobId);
  const doomed = await daemonMax.enqueueJob({ kind: 'browser', branch: 'feat/max', sha: 'd'.repeat(40) });
  const c2 = await (await fetch(`${baseMax}/api/workers/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'flaky-2', name: 'Flaky 2' }),
  })).json();
  assert.equal(c2.job.id, doomed.jobId);
  clock += 2_000;
  daemonMax.checkLeases();
  const failed = daemonMax.getState().recentJobs.find(j => j.id === doomed.jobId);
  assert.equal(failed.status, 'failed');
  assert.match(failed.error || '', /max attempts/i);
});

test('ac-only power detection pauses worker on battery and resumes on AC', async t => {
  const sysAcOn = makeTempDir(t, 'psy-ac-');
  mkdirSync(join(sysAcOn, 'AC0'));
  mkdirSync(join(sysAcOn, 'BAT0'));
  writeFileSync(join(sysAcOn, 'AC0/type'), 'Mains\n');
  writeFileSync(join(sysAcOn, 'AC0/online'), '1\n');
  writeFileSync(join(sysAcOn, 'BAT0/type'), 'Battery\n');
  writeFileSync(join(sysAcOn, 'BAT0/status'), 'Charging\n');
  assert.equal(isOnAcPower(sysAcOn), true);

  const sysBatt = makeTempDir(t, 'psy-bat-');
  mkdirSync(join(sysBatt, 'AC0'));
  mkdirSync(join(sysBatt, 'BAT0'));
  writeFileSync(join(sysBatt, 'AC0/type'), 'Mains\n');
  writeFileSync(join(sysBatt, 'AC0/online'), '0\n');
  writeFileSync(join(sysBatt, 'BAT0/type'), 'Battery\n');
  writeFileSync(join(sysBatt, 'BAT0/status'), 'Discharging\n');
  assert.equal(isOnAcPower(sysBatt), false);

  const sysUsb = makeTempDir(t, 'psy-usb-');
  mkdirSync(join(sysUsb, 'ucsi-source-psy-USBC000:001'));
  mkdirSync(join(sysUsb, 'BAT0'));
  writeFileSync(join(sysUsb, 'ucsi-source-psy-USBC000:001/type'), 'USB\n');
  writeFileSync(join(sysUsb, 'ucsi-source-psy-USBC000:001/online'), '1\n');
  writeFileSync(join(sysUsb, 'BAT0/type'), 'Battery\n');
  writeFileSync(join(sysUsb, 'BAT0/status'), 'Not charging\n');
  assert.equal(isOnAcPower(sysUsb), true);

  // Worker skips claiming on battery, reports paused (battery), and resumes on AC.
  const home = makeTempDir(t);
  const evidenceStore = makeTempDir(t, 'ev-');
  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    runner: async () => new Promise(() => {}),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const base = srv.dashboardUrl.replace(/\/$/, '');

  const hold = await daemon.enqueueJob({ kind: 'preview', branch: 'hold', sha: '0'.repeat(40) });
  await waitFor(() => daemon.getState().activeJob?.id === hold.jobId);
  const queued = await daemon.enqueueJob({ kind: 'smart', branch: 'feat/ac', sha: 'e'.repeat(40) });

  let onAc = false;
  const worker = createVerifydWorker({
    hubUrl: base,
    id: 'laptop-ac',
    name: 'Laptop AC',
    acOnly: true,
    home: makeTempDir(t, 'w-home-'),
    evidenceStore: makeTempDir(t, 'w-ev-'),
    checkAcPower: () => onAc,
    runner: async job => ({ status: 'passed', sha: job.sha, elapsedMs: 5 }),
  });

  const pausedPoll = await worker.pollOnce();
  assert.equal(pausedPoll.claimed, false);
  assert.equal(pausedPoll.skipped, 'battery');
  const wPaused = (await (await fetch(`${base}/api/workers`)).json()).workers.find(w => w.id === 'laptop-ac');
  assert.equal(wPaused.status, 'paused');
  assert.equal(wPaused.pauseReason, 'battery');

  onAc = true;
  const resumedPoll = await worker.pollOnce();
  assert.equal(resumedPoll.claimed, true);
  assert.equal(resumedPoll.jobId, queued.jobId);
  assert.equal(resumedPoll.status, 'passed');
});

test('opportunistic parallel splitting of dev-train stamps lastGreenDev only when both legs pass and runs independent PR jobs in parallel', async t => {
  const home = makeTempDir(t);
  const evidenceStore = makeTempDir(t, 'ev-');
  const localGates = new Map();
  const localStarted = [];

  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    remoteClaimGraceMs: 2_000,
    runner: async job => {
      localStarted.push(job);
      return new Promise(resolve => {
        localGates.set(job.id, result => resolve(result));
      });
    },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const base = srv.dashboardUrl.replace(/\/$/, '');

  // Without remote worker -> unsplit dev-train
  const unsplit = await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev', sha: '1'.repeat(40) });
  assert.equal(unsplit.split, undefined);
  await waitFor(() => localGates.has(unsplit.jobId));
  localGates.get(unsplit.jobId)({ status: 'passed', sha: '1'.repeat(40), elapsedMs: 20, progress: { total: 1, passed: 1, reused: 0, failed: 0, pending: 0, running: 0, sources: [] } });
  await waitFor(() => daemon.getState().lastGreenDev?.sha === '1'.repeat(40));

  // Register online unpaused remote worker -> dev-train splits into verify-only + classroom-only
  await fetch(`${base}/api/workers/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'laptop-split', name: 'Laptop Split', cpus: 8, memoryGb: 16, onAc: true, paused: false }),
  });

  const split = await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev', sha: '2'.repeat(40) });
  assert.equal(split.split, true);
  assert.equal(split.legs.length, 2);
  const verifyId = split.legs.find(l => l.leg === 'verify').jobId;
  const classId = split.legs.find(l => l.leg === 'classroom').jobId;

  // Desktop starts verify-only; laptop claims classroom-only in parallel.
  await waitFor(() => localGates.has(verifyId));
  const claim = await (await fetch(`${base}/api/workers/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'laptop-split', name: 'Laptop Split' }),
  })).json();
  assert.equal(claim.job.id, classId);
  assert.equal(claim.job.kind, 'classroom-only');

  // Finishing only verify-only must NOT advance lastGreenDev.
  localGates.get(verifyId)({
    status: 'passed',
    sha: '2'.repeat(40),
    elapsedMs: 30,
    progress: { total: 10, passed: 10, reused: 3, failed: 0, pending: 0, running: 0, sources: ['release'] },
  });
  await waitFor(() => daemon.getState().recentJobs.find(j => j.id === verifyId)?.status === 'passed');
  assert.equal(daemon.getState().lastGreenDev.sha, '1'.repeat(40));

  // Finishing classroom-only too advances lastGreenDev with summed reused count (3 + 2 = 5).
  await fetch(`${base}/api/workers/jobs/${classId}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workerId: 'laptop-split',
      status: 'passed',
      sha: '2'.repeat(40),
      elapsedMs: 25,
      progress: { total: 5, passed: 5, reused: 2, failed: 0, pending: 0, running: 0, sources: ['classroom'] },
    }),
  });
  assert.equal(daemon.getState().lastGreenDev.sha, '2'.repeat(40));
  assert.equal(daemon.getState().lastGreenDev.reused, 5);
  assert.equal(daemon.getState().lastGreenDev.groupId, split.groupId);

  // Split dev-train where classroom leg fails must NOT overwrite lastGreenDev.
  const splitFail = await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev', sha: '3'.repeat(40) });
  const verifyFailId = splitFail.legs.find(l => l.leg === 'verify').jobId;
  const classFailId = splitFail.legs.find(l => l.leg === 'classroom').jobId;
  await waitFor(() => localGates.has(verifyFailId));
  const claimFail = await (await fetch(`${base}/api/workers/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'laptop-split', name: 'Laptop Split' }),
  })).json();
  assert.equal(claimFail.job.id, classFailId);
  localGates.get(verifyFailId)({ status: 'passed', sha: '3'.repeat(40), elapsedMs: 10, progress: { total: 1, passed: 1, reused: 0, failed: 0, pending: 0, running: 0, sources: [] } });
  await fetch(`${base}/api/workers/jobs/${classFailId}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'laptop-split', status: 'failed', sha: '3'.repeat(40), elapsedMs: 10, error: 'rehearsal failed' }),
  });
  await waitFor(() => daemon.getState().activeJob === null);
  assert.equal(daemon.getState().lastGreenDev.sha, '2'.repeat(40));

  // Two independent PR jobs run in parallel (desktop + remote worker).
  const pr1 = await daemon.enqueueJob({ kind: 'quick', branch: 'pr/1', sha: '4'.repeat(40) });
  const pr2 = await daemon.enqueueJob({ kind: 'quick', branch: 'pr/2', sha: '5'.repeat(40) });
  await waitFor(() => localGates.has(pr1.jobId));
  const claimPr2 = await (await fetch(`${base}/api/workers/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'laptop-split', name: 'Laptop Split', kinds: ['quick'] }),
  })).json();
  assert.equal(claimPr2.job.id, pr2.jobId);
  assert.equal(daemon.getState().activeJobs.length, 2);

  localGates.get(pr1.jobId)({ status: 'passed', sha: '4'.repeat(40), elapsedMs: 10 });
  await fetch(`${base}/api/workers/jobs/${pr2.jobId}/complete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workerId: 'laptop-split', status: 'passed', sha: '5'.repeat(40), elapsedMs: 10 }),
  });
  await waitFor(() => daemon.getState().activeJobs.length === 0);
});

test('verifyd CLI --worker stays alive, sends heartbeat, and exits cleanly on SIGTERM', async t => {
  const home = makeTempDir(t);
  const evidenceStore = makeTempDir(t, 'hub-ev-');
  const workerHome = makeTempDir(t, 'worker-home-');
  const workerStore = makeTempDir(t, 'worker-ev-');

  const daemon = createVerifydServer({
    host: '127.0.0.1',
    port: 0,
    home,
    evidenceStore,
    previewPortStart: 0,
    runner: async () => ({ status: 'passed' }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const base = srv.dashboardUrl.replace(/\/$/, '');

  const child = spawn(
    process.execPath,
    [
      'scripts/verifyd.mjs',
      '--worker',
      '--hub',
      base,
      '--poll-ms',
      '100',
      '--name',
      'cli-keepalive',
      '--home',
      workerHome,
      '--evidence',
      workerStore,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  });

  let stdout = '';
  let stderr = '';
  let exited = false;
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  const exitPromise = new Promise(resolve => {
    child.once('exit', (code, signal) => {
      exited = true;
      resolve({ code, signal });
    });
  });

  await waitFor(() => exited || (
    stdout.includes('connected to')
    && daemon.getState().workers.some(w => w.role === 'remote' && w.name === 'cli-keepalive' && w.status === 'online')
  ));
  assert.equal(exited, false, `worker exited early\nstdout:\n${stdout}\nstderr:\n${stderr}`);

  await new Promise(resolve => setTimeout(resolve, 400));
  assert.equal(exited, false, `worker did not stay alive\nstdout:\n${stdout}\nstderr:\n${stderr}`);
  assert.equal(child.exitCode, null);
  assert.equal(child.signalCode, null);

  const workersBody = await (await fetch(`${base}/api/workers`)).json();
  assert.ok(
    workersBody.workers.some(w => w.role === 'remote' && w.name === 'cli-keepalive' && w.status === 'online'),
    `expected online remote worker cli-keepalive, got: ${JSON.stringify(workersBody.workers)}`,
  );

  child.kill('SIGTERM');
  let timeoutId;
  const exitResult = await Promise.race([
    exitPromise,
    new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(`worker did not exit after SIGTERM\nstdout:\n${stdout}\nstderr:\n${stderr}`)), 5000);
      timeoutId.unref?.();
    }),
  ]).finally(() => clearTimeout(timeoutId));
  assert.equal(exitResult.code, 0, `expected exit code 0\nstdout:\n${stdout}\nstderr:\n${stderr}`);
  assert.equal(exitResult.signal, null);
});

test('dev is queued while other jobs run, waits its turn, and keeps one run at a time', async t => {
  const gates = new Map(), order = [];
  let head = 'a'.repeat(40);
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0,
    gitPollDev: async () => head,
    runner: job => new Promise(resolve => { order.push(job.sha); gates.set(job.sha, () => resolve({ status: 'passed', sha: job.sha })); }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  await daemon.enqueueJob({ kind: 'browser', branch: 'one', sha: '1'.repeat(40) });
  await waitFor(() => gates.has('1'.repeat(40)));
  assert.deepEqual(await Promise.all([daemon.pollDevOnce(), daemon.pollDevOnce()]), [true, false], 'dev queues once behind a running job');
  await daemon.enqueueJob({ kind: 'browser', branch: 'two', sha: '2'.repeat(40) });
  head = 'b'.repeat(40);
  assert.equal(await daemon.pollDevOnce(), false, 'a newer dev does not push the waiting one back');
  gates.get('1'.repeat(40))();
  await waitFor(() => gates.has('a'.repeat(40)));
  assert.equal(await daemon.pollDevOnce(), false);
  gates.get('a'.repeat(40))();
  await waitFor(() => gates.has('2'.repeat(40)));
  assert.equal(await daemon.pollDevOnce(), true, 'the newer dev is next');
  gates.get('2'.repeat(40))();
  await waitFor(() => gates.has('b'.repeat(40)));
  gates.get('b'.repeat(40))();
  await waitFor(() => daemon.getState().lastGreenDev?.sha === 'b'.repeat(40));
  assert.deepEqual(order, ['1', 'a', '2', 'b'].map(letter => letter.repeat(40)));
});

test('a web page cannot queue a job, and nothing in a request reaches git as an option', async t => {
  const dir = makeTempDir(t), repo = join(dir, 'repo'), ran = [];
  const git = (cwd, ...args) => execFileAsync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd });
  await git(dir, 'init', '-q', 'repo');
  await git(repo, 'commit', '-q', '--allow-empty', '-m', 'one');
  await git(repo, 'worktree', 'add', '-q', '--detach', join(dir, 'tree'));
  await git(dir, 'init', '-q', 'other');
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, repoPath: repo, estimateMinutes: async () => null,
    runner: async job => { ran.push(job.branch); return { status: 'passed', sha: job.sha }; },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const send = (path, { method = 'POST', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request(new URL(path, srv.dashboardUrl), { method, headers }, res => { let text = ''; res.on('data', chunk => { text += chunk; }); res.on('end', () => resolve([res.statusCode, text])); });
    req.on('error', reject);
    req.end(body && JSON.stringify(body));
  });
  const job = { kind: 'quick', branch: 'feature/x', sha: '1'.repeat(40) }, host = new URL(srv.dashboardUrl).host;
  for (const headers of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: `http://127.0.0.1:1` }, { host: 'evil.example', origin: 'http://evil.example' }])
    assert.equal((await send('api/jobs', { headers: { 'content-type': 'text/plain', ...headers }, body: job }))[0], 403, JSON.stringify(headers));
  assert.equal((await send('api/state', { method: 'GET', headers: { host: 'evil.example' } }))[0], 403, 'a name pointed at this computer');
  assert.equal((await send('api/state', { method: 'GET', headers: { host: 'desk.tail1.ts.net:7777' } }))[0], 200);

  for (const bad of [{ branch: '--upload-pack=touch x' }, { ref: '--upload-pack=x' }, { sha: '--upload-pack=x' }, { branch: 'a:refs/heads/main' }, { branch: '+main' }, { ref: 'a b' }, { ref: 'a..b' }, { repoPath: join(dir, 'other') }, { repoPath: '/' }])
    assert.equal((await send('api/jobs', { body: { ...job, ...bad } }))[0], 400, JSON.stringify(bad));
  assert.deepEqual(ran, []);
  assert.equal((await send('api/jobs', { headers: { origin: `http://${host}` }, body: { ...job, repoPath: join(dir, 'tree') } }))[0], 202, 'the dashboard');
  assert.equal((await send('api/jobs', { body: { ...job, branch: 'laptop', repoPath: '/home/someone/on-another-computer' } }))[0], 202, 'another computer');
  await waitFor(() => ran.length === 2);

  assert.equal(ownFolder(join(dir, 'tree'), repo), realpathSync(join(dir, 'tree')));
  assert.equal(ownFolder('/not/here', repo), null);
  for (const name of ['origin/dev', 'claude/fix-#12', 'HEAD', 't3/ünï', 'v1.0+build']) assert.equal(safeRef(name, 'branch'), name);
  assert.equal(safeSha('ABCDEF1'), 'abcdef1');

  // A job saved by an older daemon meets the same wall in the runner.
  const mark = join(dir, 'ran');
  const run = createDefaultRunner({ repoPath: repo, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-') });
  assert.equal((await run({ id: 'old', kind: 'preview', branch: `--upload-pack=touch ${mark}; git-upload-pack`, repoPath: join(dir, 'other'), slug: 'x' })).status, 'failed');
  assert.equal(existsSync(mark), false);
});

test('only commits that origin has go to another computer', async t => {
  const repo = makeTempDir(t);
  const git = async (...args) => (await execFileAsync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: repo })).stdout.trim();
  await git('init', '-q');
  await git('commit', '-q', '--allow-empty', '-m', 'pushed');
  const pushed = await git('rev-parse', 'HEAD');
  await git('update-ref', 'refs/remotes/origin/feature', pushed);
  await git('commit', '-q', '--allow-empty', '-m', 'local');
  const local = await git('rev-parse', 'HEAD');
  assert.equal(commitIsPublished(repo, pushed), true);
  assert.equal(commitIsPublished(repo, local), false);
  assert.equal(commitIsPublished(repo, 'f'.repeat(40)), true, 'an unknown commit may belong to the other computer');

  const ran = [];
  let finish;
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, repoPath: repo,
    runner: job => { ran.push(job.id); return new Promise(resolve => { finish = () => resolve({ status: 'passed', sha: job.sha }); }); },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const post = async (path, body) => (await fetch(srv.dashboardUrl + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ workerId: 'laptop', ...body }) })).json();
  const claim = async () => (await post('api/workers/claim', {})).job;
  await post('api/workers/heartbeat', { id: 'laptop', onAc: true });

  const busy = await daemon.enqueueJob({ kind: 'preview', branch: 'busy', sha: pushed });
  await waitFor(() => ran.includes(busy.jobId));
  const kept = await daemon.enqueueJob({ kind: 'browser', branch: 'local', sha: local });
  assert.equal(await claim(), null, 'the laptop is not offered a commit it cannot fetch');
  assert.equal((await daemon.enqueueJob({ kind: 'full', branch: 'whole', sha: local })).split, undefined);
  const lost = await daemon.enqueueJob({ kind: 'browser', branch: 'unknown', sha: 'f'.repeat(40) });
  assert.equal((await claim()).id, lost.jobId);
  await post(`api/workers/jobs/${lost.jobId}/complete`, { status: 'failed', error: 'Unable to resolve git commit for ffff' });
  const record = () => daemon.getState().recentJobs.find(job => job.id === lost.jobId);
  assert.equal(record().status, 'queued', 'the hub takes back a job whose commit the laptop could not fetch');
  assert.match(record().failoverReason, /could not fetch the commit/);
  assert.equal(await claim(), null);
  finish();
  await waitFor(() => ran.includes(kept.jobId));
  while (daemon.getState().activeJob) { finish(); await new Promise(resolve => setTimeout(resolve, 10)); }
  assert.equal(record().status, 'passed');
});

test('the hub keeps the remote result when the streamed log cannot be saved', async t => {
  const home = makeTempDir(t);
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const daemon = createVerifydServer({
    home, evidenceStore: makeTempDir(t), host: '127.0.0.1', port: 0, previewPortStart: 0,
    runner: async () => { await hold; return { status: 'passed' }; },
  });
  const srv = await daemon.start();
  t.after(() => { release(); return srv.close(); });
  await daemon.enqueueJob({ kind: 'preview', branch: 'busy', sha: 'a'.repeat(40) });
  await waitFor(() => daemon.getState().activeJob);
  const { jobId } = await daemon.enqueueJob({ kind: 'smart', branch: 'remote', sha: 'b'.repeat(40) });
  const post = async (path, data) => {
    const response = await fetch(new URL('/api/workers/' + path, srv.dashboardUrl), {
      method: 'POST', body: JSON.stringify({ workerId: 'laptop', ...data }),
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  assert.equal((await post('claim', {})).job.id, jobId);
  mkdirSync(join(home, 'logs', jobId + '.log'), { recursive: true });
  const warnings = [];
  t.mock.method(console, 'warn', text => warnings.push(text));
  for (const logChunk of ['one', 'two']) await post('jobs/' + jobId + '/progress', { logChunk });
  await post('jobs/' + jobId + '/complete', { status: 'failed', error: 'original failure', logTail: 'tail' });
  const job = daemon.getState().recentJobs.find(item => item.id === jobId);
  assert.equal(job.error, 'original failure');
  assert.equal(job.incompleteHubLog, true);
  assert.equal(warnings.length, 1);
});

test('incomplete job logs and artifacts do not change verification results', async t => {
  const repo = makeTempDir(t), home = makeTempDir(t);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: repo }).toString().trim();
  git('init', '-q', '-b', 'dev');
  mkdirSync(join(repo, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repo, 'node_modules/.bin/esbuild'), '');
  writeFileSync(join(repo, 'package-lock.json'), '{}');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { 'build:official': 'node build.mjs' } }));
  writeFileSync(join(repo, 'build.mjs'), `
    import { mkdirSync, writeFileSync } from 'node:fs';
    mkdirSync('dist/validation/failures', { recursive: true });
    writeFileSync('dist/validation/failures/view.png', 'shot');
    writeFileSync('dist/validation/summary.json', '{"results":[]}');
    console.log('build output');
  `);
  git('add', '-Af');
  git('commit', '-qm', 'one');
  const job = { sha: git('rev-parse', 'HEAD'), kind: 'preview', slug: 'demo' };
  const { createHash } = await import('node:crypto');
  writeFileSync(join(home, 'worktree-deps.json'), JSON.stringify({ rootLock: createHash('sha256').update('{}').digest('hex') }));
  const run = createDefaultRunner({ repoPath: repo, home, evidenceStore: makeTempDir(t) });
  const warnings = [];
  t.mock.method(console, 'warn', text => warnings.push(text));
  mkdirSync(join(home, 'logs/broken.log'), { recursive: true });
  mkdirSync(join(home, 'artifacts/broken'), { recursive: true });
  writeFileSync(join(home, 'artifacts/broken/failures'), 'blocked');
  const chunks = [];
  const broken = await run({ ...job, id: 'broken' }, { onLogChunk: text => chunks.push(text) });
  assert.equal(broken.status, 'passed', broken.error);
  assert.match(chunks.join(''), /build output/);
  assert.deepEqual(broken.progress.incompleteEvidence, ['job log', 'failure screenshots and files']);
  assert.equal(warnings.length, 2);
  assert.ok(broken.artifacts.files.includes('summary.json'));

  const live = await run({ ...job, id: 'live' }, { onLogChunk() { throw Error('disconnected'); } });
  assert.equal(live.status, 'passed');
  assert.equal(live.progress.incompleteEvidence, undefined);
  assert.match(readFileSync(join(home, 'logs/live.log'), 'utf8'), /build output/);
  assert.deepEqual(live.artifacts.screenshots, ['failures/view.png']);
});

test('failure logs are kept with the job, outside the worktree that the next job clears', t => {
  const worktree = makeTempDir(t), artifacts = makeTempDir(t), outside = makeTempDir(t);
  const run = join(worktree, '.verification-runs/run/browser'), validation = join(worktree, 'dist/validation');
  for (const dir of [run, join(validation, 'rehearsals')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(run, 'bad.log'), Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n') + '\n');
  writeFileSync(join(run, 'good.log'), 'fine');
  writeFileSync(join(outside, 'secret.log'), 'no');
  writeFileSync(join(validation, 'rehearsals/tug-class.mjs-turns.log'), 'class failure');
  writeFileSync(join(validation, 'summary.json'), JSON.stringify({ results: [
    { check: 'firefox: bad.mjs (1 of 2)', result: 'failed', log: join(run, 'bad.log') },
    { check: 'firefox: good.mjs', result: 'passed', log: join(run, 'good.log') },
    { check: 'firefox: elsewhere.mjs', result: 'failed', log: join(outside, 'secret.log') },
    { check: 'firefox: stopped.mjs', result: 'cancelled', log: join(run, 'good.log') },
  ] }));
  writeFileSync(join(validation, 'rehearsals/summary.json'), JSON.stringify({ results: [{ name: 'tug-class.mjs turns', result: 'timed out' }] }));
  const kept = keepFailureLogs(worktree, artifacts, { lines: 2 });
  assert.deepEqual(kept, [{ check: 'firefox: bad.mjs (1 of 2)', file: 'logs/firefox-bad.mjs-1-of-2-.log', print: true, tail: 'line 98\nline 99' },
    { check: 'classroom: tug-class.mjs turns', file: 'logs/classroom-tug-class.mjs-turns.log', print: false, tail: 'class failure' }]);
  const seen = new Set();
  assert.equal(keepFailureLogs(worktree, artifacts, { seen }).length, 2);
  assert.equal(keepFailureLogs(worktree, artifacts, { seen }).length, 0, 'each failure is reported once');
  const blocked = join(artifacts, 'blocked'), warnings = [], retry = new Set();
  writeFileSync(blocked, 'not a directory');
  keepFailureLogs(worktree, blocked, { seen: retry, warn: part => warnings.push(part) });
  assert.deepEqual(warnings, ['failed check logs', 'failed check logs']);
  assert.equal(keepFailureLogs(worktree, artifacts, { seen: retry }).length, 2, 'failed copies remain retryable');
  rmSync(worktree, { recursive: true });
  assert.match(readFileSync(join(artifacts, 'logs/firefox-bad.mjs-1-of-2-.log'), 'utf8'), /^line 0\n/);
  assert.equal(readFileSync(join(artifacts, 'logs/classroom-tug-class.mjs-turns.log'), 'utf8'), 'class failure');
  assert.deepEqual(existsSync(join(artifacts, 'logs/firefox-elsewhere.mjs.log')), false);
});

test('verify:bg --wait reports the result, and the address comes from the settings file', async t => {
  const dir = makeTempDir(t);
  writeFileSync(join(dir, 'on.env'), '# hub\nTUNO_VERIFYD_URL=http://100.64.0.9:7777\n');
  assert.equal(configuredUrl(join(dir, 'on.env')), 'http://100.64.0.9:7777');
  assert.equal(configuredUrl(join(dir, 'missing.env')), undefined);
  writeFileSync(join(dir, 'token.env'), 'TUNO_VERIFYD_TOKEN=secret\nTUNO_VERIFYD_URL=http://100.64.0.9:7777/\n');
  assert.equal(configuredToken('http://100.64.0.9:7777', join(dir, 'token.env')), 'secret');
  assert.equal(configuredToken('http://100.64.0.8:7777', join(dir, 'token.env')), undefined, 'the token goes to no other address');
  assert.equal(configuredToken('http://100.64.0.9:7777', join(dir, 'on.env')), undefined);

  const home = makeTempDir(t);
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home, evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0,
    runner: async job => {
      if (job.branch === 'good') return { status: 'passed', sha: job.sha, elapsedMs: 60_000 };
      mkdirSync(join(home, 'logs'), { recursive: true });
      writeFileSync(join(home, 'logs', job.id + '.log'), 'the staff is missing');
      return { status: 'failed', sha: job.sha, error: 'smart-check failed' };
    },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const run = async branch => {
    const lines = [];
    const result = await runClient(['enqueue', '--kind', 'smart', '--branch', branch, '--sha', 'c'.repeat(40), '--url', srv.dashboardUrl, '--wait'], { stdout: line => lines.push(line), pollMs: 10 });
    return { passed: result.passed, text: lines.join('\n') };
  };
  const good = await run('good'), bad = await run('bad');
  assert.equal(good.passed, true);
  assert.match(good.text, /smart passed in 1\.0 minutes/);
  assert.equal(bad.passed, false);
  assert.match(bad.text, /smart-check failed[\s\S]*the staff is missing/);
});

test('small jobs go first, but a waiting job is only passed by ones queued soon after it', () => {
  const at = minute => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();
  const job = (id, minute, estimateMinutes) => ({ id, status: 'queued', kind: 'smart', queuedAt: at(minute), estimateMinutes });
  // Newest first, as in the state file.
  const jobs = [job('late small', 25, 2), job('small', 5, 2), job('same turn', 0, 20), job('big', 0, 20), { ...job('running', 0, 1), status: 'running' }];
  assert.deepEqual(inTurn(jobs).map(item => item.id), ['small', 'big', 'same turn', 'late small']);
  assert.deepEqual(inTurn([{ id: 'b', status: 'queued', kind: 'browser', queuedAt: at(0) }, { id: 'p', status: 'queued', kind: 'preview', queuedAt: at(3) }]).map(item => item.id), ['p', 'b']);
});

test('a restart keeps the queue, runs an interrupted job again and leaves another computer’s job with it', async t => {
  const home = makeTempDir(t), evidenceStore = makeTempDir(t, 'ev-');
  const options = { host: '127.0.0.1', port: 0, home, evidenceStore, previewPortStart: 0, isPublished: () => true, estimateMinutes: async () => null };
  const first = createVerifydServer({ ...options, runner: (job, { signal }) => new Promise(resolve => signal.addEventListener('abort', () => resolve({ status: 'cancelled' }))) });
  const srv1 = await first.start();
  await first.enqueueJob({ kind: 'classroom', branch: 'one', sha: '1'.repeat(40) });
  await waitFor(() => first.getState().activeJob?.branch === 'one');
  await first.enqueueJob({ kind: 'classroom', branch: 'two', sha: '2'.repeat(40) });
  await first.enqueueJob({ kind: 'classroom', branch: 'three', sha: '3'.repeat(40) });
  const post = (srv, path, body) => fetch(new URL(path, srv.dashboardUrl), { method: 'POST', body: JSON.stringify(body) });
  const claimed = (await (await post(srv1, '/api/workers/claim', { workerId: 'lap' })).json()).job;
  assert.equal(claimed.branch, 'two');
  await srv1.close();

  const order = [];
  const second = createVerifydServer({ ...options, runner: async job => { order.push(job.branch); return { status: 'passed', sha: job.sha }; } });
  const srv2 = await second.start();
  t.after(() => srv2.close());
  assert.equal((await post(srv2, `/api/workers/jobs/${claimed.id}/complete`, { workerId: 'lap', status: 'passed' })).status, 200);
  await waitFor(() => second.getState().recentJobs.every(job => job.status === 'passed'));
  assert.deepEqual(order, ['one', 'three']);
});

test('--wait returns at the first failed check while the job goes on, and status <job> waits for the end', async t => {
  let finish;
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, estimateMinutes: async () => null,
    runner: (job, { onProgress }) => new Promise(resolve => {
      const progress = { total: 9, passed: 2, reused: 0, failed: 1, pending: 6, running: 0, sources: [], failures: [{ check: 'chromium: tug.mjs', tail: 'the rope is missing' }] };
      onProgress(progress);
      finish = () => resolve({ status: 'failed', sha: job.sha, error: 'smart-check failed', progress });
    }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const lines = [], options = { stdout: line => lines.push(line), pollMs: 10 };
  const early = await runClient(['enqueue', '--kind', 'smart', '--branch', 'a', '--sha', 'c'.repeat(40), '--url', srv.dashboardUrl, '--wait'], options);
  assert.equal(early.passed, false);
  assert.equal(daemon.getState().activeJob?.id, early.jobId, 'the job goes on');
  assert.match(lines.join('\n'), /failure after 3 of 9 checks[\s\S]*tug\.mjs failed:\nthe rope is missing/);
  const rest = runClient(['status', early.jobId, '--url', srv.dashboardUrl], options);
  finish();
  assert.equal((await rest).passed, false);
  assert.match(lines.at(-2), /smart failed/);
});

test('a commit with older check scripts runs as many checks as the computer allows', async t => {
  const root = realpathSync(makeTempDir(t)), scripts = join(root, 'scripts');
  mkdirSync(scripts);
  writeFileSync(join(scripts, 'verification-runner.mjs'), 'export const GLOBAL_RUNNERS = 6;\nexport const TASK_RUNNERS = 3;\n');
  writeFileSync(join(scripts, 'browser-suite.mjs'), "import { GLOBAL_RUNNERS, TASK_RUNNERS } from './verification-runner.mjs';\nconsole.log(TASK_RUNNERS, GLOBAL_RUNNERS, process.env.NODE_OPTIONS);\n");
  const preload = fileURLToPath(new URL('../scripts/verifyd/more-runners.mjs', import.meta.url));
  // An overlapping quick job sets a pool override, which selects pool relocation instead of raising limits.
  const { TUNO_VERIFYD_POOL, ...env } = process.env;
  const run = async checkout => (await execFileAsync(process.execPath, [join(scripts, 'browser-suite.mjs')], {
    env: { ...env, NODE_OPTIONS: `--import=${preload}`, TUNO_VERIFYD_RUNNERS: '8', TUNO_VERIFYD_CHECKOUT: root, TUNO_VERIFICATION_CHECKOUT: checkout },
  })).stdout.trim();
  assert.equal(await run(root), '8 8 undefined');
  assert.match(await run('/elsewhere'), /^3 6 /);
});

test('quick runs a few close checks, never the ones that must run alone', () => {
  const many = Array.from({ length: 20 }, (_, i) => `c${String(i).padStart(2, '0')}`);
  const selected = { checks: many, closest: ['c05', 'c06'], sources: { direct: ['c09'], evidence: ['c10', 'c11', 'c12'] } };
  assert.deepEqual(quickChecks(selected, { own: ['c07', 'not-selected'], alone: new Set(['c06']) }), ['c09', 'c07', 'c05', 'c10']);
  assert.deepEqual(quickChecks({ ...selected, closest: [], sources: { direct: [], evidence: [] } }), many.slice(0, 4), 'a broad change still gets a sample');
  assert.equal(quickChecks({ ...selected, closest: many }).length, 8);
  assert.deepEqual(quickChecks({ checks: [], closest: [], sources: { direct: [], evidence: [] } }), []);
});

test('quick runs what tests the changed parts, and says what it does not test', () => {
  const many = Array.from({ length: 20 }, (_, i) => `c${String(i).padStart(2, '0')}`), sources = { direct: [], evidence: ['c19'] };
  const claims = more => ({ parts: [], checks: [], untested: [], unlisted: [], ...more });
  const run = (more, options) => { const selected = { checks: many, closest: ['c01'], sources, claims: claims(more) }, ran = quickChecks(selected, options); return [ran, quickNotes(selected, ran, options?.alone).join(' ')]; };

  assert.deepEqual(run({ checks: ['c12', 'c07'] }), [['c12', 'c07'], ''], 'no random checks beside the right ones');
  const [alone, tooSlow] = run({ checks: ['c12', 'c07'] }, { alone: new Set(['c12']) });
  assert.deepEqual(alone, ['c07']);
  assert.match(tooSlow, /must run alone.*c12/);
  const [full, noRoom] = run({ checks: many.slice(0, 10) });
  assert.equal(full.length, 8);
  assert.match(noRoom, /no room: c08, c09/);

  const [none, shared] = run({ untested: ['music-rules'] });
  assert.deepEqual(none, [], 'a shared piece without its own check gets no random sample');
  assert.match(shared, /No browser check directly tests: Shared music rules/);
  const [sample, unlisted] = run({ unlisted: ['src/new.ts', 'tests/new.test.ts'] });
  assert.deepEqual(sample, ['c01', 'c19', 'c00', 'c02']);
  assert.match(unlisted, /Nothing here directly tests: src\/new\.ts\. /);
  const [room, rehearsed] = run({ untested: ['class-mode'] });
  assert.equal(room.length, 4);
  assert.match(rehearsed, /Only the class rehearsals directly test: Class Mode/);
});

test('quick looks at what the branch changed since its last pass, not at what dev brought in', async t => {
  const dir = makeTempDir(t);
  const git = async (...args) => (await execFileAsync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: dir })).stdout.trim();
  const commit = async file => { writeFileSync(join(dir, file), file); await git('add', '-A'); await git('commit', '-qm', file); return git('rev-parse', 'HEAD'); };
  await git('init', '-q', '-b', 'dev');
  const start = await commit('start');
  await git('checkout', '-qb', 'feature');
  const first = await commit('mine-1');
  await git('checkout', '-q', 'dev');
  await git('update-ref', 'refs/remotes/origin/dev', await commit('theirs'));
  await git('checkout', '-q', 'feature');
  await git('merge', '-q', '--no-edit', 'dev');
  await commit('mine-2');
  assert.deepEqual(changedSince(dir, first).files, ['mine-2']);
  assert.deepEqual(changedSince(dir).files, ['mine-1', 'mine-2']);
  assert.deepEqual(changedSince(dir, 'f'.repeat(40)).files, ['mine-1', 'mine-2'], 'an unknown commit means the whole branch');
  assert.ok(start);

  const job = (sha, minute, more) => ({ branch: 'feature', kind: 'quick', status: 'passed', sha, queuedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(), ...more });
  const jobs = [job('d', 4, { status: 'failed' }), job('p', 3, { kind: 'preview' }), job('b', 2, { kind: 'smart' }), job('a', 1), job('x', 5, { branch: 'other' })];
  assert.equal(lastPassedSha({ branch: 'feature', sha: 'new' }, jobs), 'b');
  assert.equal(lastPassedSha({ branch: 'feature', sha: 'b' }, jobs), 'a');
  assert.equal(lastPassedSha({ branch: 'third', sha: 'new' }, jobs), null);
});

test('big jobs leave one computer free for quick ones, and an older helper is not given a quick job', async t => {
  const running = { kind: 'smart', status: 'running' };
  const queuedAt = new Date(0).toISOString(), hold = (job, jobs, computers, now = 0) => holdMs({ queuedAt, ...job }, jobs, computers, now);
  assert.equal(hold({ kind: 'smart' }, [running], 2), LONGEST_HOLD_MS);
  assert.equal(hold({ kind: 'smart' }, [running], 2, LONGEST_HOLD_MS), 0, 'not for ever');
  assert.equal(hold({ kind: 'quick' }, [running], 2), 0);
  assert.equal(hold({ kind: 'smart', estimateMinutes: 4 }, [running], 2), 0);
  assert.equal(hold({ kind: 'smart' }, [], 1), 0);

  const gates = new Map(), bases = new Map();
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, isPublished: () => true, estimateMinutes: async () => null,
    runner: (job, { signal }) => new Promise(resolve => {
      bases.set(job.sha[0], job.base);
      gates.set(job.sha[0], () => resolve({ status: 'passed', sha: job.sha }));
      signal.addEventListener('abort', () => resolve({ status: 'cancelled' }));
    }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const claim = async body => (await (await fetch(new URL('/api/workers/claim', srv.dashboardUrl), { method: 'POST', body: JSON.stringify({ workerId: 'lap', ...body }) })).json()).job;
  assert.equal(await claim({}), null);
  await daemon.enqueueJob({ kind: 'smart', branch: 'one', sha: '1'.repeat(40) });
  await waitFor(() => gates.has('1'));
  await daemon.enqueueJob({ kind: 'smart', branch: 'two', sha: '2'.repeat(40) });
  assert.equal(await claim({ kinds: ['smart', 'quick'] }), null, 'the second computer stays free');
  await daemon.enqueueJob({ branch: 'three', sha: '3'.repeat(40) });
  assert.equal(await claim({}), null, 'this helper does not know quick');
  assert.equal((await claim({ kinds: ['smart', 'quick'] })).branch, 'three', 'quick is what you get without a kind');
  gates.get('1')();
  await waitFor(() => gates.has('2'));
  gates.get('2')();
  await waitFor(() => daemon.getState().activeJob?.branch !== 'two');
  await daemon.enqueueJob({ kind: 'quick', branch: 'two', sha: '4'.repeat(40) });
  await waitFor(() => gates.has('4'));
  assert.equal(bases.get('4'), '2'.repeat(40));
  gates.get('4')();
});

test('a big job held for a free computer starts after the longest hold', async t => {
  let clock = Date.now();
  const started = [];
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, leaseMs: 3_600_000,
    isPublished: () => true, estimateMinutes: async () => null, now: () => clock,
    runner: async job => { started.push(job.branch); return { status: 'passed', sha: job.sha }; },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const post = (path, body) => fetch(new URL(path, srv.dashboardUrl), { method: 'POST', body: JSON.stringify(body) });
  await daemon.enqueueJob({ kind: 'smart', branch: 'slow', sha: '1'.repeat(40) });
  await waitFor(() => daemon.getState().recentJobs[0].status === 'passed');
  // As if another computer were still working on it.
  daemon.getState().recentJobs.find(job => job.branch === 'slow').status = 'running';
  await post('/api/workers/heartbeat', { id: 'lap' });
  clock += 1000;
  await daemon.enqueueJob({ kind: 'smart', branch: 'held', sha: '2'.repeat(40) });
  clock += LONGEST_HOLD_MS - 50;
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(started.includes('held'), false);
  clock += 100;
  await daemon.enqueueJob({ kind: 'preview', branch: 'wake', sha: '3'.repeat(40) });
  await waitFor(() => started.includes('held'));
});

test('a standby computer changes nothing until a job has waited long enough behind a busy hub', async t => {
  let clock = Date.now();
  const gates = new Map(), wait = 15 * 60_000;
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, leaseMs: 3_600_000,
    isPublished: () => true, estimateMinutes: async () => null, now: () => clock,
    runner: (job, { signal }) => new Promise(resolve => {
      gates.set(job.branch, () => resolve({ status: 'passed', sha: job.sha }));
      signal.addEventListener('abort', () => resolve({ status: 'cancelled' }));
    }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const events = [];
  const worker = createVerifydWorker({
    hubUrl: srv.dashboardUrl, id: 'spare', standbyMs: wait, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), checkAcPower: () => true,
    syncCache: async () => ({}), onEvent: (event, info) => events.push([event, info]),
    runner: job => new Promise(resolve => gates.set(`spare ${job.branch}`, () => resolve({ status: 'passed', sha: job.sha }))),
  });
  await worker.sendHeartbeat();
  assert.equal(daemon.getState().workers.find(item => item.id === 'spare').standbyMs, wait);

  assert.equal((await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev', sha: '1'.repeat(40) })).split, undefined, 'a full run is not split for it');
  await waitFor(() => gates.has('dev'));
  await daemon.enqueueJob({ kind: 'smart', branch: 'two', sha: '2'.repeat(40) });
  clock += wait - 1;
  assert.equal((await worker.pollOnce()).claimed, false, 'not before its time');
  clock += 1;
  const helping = worker.pollOnce();
  await waitFor(() => gates.has('spare two'));

  // Its big job does not make the hub hold the next one back.
  await daemon.enqueueJob({ kind: 'smart', branch: 'three', sha: '3'.repeat(40) });
  gates.get('dev')();
  await waitFor(() => gates.has('three'));
  gates.get('spare two')();
  await helping;
  assert.equal(daemon.getState().recentJobs.find(job => job.branch === 'two').status, 'passed');
  gates.get('three')();
  await waitFor(() => daemon.getState().activeJob === null);
  assert.deepEqual(events.filter(([event]) => event === 'error'), []);
});

test('a job waits for a stopped one to leave the folder, and ends what will not go', { skip: !existsSync('/proc/self/cwd') }, async t => {
  const dir = makeTempDir(t), outside = makeTempDir(t);
  const start = async (cwd, script) => {
    const child = spawn(process.execPath, ['-e', script + ";console.log('ready')"], { cwd, stdio: ['ignore', 'pipe', 'ignore'] });
    t.after(() => child.kill('SIGKILL'));
    await new Promise(resolve => child.stdout.once('data', resolve));
    return child;
  };
  const bystander = await start(outside, 'setInterval(()=>{},1000)');
  await waitUntilUnused(dir);
  const leaving = await start(dir, "setTimeout(()=>{require('fs').writeFileSync('last','x')},300)");
  await waitUntilUnused(dir);
  assert.ok(existsSync(join(dir, 'last')), 'it finished by itself');
  assert.equal(leaving.signalCode, null);
  const stubborn = await start(dir, "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)");
  const ended = new Promise(resolve => stubborn.once('exit', (code, signal) => resolve(signal)));
  await waitUntilUnused(dir, { graceMs: 150 });
  assert.equal(await ended, 'SIGKILL');
  assert.equal(bystander.exitCode ?? bystander.signalCode, null, 'other folders are left alone');
});

test('replacing a running job does not fail the next one', { skip: !existsSync('/proc/self/cwd') }, async t => {
  const repo = makeTempDir(t), home = makeTempDir(t);
  const git = async (...args) => (await execFileAsync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: repo })).stdout.trim();
  await git('init', '-q', '-b', 'dev');
  mkdirSync(join(repo, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repo, 'node_modules/.bin/esbuild'), '');
  writeFileSync(join(repo, 'package-lock.json'), '{}');
  // The build leaves a process behind that keeps making and removing files, as stopping browser checks do.
  writeFileSync(join(repo, 'churn.mjs'), "import{mkdirSync,rmSync,writeFileSync}from'node:fs';const end=Date.now()+1500;while(Date.now()<end)for(let i=0;i<40;i++){mkdirSync(`runs/${i}/a`,{recursive:true});writeFileSync(`runs/${i}/a/f`,'x');rmSync(`runs/${i}`,{recursive:true})}writeFileSync(process.argv[2],'done')");
  writeFileSync(join(repo, 'build.mjs'), "import{spawn}from'node:child_process';spawn(process.execPath,['churn.mjs',process.env.CHURN],{detached:true,stdio:'ignore'}).unref();console.log('up');setInterval(()=>{},1000)");
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { 'build:official': 'node build.mjs' } }));
  await git('add', '-Af');
  await git('commit', '-qm', 'one');
  const one = await git('rev-parse', 'HEAD');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { 'build:official': 'node -e 0' } }));
  await git('commit', '-qam', 'two');
  const two = await git('rev-parse', 'HEAD');
  process.env.CHURN = join(home, 'churned');
  t.after(() => { delete process.env.CHURN; });
  const { createHash } = await import('node:crypto');
  writeFileSync(join(home, 'worktree-deps.json'), JSON.stringify({ rootLock: createHash('sha256').update('{}').digest('hex') }));
  const run = createDefaultRunner({ repoPath: repo, home, evidenceStore: makeTempDir(t, 'ev-') });
  const stop = new AbortController();
  const first = run({ id: 'one', kind: 'preview', sha: one, slug: 'x' }, { signal: stop.signal });
  await waitFor(() => existsSync(join(home, 'worktree/runs')));
  stop.abort();
  assert.equal((await first).status, 'cancelled');
  const second = await run({ id: 'two', kind: 'preview', sha: two, slug: 'x' }, {});
  assert.deepEqual([second.status, second.error], ['passed', undefined]);
  assert.ok(existsSync(join(home, 'churned')), 'the leftover was allowed to finish');
});

test('failed dev checks run once more, and what fails twice can be handed to one thread', async t => {
  const runs = [], launched = [], failing = names => ({ total: 3, passed: 3 - names.length, failed: names.length, failures: names.map(check => ({ check, tail: `${check} broke` })) });
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), repoPath: makeTempDir(t), previewPortStart: 0,
    launchThread: async options => { launched.push(options); if (launched.length === 1) throw new Error('T3 is closed'); return { threadId: 't1', link: 'https://example.com/t1' }; },
    runner: async job => {
      runs.push([job.sha[0], job.fresh]);
      assert.equal(job.finishedAt ?? null, null, 'a run that starts again is not finished');
      const again = runs.filter(([sha]) => sha === job.sha[0]).length > 1;
      const names = { a: again ? ['chromium: two.mjs'] : ['firefox: one.mjs', 'chromium: two.mjs'], b: again ? [] : ['firefox: one.mjs'], c: ['chromium: two.mjs'], d: ['chromium: two.mjs'], e: [] }[job.sha[0]];
      return { status: names.length || job.sha[0] === 'e' ? 'failed' : 'passed', sha: job.sha, elapsedMs: 1, progress: failing(names), error: 'stopped' };
    },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const finish = async (sha, extra = {}) => {
    const { jobId } = await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev', sha: sha.repeat(40), ...extra });
    await waitFor(() => daemon.getState().recentJobs.some(item => item.id === jobId && item.finishedAt));
    return daemon.getState().recentJobs.find(item => item.id === jobId);
  };
  const press = (id, headers = { 'Content-Type': 'application/json' }) => fetch(`${srv.dashboardUrl}api/jobs/${id}/fix-thread`, { method: 'POST', headers, body: '{}' });

  const twice = await finish('a', { fresh: true });
  assert.deepEqual([twice.status, twice.unsteady, runs.filter(([sha]) => sha === 'a').map(([, fresh]) => fresh)], ['failed', ['firefox: one.mjs'], [true, false]]);
  const { prompt } = await (await fetch(`${srv.dashboardUrl}api/jobs/${twice.id}/fix-prompt`)).json();
  assert.match(prompt, /failed twice in a row/);
  assert.match(prompt, /Leave these alone: firefox: one\.mjs/);
  assert.equal((await press(twice.id, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal((await press(twice.id, { 'Content-Type': 'application/json', Origin: 'https://elsewhere.example' })).status, 403);
  assert.equal(launched.length, 0);
  assert.equal((await press(twice.id)).status, 502, 'a failed start can be tried again');
  assert.equal((await press(twice.id)).status, 200);
  assert.equal((await press(twice.id)).status, 200);
  assert.equal(launched.length, 2, 'one thread for one run');
  assert.equal(launched[1].prompt, prompt);
  assert.match(launched[1].branch, /^fix\/dev-a{8}-/);

  assert.equal((await finish('c')).fix?.link, 'https://example.com/t1', 'the same failure on a later commit has its thread');
  const steady = await finish('b');
  assert.deepEqual([steady.status, steady.unsteady], ['passed', ['firefox: one.mjs']]);
  assert.equal((await finish('d')).fix, null, 'dev has passed since, so this is a new failure');
  await finish('e');
  assert.equal(runs.filter(([sha]) => sha === 'e').length, 1, 'a run that stopped before its checks is not repeated');

  const branch = await daemon.enqueueJob({ kind: 'smart', branch: 'feat/x', sha: 'c'.repeat(40) });
  await waitFor(() => daemon.getState().recentJobs.some(item => item.id === branch.jobId && item.finishedAt));
  assert.equal(runs.filter(([sha]) => sha === 'c').length, 3, 'only dev runs again by itself');
  assert.equal((await press(branch.jobId)).status, 409);
});

test('a failed nightly check gets one thread from dev, which a dev pass does not end', async t => {
  const launched = [], outcomes = [];
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), repoPath: makeTempDir(t), previewPortStart: 0, isMerged: async () => true,
    launchThread: async options => { launched.push(options); return { threadId: 't1', link: 'https://example.com/night' }; },
    runner: async job => { const names = outcomes.shift(); return { status: names.length ? 'failed' : 'passed', sha: job.sha, progress: { failures: names.map(check => ({ check })) } }; },
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const finish = async (sha, names, kind = 'verify-only', branch = 'nightly') => {
    outcomes.push(names);
    const { jobId } = await daemon.enqueueJob({ kind, branch, sha: sha.repeat(40) });
    const found = () => daemon.getState().recentJobs.find(item => item.id === jobId && item.finishedAt);
    await waitFor(found);
    return found();
  };
  const hang = part => `offline update, repeated (${part} of 12)`;
  const first = await finish('a', [hang(6)]);
  const res = await fetch(`${srv.dashboardUrl}api/jobs/${first.id}/fix-thread`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.status, 200);
  assert.match(launched[0].branch, /^fix\/nightly-a{8}-/);
  assert.match(launched[0].prompt, /git show a{10}\./);
  assert.match(launched[0].prompt, /Work on a branch that is up to date with dev/);
  assert.match(launched[0].prompt, /node scripts\/offline-check\.mjs/);
  await finish('b', [], 'dev-train', 'dev');
  assert.equal((await finish('c', [hang(2)])).fix?.link, 'https://example.com/night', 'the same hang in another part, on another night');
  assert.equal((await finish('d', [hang(2), 'firefox: one.mjs'])).fix, null, 'something new failed too');
  await finish('e', []);
  assert.equal((await finish('f', [hang(1)])).fix, null, 'a night has passed since');
});

test('a branch counts as merged after a merge or a squash, even when dev changed the same lines later', async t => {
  const repo = makeTempDir(t), git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const commit = text => { writeFileSync(join(repo, 'a.txt'), text); git('add', '.'); git('commit', '-q', '-m', text); return git('rev-parse', 'HEAD'); };
  const publish = () => git('update-ref', 'refs/remotes/origin/dev', 'dev');
  git('init', '-q', '-b', 'dev');
  commit('one'); publish();
  git('switch', '-q', '-c', 'squashed'); commit('two'); const squashed = commit('three');
  git('switch', '-q', '-c', 'open', 'dev'); const open = commit('never merged');
  assert.equal(await mergedIntoDev(repo, squashed), false);
  git('switch', '-q', 'dev'); git('merge', '-q', '--squash', 'squashed'); git('commit', '-q', '-m', 'squash'); commit('four'); publish();
  assert.equal(await mergedIntoDev(repo, squashed), true);
  git('switch', '-q', '-c', 'plain'); const plain = commit('five');
  git('switch', '-q', 'dev'); git('merge', '-q', '--no-ff', '--no-edit', 'plain'); publish();
  assert.equal(await mergedIntoDev(repo, plain), true);
  assert.equal(await mergedIntoDev(repo, open), false);
  assert.equal(await mergedIntoDev(repo, 'f'.repeat(40)), false, 'a commit that is not here');

  // The hub marks only a branch whose newest result failed.
  // A run in two parts, of which the older one failed.
  const shared = [['one', 'passed'], ['two', 'failed']].map(([id, status]) => ({ id, status, kind: 'verify-only', groupId: 'g', branch: 'plain', sha: plain, queuedAt: new Date().toISOString() }));
  const home = makeTempDir(t);
  writeFileSync(join(home, 'state.json'), JSON.stringify({ ...loadState(home), jobs: shared }));
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home, evidenceStore: makeTempDir(t, 'ev-'), repoPath: repo, previewPortStart: 0, watchDev: true, watchIntervalMs: 30, gitPollDev: async () => null,
    runner: async job => ({ status: 'failed', sha: job.sha, progress: { failures: [{ check: 'chromium: one.mjs' }] } }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  await daemon.enqueueJob({ kind: 'quick', branch: 'open', sha: open });
  await daemon.enqueueJob({ kind: 'quick', branch: 'squashed', sha: squashed });
  const job = branch => daemon.getState().recentJobs.find(item => item.branch === branch);
  await waitFor(() => job('squashed').merged && job('open').finishedAt);
  assert.equal(job('open').merged ?? false, false);
  assert.equal(daemon.getState().recentJobs.find(item => item.id === 'two').merged, true);
});

test('a later failure withdraws the pass of the same commit, and checks that keep stumbling are named', async t => {
  const outcomes = [];
  const home = makeTempDir(t), options = { host: '127.0.0.1', port: 0, home, evidenceStore: makeTempDir(t, 'ev-'), repoPath: makeTempDir(t), previewPortStart: 0, estimateMinutes: async () => null };
  const daemon = createVerifydServer({
    ...options, runner: async job => { const names = outcomes.shift() ?? []; return { status: names.length ? 'failed' : 'passed', sha: job.sha, progress: { failures: names.map(check => ({ check })) } }; },
  });
  const srv = await daemon.start();
  const green = () => daemon.getState().lastGreenDev?.sha[0];
  const finish = async (sha, results, kind = 'dev-train') => {
    outcomes.push(...results);
    const { jobId } = await daemon.enqueueJob({ kind, branch: 'dev', sha: sha.repeat(40), fresh: true });
    await waitFor(() => daemon.getState().recentJobs.some(item => item.id === jobId && item.finishedAt));
    return daemon.getState().recentJobs.find(item => item.id === jobId);
  };
  await finish('a', [[]]);
  await finish('b', [[]]);
  assert.equal(green(), 'b');
  await finish('b', [['x.mjs']], 'quick');
  assert.equal(green(), 'b', 'a quick check says nothing about a release');
  await finish('c', [['x.mjs'], ['x.mjs']]);
  assert.equal(green(), 'b', 'another commit failed');
  await finish('b', [['x.mjs'], ['x.mjs']]);
  assert.equal(green(), 'a', 'back to the pass before it');
  await finish('b', [['firefox: hand.mjs (1 of 2)'], []]);
  assert.equal(green(), 'b', 'a full pass counts again');
  assert.deepEqual(daemon.getState().stumbling, [], 'once can happen');
  const again = await finish('d', [['firefox: hand.mjs (2 of 2)', 'y.mjs'], ['y.mjs']]);
  assert.deepEqual(daemon.getState().stumbling, [{ check: 'firefox: hand.mjs', times: 2 }]);
  const { prompt } = await (await fetch(`${srv.dashboardUrl}api/jobs/${again.id}/fix-prompt`)).json();
  assert.match(prompt, /keep needing one: firefox: hand\.mjs \(2 of 2\)/);
  assert.doesNotMatch(prompt, /Leave these alone/);
  await srv.close();
  const later = loadState(home);
  assert.deepEqual([Object.keys(later.secondTries), later.lastGreenDev.sha[0], later.lastGreenDev.previous.previous], [['firefox: hand.mjs'], 'b', undefined], 'both survive a restart, and old passes do not pile up');

  const tally = {};
  countSecondTries(tally, ['one.mjs'], Date.UTC(2026, 0, 1));
  countSecondTries(tally, ['two.mjs'], Date.UTC(2026, 0, 20));
  assert.deepEqual([Object.keys(tally), keepStumbling(tally, Date.UTC(2026, 0, 20))], [['two.mjs'], []]);
});

test('a job that keeps taking the daemon down is given up, and a planned restart does not count', async t => {
  const home = makeTempDir(t), file = join(home, 'state.json');
  loadState(home);
  const job = more => ({ id: 'j', kind: 'quick', status: 'running', workerId: 'local', attempts: 1, ...more });
  const restart = item => { writeFileSync(file, JSON.stringify({ jobs: [item] })); return loadState(home).jobs[0]; };
  let item = job();
  for (const status of ['queued', 'queued', 'failed']) { item = restart({ ...item, status: 'running', workerId: 'local' }); assert.equal(item.status, status); }
  assert.match(item.error, /stopped unexpectedly 3 times/);
  item = job();
  for (let i = 0; i < 5; i++) { item = restart({ ...item, status: 'running', workerId: 'local', interrupted: true }); assert.equal(item.status, 'queued'); }
  assert.equal(restart({ id: 'f', kind: 'dev-train', status: 'failed', fix: { status: 'starting' } }).fix, null, 'the button works again');

  const daemon = createVerifydServer({ host: '127.0.0.1', port: 0, home, evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, estimateMinutes: async () => null, isPublished: () => true, runner: (_, { signal }) => new Promise(resolve => signal.addEventListener('abort', () => resolve({ status: 'cancelled' }))) });
  const srv = await daemon.start();
  await daemon.enqueueJob({ kind: 'quick', branch: 'x', sha: '1'.repeat(40) });
  await waitFor(() => daemon.getState().activeJob);
  await srv.close();
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).jobs[0].interrupted, true);
  assert.equal(loadState(home).jobs[0].crashes, 0);
});

test('another computer’s failed dev checks also run once more', async t => {
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, isPublished: () => true,
    runner: async job => ({ status: 'passed', sha: job.sha, elapsedMs: 1 }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const post = async (path, body) => (await fetch(`${srv.dashboardUrl}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  await post('api/workers/heartbeat', { workerId: 'w', name: 'laptop', status: 'idle' });
  const { jobs } = await post('api/jobs', { kind: 'dev-train', branch: 'dev', sha: 'a'.repeat(40) });
  const leg = daemon.getState().recentJobs.concat(daemon.getState().queuedJobs, daemon.getState().activeJobs).find(item => item.kind === 'classroom-only');
  assert.ok(leg, JSON.stringify(jobs));
  const claim = () => post('api/workers/claim', { workerId: 'w', name: 'laptop', kinds: ['classroom-only'] });
  const current = () => daemon.getState().recentJobs.concat(daemon.getState().queuedJobs, daemon.getState().activeJobs).find(item => item.id === leg.id);
  const progress = { total: 1, passed: 0, failed: 1, failures: [{ check: 'classroom: tug' }] };
  if (!(await claim()).job) return t.skip('the hub took this part itself');
  await post(`api/workers/jobs/${leg.id}/complete`, { workerId: 'w', status: 'failed', progress });
  await waitFor(() => current().finishedAt || current().workerId !== 'w' || current().status === 'queued');
  assert.deepEqual(current().firstFailures, ['classroom: tug']);
});

test('the prompt names the commands that repeat each failure', () => {
  const prompt = fixPrompt([{ id: 'j', kind: 'verify-only', groupKind: 'dev-train', branch: 'dev', sha: 'a'.repeat(40), progress: { failures: [
    { check: 'firefox: board-day-browser-check.mjs (2 of 3)', tail: 'width 266/263' }, { check: 'firefox: board-day-browser-check.mjs (1 of 3)' }, { check: 'classroom: tug-rehearsal' },
  ] } }], { baseUrl: 'http://hub:7777', lastGreenDev: { sha: 'b'.repeat(40) }, merges: ['abc1234 Merge #1'] });
  assert.match(prompt, /^ {3}node scripts\/browser-suite\.mjs --fresh --engine firefox --check board-day-browser-check\.mjs$/m);
  assert.match(prompt, /^ {3}node classroom\/rehearse\.mjs --fresh tug-rehearsal$/m);
  assert.match(prompt, /Merged since dev last passed \(b{10}\):\n- abc1234 Merge #1/);
  assert.match(prompt, /width 266\/263/);
  assert.match(prompt, /draft pull request into dev/);
});

test('only the dashboard itself can start a thread', () => {
  const json = { 'content-type': 'application/json' };
  assert.equal(fromDashboard({ ...json, host: '100.125.52.13:7777', origin: 'http://100.125.52.13:7777' }), true);
  assert.equal(fromDashboard({ ...json, host: 'desk.tail1.ts.net:7777', origin: 'http://desk.tail1.ts.net:7777' }), true);
  assert.equal(fromDashboard({ ...json, host: '100.125.52.13:7777', origin: 'https://evil.example' }), false);
  assert.equal(fromDashboard({ ...json, host: 'evil.example:7777', origin: 'http://evil.example:7777' }), false, 'a name pointed at this computer');
  assert.equal(fromDashboard({ ...json, host: '100.125.52.13:7777', origin: 'null' }), false);
});

test('T3 gets the prompt on stdin, and its own reason when it refuses', async t => {
  const dir = makeTempDir(t), t3 = join(dir, 't3');
  await execFileAsync('git', ['init', '-q'], { cwd: dir });
  writeFileSync(t3, `#!/bin/sh\nif [ "$2" = list ]; then echo '[{"threadId":"t9","title":"Fix","link":"https://example.com/t9"}]'; exit; fi\n[ -z "$REFUSE" ] || { echo "No server is running" >&2; exit 1; }\nprintf '%s|' "$@" > args; cat > stdin; echo '{"threadId":"t9"}'\n`);
  chmodSync(t3, 0o755);
  const options = { title: 'Fix', branch: 'fix/x', prompt: 'line one\n$(echo no) "quotes"\n', repoPath: dir, env: { TUNO_VERIFYD_T3: t3 } };
  assert.deepEqual(await launchT3Thread(options), { threadId: 't9', link: 'https://example.com/t9' });
  assert.equal(readFileSync(join(dir, 'stdin'), 'utf8'), options.prompt);
  assert.match(readFileSync(join(dir, 'args'), 'utf8'), /^thread\|start\|--json\|--title\|Fix\|--worktree\|origin\/dev\|--branch\|fix\/x\|.+\|-\|$/);
  process.env.REFUSE = '1';
  t.after(() => { delete process.env.REFUSE; });
  await assert.rejects(launchT3Thread(options), /No server is running/);
});

test('a thread gets a model when the T3 project has no default one', async t => {
  const dir = makeTempDir(t), t3 = join(dir, 't3'), args = () => readFileSync(join(dir, 'args'), 'utf8').trim().split('\n');
  await execFileAsync('git', ['init', '-q'], { cwd: dir });
  const threads = [['codex', 'astra'], ['claudeAgent', 'opus'], ['codex', 'astra'], ['hub', 'maker/model'], [null, null]].map(([providerInstanceId, model], i) => ({ threadId: `t${i}`, providerInstanceId, model, link: `https://example.com/t${i}` }));
  const install = list => {
    writeFileSync(join(dir, 'threads.json'), JSON.stringify(list));
    writeFileSync(t3, `#!/bin/sh
if [ "$2" = list ]; then cat '${dir}/threads.json'; exit; fi
printf '%s ' "$@" >> args; echo >> args; cat > stdin
case "$*" in *--model*) echo '{"threadId":"t1"}';; *) echo "Pass modelSelection: the project has no default model. orchestrator_capabilities lists providers and models." >&2; exit 1;; esac
`);
    chmodSync(t3, 0o755);
    rmSync(join(dir, 'args'), { force: true });
  };
  const options = { title: 'Fix', branch: 'fix/x', prompt: 'the prompt', repoPath: dir, env: { TUNO_VERIFYD_T3: t3 } };
  install(threads);
  assert.equal((await launchT3Thread(options)).link, 'https://example.com/t1');
  assert.equal(args().length, 2);
  assert.match(args()[1], /--provider codex --model astra --worktree origin\/dev/);
  assert.equal(readFileSync(join(dir, 'stdin'), 'utf8'), 'the prompt');

  install(threads);
  await launchT3Thread({ ...options, env: { ...options.env, TUNO_VERIFYD_T3_MODEL: 'hub/maker/model' } });
  assert.equal(args().length, 1);
  assert.match(args()[0], /--provider hub --model maker\/model /);
  await assert.rejects(launchT3Thread({ ...options, env: { ...options.env, TUNO_VERIFYD_T3_MODEL: 'astra' } }), /must be provider\/model/);

  install([]);
  await assert.rejects(launchT3Thread(options), /no default model/, 'nothing to go by');
});

test('a quick check passes a longer job on the hub, one at a time, once no other computer is free', async t => {
  const gates = new Map(), signals = new Map();
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, isPublished: () => true, estimateMinutes: async () => null, remoteClaimGraceMs: 300,
    runner: (job, { signal }) => new Promise(resolve => {
      gates.set(job.branch, () => resolve({ status: 'passed', sha: job.sha }));
      signals.set(job.branch, signal);
      signal.addEventListener('abort', () => resolve({ status: 'cancelled' }));
    }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const post = async (path, body) => (await fetch(new URL(path, srv.dashboardUrl), { method: 'POST', body: JSON.stringify(body ?? {}) })).json();
  const job = branch => daemon.getState().recentJobs.find(item => item.branch === branch);
  const settle = () => new Promise(resolve => setTimeout(resolve, 60));

  await daemon.enqueueJob({ kind: 'full', branch: 'long', sha: '1'.repeat(40) });
  await waitFor(() => gates.has('long'));
  await daemon.enqueueJob({ kind: 'smart', branch: 'smart', sha: '2'.repeat(40) });
  await daemon.enqueueJob({ kind: 'quick', branch: 'one', sha: '3'.repeat(40) });
  await waitFor(() => gates.has('one'));
  assert.equal(job('one').passing, true);
  assert.equal(job('one').workerId, 'local');
  assert.equal(job('long').status, 'running', 'the longer job goes on');
  const two = await daemon.enqueueJob({ kind: 'quick', branch: 'two', sha: '4'.repeat(40) });
  await settle();
  assert.equal(gates.has('two'), false, 'one at a time');
  assert.equal(gates.has('smart'), false, 'only quick checks pass');
  gates.get('one')();
  await waitFor(() => gates.has('two'));
  await post(`api/jobs/${two.jobId}/cancel`);
  await waitFor(() => job('two').status === 'cancelled');
  assert.equal(signals.get('long').aborted, false, 'stopping the passing job leaves the longer one alone');
  assert.equal(daemon.getState().activeJob.branch, 'long');

  await post('api/workers/heartbeat', { id: 'lap' });
  await daemon.enqueueJob({ kind: 'quick', branch: 'three', sha: '5'.repeat(40) });
  await settle();
  assert.equal(job('three').status, 'queued', 'a free computer gets the first chance');
  assert.equal((await post('api/workers/claim', { workerId: 'lap', kinds: ['quick'], handover: true })).job.branch, 'three');
  await daemon.enqueueJob({ kind: 'quick', branch: 'four', sha: '6'.repeat(40) });
  await waitFor(() => gates.has('four'));
  assert.equal(job('four').passing, true, 'the other computer is busy');
  for (const branch of ['four', 'long']) gates.get(branch)();
  await waitFor(() => gates.has('smart'));
  gates.get('smart')();
  await waitFor(() => job('smart').status === 'passed');
});

test('the class test with old and new pages shares the computer with nothing', async t => {
  const gates = new Map(), live = 'f'.repeat(40), dev = 'a'.repeat(40);
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, isPublished: () => true, estimateMinutes: async () => null,
    desk: { sites: async () => ({ onLive: live, onBeta: dev }), branches: async () => ({ dev, main: live, forward: true, changes: [] }) },
    runner: job => new Promise(resolve => { gates.set(job.branch, () => resolve({ status: 'passed', sha: job.sha })); }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const settle = () => new Promise(resolve => setTimeout(resolve, 60));

  await daemon.enqueueJob({ kind: 'full', branch: 'long', sha: '1'.repeat(40) });
  await waitFor(() => gates.has('long'));
  await daemon.enqueueJob({ kind: 'quick', branch: 'one', sha: '2'.repeat(40) });
  await waitFor(() => gates.has('one'));
  await daemon.enqueueJob({ kind: 'releases', branch: 'dev', sha: dev });
  gates.get('long')();
  await settle();
  assert.equal(gates.has('dev'), false, 'it waits for the quick check that is still running');
  gates.get('one')();
  await waitFor(() => gates.has('dev'));
  await daemon.enqueueJob({ kind: 'quick', branch: 'two', sha: '3'.repeat(40) });
  await settle();
  assert.equal(gates.has('two'), false, 'a quick check waits for it to end');
  gates.get('dev')();
  await waitFor(() => gates.has('two'));
  gates.get('two')();
});

test('a commit that is not on GitHub reaches another computer through the hub', async t => {
  const folder = makeTempDir(t), at = name => join(folder, name);
  const git = async (cwd, ...args) => (await execFileAsync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd })).stdout.trim();
  await git(folder, 'init', '-q', '-b', 'dev', 'desktop');
  writeFileSync(at('desktop/a.txt'), 'dev');
  await git(at('desktop'), 'add', '.');
  await git(at('desktop'), 'commit', '-q', '-m', 'dev');
  await git(folder, 'clone', '-q', '--bare', 'desktop', 'github');
  await git(at('desktop'), 'remote', 'add', 'origin', at('github'));
  await git(at('desktop'), 'fetch', '-q', 'origin');
  await git(folder, 'clone', '-q', 'github', 'laptop');
  writeFileSync(at('desktop/a.txt'), 'not pushed');
  await git(at('desktop'), 'commit', '-q', '-am', 'local');
  const sha = await git(at('desktop'), 'rev-parse', 'HEAD');

  let release;
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), previewPortStart: 0, repoPath: at('desktop'), token: 'secret',
    runner: job => new Promise(resolve => { release = () => resolve({ status: 'passed', sha: job.sha }); }),
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  await daemon.enqueueJob({ kind: 'verify-only', branch: 'long', sha: await git(at('desktop'), 'rev-parse', 'origin/dev') });
  await waitFor(() => release);
  const seen = [];
  const worker = createVerifydWorker({
    hubUrl: srv.dashboardUrl, id: 'lap', token: 'secret', home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), repoPath: at('laptop'),
    checkAcPower: () => true, syncCache: async () => {},
    runner: async job => { seen.push(await git(at('laptop'), 'show', `${job.sha}:a.txt`)); return { status: 'passed', sha: job.sha }; },
  });
  assert.equal((await worker.pollOnce()).claimed, false); // The hub now knows what it can do.
  const claim = body => fetch(new URL('api/workers/claim', srv.dashboardUrl), { method: 'POST', headers: { Authorization: 'Bearer secret' }, body: JSON.stringify(body) }).then(res => res.json());
  const { jobId } = await daemon.enqueueJob({ kind: 'quick', branch: 'local', sha });
  assert.equal((await claim({ workerId: 'old', kinds: ['quick'] })).job, null, 'a computer that cannot take it over is not offered it');
  assert.equal((await worker.pollOnce()).status, 'passed');
  assert.deepEqual(seen, ['not pushed']);
  assert.equal((await fetch(new URL(`api/jobs/${jobId}/commit`, srv.dashboardUrl))).status, 401);

  const failing = createVerifydWorker({
    hubUrl: srv.dashboardUrl, id: 'lap', token: 'secret', home: makeTempDir(t), evidenceStore: makeTempDir(t, 'ev-'), repoPath: at('laptop'),
    checkAcPower: () => true, syncCache: async () => {}, unpack: async () => { throw new Error('bad pack'); }, runner: async () => assert.fail('must not run'),
  });
  await git(at('desktop'), 'commit', '-q', '--allow-empty', '-m', 'again');
  const again = await daemon.enqueueJob({ kind: 'quick', branch: 'local', sha: await git(at('desktop'), 'rev-parse', 'HEAD') });
  await failing.pollOnce();
  const taken = daemon.getState().recentJobs.find(item => item.id === again.jobId);
  assert.equal(taken.pinnedToHub, true, 'the hub takes it back');
  await waitFor(() => taken.status === 'running');
  assert.equal(taken.passing, true);
  release();
});

test('work beside a longer job waits for a check that must run alone', async t => {
  const directory = makeTempDir(t), order = join(directory, 'order');
  const say = (word, seconds) => ['-c', `echo ${word}-start >> ${order}; sleep ${seconds}; echo ${word}-end >> ${order}`];
  const alone = new VerificationPool({ directory }).run({ command: 'sh', args: say('alone', 0.6), exclusive: true }, join(directory, 'log'), join(directory, 'marker'));
  await waitFor(() => existsSync(order));
  assert.equal(await takeTurn('sh', say('quick', 0), { pool: { directory } }), 'passed');
  await alone;
  assert.deepEqual(readFileSync(order, 'utf8').trim().split('\n'), ['alone-start', 'alone-end', 'quick-start', 'quick-end']);
  assert.equal(await takeTurn('false', [], { pool: { directory } }), 'failed');
  assert.equal(await takeTurn('sleep', ['20'], { pool: { directory, timeoutMs: 200 } }), 'out of time');
  assert.equal(await takeTurn('sh', ['-c', `test "$TUNO_VERIFYD_POOL" != '${directory}' && test -n "$TUNO_VERIFYD_POOL"`], { pool: { directory } }), 'passed');
  const source = readFileSync(new URL('../scripts/verification-runner.mjs', import.meta.url), 'utf8');
  assert.ok(canMovePool(source), 'a passing quick check must find the line that names the shared folder');
  assert.match(movePool(source, '/own'), /\nexport const defaultPool = "\/own";\n/);
});

test('extra pages are read from one setting, and a mistake in it is refused', () => {
  assert.deepEqual(parsePages(''), []);
  assert.deepEqual(parsePages(undefined), []);
  assert.deepEqual(parsePages('/yard=/srv/yard.mjs, /notes=/srv/notes.mjs'), [{ prefix: '/yard', file: '/srv/yard.mjs' }, { prefix: '/notes', file: '/srv/notes.mjs' }]);
  for (const bad of ['yard=/srv/yard.mjs', '/yard=yard.mjs', '/api=/srv/a.mjs', '/=/srv/a.mjs', '/a/b=/srv/a.mjs', '/yard', '/a=/x.mjs,/a=/y.mjs']) assert.throws(() => parsePages(bad), undefined, bad);
  const pages = [{ prefix: '/yard' }];
  assert.equal(pageFor(pages, '/yard'), pages[0]);
  assert.equal(pageFor(pages, '/yard/app.js'), pages[0]);
  assert.equal(pageFor(pages, '/yardstick'), null);
});

test('the hub serves an extra page behind its own guard, and one that cannot load leaves the rest running', async t => {
  const home = makeTempDir(t), logged = [];
  const good = join(home, 'good.mjs'), broken = join(home, 'broken.mjs'), closed = join(home, 'closed');
  writeFileSync(good, `import { writeFileSync } from 'node:fs';
export default ({ prefix }) => ({ title: 'Good $& page', handle(req, res, pathname) { if (pathname === prefix + '/fails') throw new Error('no luck'); res.end(req.method + ' ' + pathname); }, close() { writeFileSync(${JSON.stringify(closed)}, 'yes'); } });`);
  writeFileSync(broken, 'throw new Error("not today");');
  const pages = await loadPages(parsePages(`/good=${good},/broken=${broken}`), { repoPath: home, log: line => logged.push(line) });
  const daemon = createVerifydServer({ host: '127.0.0.1', port: 0, home: join(home, 'state'), repoPath: home, pages, runner: async () => ({ ok: true }) });
  const started = await daemon.start(), base = started.dashboardUrl.replace(/\/$/, '');
  const read = async (path, options) => { const res = await fetch(base + path, options); return [res.status, await res.text()]; };
  try {
    assert.deepEqual(await read('/good/a.js'), [200, 'GET /good/a.js']);
    assert.deepEqual(await read('/good/send', { method: 'POST' }), [200, 'POST /good/send']);
    assert.equal((await read('/good/send', { method: 'POST', headers: { origin: 'https://elsewhere.example' } }))[0], 403);
    assert.match((await read('/'))[1], /<script src="\/switcher\.js">/);
    assert.ok((await read('/switcher.js'))[1].includes('const places = [{"href":"/","title":"Checks"},{"href":"/good/","title":"Good $& page"},{"href":"/broken/","title":"broken"}];'));
    assert.ok(switcher([]).includes('const places = [{"href":"/","title":"Checks"}];'));
    assert.equal((await read('/good/fails'))[0], 500);
    assert.equal((await read('/broken/'))[0], 503);
    assert.match(logged.join(), /\/broken did not load: not today/);
    assert.equal((await read('/api/health'))[0], 200);
    assert.equal((await read('/goodness'))[0], 404);
  } finally { await started.close(); }
  assert.equal(readFileSync(closed, 'utf8'), 'yes');
});
