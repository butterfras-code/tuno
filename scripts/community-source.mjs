import { posix } from 'node:path';
import artwork from '../src/shared/brand/artwork.json' with { type: 'json' };
import { readFile, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';

export function communityDeclarations() {
  const archive = {};
  // TypeScript does not run esbuild plugins. Mirror the same module redirects
  // in the extracted project without including the official implementations.
  for (const [original, neutral] of Object.values(artwork.roles)) {
    if (!original.endsWith('.ts')) continue;
    const specifier = posix.relative(posix.dirname(original), 'shared/brand/community/' + neutral);
    archive['src/' + original.replace(/\.ts$/, '.d.ts')] =
      new TextEncoder().encode(`export * from '${specifier}';\n`);
  }
  return archive;
}

// Package the actual compiler inputs, plus non-bundled build inputs. Do not
// publish the worktree, local configuration, design references or credentials.
export async function writeCommunitySource(hostedRoot, inputs, apps, sourceUrl) {
  const files = new Set([
    'LICENSE.txt', 'ASSET-LICENSES.md', 'TRADEMARKS.md', 'README.md', '.nvmrc',
    'package.json', 'package-lock.json', 'tsconfig.json',
    'scripts/release-check.mjs', 'scripts/release-checksums.mjs',
    'scripts/build.mjs', 'scripts/suite-build.mjs', 'scripts/brand.mjs', 'scripts/chromatic-tug-switch.mjs',
    'scripts/browser-notices.mjs', 'scripts/shared-fonts.mjs', 'scripts/community-source.mjs', 'scripts/install-resources.ts',
    'src/assets/fonts/nunito-OFL.txt', 'src/assets/fonts/nunito-sans-OFL.txt',
    'src/assets.d.ts', 'src/shared/ui/uno-pose.ts', 'src/shared/brand/artwork.json', 'src/shared/brand/install.ts', 'src/shared/brand/community/install.svg',
    'src/shared/brand/community/icon-192.png', 'src/shared/brand/community/icon-512.png',
    'src/worksheets/index.html', 'src/site/index.html', 'src/watch/messages.ts', 'src/site/404.html', 'src/site/sw.js', 'src/site/_headers',
    'src/site/_redirects', 'src/distribution/service-worker.js',
    'src/shared/classroom/survival.ts', 'classroom/worker.js', 'classroom/hot-dog.js', 'classroom/package.json',
    'classroom/package-lock.json', 'classroom/wrangler.community.jsonc', 'classroom/README.md',
    'docs/architecture/branding.md', 'docs/licensing/asset-inventory.md', 'docs/dependencies.md',
    ...apps.map(app => app.template),
  ]);
  for (const file of inputs) {
    if (file.startsWith('src/official/')) throw Error('Official input in community archive: ' + file);
    if (file.startsWith('src/') && !file.includes('..')) files.add(file);
  }
  const archive = communityDeclarations();
  // Preserve package sources and notices for the bundled MIT libraries.
  for (const file of inputs) {
    if (/^node_modules\/(qrcode|dijkstrajs)\//.test(file) && !file.includes('..')) files.add(file);
  }
  files.add('node_modules/qrcode/license');
  files.add('node_modules/dijkstrajs/LICENSE.md');
  for (const file of files) {
    const destination = file.replace(/^node_modules\//, 'upstream/');
    archive[destination] = await readFile(new URL('../' + file, import.meta.url));
  }
  await writeFile(hostedRoot + sourceUrl, zipSync(archive));
}
