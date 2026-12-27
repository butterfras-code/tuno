/** Where Chromatic Tug is open. It must be closed wherever the deployment is not known to be a safe one. */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as esbuild from 'esbuild';
import { deployment, tugIsOpen } from '../scripts/chromatic-tug-switch.mjs';

const pages = CF_PAGES_BRANCH => ({ CF_PAGES: '1', CF_PAGES_BRANCH });
test('Tug is open on tuno.cc, beta, its own preview and in development, and nowhere else', () => {
  assert.deepEqual([deployment(pages('main')), tugIsOpen(pages('main'))], ['production', true]);
  assert.deepEqual([deployment(pages('dev')), tugIsOpen(pages('dev'))], ['beta', true]);
  assert.deepEqual([deployment(pages('feature/tug-saving')), tugIsOpen(pages('feature/tug-saving'))], ['preview', true]);
  assert.equal(tugIsOpen(pages('feature/tunotes-tug-integration')), true);
  assert.deepEqual([deployment(pages('feature/watch-autoplay')), tugIsOpen(pages('feature/watch-autoplay'))], ['preview', true]);
  assert.deepEqual([deployment({}, true), tugIsOpen({}, true)], ['development', true]);
  for (const env of [{}, pages(undefined), pages(''), pages('feature/other'), pages('Dev'), pages('dev2'), pages('constructor'), { CF_PAGES_BRANCH: 'dev' }, { CF_PAGES: '0', CF_PAGES_BRANCH: 'dev' }, { ...pages('dev'), CF_PAGES: 'true' }])
    assert.deepEqual([deployment(env), tugIsOpen(env)], ['unknown', false], JSON.stringify(env));
});
test('production and beta builds contain Tug and its result screen, and a closed build leaves them out', async () => {
  const contents = async env => {
    const { metafile } = await esbuild.build({ entryPoints: ['src/apps/tunotes/main.ts'], bundle: true, write: false, minify: true, metafile: true, format: 'iife', outdir: 'unused', target: 'es2022', logLevel: 'silent',
      loader: { '.svg': 'empty', '.ttf': 'empty', '.png': 'empty', '.txt': 'text' },
      define: { COMMUNITY_BUILD: 'false', HOSTED_OFFLINE_ENABLED: 'true', FONT_LICENSES: '""', CHROMATIC_TUG_OPEN: String(tugIsOpen(env)) } });
    const app = Object.entries(metafile.outputs).find(([name]) => name.endsWith('.js'))[1];
    return ['chromatic-tug.ts', 'round-outro.ts', 'tug-scene.ts'].map(file => (app.inputs[`src/apps/tunotes/ui/${file}`]?.bytesInOutput ?? 0) > 0);
  };
  assert.deepEqual(await contents(pages('main')), [true, true, true]);
  assert.deepEqual(await contents(pages('dev')), [true, true, true]);
  assert.deepEqual(await contents({}), [false, false, false]);
});
