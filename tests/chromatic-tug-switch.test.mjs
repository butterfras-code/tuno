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
