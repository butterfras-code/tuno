// npm run review -- <command>. Sets up, builds, checks and runs a before-and-after guide. See README.md.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, networkInterfaces } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { listen, portsFrom, readJson, writeJson } from './server.mjs';
import { classServers } from './class-servers.mjs';

const SELF = fileURLToPath(import.meta.url), ROOT = resolve(dirname(SELF), '../..'), HELP = `npm run review -- <command>

  new <name> [--before <commit>] [--thread <id>]   Make the review folder. Before is where this branch left origin/dev.
  build <name> [--before <commit>] [--after <commit>] [--class] [--force]
                                                   Build each version. Without either, builds the recorded before and HEAD.
  check <name>                                     Open every entry in a browser and report what fails.
  start <name> [--port 7790] [--local]             Run the guide in the background and print its links.
  stop <name>                                      Stop it. Nothing is deleted.
  list                                             Reviews on this computer, and which are running.
`;
/** Answers name real people and classrooms, so reviews never live in the public checkout. */
export const home = () => resolve(process.env.TUNO_REVIEW_HOME || join(homedir(), '.local/share/tuno-review'));
export function folderOf(name) {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(name ?? '')) throw new Error('Name the review with small letters, numbers and dashes, such as "clock-and-buddies".');
  const folder = join(home(), name);
  if (!relative(ROOT, folder).startsWith('..')) throw new Error(`Keep reviews outside the tUno folder. TUNO_REVIEW_HOME is ${home()}.`);
  return folder;
}
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const commitOf = (ref) => { try { return git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`); } catch { throw new Error(`Git has no commit called ${ref}. Try: git fetch origin`); } };
const open = (name) => { const folder = folderOf(name), review = readJson(join(folder, 'review.json')); if (!review) throw new Error(`There is no review called ${name}. Run: npm run review -- new ${name}`); return { folder, review }; };

/** True when the maintainer has answered something in this round that has not been sent. */
export function unsent(folder) {
  const review = readJson(join(folder, 'review.json')), round = readJson(join(folder, 'feedback.json'), { rounds: {} }).rounds[review.round];
  if (!round) return false;
  const last = round.sends.at(-1), said = ({ items, general, pictures }) => ({ items: JSON.parse(JSON.stringify(items)), general: general ?? '', pictures: pictures ?? [] });
  if (last) return !isDeepStrictEqual(said(round), said(readJson(join(folder, last.file.replace(/\.md$/, '.json')), { items: {} })));
  return !!round.general?.trim() || !!round.pictures?.length || Object.values(round.items).some((i) => !i.carried && (i.verdict || i.note?.trim() || i.pictures?.length || Object.keys(i.answers ?? {}).length));
}

function create(name, { before, thread = process.env.T3CODE_THREAD_ID }) {
  const folder = folderOf(name);
  if (existsSync(join(folder, 'review.json'))) throw new Error(`${folder} already exists. Pick another name, or go on with that one.`);
  const commit = commitOf(before ?? git('merge-base', 'HEAD', 'origin/dev'));
  mkdirSync(join(folder, 'shots'), { recursive: true });
  writeJson(join(folder, 'review.json'), { title: name[0].toUpperCase() + name.slice(1).replaceAll('-', ' '), summary: '', round: 1, ...(thread ? { thread } : {}), before: { commit }, after: { commit: '' }, items: [] });
  console.log(`Made ${folder}\nBefore: ${commit}\nFeedback goes to: ${thread ? `T3 thread ${thread}` : 'nobody yet. Set "thread" in review.json, or it is only saved.'}\nNext: npm run review -- build ${name}, then fill in "items" in review.json.`);
}

/** Builds exactly that commit in a clone of its own, so the working folder and its dist are left alone. */
function buildSide(folder, side, commit, forClass) {
  const work = join(folder, 'work', side), run = (cmd, args, cwd = work) => { const got = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 }); if (got.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed for ${side}:\n${`${got.error?.message ?? ''}${got.stdout ?? ''}${got.stderr ?? ''}`.trim().split('\n').slice(-25).join('\n')}`); };
  const ci = ['ci', '--prefer-offline', '--no-audit', '--no-fund'];
  console.log(`Building ${side}: ${git('log', '-1', '--format=%h %s', commit)}`);
  rmSync(work, { recursive: true, force: true }); mkdirSync(dirname(work), { recursive: true });
  run('git', ['clone', '--quiet', '--no-checkout', '--shared', ROOT, work], folder); run('git', ['checkout', '--quiet', '--detach', commit]);
  run('npm', ci); run('npm', ['run', 'build:official']);
  if (forClass) run('npm', [...ci, '--prefix', 'classroom']);
  rmSync(join(folder, 'class', side), { recursive: true, force: true });
  const target = join(folder, side), fresh = `${target}.new`, old = `${target}.last`;
  rmSync(fresh, { recursive: true, force: true }); cpSync(join(work, 'dist/hosted'), fresh, { recursive: true });
  rmSync(old, { recursive: true, force: true }); if (existsSync(target)) renameSync(target, old); renameSync(fresh, target);
  if (forClass) { mkdirSync(join(folder, 'class'), { recursive: true }); renameSync(work, join(folder, 'class', side)); }
  rmSync(dirname(work), { recursive: true, force: true });
}
function build(name, { before, after, class: forClass, force }) {
  const { folder, review } = open(name), both = !before && !after;
  if ((both || after) && unsent(folder) && !force) throw new Error('There are answers in the guide that have not been sent, so somebody is still reviewing this version. Ask them first, then use --force.');
  const todo = { ...(both || before ? { before: commitOf(before ?? review.before.commit) } : {}), ...(both || after ? { after: commitOf(after ?? 'HEAD') } : {}) };
  if (both && git('status', '--porcelain')) console.log('Uncommitted changes are not in this build.');
  for (const [side, commit] of Object.entries(todo)) { buildSide(folder, side, commit, forClass || review.items.some((i) => i.live === true)); const now = readJson(join(folder, 'review.json')); now[side] = { ...now[side], commit }; writeJson(join(folder, 'review.json'), now); }
  if (running(name)) console.log(`The guide is running and already shows this. If it has class items, run start ${name} again.`);
}

