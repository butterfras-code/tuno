import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { rehearsals } from '../classroom/rehearse.mjs';
import { browserChecks } from '../scripts/browser-checks.mjs';
import { firefoxChecks, firstChecks, closestChecks, parseSmartCheckArgs, planSmartCheck, selectBrowserChecks, selectClassroomRehearsals } from '../scripts/smart-check.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

test('smart-check fallback references only active browser checks and real classroom rehearsals', () => {
  const active = new Set(browserChecks.filter(entry => entry.status === 'active').map(entry => entry.file));
  const source = readFileSync(join(repoRoot, 'scripts/smart-check.mjs'), 'utf8');
  const referenced = [...new Set([...source.matchAll(/'([a-z0-9-]+-check\.mjs)'/g)].map(match => match[1]))];
  assert.ok(referenced.length > 20);
  for (const name of referenced) {
    if (name === 'smart-check.mjs') continue;
    assert.ok(active.has(name), `smart-check references non-active browser check: ${name}`);
  }
  const filters = selectClassroomRehearsals(repoRoot, [
    'classroom/worker.js',
    'classroom/hot-dog.js',
    'src/shared/classroom/projector-demo.ts',
    'src/shared/classroom/suite.ts',
    'src/apps/tunotes/ui/class-range.ts',
    'src/apps/rhythm-walk/classroom.ts',
    'src/apps/rhythm-craft/entry.ts',
    'src/board/classroom.ts',
    'classroom/rehearse.mjs',
  ]);
  for (const filter of filters) {
    assert.ok(rehearsals.some(entry => entry.includes(filter)), `unknown rehearsal filter: ${filter}`);
  }
});

test('parseSmartCheckArgs handles flags and comma-separated files', () => {
  assert.deepEqual(parseSmartCheckArgs(['--base', 'dev', '--dry-run', '--fresh', '--all-engines', '--whole-machine', '--files', 'src/board/main.ts, docs/a.md']), {
    base: 'dev',
    dryRun: true,
    fresh: true,
    allEngines: true,
    wholeMachine: true,
    files: ['docs/a.md', 'src/board/main.ts'],
  });
  assert.throws(() => parseSmartCheckArgs(['--base']), /Missing value/);
  assert.throws(() => parseSmartCheckArgs(['--unknown']), /Unknown argument/);
});

test('docs-only changes skip typecheck, unit tests, build, browser checks, and classroom rehearsals', () => {
  const plan = planSmartCheck(repoRoot, ['docs/releasing.md', 'README.md']);
  assert.equal(plan.docsOnly, true);
  assert.equal(plan.diffCheck, true);
  assert.equal(plan.typecheck, false);
  assert.equal(plan.unit.mode, 'none');
  assert.equal(plan.build, false);
  assert.deepEqual(plan.browser.checks, []);
  assert.deepEqual(plan.classroom.filters, []);
});

test('unit test selection uses import graph and falls back to full npm test for shared infra', () => {
  const targeted = planSmartCheck(repoRoot, ['src/worksheets/ensemble.ts']);
  assert.equal(targeted.typecheck, true);
  assert.equal(targeted.unit.mode, 'targeted');
  assert.ok(targeted.unit.tests.includes('tests/worksheet-ensemble.test.ts'));
  assert.equal(targeted.build, true);
  assert.deepEqual(targeted.browser.engines, ['chromium']);
  assert.deepEqual(targeted.classroom.filters, []);

  const allEngines = planSmartCheck(repoRoot, ['src/worksheets/ensemble.ts'], { allEngines: true, fresh: true });
  assert.deepEqual(allEngines.browser.engines, ['chromium', 'firefox']);
  assert.equal(allEngines.browser.fresh, true);
  assert.equal(allEngines.classroom.fresh, true);

  assert.equal(planSmartCheck(repoRoot, ['package.json']).unit.mode, 'full');
  assert.equal(planSmartCheck(repoRoot, ['tests/tiny-dom.ts']).unit.mode, 'full');
});

