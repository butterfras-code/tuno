import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { browserParts } from '../scripts/browser-shard.mjs';
import { browserPlan } from '../scripts/browser-checks.mjs';
import { rehearsalParts, rehearsals } from '../classroom/rehearse.mjs';

const workflow = name => readFileSync(new URL('../.github/workflows/' + name, import.meta.url), 'utf8');
const jobs = text => [...text.slice(text.indexOf('\njobs:')).matchAll(/^ {2}([\w-]+):$/gm)].map(match => match[1]);
const keys = plan => plan.map(item => `${item.engine} ${item.file}`).sort();

test('the parts together are the whole browser matrix, once each', () => {
  for (const count of [2, 8, 12, 16]) {
    const parts = browserParts(count);
    assert.equal(parts.length, count);
    assert.deepEqual(keys(parts.flatMap(part => part.files.map(file => ({ engine: part.engine, file })))), keys(browserPlan()));
  }
});

test('a check without a recorded time still runs', () => {
  const plan = [...browserPlan(), { engine: 'chromium', file: 'brand-new-browser-check.mjs' }];
  assert.ok(browserParts(12, { plan }).some(part => part.engine === 'chromium' && part.files.includes('brand-new-browser-check.mjs')));
});

test('an uneven number of parts is refused', () => {
  for (const count of [0, 1, 11, 1.5, NaN]) assert.throws(() => browserParts(count), /multiple/);
});

test('the workflow starts every part', () => {
  const [, list] = workflow('tests.yml').match(/part: \[([\d, ]+)\]/);
  const parts = list.split(',').map(Number);
  assert.deepEqual(parts, parts.map((_, index) => index + 1));
  assert.ok(browserParts(parts.length).every(part => part.files.length));
});

test('the summary waits for every other job and counts them', () => {
  const text = workflow('tests.yml'), others = jobs(text).filter(job => job !== 'all-tests');
  assert.deepEqual(text.match(/needs: \[(.+)\]/)[1].split(', '), others);
  assert.match(text, new RegExp(`length == ${others.length} and`));
  assert.match(text, /name: All tests\n {4}if: always\(\)/);
});

test('pull request workflows hold no secrets and only read', () => {
  for (const name of ['tests.yml', 'class-rehearsals.yml']) {
    const text = workflow(name).replace(/#.*$/gm, '');
    assert.doesNotMatch(text, /pull_request_target|secrets|: write/);
    assert.match(text, /\npermissions:\n {2}contents: read\n/);
    // Outside text such as a title or branch name must not reach a shell command.
    assert.doesNotMatch(text, /run:.*\$\{\{/);
  }
});

test('the class server deploys only after its rehearsals', () => {
  assert.match(workflow('classroom-deploy.yml'), /\n {2}deploy:\n {4}needs: rehearse\n/);
});

test('every rehearsal exists and is listed once', () => {
  const folder = new URL('../classroom/', import.meta.url);
  assert.equal(new Set(rehearsals).size, rehearsals.length);
  for (const name of rehearsals) assert.ok(existsSync(new URL(name.split(' ')[0], folder)), name);
  // This one is run in its own named pieces, because it takes five minutes in one go.
  const file = 'continued-practice-browser-test.mjs', pieces = readFileSync(new URL(file, folder), 'utf8').matchAll(/if \(wants\('(\w+)'\)\)/g);
  assert.deepEqual(rehearsals.filter(name => name.startsWith(file)).sort(), [...pieces].map(match => `${file} ${match[1]}`).sort());
  // Left out: a load measurement of five full rooms that needs its own server on port 8894.
  const leftOut = ['capacity-test.mjs'];
  const files = readdirSync(folder).filter(file => file.endsWith('-test.mjs'));
  assert.deepEqual(files.filter(file => !rehearsals.some(name => name.split(' ')[0] === file)), leftOut);
});

test('the parts together are every rehearsal, once each', () => {
  for (const count of [1, 2, 3]) assert.deepEqual(rehearsalParts(count).flat().sort(), [...rehearsals].sort());
  const parts = workflow('class-rehearsals.yml').match(/part: \[([\d, ]+)\]/)[1].split(',').map(Number);
  assert.deepEqual(parts, parts.map((_, index) => index + 1));
});
