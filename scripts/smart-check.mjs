// Diff-aware incremental verification runner for fast local iteration.
//
//   npm run check:smart [-- --base <ref>] [--dry-run] [--fresh] [--all-engines] [--files a,b]
//
// Docs-only changes skip builds and tests. Application changes run only impacted
// unit tests, Chromium browser checks (by default, with Evidence reuse), and
// targeted classroom rehearsals when classroom code or views change.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { rehearsals, workerRuntimeFiles } from '../classroom/rehearse.mjs';
import { browserChecks } from './browser-checks.mjs';
import { buildReverseGraph, collectDependencies } from './import-graph.mjs';
import { evidenceStore, normalizeChunkPath } from './verification-evidence.mjs';

const FULL_UNIT_FILES = new Set(['package.json', 'package-lock.json', 'tsconfig.json', '.nvmrc', 'tests/tiny-dom.ts']);
const STATIC_ASSET_MAP = new Map([
  ['src/site/_redirects', 'dist/hosted/_redirects'],
  ['src/site/_headers', 'dist/hosted/_headers'],
  ['src/site/404.html', 'dist/hosted/404.html'],
  ['src/site/sw.js', 'dist/hosted/sw.js'],
  ['src/site/index.html', 'dist/hosted/index.html'],
  ['src/worksheets/index.html', 'dist/hosted/resources/worksheets/index.html'],
  ['src/labs/mic/index.html', 'dist/hosted/labs/mic/index.html'],
  ['src/watch/index.html', 'dist/hosted/watch/index.html'],
  ['src/watch/lessons/index.html', 'dist/hosted/watch/lesson/index.html'],
  ['src/index.html', 'dist/hosted/tune/index.html'],
  ['src/apps/tunotes/index.html', 'dist/hosted/notes/index.html'],
  ['src/apps/rhythm-walk/index.html', 'dist/hosted/rhythm/index.html'],
]);

const BOARD_CHECKS = [
  'board-browser-check.mjs',
  'board-day-browser-check.mjs',
  'board-spatial-browser-check.mjs',
  'board-resources-browser-check.mjs',
  'board-timer-browser-check.mjs',
  'board-noise-browser-check.mjs',
  'board-tuner-browser-check.mjs',
  'board-buddy-browser-check.mjs',
  'board-ticket-browser-check.mjs',
  'board-closing-browser-check.mjs',
];
const RHYTHM_CRAFT_CHECKS = [
  'rhythm-craft-browser-check.mjs',
  'rhythm-craft-audio-check.mjs',
  'rhythm-craft-melody-browser-check.mjs',
  'rhythm-craft-listen-browser-check.mjs',
  'rhythm-craft-perform-browser-check.mjs',
];
const COUNTING_CHECKS = ['counting-plan-browser-check.mjs', 'counting-corrections-browser-check.mjs'];
const RHYTHM_WALK_CHECKS = [
  ...COUNTING_CHECKS,
  'rhythm-invitation-browser-check.mjs',
  'rhythm-delay-browser-check.mjs',
  'rhythm-dig-browser-check.mjs',
  'performance-follow-browser-check.mjs',
  'drummer-browser-check.mjs',
  'rhythm-patterns-browser-check.mjs',
  'rhythm-preset-picker-browser-check.mjs',
  'rhythm-source-browser-check.mjs',
  'rhythm-time-signature-browser-check.mjs',
  'rhythm-uil-browser-check.mjs',
  'music-paper-browser-check.mjs',
  'practice-visibility-browser-check.mjs',
  'responsive-workspace-browser-check.mjs',
  'workspace-fit-browser-check.mjs',
  'calibration-sweeper-browser-check.mjs',
];
const AUDIO_CHECKS = [
  'audio-render-check.mjs',
  'tuner-control-browser-check.mjs',
  'tuner-gauge-browser-check.mjs',
  'tone-strip-browser-check.mjs',
  'tempo-browser-check.mjs',
  'mic-lab-browser-check.mjs',
  'notes-microphone-browser-check.mjs',
  'browser-check.mjs',
];
const OFFICIAL_CHECKS = [
  'brand-browser-check.mjs',
  'buddy-browser-check.mjs',
  'buddy-contract-browser-check.mjs',
  'uno-browser-check.mjs',
  'ollie-browser-check.mjs',
  'ollie-daydream-browser-check.mjs',
  'classic-toasts-browser-check.mjs',
  'drummer-browser-check.mjs',
  'yard-guard-browser-check.mjs',
  'resources-browser-check.mjs',
  'site-browser-check.mjs',
];
const CLASSROOM_BROWSER_CHECKS = [
  'site-browser-check.mjs',
  'suite-browser-check.mjs',
  'shared-shell-browser-check.mjs',
  'activity-sharing-browser-check.mjs',
  'dual-app-browser-check.mjs',
  'board-browser-check.mjs',
];
const DISTRIBUTION_CHECKS = [
  'offline-check.mjs',
  'offline-status-browser-check.mjs',
  'updates-browser-check.mjs',
  'pwa-browser-check.mjs',
  'release-browser-check.mjs',
  'site-browser-check.mjs',
];
const BUILD_SCRIPT_CHECKS = [
  'site-browser-check.mjs',
  'release-browser-check.mjs',
  'brand-browser-check.mjs',
  'dual-app-browser-check.mjs',
];
const SHARED_SHELL_CHECKS = [
  'site-browser-check.mjs',
  'suite-browser-check.mjs',
  'shared-shell-browser-check.mjs',
  'shared-fonts-browser-check.mjs',
  'theme-browser-check.mjs',
  'layout-browser-check.mjs',
  'viewport-browser-check.mjs',
  'action-control-browser-check.mjs',
  'responsive-workspace-browser-check.mjs',
  'animation-browser-check.mjs',
  'reduced-motion-browser-check.mjs',
];

