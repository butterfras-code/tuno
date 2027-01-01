import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';

export const releaseParts = ['', 'classroom'];

export function cachedRelease(folder, locks, build) {
  const ready = dir => existsSync(path.join(dir, 'dist/hosted/index.html'))
    && existsSync(path.join(dir, 'classroom/node_modules/.bin/wrangler'))
    && releaseParts.every(part => {
      const modules = path.join(dir, part, 'node_modules');
      const lock = path.join(dir, part, 'package-lock.json');
      return lstatSync(modules, { throwIfNoEntry: false })?.isDirectory()
        && existsSync(path.join(modules, '.package-lock.json'))
        && existsSync(lock) && readFileSync(lock).equals(locks.get(part));
    });
  if (ready(folder)) return folder;
  mkdirSync(path.dirname(folder), { recursive: true });
  if (existsSync(folder)) rmSync(folder, { recursive: true, force: true });
  const work = mkdtempSync(folder + '-');
  try {
    build(work);
    if (!ready(work)) throw Error('Incomplete mixed-version release build: ' + folder);
    try {
      renameSync(work, folder);
    } catch (error) {
      // A concurrent rehearsal can publish the same release first.
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code) || !ready(folder)) throw error;
    }
    return folder;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
