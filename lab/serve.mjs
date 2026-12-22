import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Fix malformed eye-highlight radii in the local copy only. Keep the supplied
// fill and make the ellipse circular using its horizontal radius.
const localEyes = {
  name: 'local-ollie',
  setup(b) {
    b.onLoad({ filter: /ollie-.*\.svg$/ }, async (args) => ({
      contents: (await readFile(args.path, 'utf8')).replaceAll(
        /rx="([0-9.]+)" ry="#fff" fill="undefined"/g,
        'rx="$1" ry="$1" fill="#fff"',
      ),
      loader: args.with.type === 'text' ? 'text' : 'dataurl',
    }));
  },
};
export async function serve(port = 4178) {
  const root = new URL('./', import.meta.url);
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('dashboard.ts', root))],
    loader: { '.svg': 'dataurl' },
    plugins: [localEyes],
    bundle: true,
    write: false,
    platform: 'browser',
  });
  const studio = await build({
    entryPoints: [fileURLToPath(new URL('studio.ts', root))],
    bundle: true,
    write: false,
    platform: 'browser',
    loader: { '.svg': 'dataurl' },
    plugins: [localEyes],
  });
  const student = await build({
    entryPoints: [fileURLToPath(new URL('student.ts', root))],
    bundle: true,
    write: false,
    outdir: 'out',
    loader: {
      '.svg': 'dataurl',
      '.ttf': 'dataurl',
      '.woff2': 'dataurl',
      '.png': 'dataurl',
      '.webp': 'dataurl',
    },
    plugins: [
      localEyes,
      {
        name: 'local-practice-device',
        setup(b) {
          b.onResolve({ filter: /engine\/doghouse\.ts$/ }, (args) =>
            args.importer.replaceAll('\\', '/').endsWith('/ui/doghouse.ts')
              ? { path: 'device', namespace: 'lab' }
              : undefined,
          );
          b.onLoad({ filter: /^device$/, namespace: 'lab' }, () => ({
            contents: 'export class Doghouse { constructor(){return window.practiceGame()} }',
          }));
        },
      },
    ],
  });
  const device =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relay seat</title><link rel="stylesheet" href="/student.css"><body><div id="app"><main class="notes-home"></main></div><script src="/student.js"></script></body></html>';
  const files = new Map([
    ['/student', ['text/html', device]],
    [
      '/stage',
      ['text/html', device.replace('<body>', '<link rel="stylesheet" href="/studio-views.css"><body>')],
    ],
    ['/studio-views.css', ['text/css', await readFile(new URL('studio-views.css', root))]],
    ...student.outputFiles.map((f) =>
      f.path.endsWith('.js')
        ? ['/student.js', ['text/javascript', f.contents]]
        : ['/student.css', ['text/css', f.contents]],
    ),
    ['/studio', ['text/html', await readFile(new URL('studio.html', root))]],
    ['/studio.js', ['text/javascript', studio.outputFiles[0].contents]],
    ['/studio.css', ['text/css', await readFile(new URL('studio.css', root))]],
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
          "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; font-src 'self' data:; img-src 'self' data:; frame-ancestors 'self'; object-src 'none'; form-action 'none'",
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
