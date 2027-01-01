import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openReleaseCache } from '../classroom/release-cache.mjs';

const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40);
const link = (dir, part = '') => path.join(dir, part, 'node_modules');

function fixture(t) {
  const cache = mkdtempSync(path.join(tmpdir(), 'release-test-'));
  t.after(() => rmSync(cache, { recursive: true, force: true }));
  const counts = { installs: 0, builds: 0 };
  function load(session, sha, root = 'root', classroom = 'class', fail = false) {
    const locks = new Map([['', Buffer.from(root)], ['classroom', Buffer.from(classroom)]]);
    return session.release(sha, locks, work => {
      mkdirSync(path.join(work, 'classroom'));
      for (const [part, lock] of locks) writeFileSync(path.join(work, part, 'package-lock.json'), lock);
    }, (source, dir) => {
      counts.installs++;
      copyFileSync(path.join(source, 'package-lock.json'), path.join(dir, 'package-lock.json'));
      mkdirSync(path.join(dir, 'node_modules/.bin'), { recursive: true });
      if (fail) throw Error('install interrupted');
      writeFileSync(path.join(dir, 'node_modules/.package-lock.json'), '{}');
      writeFileSync(path.join(dir, 'node_modules/.bin/wrangler'), '');
    }, work => {
      counts.builds++;
      mkdirSync(path.join(work, 'dist/hosted'), { recursive: true });
      writeFileSync(path.join(work, 'dist/hosted/index.html'), '');
    });
  }
  return { cache, counts, load };
}

test('releases share each matching lock independently and never accept an outside link', t => {
  const { cache, counts, load } = fixture(t);
  const session = openReleaseCache(cache, new Set([a, b, c]));
  t.after(() => session.close());
  assert.throws(() => load(session, a, 'root', 'class', true), /interrupted/);
  const first = load(session, a), second = load(session, b), third = load(session, c, 'different');
  assert.equal(readlinkSync(link(first)), readlinkSync(link(second)));
  assert.notEqual(readlinkSync(link(first)), readlinkSync(link(third)));
  assert.equal(readlinkSync(link(first, 'classroom')), readlinkSync(link(third, 'classroom')));
  assert.deepEqual(counts, { installs: 4, builds: 3 });
  load(session, a);
  assert.equal(counts.builds, 3);
  const outside = mkdtempSync(path.join(tmpdir(), 'outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  for (const part of ['', 'classroom']) {
    const file = link(first, part), expected = readlinkSync(file);
    rmSync(file);
    symlinkSync(outside, file);
    load(session, a);
    assert.equal(readlinkSync(file), expected);
    assert.ok(existsSync(outside));
  }
  rmSync(path.join(first, 'classroom/node_modules/.bin/wrangler'));
  load(session, a);
  assert.deepEqual(counts, { installs: 5, builds: 6 });
});

test('cleanup waits for readers, preserves shared packages and ignores unrelated and legacy folders', t => {
  const { cache, load } = fixture(t);
  const untouched = [path.join(cache, a), path.join(cache, 'isolated', b), path.join(cache, 'builds', 'notes')];
  for (const dir of untouched) mkdirSync(dir, { recursive: true });
  const active = openReleaseCache(cache, new Set([a, b]));
  const first = load(active, a), second = load(active, b, 'different');
  const unused = readlinkSync(link(first)), shared = readlinkSync(link(first, 'classroom'));
  active.start();
  try {
    openReleaseCache(cache, new Set([b])).close();
    assert.ok(existsSync(first) && existsSync(unused));
  } finally { active.close(); }
  openReleaseCache(cache, new Set([b])).close();
  assert.ok(!existsSync(first) && !existsSync(unused));
  assert.ok(existsSync(second) && existsSync(shared));
  for (const dir of untouched) assert.ok(existsSync(dir));
});
