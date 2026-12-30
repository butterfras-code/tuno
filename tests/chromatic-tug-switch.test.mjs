/** Chromatic Tug is open in every build. Only tuno.cc can be closed. */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as esbuild from 'esbuild';
import { deployment, tugIsOpen } from '../scripts/chromatic-tug-switch.mjs';

const pages = CF_PAGES_BRANCH => ({ CF_PAGES: '1', CF_PAGES_BRANCH });
test('Tug is open in every build, and the production switch closes only tuno.cc', () => {
  for (const [env, dev, name] of [[pages('main'), false, 'production'], [pages('dev'), false, 'beta'], [pages('feature/other'), false, 'preview'], [pages(undefined), false, 'preview'],
    [{}, false, 'local'], [{ CF_PAGES_BRANCH: 'main' }, false, 'local'], [{}, true, 'development']]) {
    assert.deepEqual([deployment(env, dev), tugIsOpen(env, dev)], [name, true], JSON.stringify(env));
    assert.equal(tugIsOpen(env, dev, false), name !== 'production', JSON.stringify(env));
  }
});
test('a build contains Tug and its result screen, and a closed one leaves them out', async () => {
  const contents = async open => {
    const { metafile } = await esbuild.build({ entryPoints: ['src/apps/tunotes/main.ts'], bundle: true, write: false, minify: true, metafile: true, format: 'iife', outdir: 'unused', target: 'es2022', logLevel: 'silent',
      loader: { '.svg': 'empty', '.ttf': 'empty', '.png': 'empty', '.webp': 'empty', '.txt': 'text' },
      define: { COMMUNITY_BUILD: 'false', HOSTED_OFFLINE_ENABLED: 'true', FONT_LICENSES: '""', CHROMATIC_TUG_OPEN: String(open) } });
    const app = Object.entries(metafile.outputs).find(([name]) => name.endsWith('.js'))[1];
    return ['chromatic-tug.ts', 'round-outro.ts', 'tug-scene.ts'].map(file => (app.inputs[`src/apps/tunotes/ui/${file}`]?.bytesInOutput ?? 0) > 0);
  };
  assert.deepEqual(await contents(true), [true, true, true]);
  assert.deepEqual(await contents(false), [false, false, false]);
});
test('the board loads Tug only when a teacher opens a range, and a closed build has none', async () => {
  const outputs = async open => (await esbuild.build({ entryPoints: { app: 'src/board/main.ts' }, bundle: true, write: false, minify: true, metafile: true, format: 'esm', splitting: true, outdir: 'unused', target: 'es2022', logLevel: 'silent',
    loader: { '.svg': 'empty', '.ttf': 'empty', '.png': 'empty', '.txt': 'text' },
    define: { COMMUNITY_BUILD: 'false', HOSTED_OFFLINE_ENABLED: 'true', FONT_LICENSES: '""', CHROMATIC_TUG_OPEN: String(open) } })).metafile.outputs;
  const holds = (output, file) => (output.inputs[`src/${file}`]?.bytesInOutput ?? 0) > 0;
  const tug = ['apps/tunotes/ui/chromatic-tug.ts', 'apps/tunotes/ui/tug-scene.ts', 'board/ticket-tug.ts'];
  const open = await outputs(true), first = new Set(), queue = [Object.keys(open).find(name => name.endsWith('app.js'))];
  while (queue.length) {
    const name = queue.pop();
    if (first.has(name)) continue;
    first.add(name);
    queue.push(...open[name].imports.filter(({ kind }) => kind === 'import-statement').map(({ path }) => path));
  }
  for (const file of tug) {
    assert(Object.values(open).some(output => holds(output, file)), file + ' is in the build');
    assert(![...first].some(name => holds(open[name], file)), file + ' waits for the teacher');
  }
  const closed = Object.values(await outputs(false));
  for (const file of tug) assert(!closed.some(output => holds(output, file)), file + ' is left out');
});
