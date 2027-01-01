import { build } from 'esbuild';

/** The page that shows every shared control by itself, as one HTML document. */
export async function specimenPage({ community = false } = {}) {
  const { outputFiles } = await build({
    entryPoints: ['scripts/controls/specimen.ts'], bundle: true, write: false,
    outdir: 'controls', loader: { '.ttf': 'dataurl' }, target: 'es2022',
    define: { COMMUNITY_BUILD: String(community) },
  });
  const file = ext => outputFiles.find(item => item.path.endsWith(ext)).text;
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '<title>Control reference</title><style>' + file('.css') + '</style><body><script>' + file('.js') + '</script></body></html>';
}
