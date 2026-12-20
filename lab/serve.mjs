import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function serve(port = 4178) {
  const root = new URL('./', import.meta.url);
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('dashboard.ts', root))],
    bundle: true,
    write: false,
    platform: 'browser',
  });
  const files = new Map([
    ['/', ['text/html', await readFile(new URL('index.html', root))]],
    ['/lab.js', ['text/javascript', outputFiles[0].contents]],
    ['/lab.css', ['text/css', await readFile(new URL('lab.css', root))]],
  ]);
  const server = createServer((req, res) => {
    const file = files.get(req.url);
    if (!file) return res.writeHead(404).end();
    res
      .writeHead(200, {
        'Content-Type': file[0] + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; frame-ancestors 'none'",
      })
      .end(file[1]);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return server;
}
if (import.meta.main) {
  const server = await serve();
  console.log('tUno Classroom Lab · http://127.0.0.1:' + server.address().port + '/');
}
