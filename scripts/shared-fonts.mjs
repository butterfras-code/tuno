import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as esbuild from 'esbuild';

const root = new URL('../', import.meta.url);
const notice = name => readFile(new URL(`src/assets/fonts/${name}-OFL.txt`, root), 'utf8');
let built;

/**
 * One stylesheet holds the text fonts for every page. The font data stays inside it, and each
 * app.css imports it, so a page never paints or measures text before its fonts are there.
 * The name includes the content's hash: every app may keep and share a copy without checking it.
 */
export function sharedFonts() {
  return built ??= (async () => {
    const result = await esbuild.build({
      absWorkingDir: new URL('.', root).pathname, entryPoints: ['src/shared/ui/fonts.css'],
      bundle: true, minify: true, write: false, metafile: true, outdir: 'fonts',
      loader: { '.ttf': 'dataurl' }, legalComments: 'none',
    });
    // The Open Font License travels with the fonts, now that they are a file of their own.
    const css = `/*\n${(await Promise.all(['nunito', 'nunito-sans'].map(notice))).join('\n\n')}\n*/\n${result.outputFiles[0].text}`;
    const digest = createHash('sha256').update(css);
    const hash = digest.copy().digest('hex');
    return {
      path: `fonts/text-${hash.slice(0, 16)}.css`, css, sha256: hash,
      integrity: 'sha256-' + digest.digest('base64'), inputs: Object.keys(result.metafile.inputs),
    };
  })();
}

export async function writeSharedFonts(hosted) {
  const { path, css } = await sharedFonts();
  await mkdir(new URL('fonts/', hosted), { recursive: true });
  await writeFile(new URL(path, hosted), css);
}

/** Point a bundle's fonts.css import at the shared file. `base` leads to the site root. */
export const sharedFontsPlugin = base => ({
  name: 'shared-fonts',
  setup(build) {
    build.onResolve({ filter: /(^|[/\\])fonts\.css$/ }, async () => ({ path: base + (await sharedFonts()).path, external: true }));
  },
});

/** Start the fonts with the page's own stylesheet instead of after it. */
export const fontPreload = async base => `<link rel="preload" as="style" href="${base}${(await sharedFonts()).path}">`;

export async function addSharedFonts(worker, base) {
  const { path, integrity } = await sharedFonts();
  return worker.replace('__FONTS_PATH__', base + path).replace('__FONTS_INTEGRITY__', integrity);
}
