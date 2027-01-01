import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { format } from '../studio/commentary/format.mjs';
import { editor } from '../studio/commentary/serve.mjs';

const source = new URL('../src/official/watch/booth/commentary.json', import.meta.url);

test('the commentary file is written the way the editor writes it', async () => {
  const text = await readFile(source, 'utf8');
  assert.equal(format(JSON.parse(text)), text);
  const all = { 'a-b': { label: '“, ”', about: 'He said “{ "x", "y" }”.', takes: [{ before: { pace: .8, turns: [{ who: 'carl', says: 'A "b", {c}: 1,"d"', steph: 'cheer', carl: ['asleep', 'dry'], when: .75, extra: -.5 }, { who: 'steph' }] }, after: { turns: [] } }] } };
  const { welcome } = JSON.parse(text), slow = { welcome: { ...welcome, title: '"', pace: .8 } };
  assert.deepEqual(JSON.parse(format(slow)), slow);
  assert.deepEqual(JSON.parse(format(all)), { 'a-b': { ...all['a-b'], takes: [{ before: all['a-b'].takes[0].before }] } }, 'Whatever the words are');
});

test('the editor saves its one file, and only for itself', async context => {
  const folder = await mkdtemp(join(tmpdir(), 'commentary-')), file = join(folder, 'commentary.json');
  await copyFile(source, file);
  const server = editor({ file, names: ['127.0.0.1'] });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  context.after(async () => { server.closeAllConnections(); server.close(); await rm(folder, { recursive: true }); });
  const own = '127.0.0.1:' + server.address().port;
  const ask = (path, { method = 'GET', body, ...headers } = {}) => new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port: server.address().port, path, method, headers: { host: own, ...headers } }, async response => {
      let text = '';
      for await (const chunk of response) text += chunk;
      resolve({ status: response.statusCode, tag: response.headers.etag, text });
    }).on('error', reject).end(body);
  });
  const start = await ask('/commentary.json'), all = JSON.parse(start.text);
  all['yard-guard'].takes[0].before.turns[0].says = 'Something new!';
  const save = { method: 'PUT', body: JSON.stringify(all), origin: 'http://' + own, 'content-type': 'application/json', 'if-match': start.tag };
  const kept = async why => assert.equal(await readFile(file, 'utf8'), start.text, why);

  assert.equal((await ask('/commentary.json', { host: 'elsewhere.example' })).status, 403);
  assert.equal((await ask('/commentary.json', { ...save, host: 'elsewhere.example', origin: 'http://elsewhere.example' })).status, 403);
  assert.equal((await ask('/commentary.json', { ...save, origin: 'http://elsewhere.example' })).status, 403);
  assert.equal((await ask('/commentary.json', { ...save, 'content-type': 'text/plain' })).status, 403);
  assert.equal((await ask('/commentary.json', { ...save, body: '{' })).status, 422);
  assert.equal((await ask('/commentary.json', { ...save, body: '{"yard-guard":{}}' })).status, 422);
  assert.equal((await ask('/commentary.json', { ...save, body: JSON.stringify({ ...all, 'mutt-merge': { about: '', takes: [] } }) })).status, 422);
  assert.equal((await ask('/commentary.json', { ...save, 'if-match': 'older' })).status, 409);
  assert.equal((await ask('/../package.json')).status, 404);
  assert.equal((await ask('/other.json', save)).status, 405);
  await kept('None of those wrote anything');

  const done = await ask('/commentary.json', save);
  assert.equal(done.status, 200);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), all);
  assert.equal((await ask('/commentary.json')).tag, done.tag);
  assert.equal((await ask('/commentary.json', save)).status, 409, 'A second tab has to look first');
  await writeFile(file, start.text);
  assert.equal((await ask('/commentary.json')).tag, start.tag);
  assert.deepEqual(await readdir(folder), ['commentary.json']);
  // The page itself, as the browser gets it.
  assert.match((await ask('/')).text, /Commentary/);
  assert.match((await ask('/panel.js')).text, /planBreak|Down with Dogs/);
});
