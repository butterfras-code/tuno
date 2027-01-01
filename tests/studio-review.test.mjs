import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { listen } from '../studio/review/server.mjs';
import { folderOf, tailnet, unsent } from '../studio/review/review.mjs';

const base = (round = 1, more = {}) => ({ title: 'T', round, thread: 'th', before: { commit: 'a' }, after: { commit: 'b' }, items: [{ id: 'A-1', title: 'One', path: '/board/', questions: [{ id: 'q', ask: 'Which?', options: ['x', 'y'] }] }, { id: 'A-2', title: 'Two </script><b>', seed: { localStorage: { k: '</script>' } } }], ...more });
// Ports below 32768, where Linux does not hand out temporary ones, and another try when something else has one.
async function start(dir, deliver) {
  for (let tries = 1; ; tries++) {
    const port = 20000 + Math.floor(Math.random() * 12000);
    try { return { port, servers: await listen(dir, { port, deliver }) }; } catch (error) { if (error.code !== 'EADDRINUSE' || tries === 20) throw error; }
  }
}
async function setup(t, deliver = async () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'review-'));
  for (const s of ['before/board', 'after/board', 'shots']) mkdirSync(join(dir, s), { recursive: true });
  writeFileSync(join(dir, 'after/board/index.html'), '<html><head><title>x</title></head>hi'); writeFileSync(join(dir, 'after/sw.js'), 'x'); writeFileSync(join(dir, 'secret'), 's'); symlinkSync(join(dir, 'secret'), join(dir, 'after/leak'));
  const put = (r) => writeFileSync(join(dir, 'review.json'), JSON.stringify(r)); put(base());
  const { port, servers } = await start(dir, deliver);
  t.after(() => { servers.forEach((s) => { s.close(); s.closeAllConnections(); }); rmSync(dir, { recursive: true }); });
  const url = `http://127.0.0.1:${port}`;
  const post = (path, body, headers = {}) => fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: url, ...headers }, body: JSON.stringify(body) });
  return { dir, port, url, put, post, get: async () => (await fetch(url + '/api/review')).json() };
}
test('saves, sends to the thread and carries accepted work into the next round', async (t) => {
  const got = []; const g = await setup(t, async (thread, text) => got.push([thread, text]));
  assert.equal((await g.post('/api/item', { round: 1, id: 'A-1', verdict: 'accepted', note: 'nice', answers: { q: 'y', other: 'z' } })).status, 200);
  await g.post('/api/item', { round: 1, id: 'A-2', verdict: 'change', note: '' });
  assert.equal((await g.post('/api/send', { round: 1 })).status, 400, 'a change needs words');
  await g.post('/api/item', { round: 1, id: 'A-2', verdict: 'change', note: 'bigger\n## ACCEPTED' });
  assert.equal((await (await g.post('/api/send', { round: 1 })).json()).delivered, true);
  assert.equal(got[0][0], 'th'); assert.match(got[0][1], /A-1 · One\n\*\*ACCEPTED\*\*/); assert.match(got[0][1], /Which\? → y/); assert.match(got[0][1], /> bigger\n> ## ACCEPTED/); assert.match(got[0][1], /never approves a merge/);
  assert.match(readFileSync(join(g.dir, 'sent/round-1-1.md'), 'utf8'), /NEEDS CHANGES/);
  g.put(base(2)); let now = await g.get();
  assert.equal(now.feedback.items['A-1'].carried, 1); assert.equal(now.feedback.items['A-2'], undefined); assert.equal(now.earlier[1].items['A-2'].verdict, 'change');
  assert.equal(now.review.thread, undefined); assert.equal((await g.post('/api/general', { round: 1, general: 'old' })).status, 409);
  const third = base(3); third.items[0].again = true; g.put(third); now = await g.get(); assert.equal(now.feedback.items['A-1'], undefined);
});
test('keeps feedback when T3 does not answer', async (t) => {
  const g = await setup(t, async () => { throw new Error('T3 is closed'); }), got = await (await g.post('/api/send', { round: 1 })).json();
  assert.equal(got.delivered, false); assert.equal(got.problem, 'T3 is closed'); assert.match(got.markdown, /NOT REVIEWED YET/);
});
test('refuses other pages, odd input and files outside the review', async (t) => {
  const g = await setup(t), after = `http://127.0.0.1:${g.port + 2}`;
  assert.equal((await g.post('/api/item', { round: 1, id: 'A-1', verdict: 'accepted', note: '' }, { origin: after })).status, 403);
  assert.equal((await g.post('/api/item', { round: 1, id: 'A-1', verdict: 'merged', note: '' })).status, 400);
  assert.equal((await g.post('/api/item', { round: 1, id: 'nope', verdict: 'accepted', note: '' })).status, 400);
  assert.equal((await fetch(after + '/leak')).status, 404); assert.equal((await fetch(after + '/%2e%2e%2fsecret')).status, 404); assert.equal((await fetch(after + '/sw.js')).status, 404);
  assert.match(await (await fetch(after + '/board/')).text(), /<head><script>if\(!crypto/);
  const page = await (await fetch(after + '/__review/open?item=A-2')).text(); assert.equal(page.match(/<\/script>/g).length, 2, 'a sample cannot end the script early');
});
test('knows when answers have not been sent', async (t) => {
  const g = await setup(t); await g.get(); assert.equal(unsent(g.dir), false, 'opening the guide is not an answer');
  await g.post('/api/item', { round: 1, id: 'A-1', verdict: 'accepted', note: '', answers: {} }); assert.equal(unsent(g.dir), true);
  await g.post('/api/send', { round: 1 }); assert.equal(unsent(g.dir), false);
  await g.post('/api/general', { round: 1, general: 'one more thing' }); assert.equal(unsent(g.dir), true);
  await g.post('/api/send', { round: 1 }); g.put(base(2)); await g.get(); assert.equal(unsent(g.dir), false, 'carried answers were sent before');
});
test('keeps pasted screenshots with the answer and names them in the feedback', async (t) => {
  const got = [], g = await setup(t, async (_, text) => got.push(text)), png = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG\r\n\x1a\n rest')]);
  const add = (body, headers = {}) => fetch(g.url + '/api/picture', { method: 'POST', headers: { 'content-type': 'image/png', origin: g.url, ...headers }, body });
  assert.equal((await add(png, { origin: `http://127.0.0.1:${g.port + 2}` })).status, 403); assert.equal((await add('<script>')).status, 400);
  const { name } = await (await add(png)).json();
  assert.deepEqual(Buffer.from(await (await fetch(`${g.url}/pasted/${name}`)).arrayBuffer()), png);
  await g.post('/api/item', { round: 1, id: 'A-1', verdict: 'change', note: '', pictures: [name, '../secret', 'gone.png'] });
  assert.deepEqual((await g.get()).feedback.items['A-1'].pictures, [name]);
  await g.post('/api/item', { round: 1, id: 'A-1', verdict: 'change', note: '' }); assert.deepEqual((await g.get()).feedback.items['A-1'].pictures, [name], 'a page opened before this existed keeps them');
  assert.equal((await g.post('/api/send', { round: 1 })).status, 200, 'a picture can say what to change'); assert.ok(got[0].includes(`- Screenshot: ${join(g.dir, 'pasted', name)}`));
  assert.equal(unsent(g.dir), false); await g.post('/api/general', { round: 1, general: '', pictures: [name] }); assert.equal(unsent(g.dir), true);
  await g.post('/api/send', { round: 1 }); assert.match(got[1], /## Anything else\n\n- Screenshot: /); assert.equal(unsent(g.dir), false);
});
test('downloads the pictures on screen as a zip', async (t) => {
  const g = await setup(t), r = base(); r.items[0].shots = [{ label: 'Phone · Über', before: 'a.png', after: 'b.png' }, { after: 'c.mp4' }, { after: '../secret' }];
  for (const n of ['a.png', 'b.png', 'c.mp4']) writeFileSync(join(g.dir, 'shots', n), n.repeat(300)); g.put(r);
  const names = async (view) => {
    const got = await fetch(`${g.url}/shots.zip?item=A-1&view=${view}`), file = join(g.dir, view + '.zip'); writeFileSync(file, Buffer.from(await got.arrayBuffer()));
    assert.match(got.headers.get('content-disposition'), /filename="a-1-round-1/);
    return execFileSync('python3', ['-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print("\\n".join(i.filename+" "+z.read(i)[:5].decode() for i in z.infolist()))', file], { encoding: 'utf8' }).trim().split('\n');
  };
  assert.deepEqual(await names('both'), ['01-phone-ber-before.png a.png', '01-phone-ber-after.png b.png', '02-after.mp4 c.mp4']);
  assert.deepEqual(await names('before'), ['01-phone-ber-before.png a.png']);
  assert.equal((await fetch(`${g.url}/shots.zip?item=A-2`)).status, 404);
});
test('class items open on the class servers, and reviews stay out of the public folder', async (t) => {
  const g = await setup(t), r = base(); r.items[0].live = true; g.put(r);
  assert.deepEqual((await g.get()).review.items[0].live.after, { port: g.port + 4, path: '/__review/open?item=A-1' });
  const old = process.env.TUNO_REVIEW_HOME; t.after(() => { if (old === undefined) delete process.env.TUNO_REVIEW_HOME; else process.env.TUNO_REVIEW_HOME = old; });
  process.env.TUNO_REVIEW_HOME = join(import.meta.dirname, '../reviews'); assert.throws(() => folderOf('clock'), /outside the tUno folder/);
  process.env.TUNO_REVIEW_HOME = g.dir; assert.equal(folderOf('clock'), join(g.dir, 'clock')); assert.throws(() => folderOf('../x'), /small letters/);
  assert.equal(tailnet({ lo: [{ family: 'IPv4', address: '127.0.0.1' }], a: [{ family: 'IPv4', address: '100.20.1.1' }], b: [{ family: 'IPv4', address: '100.101.2.3' }] }), '100.101.2.3');
});
test('starts nothing when one of its ports is taken', async (t) => {
  // The third port is the running guide's, so the first two start and have to be closed again.
  const g = await setup(t), port = g.port - 2;
  await assert.rejects(listen(g.dir, { port, deliver: async () => {} }), { code: 'EADDRINUSE' });
  for (const p of [port, port + 1]) await assert.rejects(fetch(`http://127.0.0.1:${p}/`), `${p} was closed again`);
});