const normalizeFile = file => file.trim().replaceAll('\\', '/').replace(/^\.\//, '');
const activeBrowserChecks = () => browserChecks.filter(entry => entry.status === 'active').map(entry => entry.file);

export function isDocFile(file) {
  const normalized = normalizeFile(file);
  return normalized.startsWith('docs/') || normalized.endsWith('.md');
}

export function parseSmartCheckArgs(args = []) {
  let base, dryRun = false, fresh = false, allEngines = false, wholeMachine = false;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--fresh') fresh = true;
    else if (arg === '--all-engines') allEngines = true;
    else if (arg === '--whole-machine') wholeMachine = true;
    else if (arg === '--base') {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw Error('Missing value for --base');
      base = value;
    } else if (arg === '--files') {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw Error('Missing value for --files');
      for (const item of value.split(',')) {
        const clean = normalizeFile(item);
        if (clean) files.push(clean);
      }
    } else {
      throw Error(`Unknown argument: ${arg}. Use --base <ref>, --dry-run, --fresh, --all-engines, --whole-machine, --files <csv>.`);
    }
  }
  return { base, dryRun, fresh, allEngines, wholeMachine, files: files.length ? [...new Set(files)].sort() : undefined };
}

function gitLines(root, args) {
  try {
    const out = execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\n').map(normalizeFile).filter(Boolean);
  } catch { return []; }
}

export function resolveBaseRef(root, requested) {
  if (requested) return requested;
  for (const candidate of ['origin/dev', 'dev', 'HEAD~1']) {
    try {
      execFileSync('git', ['rev-parse', '--verify', '--quiet', candidate], { cwd: root, stdio: 'ignore' });
      return candidate;
    } catch { /* Try next fallback. */ }
  }
  return undefined;
}

export function collectChangedFiles(root, base) {
  const files = new Set();
  if (base) for (const file of gitLines(root, ['diff', '--name-only', `${base}...HEAD`])) files.add(file);
  for (const file of gitLines(root, ['diff', '--name-only', '--cached'])) files.add(file);
  for (const file of gitLines(root, ['diff', '--name-only'])) files.add(file);
  for (const file of gitLines(root, ['ls-files', '--others', '--exclude-standard'])) files.add(file);
  return [...files].sort();
}

function listUnitTests(root) {
  const dir = join(root, 'tests');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(name => /\.test\.(ts|mjs)$/.test(name))
    .map(name => `tests/${name}`)
    .sort();
}

