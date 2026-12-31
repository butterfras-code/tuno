import { readFile } from 'node:fs/promises';
import { createServer, get } from 'node:http';
import { hostBuild, hostedFolder } from '../test-host.mjs';

/** The hosted build with the headers that Cloudflare sends with Watch, which decide what its frames may do. The test host leaves
 * headers out, and a browser distrusts a page whose answer was rewritten on the way, so a server in front of it adds them. */
export async function watchHost() {
  const headers = (await readFile(new URL('_headers', hostedFolder()), 'utf8')).split(/\n(?=\/)/)
    .find(rule => rule.startsWith('/watch/*')).split('\n').slice(1).filter(Boolean).map(line => line.trim().split(/:\s*(.*)/s).slice(0, 2));
  const host = await hostBuild();
  const front = createServer((request, response) => {
    const ask = get(new URL(request.url, host.url), { headers: request.headers }, answer => {
      if (request.url.startsWith('/watch/')) for (const [name, value] of headers) response.setHeader(name, value);
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    });
    ask.on('error', () => response.destroy());
  });
  await new Promise(done => front.listen(0, '127.0.0.1', done));
  return { origin: `http://127.0.0.1:${front.address().port}`, async close() { front.closeAllConnections(); front.close(); await host.close(); } };
}

/** What a viewer already has in this browser. */
export const saved = page => page.evaluate(async () => {
  const request = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const databases = {};
  for (const { name, version } of await indexedDB.databases()) {
    const db = await request(indexedDB.open(name)), stores = {};
    for (const store of db.objectStoreNames) {
      const rows = db.transaction(store).objectStore(store);
      stores[store] = await Promise.all([request(rows.getAllKeys()), request(rows.getAll())]);
    }
    databases[name] = { version, stores };
    db.close();
  }
  return { databases, local: { ...localStorage }, session: { ...sessionStorage } };
});
