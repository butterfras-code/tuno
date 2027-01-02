import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { plan, remaining } from '../scripts/verifyd/class-releases.mjs';
import { fixPrompt } from '../scripts/verifyd/fixes.mjs';
import { checkPin, releaseDesk, savePin, siteRevision, standing } from '../scripts/verifyd/release.mjs';
import { createDefaultRunner } from '../scripts/verifyd/runner.mjs';
import { createVerifydServer } from '../scripts/verifyd/server.mjs';
import { loadState } from '../scripts/verifyd/store.mjs';

const exec = promisify(execFile);
delete process.env.TUNO_VERIFYD_TOKEN;
const PIN = 'practice-pin';

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tuno-release-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}
const git = async (cwd, ...args) => (await exec('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd })).stdout.trim();
async function until(what, check) {
  for (const end = Date.now() + 8000; ; await delay(20)) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) assert.fail(`never happened: ${what}`);
  }
}

/** A practice GitHub with main and dev, somebody's own copy, and the hub's. */
async function practice(t) {
  const root = folder(t), author = join(root, 'author'), hub = join(root, 'hub'), github = join(root, 'github');
  await git(root, 'init', '-q', '-b', 'main', 'author');
  const commit = async text => { writeFileSync(join(author, 'a.txt'), text); await git(author, 'add', '.'); await git(author, 'commit', '-q', '-m', text); return git(author, 'rev-parse', 'HEAD'); };
  const first = await commit('released');
  await git(root, 'clone', '-q', '--bare', 'author', 'github');
  await git(author, 'remote', 'add', 'origin', github);
  await git(author, 'switch', '-q', '-c', 'dev');
  const merge = async text => { const sha = await commit(text); await git(author, 'push', '-q', 'origin', 'dev'); return sha; };
  const second = await merge('Bigger notes');
  await git(root, 'clone', '-q', 'github', 'hub');
  return { root, author, hub, github, first, second, merge, commit, main: () => git(github, 'rev-parse', 'main') };
}

async function site(t, sha) {
  const shown = { sha, server: null };
  const server = http.createServer((_, res) => res.end(`<meta name="source" content="https://github.com/x/y/tree/${shown.sha}">`));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return Object.assign(shown, { url: `http://127.0.0.1:${server.address().port}` });
}

async function hub(t, repo, { runner = async job => ({ status: 'passed', sha: job.sha }), ...options } = {}) {
  const live = await site(t, repo.first), beta = await site(t, repo.second), pin = join(repo.root, 'pin'), home = folder(t);
  const daemon = createVerifydServer({
    host: '127.0.0.1', port: 0, home, evidenceStore: folder(t), previewPortStart: 0, repoPath: repo.hub, watchIntervalMs: 50, estimateMinutes: async () => null,
    runner, desk: releaseDesk({ repoPath: repo.hub, live: live.url, beta: beta.url, pin }), ...options,
  });
  const srv = await daemon.start();
  t.after(() => srv.close());
  const url = new URL(srv.dashboardUrl), release = () => daemon.getState().release;
  const promote = (body, headers = { Origin: url.origin }) => fetch(new URL('api/release/promote', url), { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ pin: PIN, seen: true, ...body }) })
    .then(async res => ({ status: res.status, ...await res.json() }));
  return { daemon, live, beta, pin, home, url, release, promote, says: words => until(words, () => release()?.waiting?.includes(words) && release()) };
}

test('a good dev reaches main only from the dashboard, with the PIN, and only as the commit that was checked', async t => {
  const repo = await practice(t), ran = [];
  const { daemon, live, beta, pin, home, release, promote, says } = await hub(t, repo, { runner: async job => { ran.push([job.kind, job.sha, job.against]); return { status: 'passed', sha: job.sha }; } });
  beta.sha = repo.first;
  await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev' });
  await says('beta.tuno.cc does not show this version yet');
  assert.deepEqual(ran, [['dev-train', repo.second, undefined], ['releases', repo.second, repo.first]], 'the class test against the live release follows by itself, once');
  beta.sha = repo.second;
  await says('There is no release PIN yet');
  assert.equal((await promote({ sha: repo.second })).status, 409);
  savePin(pin, PIN);
  const ready = await until('ready', () => release().state === 'ready' && release());
  assert.deepEqual(ready.changes.map(item => item.text), ['Bigger notes']);

  assert.equal((await promote({ sha: repo.second, pin: 'wrong-pin' })).status, 403);
  assert.equal((await promote({ sha: repo.second, seen: false })).status, 409);
  assert.equal((await promote({ sha: repo.first })).status, 409);
  assert.equal((await promote({ sha: repo.second }, {})).status, 403, 'the command line is refused');
  assert.equal((await promote({ sha: repo.second }, { Origin: 'https://example.com' })).status, 403);
  assert.equal(await repo.main(), repo.first, 'nothing was published');

  // A merge that nobody has looked at yet, seconds before the button is pressed.
  const third = await repo.merge('Unchecked');
  const late = await promote({ sha: repo.second });
  assert.equal(late.status, 409);
  assert.match(late.error, /dev has changed since/);
  await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev' });
  beta.sha = third;
  await until('ready again', () => release().sha === third && release().state === 'ready');

  const [once, twice] = await Promise.all([promote({ sha: third }), promote({ sha: third })]);
  assert.deepEqual([once.status, twice.status].sort(), [200, 409], 'a double press publishes once');
  assert.equal(await repo.main(), third);
  assert.equal(release().state, 'building');
  live.sha = third;
  const done = await until('live', () => release().state === 'live' && release());
  assert.ok(done.at);
  assert.equal(loadState(home).release.promotion.from, repo.first);
  assert.ok(!readFileSync(join(home, 'state.json'), 'utf8').includes(PIN));
  assert.equal(statSync(pin).mode & 0o777, 0o600);
  assert.ok(!readFileSync(pin, 'utf8').includes(PIN));
});

