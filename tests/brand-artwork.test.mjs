import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';
import { replacement } from '../scripts/brand.mjs';
import artwork from '../src/shared/brand/artwork.json' with { type: 'json' };

test('each declared art role has a local source and a local community replacement', async () => {
  assert.equal(artwork.license, 'GPL-3.0-only');
  for (const [role, [official, neutral]] of Object.entries(artwork.roles)) {
    assert.equal(replacement(official), neutral, role);
    assert.ok((await stat('src/' + official)).isFile(), role);
    assert.ok((await stat('src/shared/brand/community/' + neutral)).isFile(), role);
  }
  assert.equal(replacement('assets/icons/flute.svg'), undefined);
  assert.equal(replacement('apps/rhythm-craft/art/pixel-engine.ts'), undefined);
});

test('the community classroom configuration has its own service and no official routes', async () => {
  const config = JSON.parse(await readFile('classroom/wrangler.community.jsonc', 'utf8'));
  assert.equal(config.define.COMMUNITY_BUILD, 'true');
  assert.equal(config.routes, undefined);
  assert.equal(config.env, undefined);
  assert.equal(config.durable_objects.bindings[0].name, 'ROOMS');
});
