// This is a Workshop entry only, deliberately outside both distribution graphs.
// Build after dev:official. Local, unpublished studies are optional raster proofs.
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedFontsPlugin } from '../../scripts/shared-fonts.mjs';

const out = 'dist/hosted/studio/squirrels';
const source = new URL('./', import.meta.url);
const studies = process.env.TUNO_SQUIRREL_STUDIES;
const proofs = ['study-a.png', 'study-b.png'];
const compare = studies && proofs.every(name => existsSync(resolve(studies, name)));
await mkdir(out, { recursive: true });
for (const name of proofs) {
  if (compare) await copyFile(resolve(studies, name), out + '/' + name);
  else await rm(out + '/' + name, { force: true });
}
await build({
  entryPoints: [fileURLToPath(new URL('panel.js', source))], outdir: out,
  bundle: true, format: 'esm', target: 'es2022',
  // Use the existing Workshop motion switch. Production timers stay on real time.
  inject: [fileURLToPath(new URL('motion.js', source))],
  loader: { '.svg': 'dataurl' }, plugins: [sharedFontsPlugin('/')],
  define: { COMMUNITY_BUILD: 'false', LOCAL_STUDIES: String(!!compare) },
});
await writeFile(out + '/index.html', await readFile(new URL('index.html', source)));
console.log('Steph & Carl at http://127.0.0.1:' + (process.env.TUNO_DEV_PORT ?? '5173') + '/studio/squirrels/');
