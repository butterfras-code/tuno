import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { browserChecks } from '../scripts/browser-checks.mjs';
import { inventory } from '../scripts/watch-inventory.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { catalog } from '../src/watch/catalog.ts';
import { tour } from '../src/watch/library.ts';
import { lessons } from '../src/watch/lessons/catalog.ts';

const root = new URL('../', import.meta.url);

test('the inventory matches the catalog', async () => {
  assert.equal(await readFile(new URL('docs/watch-inventory.md', root), 'utf8'), inventory(), 'Run npm run watch:inventory');
});
test('every journey and lesson has one small picture', async () => {
  const folder = new URL('src/official/watch/thumbnails/', root);
  assert.deepEqual((await readdir(folder)).sort(), [...catalog, ...lessons, tour].map(item => item.id + '.webp').sort(), 'Run npm run watch:thumbnails');
  for (const { id } of [...catalog, ...lessons, tour]) {
    const file = new URL(id + '.webp', folder), bytes = await readFile(file);
    assert.equal(bytes.toString('latin1', 8, 12), 'WEBP');
    assert.ok((await stat(file)).size < 24_000, id + ' is small enough to load with the page');
  }
});
test('both browsers check the journeys and the player at known sizes', () => {
  for (const file of ['journeys-browser-check.mjs', 'watch-browser-check.mjs', 'lessons-browser-check.mjs']) {
    assert.deepEqual(browserChecks.find(item => item.file === file)?.engines, ['chromium', 'firefox']);
  }
  const known = viewportProfiles.map(item => item.id);
  for (const { id, viewports } of catalog) for (const name of viewports) assert.ok(known.includes(name), `${id}: ${name}`);
});
