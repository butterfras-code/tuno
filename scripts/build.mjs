import { toolTitles } from '../src/shared/brand/names.ts';
import { brandDefines, brandPlugins, community, install, names } from './brand.mjs';
import { writeCommunitySource } from './community-source.mjs';
import { installResources } from './install-resources.ts';
import { browserBanner } from './browser-notices.mjs';
import { buildSuite } from './suite-build.mjs';
import { addSharedFonts, fontPreload, sharedFonts, sharedFontsPlugin, writeSharedFonts } from './shared-fonts.mjs';
import { deployment, tugIsOpen } from './chromatic-tug-switch.mjs';
import { turns } from '../src/watch/turns.ts';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as esbuild from 'esbuild';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dev = process.argv.includes('--dev');
const tugOpen = tugIsOpen(process.env, dev);
console.log('Building ' + (community ? 'community' : 'official') + ' edition');
console.log(`Chromatic Tug is ${tugOpen ? 'open' : 'closed'} (${deployment(process.env, dev)})`);
const hostedRoot = path.join(root, 'dist/hosted');
await rm(path.join(root, 'dist'), { recursive: true, force: true });
await mkdir(hostedRoot, { recursive: true });
const fonts = await sharedFonts();
await writeSharedFonts(new URL('../dist/hosted/', import.meta.url));

