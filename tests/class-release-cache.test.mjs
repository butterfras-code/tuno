import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { cachedRelease } from '../classroom/release-cache.mjs';

test('mixed releases reuse only complete, independent installs for the requested locks', t => {
  const base = mkdtempSync(path.join(tmpdir(), 'release-test-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const folder = path.join(base, 'release');
  const locks = new Map([['', Buffer.from('root')], ['classroom', Buffer.from('class')]]);
  let builds = 0;
  function build(work) {
    builds++;
    for (const [part, lock] of locks) {
      mkdirSync(path.join(work, part, 'node_modules/.bin'), { recursive: true });
      writeFileSync(path.join(work, part, 'package-lock.json'), lock);
      writeFileSync(path.join(work, part, 'node_modules/.package-lock.json'), '{}');
    }
    writeFileSync(path.join(work, 'classroom/node_modules/.bin/wrangler'), '');
    mkdirSync(path.join(work, 'dist/hosted'), { recursive: true });
    writeFileSync(path.join(work, 'dist/hosted/index.html'), '');
  }
  const load = () => cachedRelease(folder, locks, build);
  assert.equal(load(), folder);
  load();
  assert.equal(builds, 1);
  for (const part of locks.keys()) {
    const modules = path.join(folder, part, 'node_modules');
    const external = path.join(base, part || 'root');
    renameSync(modules, external);
    symlinkSync(external, modules, 'dir');
    if (part) rmSync(external, { recursive: true });
    const before = builds;
    load();
    assert.equal(builds, before + 1);
    assert.equal(existsSync(external), !part);
    writeFileSync(path.join(folder, part, 'package-lock.json'), 'changed');
    load();
    assert.equal(builds, before + 2);
  }
  rmSync(path.join(folder, 'classroom/node_modules/.bin/wrangler'));
  assert.throws(() => cachedRelease(folder, locks, () => {}), /Incomplete/);
  assert.equal(existsSync(folder), false);
  load();
  assert.equal(builds, 6);
});
