import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCloudflareWatch, readCloudflare } from '../scripts/verifyd/cloudflare.mjs';
import { PreviewHub } from '../scripts/verifyd/previews.mjs';
import { createDefaultRunner } from '../scripts/verifyd/runner.mjs';
import { createVerifydServer } from '../scripts/verifyd/server.mjs';
import { loadState } from '../scripts/verifyd/store.mjs';

delete process.env.TUNO_VERIFYD_TOKEN;
const makeTempDir = t => { const dir = mkdtempSync(join(tmpdir(), 'tuno-previews-test-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };
async function waitFor(check, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end;) { if (await check()) return; await new Promise(resolve => setTimeout(resolve, 10)); }
  assert.fail(`Timed out waiting for ${check}`);
}
const id = letter => letter.repeat(40);

/** A daemon whose checks and preview builds end when the test says so. */
async function hub(t, options = {}) {
  const home = options.home ?? makeTempDir(t), page = makeTempDir(t), checks = new Map(), builds = new Map(), built = [];
  const hold = (gates, key, signal, passed) => new Promise(resolve => {
    gates.set(key, (status = 'passed') => resolve(status === 'passed' ? passed() : { status }));
    signal.addEventListener('abort', () => resolve({ status: 'cancelled' }));
  });
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home, evidenceStore: makeTempDir(t), previewPortStart: 0, isPublished: () => true, estimateMinutes: async () => null,
    runner: (job, { signal }) => hold(checks, job.sha, signal, () => ({ status: 'passed', sha: job.sha })),
    previewRunner: (item, { signal }) => {
      built.push(item.sha[0]);
      return hold(builds, item.sha, signal, async () => {
        writeFileSync(join(page, 'index.html'), `<h1>${item.sha[0]}</h1>`);
        return { status: 'passed', sha: item.sha, preview: await daemon.previewHub.publish(item.slug, page, { branch: item.branch, sha: item.sha, jobId: item.id }) };
      });
    },
    ...options, home,
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const preview = slug => daemon.getState().previews.find(item => item.slug === slug);
  const job = result => daemon.getState().recentJobs.find(item => item.id === result.jobId);
  return { daemon, srv, home, checks, builds, built, preview, job, page: async slug => (await fetch(preview(slug).url)).text() };
}

test('a preview is built at once, whatever its checks are doing', async t => {
  const { daemon, srv, checks, builds, built, preview, job, page } = await hub(t);
  const slow = await daemon.enqueueJob({ kind: 'smart', branch: 'slow', sha: id('1') });
  await waitFor(() => checks.has(id('1')) && builds.has(id('1')));
  builds.get(id('1'))();
  const mine = await daemon.enqueueJob({ kind: 'smart', branch: 'mine', sha: id('2') });
  await waitFor(() => builds.has(id('2')));
  assert.match(await page('mine'), /Building live preview/);
  builds.get(id('2'))();
  await waitFor(() => preview('mine').status === 'ready');
  assert.match(await page('mine'), /<h1>2<\/h1>/);
  assert.deepEqual([job(slow).status, job(mine).status, preview('mine').build], ['running', 'queued', null], 'its checks have not even started');

  // Checks that fail leave the page up, and the same commit is not built again.
  checks.get(id('1'))();
  await waitFor(() => checks.has(id('2')));
  checks.get(id('2'))('failed');
  await waitFor(() => job(mine).status === 'failed');
  assert.match(await page('mine'), /<h1>2<\/h1>/);
  await daemon.enqueueJob({ kind: 'quick', branch: 'mine', sha: id('2') });
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual(built, ['1', '2']);
  assert.equal((await fetch(new URL('/api/previews/mine/log', srv.dashboardUrl))).status, 404, 'this build kept no log');
  assert.equal((await fetch(new URL('/api/previews/..%2fstate/log', srv.dashboardUrl))).ok, false);
});

test('only the newest commit of a branch is built, and the one before stays up until then', async t => {
  const { daemon, builds, built, preview, page } = await hub(t);
  const push = (branch, letter, kind = 'quick') => daemon.enqueueJob({ kind, branch, sha: id(letter) });
  await push('a', '1');
  await waitFor(() => builds.has(id('1')));
  builds.get(id('1'))();
  await waitFor(() => preview('a').status === 'ready');
  await push('a', '2');
  await waitFor(() => builds.has(id('2')));
  await push('b', '3');
  await push('b', '4');
  assert.deepEqual([preview('a').sha, preview('a').wanted, preview('a').build, preview('b').build], [id('1'), id('2'), 'building', 'waiting']);
  assert.match(await page('a'), /<h1>1<\/h1>/);
  await push('a', '5'); // Stops 2.
  await waitFor(() => builds.has(id('4')));
  builds.get(id('4'))();
  await waitFor(() => builds.has(id('5')));
  builds.get(id('5'))('failed');
  await waitFor(() => preview('a').build === 'failed');
  assert.deepEqual(built, ['1', '2', '4', '5']);
  assert.deepEqual([preview('a').status, preview('a').sha, preview('a').wanted], ['ready', id('1'), id('5')], 'the old page stays, and says so');
  assert.equal(preview('b').sha, id('4'));
});

test('optional preview files can be absent, but an unreadable file warns and leaves the other rules live', async t => {
  const previews = new PreviewHub({ home: makeTempDir(t), portStart: 0 }), page = makeTempDir(t);
  t.after(() => previews.closeAll());
  const warnings = [];
  t.mock.method(console, 'warn', message => warnings.push(message));
  writeFileSync(join(page, 'index.html'), 'ok');
  await previews.publish('example', page, { sha: id('1') });
  assert.deepEqual(warnings, []);

  // A directory fails to read as a file even when the test runs as root.
  mkdirSync(join(page, '_redirects'));
  writeFileSync(join(page, '_headers'), '/*\n  X-Preview: present\n');
  const preview = await previews.publish('example', page, { sha: id('2') });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /_redirects.*EISDIR/);
  assert.equal((await fetch(preview.url)).headers.get('x-preview'), 'present');

  rmSync(join(page, '_headers'));
  mkdirSync(join(page, '_headers'));
  rmSync(join(page, '_redirects'), { recursive: true });
  writeFileSync(join(page, '_redirects'), '/old /new 302\n');
  await previews.publish('example', page, { sha: id('3') });
  assert.equal(warnings.length, 2);
  assert.match(warnings[1], /_headers.*EISDIR/);
  const response = await fetch(new URL('/old', preview.url), { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/new');
});

test('a check of an older commit cannot put its page back', async t => {
  const hubHome = makeTempDir(t), page = makeTempDir(t), previews = new PreviewHub({ home: hubHome, portStart: 0 });
  t.after(() => previews.closeAll());
  writeFileSync(join(page, 'index.html'), 'x');
  await previews.want('x', { sha: id('1') });
  await previews.publish('x', page, { sha: id('1') });
  await previews.want('x', { sha: id('2') });
  assert.equal((await previews.publish('x', page, { sha: id('1') })).sha, id('1'));
  assert.equal(previews.get('x').build, 'waiting');
  await previews.publish('x', page, { sha: id('2') });
  await previews.mark('x', id('2'), 'failed');
  assert.equal((await previews.publish('x', page, { sha: id('1') })).sha, id('2'));
  assert.equal(previews.get('x').build, null, 'it is there, so it did not fail');
});

test('a job for a preview alone uses the same lane, and can be stopped', async t => {
  const { daemon, srv, checks, builds, preview, job } = await hub(t);
  const stop = result => fetch(new URL(`/api/jobs/${result.jobId}/cancel`, srv.dashboardUrl), { method: 'POST' });
  await daemon.enqueueJob({ kind: 'full', branch: 'dev', sha: id('1') });
  await waitFor(() => checks.has(id('1')) && builds.has(id('1')));
  const queued = await daemon.enqueueJob({ kind: 'preview', branch: 'later', sha: id('3') });
  await stop(queued);
  assert.equal(preview('later'), undefined, 'nothing is coming, so its address closes');
  const wanted = await daemon.enqueueJob({ kind: 'preview', branch: 'look', sha: id('2') });
  builds.get(id('1'))();
  await waitFor(() => job(wanted).status === 'running');
  assert.equal(daemon.getState().activeJob.kind, 'full');
  builds.get(id('2'))();
  await waitFor(() => job(wanted).status === 'passed');
  assert.deepEqual([preview('look').sha, preview('look').build, checks.has(id('2'))], [id('2'), null, false]);
  const stopped = await daemon.enqueueJob({ kind: 'preview', branch: 'stop', sha: id('4') });
  await waitFor(() => builds.has(id('4')));
  await stop(stopped);
  await waitFor(() => !preview('stop'));
  const broken = await daemon.enqueueJob({ kind: 'preview', branch: 'broken', sha: id('5') });
  await waitFor(() => builds.has(id('5')));
  builds.get(id('5'))('failed');
  await waitFor(() => preview('broken').build === 'failed');
  assert.equal(job(broken).status, 'failed');
  assert.match(await (await fetch(preview('broken').url)).text(), /did not build/);
});

test('a restart builds the previews it interrupted, and remembers the links to Cloudflare', async t => {
  const asked = [], cloudflare = async sha => { asked.push(sha[0]); return null; };
  const first = await hub(t, { cloudflare });
  await first.daemon.enqueueJob({ kind: 'quick', branch: 'a', sha: id('1') });
  await waitFor(() => first.builds.has(id('1')));
  const state = loadState(first.home);
  assert.deepEqual(state.cloudflare.a, { branch: 'a', sha: null, url: null, wanted: id('1'), build: null });
  await first.srv.close();
  const second = await hub(t, { home: first.home, cloudflare });
  await waitFor(() => second.builds.has(id('1')));
  second.builds.get(id('1'))();
  await waitFor(() => second.preview('a').status === 'ready');
  assert.equal(second.daemon.getState().cloudflare[0].branch, 'a');
});

test('the preview lane builds in a folder of its own and publishes', async t => {
  const repo = makeTempDir(t), home = makeTempDir(t), git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'dev');
  mkdirSync(join(repo, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repo, 'node_modules/.bin/esbuild'), '');
  writeFileSync(join(repo, 'package-lock.json'), '{}');
  writeFileSync(join(repo, 'build.mjs'), "import{mkdirSync,writeFileSync}from'node:fs';mkdirSync('dist/hosted',{recursive:true});writeFileSync('dist/hosted/index.html','runs '+process.env.GOMAXPROCS)");
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { 'build:official': 'node build.mjs' } }));
  git('add', '-Af'); git('commit', '-qm', 'one');
  writeFileSync(join(home, 'worktree-preview-deps.json'), JSON.stringify({ rootLock: createHash('sha256').update('{}').digest('hex') }));
  const previews = new PreviewHub({ home, portStart: 0 });
  t.after(() => previews.closeAll());
  const run = createDefaultRunner({ repoPath: repo, home, evidenceStore: makeTempDir(t), previewHub: previews, previewLane: true });
  const sha = git('rev-parse', 'HEAD'), outcome = await run({ id: 'preview-x', kind: 'preview', slug: 'x', branch: 'x', sha }, {});
  assert.deepEqual([outcome.status, outcome.preview.sha], ['passed', sha]);
  assert.equal(await (await fetch(outcome.preview.url)).text(), 'runs 4');
  assert.equal(existsSync(join(home, 'worktree')), false);
});

