import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserChecks } from '../scripts/browser-checks.mjs';
import { claimsFor, isOwnFile, partsOf, validateParts } from '../scripts/parts.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);

test('every browser check names the parts it tests, and every part still has its files', () => {
  validateParts(browserChecks, files);
});

const list = { rope: { name: 'Rope', files: ['src/rope*'] }, timer: { name: 'Timer', own: ['src/timer/**'] }, button: { name: 'Button', shared: true, files: ['src/button.ts'] } };
const check = (file, ...parts) => ({ file, status: 'active', parts });
const entries = [check('both', 'timer', 'rope'), check('rope', 'rope'), check('timer', 'timer')];

test('a check without a part, an unknown part and a renamed file are refused', () => {
  const here = ['src/rope.ts', 'src/timer/a.ts', 'src/button.ts'];
  validateParts(entries, here, list);
  assert.throws(() => validateParts([...entries, check('new')], here, list), /Name the parts that new tests/);
  assert.throws(() => validateParts([...entries, check('new', 'bell')], here, list), /unknown part: bell/);
  assert.throws(() => validateParts(entries, here.slice(1), list), /rope lists files that do not exist/);
  assert.throws(() => validateParts(entries.slice(0, 2).map(entry => ({ ...entry, parts: ['rope'] })), here, list), /No browser check names the part timer/);
  validateParts([...entries, { file: 'old', status: 'retired' }], here, list);
});

test('the checks of the parts that changed most come first, and take turns', () => {
  assert.deepEqual(claimsFor(['src/rope.ts'], entries, list).checks, ['rope', 'both'], 'a check goes first for the part it names first');
  assert.deepEqual(claimsFor(['src/rope.ts', 'src/timer/a.ts', 'src/timer/b.ts'], entries, list).checks, ['both', 'rope', 'timer']);
  const { untested, unlisted } = claimsFor(['src/button.ts', 'src/new.ts'], entries, list);
  assert.deepEqual([untested, unlisted], [['button'], ['src/new.ts']]);
  assert.ok(isOwnFile('src/timer/a.ts', list) && !isOwnFile('src/rope.ts', list));
  assert.deepEqual(partsOf('src/apps/tunotes/ui/yard-guard-view.ts'), ['yard-guard']);
});
