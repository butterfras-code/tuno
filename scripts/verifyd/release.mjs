// From "dev is good" to tuno.cc. The daemon looks at what a release needs, says what is missing, and moves main to
// exactly the commit that was checked when Justin confirms it with the release PIN.
import { execFile } from 'node:child_process';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { atomicWriteFile } from './store.mjs';

const exec = promisify(execFile);
const FULL_SHA = /^[a-f0-9]{40}$/;
export const LIVE = 'https://tuno.cc', BETA = 'https://beta.tuno.cc';
export const PIN_LENGTH = 6;
const TRIES = 5, PAUSE_MS = 15 * 60_000;
/** Cloudflare needs a few minutes. After this long, somebody should look. */
export const SLOW_MS = 20 * 60_000;

// The PIN
export const pinFile = (env = process.env) => join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'tuno-verifyd-release-pin');
/** Only a hash is kept, readable by this user alone. */
export function savePin(file, pin) {
  if (pin.length < PIN_LENGTH) throw new Error(`Use at least ${PIN_LENGTH} characters.`);
  const salt = randomBytes(16);
  atomicWriteFile(file, `${salt.toString('hex')}:${scryptSync(pin, salt, 32).toString('hex')}\n`, 0o600);
}
const readPin = file => { try { return /^([a-f0-9]{32}):([a-f0-9]{64})$/.exec(readFileSync(file, 'utf8').trim()); } catch { return null; } };
export const pinIsSet = file => Boolean(readPin(file));
function pinMatches(file, pin) {
  const [, salt, hash] = readPin(file) ?? [];
  return Boolean(hash) && timingSafeEqual(scryptSync(pin, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}

// What is out there
const git = async (repoPath, args) => (await exec('git', args, { cwd: repoPath, timeout: 60_000, maxBuffer: 1 << 24, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } })).stdout.trim();

/** The newest pushed commit of a branch, or null. This repository's own copy can be old. */
export async function pushedCommit(repoPath, name) {
  try { return FULL_SHA.exec((await git(repoPath, ['ls-remote', 'origin', `refs/heads/${name.replace(/^(refs\/heads\/|origin\/)/, '')}`])).split(/\s/)[0])?.[0] ?? null; } catch { return null; }
}

/** The commit a tUno site was built from. Its About link names it. */
export async function siteRevision(url, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`${url}/`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    return res.ok ? /\/tree\/([a-f0-9]{40})"/.exec(await res.text())?.[1] ?? null : null;
  } catch { return null; }
}

/** Everything that touches the network, so that tests can stand in for it. */
export function releaseDesk({ repoPath, live = LIVE, beta = BETA, pin = pinFile() }) {
  return {
    pin, live, beta,
    async branches(sha) {
      // The daemon fetches dev on its own schedule, and git refuses two fetches that move the same branch at once. So
      // this one brings the commits and leaves every branch here alone.
      const heads = await git(repoPath, ['ls-remote', 'origin', 'refs/heads/dev', 'refs/heads/main']);
      const [dev, main] = ['dev', 'main'].map(name => new RegExp(`^([a-f0-9]{40})\\trefs/heads/${name}$`, 'm').exec(heads)?.[1]);
      if (!dev || !main) throw new Error('GitHub did not show both dev and main');
      await git(repoPath, ['fetch', '--quiet', '--refmap=', '--no-write-fetch-head', 'origin', 'refs/heads/dev', 'refs/heads/main']);
      const forward = await git(repoPath, ['merge-base', '--is-ancestor', main, sha]).then(() => true, () => false);
      const changes = forward && main !== sha ? (await git(repoPath, ['log', '--first-parent', '--format=%h %s%x09%b%x1e', `${main}..${sha}`])).split('\x1e').map(readChange).filter(Boolean) : [];
      return { dev, main, forward, changes };
    },
    sites: async () => { const [onLive, onBeta] = await Promise.all([siteRevision(live), siteRevision(beta)]); return { onLive, onBeta }; },
    // Without force: GitHub itself refuses anything but a step forward.
    push: sha => git(repoPath, ['push', 'origin', `${sha}:refs/heads/main`]),
  };
}

/** A merge says what it brought in its body. GitHub's own title only names the branch. */
function readChange(entry) {
  const [head, body = ''] = entry.trim().split('\t'), [, id, subject] = /^(\S+) (.*)$/s.exec(head) ?? [];
  if (!id) return null;
  const pull = /^Merge pull request #(\d+)/.exec(subject);
  return { id, text: pull ? `${body.trim().split('\n')[0] || subject} (#${pull[1]})` : subject };
}

/**
 * What stands between the checked version of dev and tuno.cc, or null when nothing does. `test` asks for the class test
 * to be queued.
 */
export function standing({ green, dev, main, forward, onLive, onBeta, jobs, hasPin }) {
  if (dev !== green.sha) return { waiting: 'dev has changed since. The new version has to pass first.' };
  // A stamp from before the daemon made sure that every computer tested the same commit.
  if (!green.exact) return { waiting: 'This pass is from before the daemon made sure of the exact commit. Run the full check of dev again.' };
  if (jobs.some(job => ['queued', 'running'].includes(job.status) && [job.kind, job.groupKind].includes('dev-train'))) return { waiting: 'dev is being checked again.' };
  if (!forward) return { waiting: 'main has a commit that dev does not. Merge main into dev first.' };
  if (!onLive) return { waiting: 'tuno.cc does not say which version it shows, so the class test has nothing to compare with.' };
  const test = jobs.find(job => job.kind === 'releases' && job.sha === green.sha && job.against === onLive);
  if (!test) return { waiting: 'The class test with old and new pages has not run yet.', test: true };
  if (test.status !== 'passed') {
    const words = { queued: 'is waiting for its turn', running: 'is running', failed: 'failed', cancelled: 'was stopped' }[test.status];
    return { waiting: `The class test with old and new pages ${words}.`, testJob: test.id, testStatus: test.status };
  }
  if (onBeta !== green.sha) return { waiting: 'beta.tuno.cc does not show this version yet.' };
  if (!hasPin) return { waiting: 'There is no release PIN yet. Set one in a terminal on the desktop with npm run verifyd:pin.' };
  return null;
}

/** Counts wrong PINs. After five, the button rests for fifteen minutes, also through a restart. */
export function checkPin(file, pin, tries, now) {
  const refuse = (message, statusCode) => Object.assign(new Error(message), { statusCode });
  const recent = tries.filter(time => time > now - PAUSE_MS);
  tries.splice(0, tries.length, ...recent);
  if (!pinIsSet(file)) throw refuse('There is no release PIN yet. Set one in a terminal on the desktop with npm run verifyd:pin.', 409);
  if (recent.length >= TRIES) throw refuse(`Too many wrong PINs. Try again in ${Math.ceil((recent[0] + PAUSE_MS - now) / 60_000)} minutes.`, 429);
  if (typeof pin === 'string' && pin.length <= 200 && pinMatches(file, pin)) { tries.length = 0; return; }
  tries.push(now);
  throw refuse('That is not the release PIN.', 403);
}
