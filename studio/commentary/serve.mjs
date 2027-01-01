// Steph and Carl's lines, with the real booth beside them. `npm run commentary`, then open the address it prints.
//
// Save writes src/official/watch/booth/commentary.json in this checkout and nothing else. The address is on this computer
// and on its Tailscale network, never on every interface. A page from anywhere else cannot save: see `allowed`.
import { createHash } from 'node:crypto';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { detectTailscaleIpv4 } from '../../scripts/verifyd/network.mjs';
import { problems } from '../../src/official/watch/booth/commentary.ts';
import { catalog } from '../../src/watch/catalog.ts';
import { format } from './format.mjs';

const here = name => fileURLToPath(new URL(name, import.meta.url));
const ids = catalog.map(journey => journey.id);
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** The page and its parts, built again whenever someone opens it. */
async function page() {
  const { outputFiles } = await build({
    entryPoints: [here('panel.js')], outdir: '/', write: false, bundle: true, format: 'esm', target: 'es2022', logLevel: 'silent',
    loader: { '.svg': 'dataurl', '.ttf': 'dataurl' }, define: { COMMUNITY_BUILD: 'false' },
  });
  return Object.fromEntries(outputFiles.map(file => [file.path, file.text]));
}

export function editor({ file, names }) {
  let parts = {};
  const host = name => name?.replace(/:\d+$/, '').toLowerCase();
  // Another name for this address, or another site's page, gets nothing. That also stops a page that points its own name here.
  const allowed = ({ headers }) => names.some(name => host(headers.host) === name || name === hostname().toLowerCase() && host(headers.host)?.startsWith(name + '.') && host(headers.host).endsWith('.ts.net'));
  return createServer(async (request, response) => {
    const send = (status, body, type = 'application/json', more = {}) => response.writeHead(status, {
      'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', ...more,
    }).end(typeof body === 'string' ? body : JSON.stringify(body));
    try {
      if (!allowed(request)) return send(403, { error: 'Open this at the address the command printed.' });
      const path = request.url.split('?')[0];
      if (path === '/commentary.json' && request.method === 'GET') {
        const text = await readFile(file, 'utf8');
        return send(200, text, 'application/json', { etag: digest(text) });
      }
      if (path === '/commentary.json' && request.method === 'PUT') {
        if (request.headers.origin !== `http://${request.headers.host}` || request.headers['content-type'] !== 'application/json') return send(403, { error: 'Only the editor itself can save.' });
        let body = '';
        for await (const chunk of request.setEncoding('utf8')) if ((body += chunk).length > 300_000) return send(413, { error: 'That is too much.' }, 'application/json', { connection: 'close' });
        let text;
        try {
          const all = JSON.parse(body), found = problems(all, ids);
          if (found.length) return send(422, { error: found[0], problems: found });
          text = format(all);
        } catch { return send(422, { error: 'That is not a commentary.' }); }
        if (request.headers['if-match'] !== digest(await readFile(file, 'utf8'))) return send(409, { error: 'The file has changed since you opened it.' });
        await writeFile(file + '.new', text);
        await rename(file + '.new', file);
        return send(200, text, 'application/json', { etag: digest(text) });
      }
      if (request.method !== 'GET') return send(405, { error: 'No.' });
      if (path === '/') { parts = await page(); return send(200, await readFile(here('index.html'), 'utf8'), 'text/html'); }
      if (parts[path]) return send(200, parts[path], path.endsWith('.css') ? 'text/css' : 'text/javascript');
      send(404, { error: 'Nothing here.' });
    } catch (error) { console.error(error); if (!response.headersSent) send(500, { error: error.message }); }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.TUNO_COMMENTARY_PORT ?? 5190), file = fileURLToPath(new URL('../../src/official/watch/booth/commentary.json', import.meta.url));
  const hosts = ['127.0.0.1'];
  try { hosts.push(detectTailscaleIpv4()); } catch { console.log('Tailscale is not running, so only this computer can open it.'); }
  for (const host of hosts) {
    const server = editor({ file, names: [...hosts, 'localhost', hostname().toLowerCase()] });
    server.on('error', error => { console.error(`Could not use ${host}:${port}: ${error.message}`); process.exitCode = 1; });
    server.listen(port, host, () => console.log(`Commentary: http://${host}:${port}/`));
  }
}
