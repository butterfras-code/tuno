// Cloudflare Pages builds every pushed branch too, usually within a minute, and its https pages can use the microphone.
// It reports to GitHub, and this reads the link from there.
import { execFile } from 'node:child_process';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';
import { promisify } from 'node:util';

/** What Cloudflare says about a commit: { status: 'ready', url }, 'building', 'failed', or null when it has said nothing. */
export function readCloudflare(runs) {
  const run = runs.find(item => item?.app?.slug === 'cloudflare-workers-and-pages');
  if (!run) return null;
  if (run.status !== 'completed') return { status: 'building' };
  // The page of this very commit. The branch's own address moves on with the branch.
  const url = /https:\/\/[a-f0-9]{8}\.[a-z0-9-]+\.pages\.dev(?=['"\s<])/.exec(run.output?.summary ?? '')?.[0];
  return run.conclusion === 'success' && url ? { status: 'ready', url } : { status: 'failed' };
}

export async function askCloudflare(repoPath, sha) {
  // gh fills in the repository. A commit that is not on GitHub is an error, like no network. A service does not look in
  // ~/.local/bin by itself.
  const env = { ...process.env, PATH: [process.env.PATH, join(homedir(), '.local/bin')].join(delimiter) };
  try {
    const { stdout } = await promisify(execFile)('gh', ['api', `repos/{owner}/{repo}/commits/${sha}/check-runs?check_name=Cloudflare%20Pages`], { cwd: repoPath, env, timeout: 15_000, maxBuffer: 1 << 24 });
    return readCloudflare(JSON.parse(stdout).check_runs ?? []);
  } catch { return null; }
}

/** Asks about the newest commit of each branch until there is an answer, for a quarter of an hour at most. */
export function createCloudflareWatch({ ask, links, onUpdate, now = () => Date.now(), everyMs = 10_000, giveUpMs = 15 * 60_000 }) {
  const pending = new Map();
  let timer = null, closed = false;

  function set(branch, change) {
    const old = links[branch] ?? { branch, sha: null, url: null }, next = { ...old, ...change };
    if (JSON.stringify(old) === JSON.stringify(next)) return;
    links[branch] = next;
    onUpdate(next);
  }

  async function look() {
    await Promise.all([...pending].map(async ([branch, item]) => {
      const { sha } = item;
      if (now() < item.next) return;
      const said = await ask(sha);
      if (closed || pending.get(branch) !== item) return; // A newer commit came in the meantime.
      const age = now() - item.since;
      item.next = now() + (age > 120_000 ? 3 : 1) * everyMs;
      if (said?.status === 'ready') set(branch, { sha, url: said.url, wanted: sha, build: null });
      else if (said) set(branch, { wanted: sha, build: said.status });
      if (said && said.status !== 'building') pending.delete(branch);
      else if (age > giveUpMs) { pending.delete(branch); set(branch, { build: null }); }
    }));
  }

  function run() {
    if (closed || timer || !pending.size) return;
    timer = setTimeout(() => { look().catch(() => {}).finally(() => { timer = null; run(); }); }, everyMs);
    timer.unref?.();
  }

  return {
    look,
    watch(branch, sha) {
      if (closed || links[branch]?.sha === sha || pending.get(branch)?.sha === sha) return;
      pending.set(branch, { sha, since: now(), next: 0 });
      set(branch, { wanted: sha, build: null });
      run();
    },
    close() { closed = true; clearTimeout(timer); },
  };
}