export function selectUnitTests(root, changedFiles) {
  if (!changedFiles.length) return { mode: 'none', tests: [] };
  const allTests = listUnitTests(root);
  const allSet = new Set(allTests);
  const fullReason = changedFiles.find(file =>
    FULL_UNIT_FILES.has(file)
    || file.startsWith('tests/fixtures/')
    || (!existsSync(join(root, file)) && /^(?:src|scripts|classroom)\//.test(file)));
  if (fullReason) return { mode: 'full', tests: allTests, reason: fullReason };

  const { reverse } = buildReverseGraph(root, allTests);
  const selected = new Set();
  const addIfPresent = file => { if (allSet.has(file) && existsSync(join(root, file))) selected.add(file); };

  for (const file of changedFiles) {
    addIfPresent(file);
    for (const owner of reverse.get(file) ?? []) addIfPresent(owner);
    if (/^scripts\/(?:.*-check\.mjs|browser-checks\.mjs)$/.test(file)) addIfPresent('tests/browser-checks.test.mjs');
    if (/^(?:scripts|classroom)\/.*\.mjs$/.test(file)) addIfPresent('tests/verification-runner.test.mjs');
    if (/^classroom\/(?:.*-test\.mjs|rehearse\.mjs)$/.test(file)) addIfPresent('tests/class-rehearsals.test.mjs');
    if (/^(?:src\/shared\/brand\/|src\/official\/)/.test(file) || file === 'classroom/wrangler.community.jsonc') addIfPresent('tests/brand-artwork.test.mjs');
    if (/^(?:src\/shared\/ui\/|scripts\/controls\/)/.test(file)) addIfPresent('tests/control-deployment.test.mjs');
  }

  const tests = [...selected].sort();
  return { mode: tests.length ? 'targeted' : 'none', tests };
}

function buildInputToOutputs(root) {
  const metaPath = join(root, 'dist/build-meta.json');
  const map = new Map();
  if (!existsSync(metaPath)) return map;
  let meta;
  try { meta = JSON.parse(readFileSync(metaPath, 'utf8')); } catch { return map; }
  const absRoot = resolve(root);
  const addMapping = (input, output) => {
    const normInput = normalizeFile(input);
    const normOutput = normalizeChunkPath(normalizeFile(output));
    let set = map.get(normInput);
    if (!set) { set = new Set(); map.set(normInput, set); }
    set.add(normOutput);
  };
  const graphs = [meta.launcher, ...Object.values(meta.apps ?? {})].filter(Boolean);
  for (const graph of graphs) {
    for (const [outputKey, info] of Object.entries(graph.outputs ?? {})) {
      const absOut = resolve(absRoot, outputKey);
      const relOut = normalizeFile(relative(absRoot, absOut));
      if (!relOut.startsWith('dist/hosted/')) continue;
      for (const input of Object.keys(info.inputs ?? {})) addMapping(input, relOut);
    }
  }
  return map;
}

function isSpecificTracedFile(file, flags) {
  if (!file.startsWith('dist/hosted/')) return true;
  if (!flags.hasSuiteSw) return true;
  if (/^dist\/hosted\/(?:notes|resources|watch|labs)\//.test(file)) return true;
  if (file.startsWith('dist/hosted/tune/')) return flags.hasTuneSw;
  if (file.startsWith('dist/hosted/rhythm/')) return flags.hasRhythmSw;
  return false;
}

function evidenceMatches(store, activeSet, changedSet, impactedOutputs) {
  const hits = new Set();
  if (!store || !existsSync(store)) return hits;
  let dirs = [];
  try { dirs = readdirSync(store, { withFileTypes: true }).filter(entry => entry.isDirectory()); } catch { return hits; }
  for (const entry of dirs) {
    const dir = join(store, entry.name);
    let newest;
    try {
      newest = readdirSync(dir).filter(name => name.endsWith('.json')).sort().at(-1);
    } catch { continue; }
    if (!newest) continue;
    let record;
    try { record = JSON.parse(readFileSync(join(dir, newest), 'utf8')); } catch { continue; }
    if (!record?.check || !record.files || !/^(?:chromium|firefox): /.test(record.check)) continue;
    const file = record.check.replace(/^(?:chromium|firefox): /, '').replace(/ \(.*\)$/, '');
    if (!activeSet.has(file)) continue;
    const flags = {
      hasSuiteSw: Object.hasOwn(record.files, 'dist/hosted/suite-sw.js'),
      hasTuneSw: Object.hasOwn(record.files, 'dist/hosted/tune/sw.js'),
      hasRhythmSw: Object.hasOwn(record.files, 'dist/hosted/rhythm/sw.js'),
    };
    for (const traced of Object.keys(record.files)) {
      if (!isSpecificTracedFile(traced, flags)) continue;
      if (changedSet.has(traced) || impactedOutputs.has(normalizeChunkPath(traced))) {
        hits.add(file);
        break;
      }
    }
  }
  return hits;
}

function addFallbackChecksForFile(file, activeList, add) {
  const tunotesAll = () => {
    for (const name of activeList) if (name.startsWith('notes-') || name === 'note-preferences-browser-check.mjs' || name === 'trumpet-release-check.mjs' || name === 'piano-keys-browser-check.mjs') add(name);
    for (const name of ['yard-guard-browser-check.mjs', 'yard-sweeper-browser-check.mjs', 'hot-dog-browser-check.mjs', 'double-whole-browser-check.mjs', 'arcade-fit-browser-check.mjs', 'activity-sharing-browser-check.mjs']) add(name);
  };
  if (file.startsWith('src/apps/tunotes/')) {
    if (/yard-guard/.test(file)) { add('yard-guard-browser-check.mjs'); add('notes-games-hand-browser-check.mjs'); add('arcade-fit-browser-check.mjs'); return; }
    if (/yard-sweeper/.test(file)) { add('yard-sweeper-browser-check.mjs'); add('arcade-fit-browser-check.mjs'); return; }
    if (/hot-dog/.test(file)) { add('hot-dog-browser-check.mjs'); add('arcade-fit-browser-check.mjs'); return; }
    if (/double-whole/.test(file)) { add('double-whole-browser-check.mjs'); add('arcade-fit-browser-check.mjs'); return; }
    if (/memory/.test(file)) { add('notes-memory-browser-check.mjs'); add('arcade-fit-browser-check.mjs'); return; }
    if (/slide|trombone/.test(file)) { add('notes-slide-browser-check.mjs'); add('notes-slide-games-browser-check.mjs'); add('notes-fingering-browser-check.mjs'); return; }
    if (/solfege/.test(file)) { add('notes-solfege-browser-check.mjs'); return; }
    if (/ear-training/.test(file)) { add('notes-ear-training-browser-check.mjs'); return; }
    if (/multiplayer/.test(file)) { add('notes-multiplayer-browser-check.mjs'); return; }
    tunotesAll();
    return;
  }
  if (file.startsWith('src/apps/rhythm-walk/')) {
    if (/counting|writing/.test(file)) {
      for (const name of COUNTING_CHECKS) add(name);
      return;
    }
    for (const name of RHYTHM_WALK_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/apps/count-writing/') || file.startsWith('src/music/counting/')) {
    for (const name of COUNTING_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/apps/rhythm-craft/')) {
    for (const name of RHYTHM_CRAFT_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/board/')) {
    for (const name of BOARD_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/worksheets/')) {
    add('worksheets-browser-check.mjs');
    add('resources-browser-check.mjs');
    return;
  }
  if (/^src\/(official\/)?watch\//.test(file)) {
    add('watch-browser-check.mjs');
    add('lessons-browser-check.mjs');
    add('journeys-browser-check.mjs');
    return;
  }
  if (file.startsWith('src/labs/mic/')) {
    add('mic-lab-browser-check.mjs');
    return;
  }
  if (file.startsWith('src/audio/') || file.startsWith('src/shared/audio/')) {
    for (const name of AUDIO_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/official/') || file.startsWith('src/shared/brand/')) {
    for (const name of OFFICIAL_CHECKS) add(name);
    return;
  }
  if (file === 'src/shared/lesson.ts') {
    add('lessons-browser-check.mjs');
    return;
  }
  if (file.startsWith('src/shared/classroom/')) {
    for (const name of CLASSROOM_BROWSER_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/distribution/')) {
    for (const name of DISTRIBUTION_CHECKS) add(name);
    return;
  }
  if (file.startsWith('src/site/') || file.startsWith('src/practice/') || file.startsWith('src/ui/')
    || file.startsWith('src/shared/theme/') || file.startsWith('src/shared/ui/')
    || file.startsWith('src/shared/sharing/') || file.startsWith('src/shared/input/')
    || file.startsWith('src/assets/fonts/') || file.startsWith('src/music/')
    || ['src/main.ts', 'src/index.html', 'src/styles.css', 'src/tokens.css'].includes(file)) {
    for (const name of SHARED_SHELL_CHECKS) add(name);
    if (file.startsWith('src/shared/sharing/')) add('activity-sharing-browser-check.mjs');
    if (file.startsWith('src/shared/input/')) { add('notes-input-browser-check.mjs'); add('notes-hand-first-browser-check.mjs'); }
    if (file.startsWith('src/site/')) { add('resources-browser-check.mjs'); add('dual-app-browser-check.mjs'); }
    if (file.startsWith('src/site/learn.')) add('lessons-browser-check.mjs');
    if (file.startsWith('src/ui/') || file.startsWith('src/practice/')) { add('browser-check.mjs'); add('tuner-control-browser-check.mjs'); add('tuner-gauge-browser-check.mjs'); add('tone-strip-browser-check.mjs'); add('tempo-browser-check.mjs'); }
    return;
  }
  if (['scripts/build.mjs', 'scripts/suite-build.mjs', 'scripts/brand.mjs', 'scripts/shared-fonts.mjs', 'scripts/install-resources.ts', 'scripts/browser-notices.mjs', 'scripts/chromatic-tug-switch.mjs'].includes(file)) {
    for (const name of BUILD_SCRIPT_CHECKS) add(name);
    return;
  }
  if (file === 'scripts/browser-suite.mjs' || file === 'scripts/browser-checks.mjs' || file === 'scripts/smart-check.mjs'
    || file === 'scripts/import-graph.mjs' || /^scripts\/verification-.*\.mjs$/.test(file)) {
    add('site-browser-check.mjs');
  }
}

/**
 * The few checks most specific to a change. Each changed file shares one point among the checks it selects, so a file
 * that only one check covers counts for much more than one that reaches a whole app. An edited check counts double.
 */
export function closestChecks(selections, { most = 8 } = {}) {
  const scores = new Map();
  for (const { checks, weight = 1 } of selections) for (const name of checks) scores.set(name, (scores.get(name) ?? 0) + weight / checks.length);
  const lowest = Math.min(...scores.values());
  return [...scores].filter(([, score]) => score > lowest).sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).slice(0, most).map(([name]) => name);
}

export function selectBrowserChecks(root, changedFiles, options = {}) {
  const store = options.store ?? process.env.TUNO_EVIDENCE ?? evidenceStore;
  // Another checkout can have checks that this one does not.
  const activeList = options.active ?? activeBrowserChecks();
  const activeSet = new Set(activeList);
  const changedSet = new Set(changedFiles);
  const directHits = new Set();
  const graphHits = new Set();
  const fallbackHits = new Set();
  const selections = [];

  for (const file of changedFiles) {
    if (file.startsWith('scripts/')) {
      const base = file.slice('scripts/'.length);
      if (activeSet.has(base)) { directHits.add(base); selections.push({ checks: [base], weight: 2 }); }
    }
  }

  const needsGraph = changedFiles.some(file => /^(?:scripts|src|classroom)\//.test(file) || file === 'package.json');
  if (needsGraph) {
    const entries = activeList.map(name => `scripts/${name}`).filter(rel => existsSync(join(root, rel)));
    const { reverse } = buildReverseGraph(root, entries);
    for (const file of changedFiles) {
      const owners = [...reverse.get(file) ?? []].map(owner => owner.slice('scripts/'.length)).filter(name => activeSet.has(name));
      for (const name of owners) graphHits.add(name);
      selections.push({ checks: owners });
    }
  }

  const inputToOutputs = buildInputToOutputs(root);
  const impactedOutputs = new Set();
  for (const file of changedFiles) {
    for (const out of inputToOutputs.get(file) ?? []) impactedOutputs.add(out);
    const mapped = STATIC_ASSET_MAP.get(file);
    if (mapped) impactedOutputs.add(mapped);
  }
  const evHits = evidenceMatches(store, activeSet, changedSet, impactedOutputs);

  for (const file of changedFiles) {
    const names = new Set();
    addFallbackChecksForFile(file, activeList, name => { if (activeSet.has(name)) names.add(name); });
    for (const name of names) fallbackHits.add(name);
    selections.push({ checks: [...names] });
  }

  const checks = [...new Set([...directHits, ...graphHits, ...evHits, ...fallbackHits])].sort();
  return {
    checks,
    closest: closestChecks(selections),
    sources: {
      direct: [...directHits].sort(),
      graph: [...graphHits].sort(),
      evidence: [...evHits].sort(),
      fallback: [...fallbackHits].sort(),
    },
  };
}

const isClassroomRelevant = file =>
  file.startsWith('classroom/')
  || file.startsWith('src/shared/classroom/')
  || file.startsWith('src/apps/tunotes/ui/class-')
  || [
    'src/apps/tunotes/class-prompt.ts',
    'src/apps/tunotes/engine/doghouse.ts',
    'src/apps/tunotes/engine/waiting-practice.ts',
    'src/apps/tunotes/persistence/class-range.ts',
    'src/apps/rhythm-walk/classroom.ts',
    'src/apps/rhythm-walk/classroom-score.ts',
    'src/apps/rhythm-walk/classroom-teacher.ts',
    'src/apps/rhythm-craft/entry.ts',
    'src/apps/rhythm-craft/sharing.ts',
    'src/board/classroom.ts',
  ].includes(file);

export function selectClassroomRehearsals(root, changedFiles) {
  // The class server scores with shared music code, so a change there reaches classes too.
  const workerFiles = new Set(workerRuntimeFiles(root));
  const relevant = changedFiles.filter(file => isClassroomRelevant(file) || workerFiles.has(file));
  if (!relevant.length) return [];
  const selected = new Set();
  const add = filter => {
    if (rehearsals.some(name => name.includes(filter))) selected.add(filter);
  };
  const rehearsalScripts = [...new Set(rehearsals.map(name => `classroom/${name.split(' ')[0]}`))].filter(rel => existsSync(join(root, rel)));
  const { reverse } = buildReverseGraph(root, rehearsalScripts);

  for (const file of relevant) {
    if (!isClassroomRelevant(file)) {
      for (const name of ['submission-smoke.mjs', 'refinement-test.mjs', 'lesson-matrix-test.mjs', 'class-actions-test.mjs']) add(name);
      continue;
    }
    if (file.startsWith('classroom/')) {
      const base = file.slice('classroom/'.length);
      if (rehearsals.some(name => name.split(' ')[0] === base)) {
        add(base);
        continue;
      }
      for (const owner of reverse.get(file) ?? []) add(owner.slice('classroom/'.length));
    }
    if (['classroom/worker.js', 'classroom/package.json', 'classroom/package-lock.json', 'classroom/wrangler.jsonc', 'classroom/wrangler.community.jsonc', 'classroom/wrangler.toml'].includes(file)
      || ['formats.ts', 'format-needs.ts', 'class-sending.ts', 'connection.ts', 'activities.ts', 'receive.ts', 'held.ts', 'lessons.ts', 'lesson-editor.ts'].some(name => file === `src/shared/classroom/${name}`)) {
      for (const name of ['submission-smoke.mjs', 'entry-browser-test.mjs', 'round-readiness-browser-test.mjs', 'roster-browser-test.mjs', 'leave-browser-test.mjs', 'update-recovery-browser-test.mjs', 'suite-browser-test.mjs', 'class-actions-test.mjs']) add(name);
    } else if (file === 'classroom/hot-dog.js'
      || file.startsWith('src/shared/classroom/survival')
      || file === 'src/shared/classroom/teams.ts'
      || file === 'src/shared/classroom/relay-click.ts'
      || file.startsWith('src/apps/tunotes/ui/class-hot-dog')
      || file === 'src/apps/tunotes/engine/doghouse.ts'
      || file === 'src/apps/tunotes/engine/waiting-practice.ts') {
      for (const name of ['hot-dog-browser-test.mjs', 'survival-lifecycle-test.mjs', 'waiting-practice-browser-test.mjs', 'tug-class-browser-test.mjs']) add(name);
    } else if (['src/shared/classroom/projector-demo.ts', 'src/shared/classroom/teacher-roster.ts'].includes(file)) {
      for (const name of ['projector-lobby-browser-test.mjs', 'teacher-clarity-browser-test.mjs', 'teacher-ux-browser-test.mjs']) add(name);
    } else if (file.startsWith('src/shared/classroom/suite') || file === 'src/shared/classroom/dialog.ts') {
      for (const name of ['suite-browser-test.mjs', 'shared-shell-browser-test.mjs', 'teacher-ux-browser-test.mjs', 'teacher-back-browser-test.mjs', 'entry-browser-test.mjs']) add(name);
    } else if (file.startsWith('src/apps/tunotes/ui/class-') || file === 'src/apps/tunotes/class-prompt.ts' || file === 'src/apps/tunotes/persistence/class-range.ts') {
      for (const name of ['student-practice-browser-test.mjs', 'collection-range-browser-test.mjs', 'uncommon-range-browser-test.mjs', 'class-actions-test.mjs', 'practice-invitation-browser-test.mjs', 'hand-browser-test.mjs']) add(name);
    } else if (file.startsWith('src/apps/rhythm-walk/classroom')) {
      for (const name of ['browser-test.mjs', 'receipt-browser-test.mjs', 'round-readiness-browser-test.mjs', 'time-signature-browser-test.mjs', 'submission-smoke.mjs']) add(name);
    } else if (file === 'src/apps/rhythm-craft/entry.ts' || file === 'src/apps/rhythm-craft/sharing.ts') {
      add('rhythm-craft-browser-test.mjs');
    } else if (file === 'src/board/classroom.ts') {
      add('board-browser-test.mjs');
    } else if (file === 'classroom/rehearse.mjs') {
      add('entry-browser-test.mjs');
    }
  }

  if (!selected.size) {
    add('entry-browser-test.mjs');
    add('submission-smoke.mjs');
  }
  return [...selected].sort();
}

export function planSmartCheck(root, changedFiles, options = {}) {
  const { allEngines = false, fresh = false, store, active } = options;
  const files = [...new Set(changedFiles.map(normalizeFile).filter(Boolean))].sort();
  if (!files.length) {
    return {
      files,
      docsOnly: false,
      diffCheck: false,
      typecheck: false,
      unit: { mode: 'none', tests: [] },
      build: false,
      browser: { checks: [], closest: [], engines: allEngines ? ['chromium', 'firefox'] : ['chromium'], fresh, sources: { direct: [], graph: [], evidence: [], fallback: [] } },
      classroom: { filters: [], fresh },
    };
  }
  if (files.every(isDocFile)) {
    return {
      files,
      docsOnly: true,
      diffCheck: true,
      typecheck: false,
      unit: { mode: 'none', tests: [] },
      build: false,
      browser: { checks: [], closest: [], engines: allEngines ? ['chromium', 'firefox'] : ['chromium'], fresh, sources: { direct: [], graph: [], evidence: [], fallback: [] } },
      classroom: { filters: [], fresh },
    };
  }

  const typecheck = files.some(file => /\.(?:tsx?|d\.ts)$/.test(file) || ['tsconfig.json', 'package.json', 'package-lock.json'].includes(file));
  const unit = selectUnitTests(root, files);
  const browser = selectBrowserChecks(root, files, { store, active });
  const classroomFilters = selectClassroomRehearsals(root, files);
  const buildDeps = new Set(collectDependencies(root, ['scripts/build.mjs']));
  const needsBuildForChanges = files.some(file => file.startsWith('src/') || buildDeps.has(file) || file === 'package.json' || file === 'package-lock.json');
  const distMissing = !existsSync(join(root, 'dist/release.json')) || !existsSync(join(root, 'dist/hosted'));
  const build = needsBuildForChanges || ((browser.checks.length > 0 || classroomFilters.length > 0) && distMissing);

  return {
    files,
    docsOnly: false,
    diffCheck: false,
    typecheck,
    unit,
    build,
    browser: { ...browser, engines: allEngines ? ['chromium', 'firefox'] : ['chromium'], fresh },
    classroom: { filters: classroomFilters, fresh },
  };
}

const LAYOUT = /^src\/(?:board\/|.*\.css$)/;
const LAYOUT_CHECKS = ['viewport-browser-check.mjs', 'layout-browser-check.mjs', 'notes-viewport-browser-check.mjs',
  'notes-mobile-layout-browser-check.mjs', 'notes-mode-layout-browser-check.mjs', 'notes-key-layout-browser-check.mjs', 'notes-practice-layout-browser-check.mjs',
  'workspace-fit-browser-check.mjs', 'shared-shell-browser-check.mjs'];

/**
 * Checks to run in Firefox too, because it lays pages out a little differently. Everything else waits for the full run
 * on dev. Takes the checks closest to the change, or all of a small selection, or the general layout ones.
 */
export function firefoxChecks(files, { checks, closest }) {
  if (!files.some(file => LAYOUT.test(file))) return [];
  if (closest.length) return closest;
  return checks.length <= 12 ? checks : checks.filter(name => LAYOUT_CHECKS.includes(name));
}

function runCommand(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

function printPlan(plan, base) {
  console.log(`Smart check plan (base: ${base ?? 'working tree'}, ${plan.files.length} changed file${plan.files.length === 1 ? '' : 's'}):`);
  if (!plan.files.length) {
    console.log('  No changed files detected.');
    return;
  }
  if (plan.docsOnly) {
    console.log('  Docs-only change: skipping typecheck, unit tests, build, browser checks, and classroom rehearsals.');
    console.log('  - git diff --check');
    return;
  }
  console.log(`  - typecheck: ${plan.typecheck ? 'run' : 'skip'}`);
  console.log(`  - unit tests: ${plan.unit.mode === 'full' ? `full npm test (${plan.unit.reason})` : plan.unit.mode === 'targeted' ? `${plan.unit.tests.length} file(s)` : 'skip'}`);
  if (plan.unit.mode === 'targeted') console.log(`      ${plan.unit.tests.join(', ')}`);
  console.log(`  - build:official: ${plan.build ? 'run' : 'skip'}`);
  console.log(`  - browser checks (${plan.browser.engines.join(', ')}${plan.browser.fresh ? ', fresh' : ', cached'}): ${plan.browser.checks.length ? `${plan.browser.checks.length} check(s)` : 'skip'}`);
  if (plan.browser.checks.length) {
    console.log(`      ${plan.browser.checks.join(', ')}`);
    if (plan.browser.closest.length) console.log(`      first: ${plan.browser.closest.join(', ')}`);
    const firefox = plan.browser.engines.includes('firefox') ? [] : firefoxChecks(plan.files, plan.browser);
    if (firefox.length) console.log(`      also in Firefox: ${firefox.join(', ')}`);
    console.log(`      sources: direct=${plan.browser.sources.direct.length}, graph=${plan.browser.sources.graph.length}, evidence=${plan.browser.sources.evidence.length}, fallback=${plan.browser.sources.fallback.length}`);
  }
  console.log(`  - classroom rehearsals (${plan.classroom.fresh ? 'fresh' : 'cached'}): ${plan.classroom.filters.length ? `${plan.classroom.filters.length} filter(s)` : 'skip'}`);
  if (plan.classroom.filters.length) console.log(`      ${plan.classroom.filters.join(', ')}`);
}

export async function runSmartCheck(args = [], root = process.cwd()) {
  const started = Date.now();
  const parsed = parseSmartCheckArgs(args);
  const base = resolveBaseRef(root, parsed.base);
  const changedFiles = parsed.files ?? collectChangedFiles(root, base);
  const plan = planSmartCheck(root, changedFiles, { allEngines: parsed.allEngines, fresh: parsed.fresh });
  printPlan(plan, base);
  if (parsed.dryRun || !changedFiles.length) return { plan, passed: true };

  const stats = {
    unit: 'skipped',
    browser: 'skipped',
    classroom: 'skipped',
  };
  let failed = false;

  if (plan.docsOnly) {
    if (base && runCommand('git', ['diff', '--check', `${base}...HEAD`], root) !== 0) failed = true;
    if (runCommand('git', ['diff', '--check'], root) !== 0) failed = true;
    console.log(`Smart check ${failed ? 'FAILED' : 'passed'} in ${((Date.now() - started) / 1000).toFixed(1)}s (docs-only).`);
    return { plan, passed: !failed };
  }

  if (plan.typecheck && runCommand('npm', ['run', 'typecheck'], root) !== 0) failed = true;

  if (!failed && plan.unit.mode === 'full') {
    const code = runCommand('npm', ['test'], root);
    stats.unit = `full (${code === 0 ? 'passed' : 'failed'})`;
    if (code !== 0) failed = true;
  } else if (!failed && plan.unit.mode === 'targeted') {
    const code = runCommand(process.execPath, ['--test', ...plan.unit.tests], root);
    stats.unit = `${plan.unit.tests.length} file(s) (${code === 0 ? 'passed' : 'failed'})`;
    if (code !== 0) failed = true;
  }

  let browserChecksToRun = plan.browser.checks;
  if (!failed && plan.build) {
    if (runCommand('npm', ['run', 'build:official'], root) !== 0) failed = true;
    else {
      const postBuild = selectBrowserChecks(root, changedFiles);
      browserChecksToRun = [...new Set([...browserChecksToRun, ...postBuild.checks])].sort();
    }
  }

  if (!failed && browserChecksToRun.length) {
    const suiteArgs = ['scripts/browser-suite.mjs'];
    for (const engine of plan.browser.engines) suiteArgs.push('--engine', engine);
    if (plan.browser.fresh) suiteArgs.push('--fresh');
    if (parsed.wholeMachine) suiteArgs.push('--whole-machine');
    for (const check of browserChecksToRun) suiteArgs.push('--check', check);
    for (const check of plan.browser.closest) suiteArgs.push('--first', check);
    if (!plan.browser.engines.includes('firefox')) for (const check of firefoxChecks(plan.files, { ...plan.browser, checks: browserChecksToRun })) suiteArgs.push('--also-firefox', check);
    const code = runCommand(process.execPath, suiteArgs, root);
    try {
      const report = JSON.parse(readFileSync(join(root, 'dist/validation/browser-summary.json'), 'utf8'));
      const total = report.results?.length ?? browserChecksToRun.length;
      const reused = report.reused ?? 0;
      stats.browser = `${total - reused} executed, ${reused} reused`;
    } catch { stats.browser = `${browserChecksToRun.length} check(s)`; }
    if (code !== 0) failed = true;
  }

  if (!failed && plan.classroom.filters.length) {
    const rehearseArgs = ['classroom/rehearse.mjs'];
    if (plan.classroom.fresh) rehearseArgs.push('--fresh');
    rehearseArgs.push(...plan.classroom.filters);
    const code = runCommand(process.execPath, rehearseArgs, root);
    try {
      const report = JSON.parse(readFileSync(join(root, 'dist/validation/rehearsals/summary.json'), 'utf8'));
      stats.classroom = `${report.executed ?? 0} executed, ${report.reused ?? 0} reused`;
    } catch { stats.classroom = `${plan.classroom.filters.length} filter(s)`; }
    if (code !== 0) failed = true;
  }

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Smart check ${failed ? 'FAILED' : 'passed'} in ${elapsed}s | unit: ${stats.unit} | browser: ${stats.browser} | classroom: ${stats.classroom}`);
  return { plan, passed: !failed };
}

if (import.meta.main) {
  const { passed } = await runSmartCheck(process.argv.slice(2));
  if (!passed) process.exitCode = 1;
}