test('looking at the release never collides with the daemon fetching dev', async t => {
  const repo = await practice(t), desk = releaseDesk({ repoPath: repo.hub }), before = await git(repo.hub, 'rev-parse', 'origin/dev');
  const third = await repo.merge('Newer');
  const looks = await Promise.all(Array.from({ length: 8 }, () => desk.branches(third)));
  for (const look of looks) assert.deepEqual([look.dev, look.main, look.forward], [third, repo.first, true]);
  assert.equal(await git(repo.hub, 'rev-parse', 'origin/dev'), before, 'the branches here are left alone');
});

test('main is never overwritten', async t => {
  const repo = await practice(t), { daemon, pin, promote, says } = await hub(t, repo);
  savePin(pin, PIN);
  await git(repo.author, 'switch', '-q', 'main');
  const hotfix = await repo.commit('straight to main');
  await git(repo.author, 'push', '-q', 'origin', 'main');
  await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev' });
  await says('main has a commit that dev does not');
  assert.equal((await promote({ sha: repo.second })).status, 409);
  const desk = releaseDesk({ repoPath: repo.hub });
  await assert.rejects(desk.push(repo.second), /rejected/, 'GitHub refuses it as well');
  assert.equal(await repo.main(), hotfix);
});

test('a failed class test holds the release and can be handed to an agent', async t => {
  const repo = await practice(t), check = `old and new: ${repo.first.slice(0, 8)} in firefox`;
  const { daemon, pin, promote, says } = await hub(t, repo, { runner: async job => job.kind === 'releases' ? { status: 'failed', sha: job.sha, progress: { failures: [{ check, tail: 'the count is gone' }] } } : { status: 'passed', sha: job.sha } });
  savePin(pin, PIN);
  await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev' });
  const { testJob } = await says('old and new pages failed');
  assert.equal(daemon.getState().lastGreenDev.sha, repo.second, 'dev itself is still good');
  assert.equal((await promote({ sha: repo.second })).status, 409);
  const job = daemon.getState().recentJobs.find(item => item.id === testJob);
  assert.deepEqual(job.firstFailures, [check], 'it had a second try');
  const prompt = fixPrompt([job], { baseUrl: 'http://hub' });
  assert.match(prompt, /Classes that mix pages of earlier releases/);
  assert.match(prompt, new RegExp(`TUNO_BROWSER=firefox node classroom/mixed-version-rehearsal.mjs --previous ${repo.first.slice(0, 8)}`));
});

test('what is missing is said in words', () => {
  const sha = 'a'.repeat(40), live = 'b'.repeat(40), test = { id: 't', kind: 'releases', sha, against: live, status: 'passed' };
  const facts = { green: { sha, exact: true }, dev: sha, main: live, forward: true, onLive: live, onBeta: sha, jobs: [test], hasPin: true };
  assert.equal(standing(facts), null);
  assert.match(standing({ ...facts, green: { sha } }).waiting, /exact commit/, 'a pass from before the fix does not count');
  assert.match(standing({ ...facts, jobs: [{ kind: 'verify-only', groupKind: 'dev-train', status: 'running' }, test] }).waiting, /being checked again/);
  assert.match(standing({ ...facts, onLive: null }).waiting, /tuno\.cc does not say/);
  assert.equal(standing({ ...facts, onLive: 'c'.repeat(40) }).test, true, 'a pass against another release does not count');
  assert.match(standing({ ...facts, jobs: [{ ...test, status: 'running' }, test] }).waiting, /is running/, 'the newest one counts');
});

