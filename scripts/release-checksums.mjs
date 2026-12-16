import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

export async function verifyAppChecksums(id, directory, checksums) {
  const required = ['index.html', 'app.js', 'app.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'sw.js'];
  if (id === 'rhythm') required.push('attack-worklet.js');
  if (id === 'tuno') required.push('metronome-worklet.js');
  for (const name of required) {
    assert.ok(Object.hasOwn(checksums, name), `${id}: missing checksum for ${name}`);
  }
  for (const [name, expected] of Object.entries(checksums)) {
    const bytes = await readFile(new URL(name, directory));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, `${id}: ${name}`);
  }
}