test('a layout change also runs its closest checks in Firefox', () => {
  const many = Array.from({ length: 20 }, (_, i) => `c${i}.mjs`).concat('viewport-browser-check.mjs');
  assert.deepEqual(firefoxChecks(['src/shared/music/pitch.ts'], { checks: many, closest: ['c1.mjs'] }), []);
  assert.deepEqual(firefoxChecks(['src/board/dock.ts'], { checks: many, closest: ['c1.mjs'] }), ['c1.mjs']);
  assert.deepEqual(firefoxChecks(['src/board/styles.css'], { checks: ['a.mjs', 'b.mjs'], closest: [] }), ['a.mjs', 'b.mjs']);
  assert.deepEqual(firefoxChecks(['src/apps/tunotes/styles.css'], { checks: many, closest: [] }), ['viewport-browser-check.mjs']);
  // A computer without any saved results must choose well too.
  const store = join(tmpdir(), 'tuno-no-such-evidence');
  const inFirefox = file => firefoxChecks([file], planSmartCheck(repoRoot, [file], { store }).browser);
  assert.ok(inFirefox('src/board/styles.css').includes('board-timer-browser-check.mjs'), 'the check that caught the timer bar on dev');
  assert.ok(inFirefox('src/apps/tunotes/styles.css').length >= 5);
});

test('cold-cache fallback rules cover every major application area', () => {
  const emptyStore = mkdtempSync(join(tmpdir(), 'tuno-smart-empty-'));
  try {
    const cases = [
      ['src/apps/tunotes/ui/yard-guard-view.ts', 'yard-guard-browser-check.mjs'],
      ['src/apps/rhythm-walk/main.ts', 'rhythm-uil-browser-check.mjs'],
      ['src/apps/rhythm-craft/model.ts', 'rhythm-craft-browser-check.mjs'],
      ['src/board/main.ts', 'board-browser-check.mjs'],
      ['src/worksheets/pdf.ts', 'worksheets-browser-check.mjs'],
      ['src/apps/tunotes/ui/hot-dog-view.ts', 'arcade-fit-browser-check.mjs'],
      ['src/apps/rhythm-walk/counting-dock.ts', 'counting-corrections-browser-check.mjs'],
      ['src/watch/watch.ts', 'watch-browser-check.mjs'],
      ['src/watch/journeys/tug.ts', 'journeys-browser-check.mjs'],
      ['src/official/watch/rehearsal.ts', 'journeys-browser-check.mjs'],
      ['src/audio/metronome.ts', 'audio-render-check.mjs'],
      ['src/official/site/yard.ts', 'brand-browser-check.mjs'],
      ['src/shared/classroom/formats.ts', 'suite-browser-check.mjs'],
      ['src/distribution/offline.ts', 'offline-check.mjs'],
    ];
    for (const [file, expectedCheck] of cases) {
      const result = selectBrowserChecks(repoRoot, [file], { store: emptyStore });
      assert.ok(result.checks.includes(expectedCheck), `${file} should select ${expectedCheck}, got ${result.checks.join(', ')}`);
      assert.ok(result.sources.fallback.includes(expectedCheck), `${file} should use fallback`);
    }
  } finally {
    rmSync(emptyStore, { recursive: true, force: true });
  }
});