test('wrong PINs run out', t => {
  const file = join(folder(t), 'pin'), tries = [], attempt = (pin, now) => { try { checkPin(file, pin, tries, now); return 200; } catch (error) { return error.statusCode; } };
  assert.equal(attempt(PIN, 0), 409);
  assert.throws(() => savePin(file, '12345'), /at least 6/);
  savePin(file, PIN);
  for (let i = 0; i < 5; i++) assert.equal(attempt(i ? 'nope' : undefined, 1000 + i), 403);
  assert.equal(attempt(PIN, 2000), 429, 'the right one has to wait too');
  assert.equal(attempt(PIN, 2000 + 15 * 60_000), 200);
  assert.deepEqual(tries, []);
  const script = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/verifyd/release-pin.mjs', import.meta.url))], { input: 'secret-pin\nsecret-pin\n', encoding: 'utf8', env: { ...process.env, XDG_CONFIG_HOME: folder(t) } });
  assert.equal(script.status, 1, 'only a person at a terminal can set it');
});

test('a job tests the commit it names, or the newest pushed one, and never an old copy', async t => {
  const repo = await practice(t), old = join(repo.root, 'laptop');
  await git(repo.root, 'clone', '-q', 'github', 'laptop');
  await git(old, 'branch', '-q', 'dev', 'origin/dev');
  const newest = await repo.merge('Newer'), run = createDefaultRunner({ repoPath: old, home: folder(t), evidenceStore: folder(t) });
  let id = 0;
  const tested = async job => { const controller = new AbortController(); controller.abort(); return run({ id: `j${id++}`, kind: 'quick', slug: 'dev', ...job }, { signal: controller.signal }); };
  assert.equal((await tested({ sha: newest, ref: 'origin/dev', branch: 'dev' })).sha, newest);
  const later = await repo.merge('Newest');
  assert.equal((await tested({ ref: 'origin/dev', branch: 'dev' })).sha, later);
  const lost = await tested({ sha: 'f'.repeat(40), ref: 'origin/dev', branch: 'dev' });
  assert.equal(lost.status, 'failed');
  assert.match(lost.error, /^Unable to resolve git commit/);
});

test('a result about another commit does not count', async t => {
  const repo = await practice(t);
  let finish;
  const { daemon, url } = await hub(t, repo, { desk: null, runner: job => new Promise(resolve => { finish = sha => resolve({ status: 'passed', sha: sha ?? job.sha }); }) });
  const post = (path, body) => fetch(new URL(path, url), { method: 'POST', body: JSON.stringify({ workerId: 'lap', id: 'lap', ...body }) }).then(res => res.json());
  await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev' });
  await until('a run', () => finish);
  finish(repo.first);
  await until('a failure', () => daemon.getState().recentJobs[0].status === 'failed');
  assert.match(daemon.getState().recentJobs[0].error, /Tested .* instead of/);
  assert.equal(daemon.getState().lastGreenDev, null);

  finish = null;
  await post('api/workers/heartbeat', {});
  const { split, jobIds: [checks, classes] } = await daemon.enqueueJob({ kind: 'dev-train', branch: 'dev' });
  assert.ok(split);
  const { job } = await post('api/workers/claim', {});
  assert.deepEqual([job.id, job.sha], [classes, repo.second], 'both halves name the commit');
  await post(`api/workers/jobs/${classes}/complete`, { status: 'passed', sha: repo.first });
  const taken = daemon.getState().recentJobs.find(item => item.id === classes);
  assert.equal(taken.pinnedToHub, true, 'the hub takes it back');
  await until('the checks', () => finish);
  finish(); finish = null;
  await until('the classes, here', () => finish);
  assert.equal(daemon.getState().lastGreenDev, null);
  finish();
  await until('green', () => daemon.getState().lastGreenDev?.sha === repo.second);
  assert.equal(daemon.getState().lastGreenDev.exact, true);
  assert.equal(daemon.getState().recentJobs.find(item => item.id === checks).status, 'passed');
});

test('the class test covers every release it knows and stops at one it does not', async t => {
  const releases = ['a'.repeat(40), 'b'.repeat(40)];
  assert.deepEqual(plan(releases, releases[1]).map(item => item.check), ['old and new: bbbbbbbb in chromium', 'old and new: bbbbbbbb in firefox', 'old and new: aaaaaaaa in chromium', 'old and new: aaaaaaaa in firefox']);
  assert.throws(() => plan(releases, 'c'.repeat(40)), /does not know cccccccc.*releases table/);
  const runs = plan(releases, releases[1]), [first, second] = runs.map(item => item.check);
  assert.ok(remaining(runs).every(item => item.result === 'pending' && !item.reused), 'the first try runs everything');
  assert.deepEqual(remaining(runs, [second]).map(item => [item.result, !!item.reused]), [['passed', true], ['pending', false], ['passed', true], ['passed', true]], 'the second try runs only what failed');
  assert.equal(remaining(runs, [second])[0].check, first);
  assert.throws(() => remaining(runs, ['old and new: cccccccc in firefox']), /No such check/);
  const page = await site(t, releases[0]);
  assert.equal(await siteRevision(page.url), releases[0]);
  page.sha = 'nothing';
  assert.equal(await siteRevision(page.url), null);
});
