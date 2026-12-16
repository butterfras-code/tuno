import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyAppChecksums } from '../scripts/release-checksums.mjs';

test('release integrity requires every app asset and verifies its shipped bytes', async t => {
  const root = await mkdtemp(join(tmpdir(), 'tuno-checksums-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = pathToFileURL(root + '/');
  const base = {};
  for (const name of ['index.html', 'app.js', 'app.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'sw.js', 'metronome-worklet.js', 'attack-worklet.js']) {
    await writeFile(new URL(name, directory), name);
    base[name] = createHash('sha256').update(name).digest('hex');
  }
  for (const id of ['tuno', 'tunotes', 'rhythm']) {
    const checksums = { ...base };
    if (id !== 'tuno') delete checksums['metronome-worklet.js'];
    if (id !== 'rhythm') delete checksums['attack-worklet.js'];
    await verifyAppChecksums(id, directory, checksums);
    for (const name of Object.keys(checksums)) {
      const incomplete = { ...checksums };
      delete incomplete[name];
      await assert.rejects(verifyAppChecksums(id, directory, incomplete), { message: `${id}: missing checksum for ${name}` });
    }
  }
  await writeFile(new URL('app.js', directory), 'changed');
  await assert.rejects(verifyAppChecksums('tunotes', directory, base), { code: 'ERR_ASSERTION', message: /^tunotes: app\.js/ });
});
