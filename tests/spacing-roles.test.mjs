import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baselineFile, countAll, plainSpacing } from '../scripts/spacing-lengths.mjs';

test('plain spacing lengths are told apart from roles, zero and fluid sizes', () => {
  assert.equal(plainSpacing('a { padding: 6px; margin: 0 auto; gap: var(--gap-sibling) }'), 1);
  assert.equal(plainSpacing('a { margin-block: 0 10px; padding-inline-start: .5rem; row-gap: 2vw }'), 2);
  assert.equal(plainSpacing('/* gap: 9px */ a { width: 9px; --gap: 9px; gap: var(--space-2) }'), 0);
});

test('no stylesheet gains plain spacing lengths', () => {
  const recorded = JSON.parse(readFileSync(baselineFile, 'utf8'));
  const grown = Object.entries(countAll()).filter(([file, count]) => count > (recorded[file] ?? 0))
    .map(([file, count]) => `${file}: ${recorded[file] ?? 0} -> ${count}`);
  assert.deepEqual(grown, [], 'Use a spacing role (docs/responsive-design.md#spacing-roles), or run node scripts/spacing-lengths.mjs --write and say why.');
});