test('warm Evidence reverse index normalizes chunk names and ignores suite-sw background precaches', t => {
  const base = mkdtempSync(join(tmpdir(), 'tuno-smart-warm-'));
  const root = join(base, 'repo');
  const store = join(base, 'store');
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const write = (rel, content) => {
    const abs = join(root, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  };
  write('dist/build-meta.json', JSON.stringify({
    launcher: {
      outputs: {
        'dist/hosted/board/app.js': { inputs: { 'src/board/main.ts': {} } },
        'dist/hosted/notes/chunks/custom-AB12CD34.js': { inputs: { 'src/apps/tunotes/custom-widget.ts': {} } },
      },
    },
    apps: {},
  }));
  write(join('..', 'store', 'chromium-notes-ui-browser-check.mjs', '1.json'), JSON.stringify({
    check: 'chromium: notes-ui-browser-check.mjs',
    files: {
      'dist/hosted/suite-sw.js': 'hash',
      'dist/hosted/board/app.js': 'hash',
      'dist/hosted/notes/chunks/custom-ZZ99YY88.js': 'hash',
    },
  }));

  // Editing src/board/main.ts must NOT pull in notes-ui-browser-check.mjs through suite-sw.js precache!
  const board = selectBrowserChecks(root, ['src/board/main.ts'], { store });
  assert.equal(board.sources.evidence.includes('notes-ui-browser-check.mjs'), false);

  // Editing the custom lazy chunk input DOES match via normalized chunk path!
  const custom = selectBrowserChecks(root, ['src/apps/tunotes/custom-widget.ts'], { store });
  assert.equal(custom.sources.evidence.includes('notes-ui-browser-check.mjs'), true);
});

test('classroom rehearsals only trigger for classroom files and avoid unrelated edits', () => {
  assert.deepEqual(selectClassroomRehearsals(repoRoot, ['src/worksheets/pdf.ts']), []);
  assert.deepEqual(selectClassroomRehearsals(repoRoot, ['src/board/main.ts']), []);
  const worker = selectClassroomRehearsals(repoRoot, ['classroom/worker.js', 'src/shared/classroom/formats.ts']);
  assert.ok(worker.includes('submission-smoke.mjs'));
  assert.ok(worker.includes('entry-browser-test.mjs'));
  assert.equal(worker.includes('survival-bell-test.mjs'), false);
  assert.equal(worker.includes('mixed-version-rehearsal.mjs'), false);
});

test('shared music code used by the class server selects class rehearsals', () => {
  const selected = selectClassroomRehearsals(process.cwd(), ['src/music/counting/plan.ts']);
  for (const name of ['submission-smoke.mjs', 'refinement-test.mjs', 'class-actions-test.mjs']) assert.ok(selected.includes(name), name);
  assert.deepEqual(selectClassroomRehearsals(process.cwd(), ['src/worksheets/pdf.ts']), []);
});

test('the checks most specific to a change come first', () => {
  const broad = ['a', 'b', 'c', 'd'];
  assert.deepEqual(closestChecks([{ checks: broad }, { checks: ['c'] }, { checks: ['b'], weight: 2 }]), ['b', 'c']);
  assert.deepEqual(closestChecks([{ checks: broad }]), [], 'nothing stands out');
  assert.deepEqual(closestChecks([]), []);
  const { checks, closest } = selectBrowserChecks(repoRoot, ['scripts/drummer-browser-check.mjs', 'src/apps/rhythm-walk/main.ts'], { store: '/none' });
  assert.equal(closest[0], 'drummer-browser-check.mjs');
  assert.ok(closest.length <= 8 && closest.every(name => checks.includes(name)));
});

test('the checks of a changed part are added and go first', () => {
  const pick = file => selectBrowserChecks(repoRoot, [file], { store: '/none' });
  const tug = pick('src/apps/tunotes/ui/chromatic-tug.ts');
  assert.deepEqual(firstChecks(tug).slice(0, 3), ['tug-start-browser-check.mjs', 'tug-pull-browser-check.mjs', 'tug-contrast-browser-check.mjs']);
  assert.ok(tug.checks.includes('tug-start-browser-check.mjs') && tug.checks.includes('notes-challenge-browser-check.mjs'), 'other users of the rope are still checked');
  assert.equal(firstChecks(pick('src/shared/ui/controls.css'))[0], 'shared-controls-browser-check.mjs');
  // What only the parts add must not shorten the Firefox list of a small selection.
  const small = Array.from({ length: 12 }, (_, i) => `c${i}.mjs`);
  assert.equal(firefoxChecks(['src/styles.css'], { checks: [...small, 'extra.mjs'], closest: [], added: ['extra.mjs'] }).length, 13);
});
