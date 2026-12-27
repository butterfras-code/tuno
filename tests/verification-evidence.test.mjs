import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runJobs, VerificationPool } from '../scripts/verification-runner.mjs';
import { Evidence, MAX_AGE_DAYS } from '../scripts/verification-evidence.mjs';

const old = new Date(Date.now() - 3_600_000);
/** A small project with a build, and one check that serves a page and imports a helper. */
function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'tuno-evidence-test-'))), root = join(base, 'project');
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const write = (path, text) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); utimesSync(join(root, path), old, old); };
  const build = (revision, page = 'hello') => {
    const stamp = revision.repeat(16), suite = `${revision}e`.repeat(8);
    write('dist/release.json', JSON.stringify({ edition: 'official', version: '1', revision: revision.repeat(40), build: stamp, checksums: { page }, apps: { tuno: { build: stamp } } }));
    write('dist/hosted/index.html', `<meta content="${stamp}"><meta content="${suite}">${page}`);
    write('dist/hosted/other.html', 'never opened');
    write('dist/hosted/suite-sw.js', `const VERSION = '${suite}'; const HASHES = 'sha256-${revision.toUpperCase().repeat(43)}=';`);
  };
  write('package-lock.json', '{}'); write('README.md', 'read me');
  write('scripts/helper.mjs', 'export const expected = "hello";');
  write('scripts/a-check.mjs', `import { readFileSync, writeFileSync } from 'node:fs'; import { expected } from './helper.mjs';
    for (const path of ['index.html', 'suite-sw.js']) readFileSync('dist/hosted/' + path); readFileSync('dist/release.json');
    if (process.env.FAIL_ONCE) process.exit(1); if (!readFileSync('dist/hosted/index.html', 'utf8').includes(expected)) throw Error('wrong page');`);
  build('a');
  execFileSync('git', ['init', '-q'], { cwd: root }); writeFileSync(join(root, '.gitignore'), 'dist/\n');
  let count = 0;
  /** Runs the check through the scheduler. Every call reads the project afresh, as a new release check does. */
  async function run({ reuse = true, script = 'scripts/a-check.mjs', env = {}, now, settings = {} } = {}) {
    const job = { check: `chromium: ${script}`, engine: 'chromium', file: script, command: process.execPath, args: [script], env };
    const evidence = new Evidence({ root, store: join(base, 'store'), reuse, now, env: { ...settings } });
    const [result] = await runJobs([job], { directory: join(base, `run-${++count}`), pool: new VerificationPool({ directory: join(base, 'pool'), cwd: root }), evidence, progress: () => {} });
    return result;
  }
  return { base, root, write, build, run };
}

test('a pass counts again only on the same code', async t => {
  const { run, write, build } = project(t);
  const first = await run(); assert.equal(first.result, 'passed'); assert.equal(first.reused, undefined);
  const again = await run(); assert.equal(again.result, 'passed'); assert.equal(again.reused.revision, 'a'.repeat(40));
  // A new commit changes only the stamps. Documentation and pages the check never opened do not matter.
  build('b'); write('README.md', 'changed'); write('dist/hosted/other.html', 'changed');
  assert.ok((await run()).reused);
  write('scripts/helper.mjs', 'export const expected = "hell";');
  assert.equal((await run()).reused, undefined, 'an imported helper changed');
  build('b', 'hello there');
  assert.equal((await run()).reused, undefined, 'a page it was served changed');
  assert.ok((await run()).reused);
  assert.equal((await run({ reuse: false })).reused, undefined, '--fresh runs everything');
});

test('a failure is never reused and stays on record beside a later pass', async t => {
  const { run } = project(t);
  assert.equal((await run({ env: { FAIL_ONCE: '1' } })).result, 'failed');
  const retry = await run(); assert.equal(retry.reused, undefined); assert.equal(retry.result, 'passed'); assert.equal(retry.earlierFailures, 1);
  const kept = await run(); assert.ok(kept.reused); assert.equal(kept.earlierFailures, 1);
});

test('old results, other packages and special settings do not count', async t => {
  const { base, run, write } = project(t);
  await run({ settings: { TUNO_HOSTED: 'elsewhere' } });
  assert.throws(() => readdirSync(join(base, 'store')), { code: 'ENOENT' }, 'a check of another build is not saved');
  await run(); assert.ok((await run()).reused);
  assert.equal((await run({ settings: { TUNO_TEST_VOLUME: '10' } })).reused, undefined);
  assert.equal((await run({ now: () => Date.now() + (MAX_AGE_DAYS + 1) * 86_400_000 })).reused, undefined);
  write('package-lock.json', '{"changed":true}');
  assert.equal((await run()).reused, undefined);
});

test('a check that runs another program depends on every source file', async t => {
  const { run, write } = project(t);
  write('scripts/b-check.mjs', `import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
    const { stdout } = await promisify(execFile)('cat', ['src/unseen.ts']); if (!stdout) throw Error();`);
  write('src/unseen.ts', 'one');
  const script = 'scripts/b-check.mjs';
  await run({ script }); assert.ok((await run({ script })).reused);
  write('README.md', 'changed'); assert.ok((await run({ script })).reused, 'documentation is left out');
  write('src/unseen.ts', 'two'); assert.equal((await run({ script })).reused, undefined);
  await run({ script }); assert.ok((await run({ script })).reused); write('dist/hosted/other.html', 'changed'); assert.equal((await run({ script })).reused, undefined);
  write('src/new.ts', 'new'); assert.equal((await run({ script })).reused, undefined);
});

test('nothing is saved when a file changed during the check or a process never finished recording', async t => {
  const { run, write } = project(t);
  write('scripts/c-check.mjs', `import { readFileSync, writeFileSync } from 'node:fs'; readFileSync('scripts/helper.mjs'); writeFileSync('scripts/helper.mjs', 'edited');`);
  await run({ script: 'scripts/c-check.mjs' }); assert.equal((await run({ script: 'scripts/c-check.mjs' })).reused, undefined);
  write('scripts/d-check.mjs', `import { spawn } from 'node:child_process'; const child = spawn(process.execPath, ['-e', 'console.log(1);setInterval(()=>{},1000)'], { stdio: ['ignore', 'pipe', 'inherit'] }); child.stdout.once('data', () => child.kill('SIGKILL'));`);
  await run({ script: 'scripts/d-check.mjs' }); assert.equal((await run({ script: 'scripts/d-check.mjs' })).reused, undefined);
});
