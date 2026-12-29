import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeReport } from './verification-runner.mjs';

// Raise this when the recording or comparison changes, so older records stop counting.
const FORMAT = 2;
export const MAX_AGE_DAYS = 14;
const KEEP = 12;
const recorder = new URL('./verification-trace.mjs', import.meta.url).href;
const defaultStore = join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'tuno-verification-evidence');
// Settings of the scheduler itself. So are all TUNO_VERIFYD_ settings, which only say where the background service is and
// how to reach it (docs/verification-daemon.md). Any other TUNO_ setting changes what a check does, so its result is not saved.
const ordinary = new Set(['TUNO_BROWSER', 'TUNO_FAILURE_DIR', 'TUNO_SCREENSHOTS', 'TUNO_VERIFICATION_CHECKOUT', 'TUNO_EVIDENCE', 'TUNO_SHARD', 'TUNO_TRACE', 'TUNO_TRACE_ROOT']);
const hash = value => createHash('sha256').update(value).digest('hex');

/** Normalizes hashed ESM chunk filenames so unvisited lazy chunks do not invalidate cached checks. */
export const normalizeChunkPath = text => text.replace(/(chunks\/[A-Za-z0-9._-]+)-[A-Za-z0-9]{6,}\.js/g, '$1-<chunk>.js');

/** The commit and the version stamps made from it, which differ in every build even when nothing else does. */
function stamps(root) {
  const releasePath = join(root, 'dist/release.json');
  const release = existsSync(releasePath) ? JSON.parse(readFileSync(releasePath, 'utf8')) : {};
  const worker = join(root, 'dist/hosted/suite-sw.js');
  const suite = existsSync(worker) ? /const VERSION = '([a-f0-9]{16})'/.exec(readFileSync(worker, 'utf8'))?.[1] : undefined;
  return [release.revision, release.build, ...Object.values(release.apps ?? {}).map(app => app.build), suite].filter(text => /^[a-f0-9]{16,}$/.test(text ?? ''));
}