const packageInfo = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const apps = [
  { id: 'tuno', description: 'Local-first tuner, reference tones, and metronome.', entry: 'src/main.ts', template: 'src/index.html', directory: 'tune', excluded: [] },
  { id: 'tunotes', description: 'Note-reading companion · Technical preview.', entry: 'src/apps/tunotes/main.ts', template: 'src/apps/tunotes/index.html', directory: 'notes', excluded: [] },
  { id: 'rhythm', description: 'Rhythm and counting practice.', entry: 'src/apps/rhythm-walk/main.ts', template: 'src/apps/rhythm-walk/index.html', directory: 'rhythm', excluded: [] },
];
let revision = 'unknown';
let dirty = true;
try {
  revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  dirty = Boolean(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
} catch { /* Source archives may not have Git metadata. */ }
const sourceInputs = new Set(fonts.inputs);
const repository = 'https://github.com/butterfras-code/tuno';
const sourceUrl = community && !dev
  ? (dirty ? '/source.zip' : `/source-${revision}.zip`)
  : (/^[a-f0-9]{40}$/.test(revision) ? `${repository}/tree/${revision}` : repository);
const fontLicenses = (await Promise.all([
  readFile(path.join(root, 'src/assets/fonts/nunito-OFL.txt'), 'utf8'),
  readFile(path.join(root, 'src/assets/fonts/nunito-sans-OFL.txt'), 'utf8'),
])).join('\n\n');
// Every frame that Watch shows is cut off from the network. See src/watch/frame/isolate.ts for the rest.
const watchPolicy = `<meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'; media-src 'none'; worker-src 'none'">`;
// Pictures of the official characters stay with the official artwork.
const thumbnailFolder = 'src/official/watch/thumbnails';
const thumbnails = community ? [] : (await readdir(path.join(root, thumbnailFolder)).catch(() => [])).filter(name => name.endsWith('.webp')).sort();
const releases = {};
const metadata = {};
async function buildApp(app) {
  const hosted = path.join(hostedRoot, app.directory);
  await mkdir(hosted, { recursive: true });
  const { manifest, icons } = await installResources(app.id, app.description, install);
  const options = {
    absWorkingDir: root,
    entryPoints: { app: app.entry },
    bundle: true,
    loader: { '.svg': 'dataurl', '.webp': 'dataurl', '.ttf': 'dataurl', '.txt': 'text' },
    define: { ...brandDefines, CHROMATIC_TUG_OPEN: String(tugOpen), HOSTED_OFFLINE_ENABLED: String(!dev), FONT_LICENSES: JSON.stringify(fontLicenses) },
    format: 'esm',
    splitting: true,
    chunkNames: 'chunks/[name]-[hash]',
    platform: 'browser',
    target: 'es2022',
    outdir: hosted,
    minify: !dev,
    legalComments: 'inline',
    metafile: true,
    plugins: [sharedFontsPlugin('../'), ...brandPlugins, {
      name: 'distribution-html',
      setup(build) {
        build.onLoad({ filter: /[/\\]main\.ts$/ }, async (args) => ({
          contents: await readFile(args.path, 'utf8'),
          loader: 'ts',
          watchFiles: [path.join(root, app.template),
            ...(app.id === 'rhythm' ? [path.join(root, 'src/shared/audio/attacks/worklet.ts')] : []),
            ...(app.id === 'tuno' ? [
            'src/audio/metronome-worklet.ts', 'src/audio/metronome-renderer.ts', 'src/music/rhythm.ts',
          ].map(name => path.join(root, name)) : [])],
        }));
        build.onEnd(async (result) => {
          if (result.errors.length) return;
          const outputKeys = new Set(Object.keys(result.metafile.outputs));
          const appCssOutput = Object.entries(result.metafile.outputs).find(([name]) =>
            path.relative(hosted, path.resolve(root, name)).split(path.sep).join('/') === 'app.css')?.[1];
          const entryCssInputs = new Set(Object.keys(appCssOutput?.inputs ?? {}));
          const chunkNames = [];
          const sidecarCss = [];
          for (const [name, output] of Object.entries(result.metafile.outputs)) {
            const rel = path.relative(hosted, path.resolve(root, name)).split(path.sep).join('/');
            if (/^chunks\/[^/]+\.css$/.test(rel)) {
              const missing = Object.keys(output.inputs).filter(input => !entryCssInputs.has(input) && !/(^|[/\\])fonts\.css$/.test(input));
              if (missing.length) {
                throw new Error(`Lazy CSS chunk ${rel} contains styles missing from ${app.directory}/app.css: ${missing.join(', ')}`);
              }
              sidecarCss.push(rel);
              continue;
            }
            if (output.imports.some((resource) =>
              !resource.path.startsWith('data:')
              && resource.path !== '../' + fonts.path
              && !outputKeys.has(resource.path)
              && !/^\.{1,2}\/chunks\/[^/]+\.js$/.test(resource.path)
            )) {
              throw new Error(`Unbundled resource in ${name}`);
            }
            if (rel === 'app.js' || rel === 'app.css') continue;
            if (/^chunks\/[^/]+\.js$/.test(rel)) { chunkNames.push(rel); continue; }
            throw new Error(`Build does not yet handle ${name}`);
          }
          await Promise.all(sidecarCss.map(rel => rm(path.join(hosted, rel), { force: true })));
          chunkNames.sort();
          const [template, rawJs, css, ...chunkContents] = await Promise.all([
            readFile(path.join(root, app.template), 'utf8'),
            readFile(path.join(hosted, 'app.js'), 'utf8'),
            readFile(path.join(hosted, 'app.css'), 'utf8'),
            ...chunkNames.map(rel => readFile(path.join(hosted, rel), 'utf8')),
          ]);
          const js = browserBanner.js + '\n' + rawJs;
          const chunkResources = Object.fromEntries(chunkNames.map((rel, i) => [rel, chunkContents[i]]));
          const workerTemplate = await readFile(path.join(root, 'src/distribution/service-worker.js'), 'utf8');
          const worker = (await addSharedFonts(workerTemplate, '../')).replaceAll('__APP_ID__', app.id).replace('__EXCLUDED_PATHS__', JSON.stringify(app.excluded));
          const audioResources = {};
          if (app.id === 'tuno' || app.id === 'rhythm') {
            const entry = app.id === 'tuno' ? 'src/audio/metronome-worklet.ts' : 'src/shared/audio/attacks/worklet.ts';
            const worklet = await esbuild.build({ absWorkingDir: root, entryPoints: [entry],
              bundle: true, write: false, metafile: true, format: 'esm', platform: 'browser', target: 'es2022', minify: !dev });
            for (const file of Object.keys(worklet.metafile.inputs)) sourceInputs.add(file);
            audioResources[app.id === 'tuno' ? 'metronome-worklet.js' : 'attack-worklet.js'] = worklet.outputFiles[0].text;
          }
          const artwork = app.id === 'rhythm' && !community
            ? await readFile(path.join(root, 'src/official/shared/ui/dig/dig.webp')) : null;
          const version = createHash('sha256').update(artwork ?? '').update(template + js + css + chunkContents.join('') + worker + manifest + Object.values(audioResources).join('') + packageInfo.version + sourceUrl).update(icons['icon-192.png']).update(icons['icon-512.png']).digest('hex').slice(0, 16);
          const render = (styles, scripts) => template
            .replace(/<title>.*?<\/title>/, `<title>${app.id === 'tuno' ? toolTitles(names).tuner : install.apps[app.id].title}</title>`)
            .replace('{{name}}', install.apps[app.id].name)
            .replace('<!-- version -->', `<meta name="${app.id}-version" content="${version}"><meta name="${app.id}-release" content="${packageInfo.version}"><meta name="${app.id}-source" content="${sourceUrl}">`)
            .replace('<!-- styles -->', () => styles)
            .replace('<!-- scripts -->', () => scripts);
          const hostedHtml = render(await fontPreload('../') + '<link rel="stylesheet" href="./app.css">' + (!dev
            ? `<link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./icon-192.png">` : ''), '<script type="module" src="./app.js"></script>');
          const resources = { 'index.html': hostedHtml, 'app.js': js, 'app.css': css, ...chunkResources, ...audioResources,
            ...(artwork ? { 'dig.webp': artwork } : {}),
            ...(!dev ? { 'manifest.webmanifest': manifest, ...icons } : {}),
          };
          const integrity = Object.fromEntries(Object.entries(resources)
            .map(([name, contents]) => [name, 'sha256-' + createHash('sha256').update(contents).digest('base64')]));
          const workerSource = worker.replace('__BUILD_VERSION__', version).replace('__RESOURCE_INTEGRITY__', JSON.stringify(integrity));
          const allHosted = { ...resources, ...(!dev ? { 'sw.js': workerSource } : {}) };
          const checksums = Object.fromEntries(Object.entries(allHosted).map(([name, contents]) => [name, createHash('sha256').update(contents).digest('hex')]));
          await Promise.all([
            ...Object.entries(allHosted).map(async ([name, contents]) => {
              const target = path.join(hosted, name);
              await mkdir(path.dirname(target), { recursive: true });
              await writeFile(target, contents);
            }),
          ]);
          // Watch has a frame for each app.
          const watchFolder = path.join(hostedRoot, 'watch', app.directory);
          await mkdir(watchFolder, { recursive: true });
          const frame = render(await fontPreload('/') +
            watchPolicy +
            `<link rel="stylesheet" href="/${app.directory}/app.css"><link rel="stylesheet" href="../frame.css">`,
            '<script defer src="../frame.js"></script>');
          await writeFile(path.join(watchFolder, 'index.html'), frame);
          if (app.id === 'rhythm') {
            for (const route of ['rhythm-walk', 'count-writing']) {
              const legacy = path.join(hostedRoot, 'prototypes', route);
              await mkdir(legacy, { recursive: true });
              await writeFile(path.join(legacy, 'index.html'), hostedHtml.replaceAll('./app.', '/rhythm/app.').replaceAll('href="./', 'href="/rhythm/').replaceAll('href="../', 'href="/'));
            }
          }
          if (app.id === 'tuno') {
            const siteFiles = Object.fromEntries(await Promise.all([
              '_redirects', '_headers', '404.html', ...(!dev ? ['sw.js'] : []),
            ].map(async (name) => [name, await readFile(path.join(root, 'src/site', name))])));
            siteFiles['404.html'] = siteFiles['404.html'].toString().replaceAll('{{name}}', names.tuno);
            if (!dev) siteFiles['manifest.webmanifest'] = manifest;
            await Promise.all(Object.entries(siteFiles).map(([name, contents]) => writeFile(path.join(hostedRoot, name), contents)));
          }
          releases[app.id] = { edition: community ? 'community' : 'official', version: packageInfo.version, build: version, revision, dirty, checksums, hostedDirectory: app.directory };
          metadata[app.id] = result.metafile;
          await writeFile(path.join(root, 'dist/release.json'), JSON.stringify({ ...releases.tuno, chromaticTug: tugOpen, apps: releases, fonts: { path: fonts.path, sha256: fonts.sha256 } }, null, 2));
          if (dev) await buildSuite(true, sourceUrl, tugOpen, thumbnails);
          if (dev) await writeFile(path.join(root, 'dist/build-meta.json'), JSON.stringify({ ...metadata.tuno, apps: metadata }, null, 2));
        });
      },
    }],
  };

  if (dev) {
    const context = await esbuild.context(options);
    await context.rebuild();
    await context.watch();
    if (app.id === 'tuno') {
      const { port } = await context.serve({ servedir: hostedRoot, host: '127.0.0.1', port: Number(process.env.TUNO_DEV_PORT ?? 5173) });
      console.log(`Practice Tools: http://127.0.0.1:${port}/ — refresh after editing.`);
    }
    const shutdown = async () => { await context.dispose(); process.exit(0); };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } else {
    await esbuild.build(options);
  }
}
for (const app of apps) await buildApp(app);
const watch = {
  entryPoints: { watch: 'src/watch/watch.ts', 'watch-style': 'src/watch/watch.css', frame: 'src/watch/frame/frame.ts',
    'frame-style': 'src/watch/frame/frame.css', 'lesson/lesson': 'src/watch/lessons/lesson.ts', 'lesson/lesson-style': 'src/watch/lessons/lesson.css' },
  outdir: path.join(hostedRoot, 'watch'), bundle: true, write: false, loader: { '.svg': 'dataurl' },
  define: { ...brandDefines, CHROMATIC_TUG_OPEN: String(tugOpen), WATCH_TURNS: JSON.stringify(await turns()) }, metafile: true, minify: !dev,
  plugins: [sharedFontsPlugin('/'), ...brandPlugins, { name: 'watch-page', setup(build) {
    build.onEnd(async result => {
      if (result.errors.length) return;
      await mkdir(path.join(watch.outdir, 'board'), { recursive: true });
      await mkdir(path.join(watch.outdir, 'thumbnails'), { recursive: true });
      await mkdir(path.join(watch.outdir, 'lesson'), { recursive: true });
      // The script and the style of one page have the same name. Styles that a script brings along join the page's own.
      const named = Map.groupBy(result.outputFiles, file => file.path.replace('-style.css', '.css'));
      for (const [name, files] of named) await writeFile(name, files.sort((a, b) => b.path.length - a.path.length).map(file => file.text).join(''));
      const template = await readFile('src/watch/index.html', 'utf8');
      await writeFile(path.join(watch.outdir, 'index.html'), template
        .replace('<!-- fonts -->', await fontPreload('../'))
        .replaceAll('{{name}}', names.tunotes).replaceAll('{{rhythm}}', names.rhythm).replaceAll('{{suite}}', names.tuno));
      await writeFile(path.join(watch.outdir, 'lesson/index.html'), (await readFile('src/watch/lessons/index.html', 'utf8'))
        .replace('<!-- fonts -->', await fontPreload('/'))
        .replaceAll('{{name}}', names.tunotes).replaceAll('{{library}}', names.tutorials));
      await writeFile(path.join(watch.outdir, 'board/index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${names.board}</title>${watchPolicy}
${await fontPreload('/')}<link rel="stylesheet" href="/board/app.css"><link rel="stylesheet" href="../frame.css"></head><body><main></main><script defer src="../frame.js"></script></body></html>
`);
      for (const name of thumbnails) await writeFile(path.join(watch.outdir, 'thumbnails', name), await readFile(path.join(root, thumbnailFolder, name)));
    });
  } }],
};
const watchApps = {
  absWorkingDir: root,
  entryPoints: { 'notes-app': 'src/apps/tunotes/main.ts', 'rhythm-app': 'src/apps/rhythm-walk/main.ts',
    'tune-app': 'src/main.ts', 'board-app': 'src/board/main.ts' },
  outdir: path.join(hostedRoot, 'watch'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  loader: { '.svg': 'dataurl', '.webp': 'dataurl', '.ttf': 'dataurl', '.txt': 'text', '.css': 'empty' },
  define: { ...brandDefines, CHROMATIC_TUG_OPEN: String(tugOpen), HOSTED_OFFLINE_ENABLED: 'false', FONT_LICENSES: JSON.stringify(fontLicenses) },
  banner: browserBanner,
  legalComments: 'inline',
  minify: !dev,
  metafile: true,
  plugins: [...brandPlugins],
};
if (dev) {
  const context = await esbuild.context(watch);
  await context.rebuild();
  await context.watch();
  const appsContext = await esbuild.context(watchApps);
  await appsContext.rebuild();
  await appsContext.watch();
} else {
  const result = await esbuild.build(watch);
  const appsResult = await esbuild.build(watchApps);
  const checksums = {};
  for (const file of (await readdir(watch.outdir, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile())
    .map(entry => path.relative(watch.outdir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/')).sort()) {
    checksums[file] = createHash('sha256').update(await readFile(path.join(watch.outdir, file))).digest('hex');
  }
  const releaseFile = path.join(root, 'dist/release.json');
  const release = JSON.parse(await readFile(releaseFile, 'utf8'));
  await writeFile(releaseFile, JSON.stringify({ ...release, watch: { checksums } }, null, 2));
  for (const file of ['src/watch/index.html', 'src/watch/lessons/index.html', 'src/watch/turns.ts', ...thumbnails.map(name => `${thumbnailFolder}/${name}`)]) sourceInputs.add(file);
  for (const file of Object.keys(result.metafile.inputs)) sourceInputs.add(file);
  for (const file of Object.keys(appsResult.metafile.inputs)) sourceInputs.add(file);
}
// Direct-only diagnostics, outside installed apps, navigation and offline lists.
const lab = {
  entryPoints: { main: 'src/labs/mic/main.ts', worklet: 'src/shared/audio/attacks/worklet.ts' },
  outdir: path.join(hostedRoot, 'labs/mic'), bundle: true, format: 'esm',
  define: brandDefines, metafile: true, minify: !dev,
  plugins: [{ name: 'mic-page', setup(build) {
    build.onEnd(async () => {
      const template = await readFile('src/labs/mic/index.html');
      await writeFile(path.join(lab.outdir, 'index.html'), template);
    });
  } }],
};
if (dev) {
  const context = await esbuild.context(lab);
  await context.rebuild();
  await context.watch();
} else {
  const result = await esbuild.build(lab);
  sourceInputs.add('src/labs/mic/index.html');
  for (const file of Object.keys(result.metafile.inputs)) sourceInputs.add(file);
}
const launcher = await buildSuite(dev, sourceUrl, tugOpen, thumbnails);
if (!dev) await writeFile(path.join(root, 'dist/build-meta.json'), JSON.stringify({ ...metadata.tuno, apps: metadata, launcher }, null, 2));
if (community && !dev) {
  const worker = await esbuild.build({ entryPoints: ['classroom/worker.js'], bundle: true,
    write: false, metafile: true, format: 'esm', platform: 'browser', define: brandDefines });
  for (const graph of [launcher, worker.metafile, ...Object.values(metadata)]) {
    for (const file of Object.keys(graph.inputs)) sourceInputs.add(file);
  }
  await writeCommunitySource(hostedRoot, sourceInputs, apps, sourceUrl);
}
console.log('Hosted PWA builds passed.');
