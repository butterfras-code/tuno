import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { rehearsals } from '../classroom/rehearse.mjs';

test('every rehearsal exists and is listed once', () => {
  const folder = new URL('../classroom/', import.meta.url);
  assert.equal(new Set(rehearsals).size, rehearsals.length);
  for (const name of rehearsals) assert.ok(existsSync(new URL(name.split(' ')[0], folder)), name);
  // This one is run in its own named pieces, because it takes five minutes in one go.
  const file = 'continued-practice-browser-test.mjs', pieces = readFileSync(new URL(file, folder), 'utf8').matchAll(/if \(wants\('(\w+)'\)\)/g);
  assert.deepEqual(rehearsals.filter(name => name.startsWith(file)).sort(), [...pieces].map(match => `${file} ${match[1]}`).sort());
  // Left out: a load measurement of five full rooms that needs its own server on port 8894,
  // and a rehearsal that needs a build with Chromatic Tug open. The others use the ordinary build.
  const leftOut = ['capacity-test.mjs', 'tug-class-browser-test.mjs'];
  const files = readdirSync(folder).filter(file => file.endsWith('-test.mjs'));
  assert.deepEqual(files.filter(file => !rehearsals.some(name => name.split(' ')[0] === file)).sort(), leftOut);
});
