// Hands a commit that is not on GitHub straight from the hub to another computer, as a git pack.
import { execFile } from 'node:child_process';

const SHA = /^[a-f0-9]{40}$/;
const MOST = 256 * 1024 ** 2;

function git(args, { cwd, input, encoding = 'utf8', timeout = 60_000 }) {
  return new Promise((resolve, reject) => {
    const child = execFile('git', args, { cwd, encoding, maxBuffer: MOST, timeout }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin.on('error', () => { /* git ended early; its exit code says why. */ });
    child.stdin.end(input);
  });
}

/** Everything in `sha` that `origin/dev` does not have. The other computer can always fetch `dev` itself. */
export async function packCommit(repoPath, sha) {
  if (!SHA.test(sha ?? '')) throw new Error('Only a full commit id can be handed over');
  return git(['pack-objects', '--revs', '--stdout', '-q'], { cwd: repoPath, input: `${sha}\n^refs/remotes/origin/dev\n`, encoding: 'buffer' });
}

/** Adds a pack from the hub to this repository, and makes sure that the whole commit is there. */
export async function unpackCommit(repoPath, sha, pack) {
  if (!SHA.test(sha ?? '')) throw new Error('Only a full commit id can be handed over');
  await git(['fetch', '--quiet', 'origin', 'dev'], { cwd: repoPath });
  await git(['index-pack', '--stdin'], { cwd: repoPath, input: pack });
  await git(['rev-list', '--objects', '--quiet', sha, '^refs/remotes/origin/dev'], { cwd: repoPath });
}
