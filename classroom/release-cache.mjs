import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { closeSync, existsSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';

export const releaseParts = ['', 'classroom'];
const stat = file => lstatSync(file, { throwIfNoEntry: false });
const directory = file => stat(file)?.isDirectory();
const hash = lock => createHash('sha256').update(lock).digest('hex');
const store = (cache, part) => path.join(cache, 'installs', part || 'root');
const modules = (folder, part) => path.join(folder, part, 'node_modules');

function ensure(dir) {
  mkdirSync(dir, { recursive: true });
  if (!directory(dir)) throw Error('Expected a cache directory: ' + dir);
}

// Older layouts have no reader lock. Only prune folders created by this protocol.
function prune(cache, keep) {
  const builds = path.join(cache, 'builds');
  const used = new Set();
  for (const sha of readdirSync(builds)) {
    const folder = path.join(builds, sha);
    if (!/^[a-f0-9]{40}$/.test(sha) || !directory(folder)) continue;
    if (!keep.has(sha)) {
      rmSync(folder, { recursive: true });
      continue;
    }
    for (const part of releaseParts) {
      const link = modules(folder, part);
      if (stat(link)?.isSymbolicLink()) used.add(path.resolve(path.dirname(link), readlinkSync(link)));
    }
  }
  for (const part of releaseParts) {
    const parent = store(cache, part);
    for (const name of readdirSync(parent)) {
      const folder = path.join(parent, name);
      if (/^[a-f0-9]{64}$/.test(name) && directory(folder) && !used.has(path.join(folder, 'node_modules'))) rmSync(folder, { recursive: true });
    }
  }
}

export function openReleaseCache(cache, keep) {
  ensure(cache);
  ensure(path.join(cache, 'builds'));
  ensure(path.join(cache, 'installs'));
  for (const part of releaseParts) ensure(store(cache, part));
  // Serialize preparation, then hold a shared lock until the servers stop. The gate
  // prevents a new cleanup between dropping the exclusive lock and taking the shared one.
  const gate = openSync(path.join(cache, 'builds'), 'r');
  const fd = openSync(cache, 'r');
  const options = handle => ({ stdio: ['ignore', 'ignore', 'inherit', handle] });
  try {
    execFileSync('flock', ['-x', '3'], options(gate));
    const exclusive = spawnSync('flock', ['-xn', '3'], options(fd));
    if (exclusive.status !== 0 && exclusive.status !== 1) throw exclusive.error ?? Error('Cannot lock release cache');
    const idle = exclusive.status === 0;
    if (idle) prune(cache, keep);
    let preparing = true;
    return {
      readerFd: fd,
      release(...args) {
        if (!preparing) throw Error('Release preparation has ended');
        return cachedRelease(cache, idle, ...args);
      },
      start() {
        execFileSync('flock', ['-s', '3'], options(fd));
        closeSync(gate);
        preparing = false;
      },
      close() {
        if (preparing) closeSync(gate);
        preparing = false;
        closeSync(fd);
      },
    };
  } catch (error) {
    closeSync(gate);
    closeSync(fd);
    throw error;
  }
}

function publish(folder, idle, ready, build) {
  if (ready(folder)) return;
  if (stat(folder) && !idle) throw Error('Cannot repair an in-use release cache: ' + folder);
  const work = mkdtempSync(folder + '-');
  try {
    build(work);
    if (!ready(work)) throw Error('Incomplete cache entry: ' + folder);
    if (stat(folder)) rmSync(folder, { recursive: true, force: true });
    renameSync(work, folder);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function cachedRelease(cache, idle, sha, locks, unpack, install, build) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid release SHA');
  const folder = path.join(cache, 'builds', sha);
  const target = part => path.join(store(cache, part), hash(locks.get(part)));
  const matches = (dir, part) => {
    const file = path.join(dir, 'package-lock.json');
    return stat(file)?.isFile() && readFileSync(file).equals(locks.get(part));
  };
  const installed = (dir, part) => directory(dir) && matches(dir, part)
    && directory(modules(dir, '')) && existsSync(path.join(dir, 'node_modules/.package-lock.json'))
    && (!part || existsSync(path.join(dir, 'node_modules/.bin/wrangler')));
  const ready = dir => directory(dir) && existsSync(path.join(dir, 'dist/hosted/index.html'))
    && releaseParts.every(part => {
      const link = modules(dir, part);
      return directory(path.join(dir, part)) && matches(path.join(dir, part), part)
        && stat(link)?.isSymbolicLink() && readlinkSync(link) === modules(target(part), '')
        && installed(target(part), part);
    });
  publish(folder, idle, ready, work => {
    unpack(work);
    for (const part of releaseParts) {
      const source = path.join(work, part);
      if (!matches(source, part)) throw Error('Unexpected release lockfile: ' + source);
      publish(target(part), idle, dir => installed(dir, part), dir => install(source, dir));
      symlinkSync(modules(target(part), ''), modules(work, part), 'dir');
    }
    build(work);
  });
  return folder;
}