const SIZES = { classroom: [1920, 1080], chromebook: [1366, 650], tablet: [768, 1024], phone: [390, 844], 'phone-landscape': [844, 390], 'fold8-cover': [400, 650] };
const free = (port, host = '127.0.0.1') => new Promise((ok) => { const s = createServer().once('error', () => ok(false)).listen(port, host, () => s.close(() => ok(true))); });
async function check(name) {
  const { folder, review } = open(name), problems = [], out = join(folder, 'check');
  if (!review.items.length) throw new Error('review.json has no items yet.');
  for (const side of ['before', 'after']) if (!existsSync(join(folder, side))) throw new Error(`There is no ${side} version yet. Run: npm run review -- build ${name}`);
  for (const i of review.items) {
    for (const s of i.shots ?? []) for (const side of ['before', 'after']) if (s[side] && !existsSync(join(folder, 'shots', s[side]))) problems.push(`${i.id}: picture ${s[side]} is missing`);
    if (!i.try?.length) problems.push(`${i.id}: has no steps to try`);
    if (i.live === false && !i.shots?.length) problems.push(`${i.id}: has nothing to look at`);
    if (i.size && !SIZES[i.size]) problems.push(`${i.id}: unknown size ${i.size}`);
    for (const q of i.questions ?? []) if (q.suggested && !q.options.includes(q.suggested)) problems.push(`${i.id}: the suggested answer to "${q.ask}" is not an option`);
  }
  let port = 7850; while (!(await Promise.all(Object.values(portsFrom(port)).flatMap((p) => [p, p + 100, p + 200]).map((p) => free(p)))).every(Boolean)) port += 5;
  const { chromium } = await import('playwright'), servers = await listen(folder, { port, deliver: async () => {} }), ports = portsFrom(port);
  const live = review.items.some((i) => i.live === true), stop = live ? await classServers(folder, { hosts: ['127.0.0.1'], ports, quiet: true }) : () => {}, browser = await chromium.launch();
  try {
    if (live) for (const side of ['before', 'after']) for (let n = 0; n < 60 && !(await fetch(`http://127.0.0.1:${ports[`class-${side}`]}/board/`).then((r) => r.ok, () => false)); n++) await new Promise((ok) => setTimeout(ok, 500));
    rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
    const jobs = review.items.filter((i) => i.live !== false && typeof i.live !== 'object').flatMap((i) => ['before', 'after'].map((side) => [i, side])), total = jobs.length;
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let job; (job = jobs.shift());) {
        const [i, side] = job, [width, height] = SIZES[i.size] ?? SIZES.chromebook, context = await browser.newContext({ viewport: { width, height } }), page = await context.newPage(), said = [];
        page.on('pageerror', (e) => said.push(e.message.split('\n')[0]));
        try {
          await page.goto(`http://127.0.0.1:${ports[i.live === true ? `class-${side}` : side]}/__review/open?item=${encodeURIComponent(i.id)}`);
          await page.waitForURL((u) => !u.pathname.startsWith('/__review'), { timeout: 15_000 }); await page.waitForLoadState('load'); await page.waitForTimeout(1200);
          if (/^(Not found|There is no)/.test(await page.locator('body').innerText())) said.push(`${i.path ?? '/'} does not exist in this version`);
          await page.screenshot({ path: join(out, `${i.id.replace(/[^\w.-]/g, '-')}-${side}.png`) });
        } catch (error) { said.push(`${error.message.split('\n')[0]} ${(await page.locator('body').innerText().catch(() => '')).slice(0, 200)}`.trim()); }
        for (const text of new Set(said)) problems.push(`${i.id} ${side}: ${text}`);
        await context.close();
      }
    }));
    const page = await browser.newPage(); page.on('pageerror', (e) => problems.push(`The guide: ${e.message}`));
    await page.goto(`http://127.0.0.1:${port}/`); await page.locator('#list button').first().waitFor({ timeout: 10_000 });
    const listed = await page.locator('#list button').count() - 1; if (listed !== review.items.length) problems.push(`The guide lists ${listed} of ${review.items.length} entries`);
    console.log(problems.length ? `${problems.length} to fix:\n- ${problems.join('\n- ')}` : `All ${review.items.length} entries open (${total} pages).`);
    console.log(`Look at the pictures in ${out}, then try the steps yourself. This only checks that each entry opens.`);
  } finally { await browser.close(); stop(); servers.forEach((s) => { s.close(); s.closeAllConnections(); }); }
  return problems.length ? 1 : 0;
}

