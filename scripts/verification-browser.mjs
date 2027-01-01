import { browserPlan, validateBrowserChecks } from './browser-checks.mjs';

// These measure real-time behavior or rely on animation timing. Do not run
// alongside other managed jobs, even when those belong to another worktree.
export const exclusiveChecks = new Set(['performance-check.mjs', 'animation-browser-check.mjs', 'browser-check.mjs', 'audio-render-check.mjs',
  'mic-lab-browser-check.mjs', 'performance-follow-browser-check.mjs', 'rhythm-delay-browser-check.mjs', 'rhythm-craft-perform-browser-check.mjs']);

export function activeBrowserOverrides(env) {
  return ['COUNT_WRITING_URL', 'TUNO_FINGERING_FIXTURE_ONLY', 'TUNO_FINGERING_INSTRUMENTS']
    .filter(name => env[name] !== undefined);
}

export function selectedBrowserPlan(args = [], env = process.env) {
  validateBrowserChecks();
  const engines = [], checks = [], first = [], alsoFirefox = [];
  let build = false, fresh = false, wholeMachine = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--build') build = true;
    else if (arg === '--fresh') fresh = true;
    // For a computer that is only checking, such as the background service: as many checks at once as a release.
    else if (arg === '--whole-machine') wholeMachine = true;
    else if (arg === '--engine' || arg === '--check' || arg === '--first' || arg === '--also-firefox') {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw Error(`Missing value for ${arg}`);
      ({ '--engine': engines, '--check': checks, '--first': first, '--also-firefox': alsoFirefox })[arg].push(value);
    } else throw Error(`Unknown argument: ${arg}. Use --build, --fresh, --whole-machine, --engine chromium|firefox, --check, --first or --also-firefox <registered filename>.`);
  }
  const chosenEngines = engines.length ? [...new Set(engines)] : env.TUNO_BROWSER ? [env.TUNO_BROWSER] : undefined;
  const all = browserPlan(chosenEngines);
  for (const file of [...checks, ...first]) if (!all.some(item => item.file === file)) throw Error(`Unknown or unsupported check: ${file}`);
  const plan = checks.length ? all.filter(item => checks.includes(item.file)) : all;
  // Checks to run in Firefox as well when the rest run in Chromium only.
  for (const file of new Set(alsoFirefox)) {
    const item = browserPlan(['firefox']).find(entry => entry.file === file);
    if (item && !plan.some(entry => entry.file === file && entry.engine === 'firefox')) plan.push(item);
  }
  return { build, fresh, wholeMachine, first, focused: Boolean(chosenEngines || checks.length || activeBrowserOverrides(env).length), plan };
}

export function browserJobs(plan = browserPlan()) {
  return plan.map(({ engine, file }) => ({
    check: `${engine}: ${file}`, engine, file, exclusive: exclusiveChecks.has(file),
    command: process.execPath, args: [`scripts/${file}`], env: { TUNO_BROWSER: engine },
  }));
}

// One instrument for each arrangement of pads: three and a trigger, three valves, four valves, four fingers.
export const layoutInstruments = ['horn-f', 'trumpet-bb', 'euphonium', 'violin'];

// A focused invocation without a section still exercises the entire script.
export const viewportModes = ['Practice', 'Challenge', 'Pass and Play', 'Side by Side', 'Head to Head'];
const releaseSections = {
  'notes-fingering-browser-check.mjs': ['shared', ...layoutInstruments],
  'notes-viewport-browser-check.mjs': [...viewportModes, 'display'],
};

// Long checks whose scenes are independent. Each part takes every nth scene, so a new scene always lands in one of them.
export const releaseShards = {
  'notes-games-hand-browser-check.mjs': 2, 'board-day-browser-check.mjs': 3, 'notes-hand-first-browser-check.mjs': 2,
  'board-buddy-browser-check.mjs': 2, 'board-ticket-browser-check.mjs': 2,
  'notes-slide-games-browser-check.mjs': 4,
};

// Keep the slowest scenarios off the tail of the queue in both engines.
// Interleave engines even for unranked jobs. Launching an entire queue of
// Firefox instances together can stall navigation on an otherwise idle host.
// Watch and Journeys each drive several browsers per engine. Space them
// apart so their playback and the tuner gauge do not all compete for frames.
const priority = [
  'notes-games-hand', 'board-day', 'notes-multiplayer', 'rhythm-uil', 'hot-dog', 'watch', 'counting-plan', 'notes-memory', 'board-ticket', 'notes-hand-first', 'board-buddy',
  'board-timer', 'notes-move-hand', 'notes-invitation', 'classic-toasts', 'ollie-daydream',
  'responsive-workspace', 'notes-range-picker', 'activity-sharing', 'journeys', 'notes-challenge',
  'theme', 'notes-mobile-layout', 'updates', 'yard-guard', 'suite', 'rhythm-source',
  'layout', 'notes-viewport', 'viewport', 'notes-microphone', 'notes-solfege',
  'double-whole', 'notes-results', 'drummer', 'rhythm-craft', 'rhythm-preset-picker',
].map(name => name + '-browser-check.mjs');
// Leave short jobs to fill the remaining slots as longer checks finish.
const shortChecks = new Set([
  'tempo', 'site', 'release', 'brand', 'dual-app', 'notes-key-layout',
  'notes-semantics', 'notes-configurator', 'notes-ui', 'notes-entry',
].map(name => name + '-browser-check.mjs'));

const pairedSuites = new Set(['browser-check.mjs', 'animation-browser-check.mjs', 'audio-render-check.mjs', 'performance-follow-browser-check.mjs',
  'mic-lab-browser-check.mjs', 'rhythm-delay-browser-check.mjs', 'rhythm-craft-perform-browser-check.mjs']);

export function releaseBrowserJobs(plan = browserPlan(), { pairEngines = false } = {}) {
  const jobs = browserJobs(plan).flatMap(job => {
    if (pairEngines && pairedSuites.has(job.file)) return [{ ...job, pair: job.file }];
    const parts = releaseShards[job.file];
    if (parts) return Array.from({ length: parts }, (_, i) => ({ ...job, check: `${job.check} (${i + 1} of ${parts})`, env: { ...job.env, TUNO_SHARD: `${i + 1}/${parts}` } }));
    const sections = releaseSections[job.file];
    if (!sections) return [job];
    return sections.map(section => ({
      ...job, check: `${job.check} (${section})`, args: [...job.args, section],
    }));
  });
  function rank(job) {
    if (job.exclusive) return -1;
    if (shortChecks.has(job.file)) return priority.length + 1;
    if (job.file === 'notes-fingering-browser-check.mjs' && ['shared', 'horn-f'].includes(job.args[1])) return priority.indexOf('notes-memory-browser-check.mjs');
    const index = priority.indexOf(job.file);
    return index < 0 ? priority.length : index;
  }
  const order = new Map(plan.map(({ file }, index) => [file, index]));
  const sectionIndex = job => releaseSections[job.file]?.indexOf(job.args[1]) ?? 0;
  return jobs.sort((a, b) => rank(a) - rank(b) || order.get(a.file) - order.get(b.file)
    || sectionIndex(a) - sectionIndex(b) || b.engine.localeCompare(a.engine));
}
