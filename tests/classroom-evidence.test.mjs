import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { isCacheableRehearsal, runRehearsals, startRecordingProxy, workerRuntimeFiles } from '../classroom/rehearse.mjs';

const old = new Date(Date.now() - 3_600_000);

function makeClassroomFixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'tuno-class-evidence-')));
  const root = join(base, 'project');
  const store = join(base, 'store');
  t.after(() => rmSync(base, { recursive: true, force: true }));

  const write = (rel, text) => {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text);
    utimesSync(abs, old, old);
  };

  write('package-lock.json', '{}');
  write('classroom/package.json', '{"name":"fixture-classroom"}');
  write('classroom/package-lock.json', '{}');
  write('classroom/wrangler.jsonc', '{"name":"fixture"}');
  write('classroom/hot-dog.js', 'export const relayVersion = 1;');
  write('src/shared/classroom/formats.ts', 'export const fmt = 1;');
  write('classroom/worker.js', `import { relayVersion } from './hot-dog.js';\nimport { fmt } from '../src/shared/classroom/formats.ts';\nexport const version = relayVersion + fmt;\n`);
  write('dist/release.json', JSON.stringify({ edition: 'official', version: '1', revision: 'a'.repeat(40), build: 'a'.repeat(16), apps: { tuno: { build: 'a'.repeat(16) } } }));
  write('dist/hosted/_redirects', '');
  write('dist/hosted/_headers', '');
  write('dist/hosted/index.html', '<html>served</html>');
  write('dist/hosted/unserved.html', '<html>unused</html>');
  write('classroom/sample-test.mjs', `
    const base = process.env.CLASSROOM_URL;
    const ok = await fetch(base + '/');
    if (!ok.ok) throw Error('root failed: ' + ok.status);
    const api = await fetch(base + '/class-api/check', { headers: { Origin: base } });
    if (!api.ok) throw Error('same-origin api failed: ' + api.status);
    const bad = await fetch(base + '/class-api/check', { headers: { Origin: 'http://evil.example' } });
    if (bad.status !== 403) throw Error('expected 403 for bad origin, got ' + bad.status);
  `);
  write('classroom/mixed-version-rehearsal.mjs', `
    if (!process.env.CLASSROOM_URL) throw Error('missing url');
  `);

  execFileSync('git', ['init', '-q'], { cwd: root });
  writeFileSync(join(root, '.gitignore'), 'dist/\n');

  let serverStarts = 0;
  const serverFactory = async () => {
    serverStarts++;
    const server = http.createServer((request, response) => {
      const url = new URL(request.url, `http://${request.headers.host}`);
      if (url.pathname.startsWith('/class-api/')) {
        if (request.headers.origin !== url.origin) {
          response.writeHead(403).end('Forbidden');
          return;
        }
        response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
        return;
      }
      const rel = url.pathname.endsWith('/') ? `${url.pathname}index.html` : url.pathname;
      const body = readFileSync(join(root, 'dist/hosted', rel));
      response.writeHead(200, { 'Content-Type': 'text/html' }).end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return {
      port: server.address().port,
      stop: () => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }),
    };
  };

  const run = (args, extraEnv = {}) => runRehearsals(args, {
    root,
    store,
    list: ['sample-test.mjs', 'survival-bell-test.mjs', 'survival-lifecycle-test.mjs', 'hot-dog-browser-test.mjs --band', 'mixed-version-rehearsal.mjs --previous 82e9a5ab3a625404ace68cc2cfcba1c9fe3af023'],
    env: { ...extraEnv },
    serverFactory,
    laneCount: 1,
    quiet: true,
  });

  return { root, store, write, run, getStarts: () => serverStarts };
}

test('survival and band rehearsals use the runner proxy even with port 8787 occupied', async t => {
  const { write, run } = makeClassroomFixture(t);
  const listener = http.createServer((_, response) => response.writeHead(503).end());
  await new Promise((resolve, reject) => {
    listener.once('error', error => error.code === 'EADDRINUSE' ? resolve() : reject(error));
    listener.listen(8787, '127.0.0.1', resolve);
  });
  t.after(() => listener.close());
  for (const file of ['survival-bell-test', 'survival-lifecycle-test', 'hot-dog-browser-test']) {
    write(`classroom/${file}.mjs`, `
      const url = new URL(process.env.CLASSROOM_URL);
      if (url.port === '8787' || await (await fetch(url)).text() !== '<html>served</html>') throw Error('wrong server');
    `);
  }
  const result = await run(['survival-', 'hot-dog'], { CLASSROOM_URL: 'http://127.0.0.1:8787' });
  assert.equal(result.passed, 3);
});