/** Reads the project's files as a check would see them, leaving out only the commit's own stamps. */
export function fingerprints(root) {
  const known = new Map(); let marks, everything;
  const absolute = path => join(root, path);
  function content(path) {
    const bytes = readFileSync(absolute(path));
    if (path === 'dist/release.json') {
      const { edition, version, hostedDirectory, chromaticTug, fonts } = JSON.parse(bytes);
      return JSON.stringify({ edition, version, hostedDirectory, chromaticTug, fonts });
    }
    if (!/^dist\/hosted\/.*\.(html|js|webmanifest)$/.test(path)) return bytes;
    marks ??= stamps(root);
    let text = bytes.toString('utf8');
    for (const mark of marks) text = text.replaceAll(mark, '<stamp>');
    if (path.endsWith('.js')) text = normalizeChunkPath(text);
    // An offline worker lists a hash of every page. The pages a check loads are recorded themselves.
    return /(^|\/)(suite-)?sw\.js$/.test(path) ? text.replace(/sha256-[A-Za-z0-9+/]{43}=/g, '<hash>') : text;
  }
  /** Every project file except documentation, and every built page, for a check that ran a program whose reading cannot be seen. */
  const pages = () => existsSync(absolute('dist/hosted')) ? readdirSync(absolute('dist/hosted'), { recursive: true }).map(name => `dist/hosted/${name}`) : [];
  const sources = () => everything ??= [...execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0'), ...pages()]
    .filter(path => path && !path.startsWith('docs/') && !path.endsWith('.md') && existsSync(absolute(path)) && statSync(absolute(path)).isFile()).sort();
  const of = path => {
    if (!known.has(path)) known.set(path, path === '*' ? hash(sources().map(name => `${name} ${of(name)}`).join('\n'))
      : existsSync(absolute(path)) && statSync(absolute(path)).isFile() ? hash(content(path)) : 'absent');
    return known.get(path);
  };
  const changedSince = (path, time) => path === '*' ? sources().some(name => changedSince(name, time)) : existsSync(absolute(path)) && statSync(absolute(path)).mtimeMs >= time;
  return { of, changedSince };
}

/** What a finished check used, or nothing when any of its processes did not finish writing it down. */
export function readTrace(directory) {
  if (!existsSync(directory)) return;
  const names = readdirSync(directory), started = names.filter(name => name.endsWith('.started'));
  if (!started.length || started.some(name => !names.includes(name.replace('.started', '.json')))) return;
  const traces = started.map(name => JSON.parse(readFileSync(join(directory, name.replace('.started', '.json')), 'utf8')));
  // Files a check writes for people to look at are not something it depends on.
  const files = traces.flatMap(trace => trace.files).filter(path => !path.startsWith('dist/validation/'));
  return [...new Set([...files, ...traces.some(trace => trace.unseen.length) ? ['*'] : []])].sort();
}

/**
 * Saved results of browser checks. A pass counts again only while every file the check used is unchanged, on the same
 * Node version and packages, for up to two weeks. Records live outside the checkout, so every worktree can use them.
 */
export class Evidence {
  constructor({ root = process.cwd(), store, reuse = false, env = process.env, now = Date.now } = {}) {
    Object.assign(this, { root, store: store ?? env.TUNO_EVIDENCE ?? defaultStore, reuse, now });
    this.off = Object.keys(env).some(name => (name.startsWith('TUNO_') && !name.startsWith('TUNO_VERIFYD_') && !ordinary.has(name)) || name === 'COUNT_WRITING_URL');
    this.options = env.NODE_OPTIONS;
    this.setup = hash(JSON.stringify([FORMAT, process.version, process.platform, process.arch, env.TZ ?? '', env.LANG ?? '', existsSync(join(root, 'package-lock.json')) ? hash(readFileSync(join(root, 'package-lock.json'))) : '']));
    this.prints = fingerprints(root);
  }
  folder(job) { return join(this.store, job.check.replace(/[^a-zA-Z0-9_.-]+/g, '-')); }
  records(job) {
    const folder = this.folder(job);
    if (!existsSync(folder)) return [];
    return readdirSync(folder).filter(name => name.endsWith('.json')).sort().reverse().flatMap(name => {
      try { return [{ ...JSON.parse(readFileSync(join(folder, name), 'utf8')), path: join(folder, name) }]; } catch { return []; }
    });
  }
  /** Results of this same check on exactly this code: the newest pass, and how often it failed. */
  find(job) {
    if (this.off) return { failures: 0 };
    const same = this.records(job).filter(record => record.check === job.check && record.setup === this.setup
      && this.now() - record.finishedAt < MAX_AGE_DAYS * 86_400_000
      && Object.entries(record.files).every(([path, print]) => this.prints.of(path) === print));
    const failed = same.filter(record => record.result === 'failed'), lastFailure = Math.max(0, ...failed.map(record => record.finishedAt));
    // A pass from before the latest failure is out of date, so that a second try really tries.
    return { pass: this.reuse ? same.find(record => record.result === 'passed' && record.finishedAt > lastFailure) : undefined, failures: failed.length };
  }
  /** The settings that make a check write down what it uses. */
  env(directory) {
    if (this.off) return {};
    mkdirSync(directory, { recursive: true });
    return { TUNO_TRACE: directory, TUNO_TRACE_ROOT: this.root, NODE_OPTIONS: [this.options, `--import=${recorder}`].filter(Boolean).join(' ') };
  }
  save(job, result, directory, extraFiles = []) {
    if (this.off) return;
    const traced = readTrace(directory);
    rmSync(directory, { recursive: true, force: true });
    const finishedAt = this.now(), started = finishedAt - result.elapsedMs;
    if (!['passed', 'failed'].includes(result.result) || result.timedOut || !traced?.length) return;
    const files = [...new Set([...traced, ...extraFiles])].sort();
    // Someone edited a file while the check ran, so there is no telling which version it saw.
    if (files.some(path => this.prints.changedSince(path, started))) return;
    const folder = this.folder(job), name = `${new Date(finishedAt).toISOString().replaceAll(':', '-')}-${randomUUID().slice(0, 8)}`;
    mkdirSync(folder, { recursive: true });
    if (result.log && existsSync(result.log)) copyFileSync(result.log, join(folder, `${name}.log`));
    let revision; try { revision = JSON.parse(readFileSync(join(this.root, 'dist/release.json'), 'utf8')).revision; } catch { /* Not every caller has a build. */ }
    writeReport(join(folder, `${name}.json`), { check: job.check, result: result.result, finishedAt, elapsedMs: result.elapsedMs, revision, setup: this.setup, log: join(folder, `${name}.log`),
      files: Object.fromEntries(files.map(path => [path, this.prints.of(path)])) });
    for (const old of this.records(job).slice(KEEP)) { rmSync(old.path, { force: true }); rmSync(old.path.replace(/json$/, 'log'), { force: true }); }
  }
}
export const evidenceStore = defaultStore, recorderPath = fileURLToPath(recorder);