// The guide has to outlive the agent's turn, so systemd keeps it.
const unit = (name) => `tuno-studio-review-${name}`;
const systemd = (...args) => spawnSync('systemctl', ['--user', ...args], { encoding: 'utf8' });
const running = (name) => systemd('is-active', '--quiet', unit(name)).status === 0;
/** This computer's own Tailscale address, for a phone or another computer. */
export const tailnet = (nets = networkInterfaces()) => Object.values(nets).flat().find((n) => n.family === 'IPv4' && /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(n.address))?.address;
async function start(name, { port = 7790, local }) {
  const { folder } = open(name), host = local ? undefined : tailnet(); port = Number(port);
  if (running(name)) systemd('stop', unit(name));
  const wanted = Object.values(portsFrom(port));
  for (let n = 0; n < 20 && !(await Promise.all(wanted.map((p) => free(p)))).every(Boolean); n++) await new Promise((ok) => setTimeout(ok, 100));
  if (!(await Promise.all(wanted.map((p) => free(p)))).every(Boolean)) throw new Error(`Another program uses ${port}–${port + 4}, maybe another review. Stop that one, or pass --port ${port + 5}.`);
  const args = [SELF, 'serve', name, '--port', String(port), ...(host ? ['--host', host] : [])];
  systemd('reset-failed', unit(name));
  const got = spawnSync('systemd-run', ['--user', '--quiet', '--unit', unit(name), '--working-directory', ROOT, '--setenv', `PATH=${dirname(process.execPath)}:${process.env.PATH}`, '--setenv', `TUNO_REVIEW_HOME=${home()}`, process.execPath, ...args], { encoding: 'utf8' });
  if (got.status !== 0) throw new Error(`Could not keep the guide running here (${(got.error?.message ?? got.stderr).trim()}). Run this and leave it open: node ${args.join(' ')}`);
  for (let n = 0; n < 50; n++) { if (await fetch(`http://127.0.0.1:${port}/api/review`).then((r) => r.ok, () => false)) { console.log(`Ready.\nOn this computer: http://localhost:${port}/${host ? `\nOn a phone or another computer with Tailscale: http://${host}:${port}/` : ''}`); return; } await new Promise((ok) => setTimeout(ok, 200)); }
  throw new Error(`The guide did not start. See: journalctl --user -u ${unit(name)} -n 40`);
}
async function serve(name, { port, host }) {
  const { folder, review } = open(name), hosts = ['127.0.0.1', ...(host ? [host] : [])];
  await listen(folder, { hosts, port: Number(port) });
  const stop = review.items.some((i) => i.live === true) ? await classServers(folder, { hosts, ports: portsFrom(Number(port)) }) : () => {};
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => { stop(); setTimeout(() => process.exit(0), 300); });
}

async function main([command, ...args]) {
  const flags = {}, words = [], valued = ['before', 'after', 'thread', 'port', 'host'], plain = ['class', 'force', 'local'];
  while (args.length) {
    const a = args.shift(); if (!a.startsWith('--')) { words.push(a); continue; }
    const key = a.slice(2); if (plain.includes(key)) flags[key] = true; else if (valued.includes(key) && args.length) flags[key] = args.shift(); else throw new Error(`Not understood: ${a}\n\n${HELP}`);
  }
  const [name] = words;
  if (command === 'new') return create(name, flags);
  if (command === 'build') return build(name, flags);
  if (command === 'check') return check(name);
  if (command === 'start') return start(name, flags);
  if (command === 'serve') return serve(name, flags);
  if (command === 'stop') { open(name); if (!running(name)) return console.log(`${name} is not running.`); systemd('stop', unit(name)); return console.log(`Stopped. Everything is still in ${folderOf(name)}.`); }
  if (command === 'list') { const all = existsSync(home()) ? readdirSync(home()).filter((n) => existsSync(join(home(), n, 'review.json')) && statSync(join(home(), n)).isDirectory()) : []; return console.log(all.map((n) => `${n} · round ${readJson(join(home(), n, 'review.json')).round}${running(n) ? ' · running' : ''}`).join('\n') || `No reviews in ${home()}.`); }
  console.log(HELP); return command && command !== 'help' ? 1 : 0;
}
if (process.argv[1] && realpathSync(process.argv[1]) === SELF) main(process.argv.slice(2)).then((code) => { if (code) process.exitCode = code; }, (error) => { console.error(error.message); process.exitCode = 1; });