test('workerRuntimeFiles captures worker.js, transitive imports, and wrangler metadata', () => {
  const files = workerRuntimeFiles();
  assert.ok(files.includes('classroom/worker.js'));
  assert.ok(files.includes('classroom/hot-dog.js'));
  assert.ok(files.includes('classroom/wrangler.jsonc'));
  assert.ok(files.includes('classroom/package-lock.json'));
  assert.ok(files.includes('src/shared/classroom/formats.ts'));
});

test('classroom rehearsals cache passes, skip server startup on hit, and invalidate on runtime or served-asset edits', async t => {
  const { root, write, run, getStarts } = makeClassroomFixture(t);

  const first = await run(['sample-test.mjs']);
  assert.equal(first.passed, 1);
  assert.equal(first.executed, 1);
  assert.equal(first.reused, 0);
  assert.equal(getStarts(), 1);
  const savedSummary = JSON.parse(readFileSync(join(root, 'dist/validation/rehearsals/summary.json'), 'utf8'));
  assert.equal(savedSummary.executed, 1);
  assert.equal(savedSummary.reused, 0);

  // Cache hit skips starting the upstream server completely.
  const second = await run(['sample-test.mjs']);
  assert.equal(second.passed, 1);
  assert.equal(second.executed, 0);
  assert.equal(second.reused, 1);
  assert.equal(getStarts(), 1);

  // Unserved asset change keeps cache hit.
  write('dist/hosted/unserved.html', '<html>changed unused</html>');
  const afterUnserved = await run(['sample-test.mjs']);
  assert.equal(afterUnserved.reused, 1);
  assert.equal(getStarts(), 1);

  // Served asset change invalidates cache.
  write('dist/hosted/index.html', '<html>changed served</html>');
  assert.equal((await run(['sample-test.mjs'])).reused, 0);
  assert.equal(getStarts(), 2);

  // Worker edit invalidates cache.
  write('classroom/worker.js', `import { relayVersion } from './hot-dog.js';\nimport { fmt } from '../src/shared/classroom/formats.ts';\nexport const version = relayVersion + fmt + 1;\n`);
  assert.equal((await run(['sample-test.mjs'])).reused, 0);
  assert.equal(getStarts(), 3);

  // Transitive worker import edit invalidates cache.
  write('src/shared/classroom/formats.ts', 'export const fmt = 2;');
  assert.equal((await run(['sample-test.mjs'])).reused, 0);
  assert.equal(getStarts(), 4);

  // Wrangler config edit invalidates cache.
  write('classroom/wrangler.jsonc', '{"name":"fixture-updated"}');
  assert.equal((await run(['sample-test.mjs'])).reused, 0);
  assert.equal(getStarts(), 5);

  // Rehearsal script edit invalidates cache.
  write('classroom/sample-test.mjs', `
    const base = process.env.CLASSROOM_URL;
    const ok = await fetch(base + '/');
    if (!ok.ok) throw Error('root failed');
  `);
  assert.equal((await run(['sample-test.mjs'])).reused, 0);
  assert.equal(getStarts(), 6);

  // --fresh and TUNO_SCREENSHOTS=1 bypass reuse.
  assert.equal((await run(['sample-test.mjs'])).reused, 1);
  assert.equal((await run(['--fresh', 'sample-test.mjs'])).reused, 0);
  assert.equal((await run(['sample-test.mjs'], { TUNO_SCREENSHOTS: '1' })).reused, 0);
  assert.equal(getStarts(), 8);

  // mixed-version-rehearsal.mjs stays uncached.
  assert.equal(isCacheableRehearsal('mixed-version-rehearsal.mjs --previous 82e9a5a'), false);
  assert.equal((await run(['mixed-version'])).reused, 0);
  assert.equal((await run(['mixed-version'])).reused, 0);
  assert.equal(getStarts(), 10);
});

test('recording proxy rewrites matching Origin and preserves mismatched Origin for 403 checks', async t => {
  const { root } = makeClassroomFixture(t);
  const upstream = http.createServer((request, response) => {
    const url = new URL(request.url, `http://${request.headers.host}`);
    if (request.headers.origin !== url.origin) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    response.writeHead(200).end('OK');
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const proxy = await startRecordingProxy({ projectRoot: root, upstreamPort: upstream.address().port });
  t.after(async () => {
    await proxy.close();
    await new Promise(resolve => { upstream.closeAllConnections?.(); upstream.close(resolve); });
  });
  const base = `http://localhost:${proxy.port}`;
  const sameOrigin = await fetch(`${base}/class-api/test`, { headers: { Origin: base } });
  assert.equal(sameOrigin.status, 200);
  const badOrigin = await fetch(`${base}/class-api/test`, { headers: { Origin: 'http://evil.example' } });
  assert.equal(badOrigin.status, 403);
});
