// Runs the real class server for each version, so Class Mode items can be tried in the guide.
// Each version needs class/<side>, which "review build --class" makes. The pages come from the review's own before/ and after/.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';
import { opener, plainHost, readJson, SHIM } from './server.mjs';

export async function classServers(folder, { hosts, ports, quiet = false }) {
  const children = [], servers = []; let stopping = false;
  for (const side of ['before', 'after']) {
    const cwd = join(folder, 'class', side, 'classroom'), wrangler = join(cwd, 'node_modules/.bin/wrangler'), port = ports[`class-${side}`], inner = port + 100;
    if (!existsSync(wrangler)) throw new Error(`Class items need the class server. Run: npm run review -- build <name> --${side} <commit> --class`);
    const child = spawn(wrangler, ['dev', '--ip', '127.0.0.1', '--port', String(inner), '--inspector-port', String(inner + 100), '--assets', join(folder, side), '--show-interactive-dev-session=false'],
      { cwd, stdio: ['ignore', quiet ? 'ignore' : 'inherit', 'inherit'], env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
    child.on('error', (error) => console.error(side, error.message)); child.on('exit', (code) => stopping || console.error(`The ${side} class server stopped (${code}).`));
    children.push(child);
    const page = (req, res) => {
      const plain = (status, body, type = 'text/plain') => res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
      if (!plainHost(req.headers.host)) return plain(403, 'Not allowed');
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/__review/open') {
        const item = readJson(join(folder, 'review.json')).items.find((i) => i.id === url.searchParams.get('item'));
        return item ? plain(200, opener(item), 'text/html; charset=utf-8') : plain(404, 'No such item');
      }
      // A saved offline copy would keep showing the last round.
      if (/\/(suite-sw|sw)\.js$/.test(url.pathname)) return plain(404, 'Not used in a review');
      const { 'accept-encoding': _, 'if-none-match': __, ...headers } = req.headers;
      const up = request({ host: '127.0.0.1', port: inner, path: req.url, method: req.method, headers }, (got) => {
        if (!got.headers['content-type']?.startsWith('text/html')) { res.writeHead(got.statusCode, got.headers); return got.pipe(res); }
        const parts = [];
        got.on('data', (d) => parts.push(d)).on('end', () => {
          const { 'content-length': _, etag: __, 'transfer-encoding': ___, ...rest } = got.headers;
          res.writeHead(got.statusCode, { ...rest, 'cache-control': 'no-store' }).end(Buffer.concat(parts).toString().replace(/<head[^>]*>/i, (tag) => tag + SHIM));
        });
      });
      up.on('error', () => (res.headersSent ? res.destroy() : plain(502, 'The class server is still starting. Try again in a moment.')));
      req.pipe(up);
    };
    const live = (req, socket, head) => {
      if (!plainHost(req.headers.host)) return socket.destroy();
      const up = connect(inner, '127.0.0.1', () => {
        const lines = [];
        for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
        up.write(`${req.method} ${req.url} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`); up.write(head);
        up.pipe(socket).pipe(up);
      });
      up.on('error', () => socket.destroy()); socket.on('error', () => up.destroy());
    };
    for (const host of hosts) servers.push(await new Promise((ok, no) => { const s = createServer(page).on('upgrade', live).once('error', no).listen(port, host, () => ok(s)); }));
  }
  return () => { stopping = true; for (const c of children) c.kill('SIGTERM'); for (const s of servers) { s.close(); s.closeAllConnections(); } };
}