test('a link to Cloudflare comes only from its own report about that commit', () => {
  const run = (summary, change) => [{ app: { slug: 'cloudflare-workers-and-pages' }, status: 'completed', conclusion: 'success', output: { summary }, ...change }];
  const table = "<a href='https://a87cff76.tuno-864.pages.dev'>https://a87cff76.tuno-864.pages.dev</a> <a href='https://some-branch.tuno-864.pages.dev'>x</a>";
  assert.deepEqual(readCloudflare(run(table)), { status: 'ready', url: 'https://a87cff76.tuno-864.pages.dev' });
  assert.deepEqual(readCloudflare(run('', { status: 'in_progress', conclusion: null })), { status: 'building' });
  assert.deepEqual(readCloudflare(run('', { conclusion: 'failure' })), { status: 'failed' });
  assert.deepEqual(readCloudflare(run("<a href='https://a87cff76.tuno-864.pages.dev.example.com'>")), { status: 'failed' });
  assert.equal(readCloudflare(run(table, { app: { slug: 'someone-else' } })), null);
  assert.equal(readCloudflare([]), null);
});

test('the daemon asks about the newest commit until Cloudflare answers, and then stops', async () => {
  let clock = 0, says = null;
  const links = {}, asked = [], cloud = createCloudflareWatch({ links, onUpdate: () => {}, now: () => clock, ask: async sha => { asked.push(sha); return says; } });
  const look = () => { clock += 30_000; return cloud.look(); };
  cloud.watch('a', '1');
  await look();
  says = { status: 'ready', url: 'one' };
  await look();
  await look();
  assert.deepEqual([asked, links.a], [['1', '1'], { branch: 'a', sha: '1', url: 'one', wanted: '1', build: null }]);
  says = { status: 'building' };
  cloud.watch('a', '2');
  await look();
  assert.deepEqual([links.a.sha, links.a.wanted, links.a.build], ['1', '2', 'building'], 'the page before stays');
  says = null;
  clock += 20 * 60_000;
  await look();
  asked.length = 0;
  await look();
  assert.deepEqual([asked, links.a.build], [[], null], 'it gives up in the end');
  cloud.close();
});
