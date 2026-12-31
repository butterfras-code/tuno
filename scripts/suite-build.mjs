import { toolTitles } from '../src/shared/brand/names.ts';
import { brandDefines, brandPlugins, community, names as labels } from './brand.mjs';
import { browserBanner } from './browser-notices.mjs';
import { addSharedFonts, fontPreload, sharedFontsPlugin } from './shared-fonts.mjs';
import * as esbuild from 'esbuild';
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const out = new URL('../dist/hosted/', import.meta.url);
let launcherContexts;
async function writeLauncher(dev, sourceUrl) {
  const template = await readFile(new URL('../src/site/index.html', import.meta.url), 'utf8');
  const launcher = template
    .replace('{{suite}}', community ? labels.suite : labels.tuno + ' — ' + labels.suite)
    .replace('<head>', `<head><meta name="tuno-source" content="${sourceUrl}">`)
    .replace('<link rel="manifest" href="/manifest.webmanifest">', dev ? '' : '<link rel="manifest" href="/manifest.webmanifest">').replace('<!-- styles -->', await fontPreload('/') + '<link rel="stylesheet" href="/launcher.css">').replace('<!-- scripts -->', '<script type="module" src="/launcher.js"></script>');
  await writeFile(new URL('index.html', out), launcher);
  await mkdir(new URL('resources/worksheets/', out), { recursive: true });
  await writeFile(new URL('resources/worksheets/index.html', out), (await readFile(new URL('../src/worksheets/index.html', import.meta.url), 'utf8')).replaceAll('{{suite}}', labels.tuno));
  for (const path of ['class/','join/']) {
    await mkdir(new URL(path,out), {recursive:true});
    await writeFile(new URL(path+'index.html',out),launcher);
  }
  const board = launcher.replaceAll('/launcher.', '/board/app.')
    .replace(/<title>.*?<\/title>/, `<title>${labels.board.replaceAll('&', '&amp;')} — Classroom Display</title>`);
  await mkdir(new URL('board/', out), { recursive: true });
  await writeFile(new URL('board/index.html', out), board);
  await mkdir(new URL('arcade/', out), { recursive: true });
  const arcade = launcher.replace('<main>', '<main data-page="arcade">')
    .replace(/<title>.*?<\/title>/, `<title>${labels.arcade} — ${labels.tuno} Arcade</title>`);
  await writeFile(new URL('arcade/index.html', out), arcade);
  const hub = launcher.replace('<main>', '<main data-page="resources">')
    .replace(/<title>.*?<\/title>/, `<title>Teacher Resources — ${labels.tuno}</title>`);
  await writeFile(new URL('resources/index.html', out), hub);
  await mkdir(new URL('learn/', out), { recursive: true });
  await writeFile(new URL('learn/index.html', out), launcher.replace('<main>', '<main data-page="learn">')
    .replace(/<title>.*?<\/title>/, `<title>${labels.tutorials} — ${labels.tuno}</title>`));
  if (!community) {
    const licenses = ['pdf-lib/LICENSE.md', '@pdf-lib/standard-fonts/LICENSE.md', '@pdf-lib/upng/LICENSE',
      'pako/LICENSE', 'tslib/LICENSE.txt', 'tslib/CopyrightNotice.txt'];
    const notices = await Promise.all(licenses.map(async name =>
      name + '\n' + await readFile(new URL('../node_modules/' + name, import.meta.url), 'utf8')));
    await esbuild.build({
      entryPoints: ['src/site/packet.ts'], outfile: new URL('resources/packet.js', out).pathname,
      format: 'esm', bundle: true, minify: !dev, target: 'es2022',
      banner: { js: notices.join('\n').replace(/^/gm, '// ') },
    });
    const source = new URL('../src/official/resources/', import.meta.url);
    const inventory = JSON.parse(await readFile(new URL('inventory.json', source), 'utf8'));
    const catalog = [{ id: 'coloring', title: 'Coloring Pages', ...inventory }];
    const html = hub.replace('<title>Teacher Resources', '<title>Coloring Pages')
      .replace('</main>', () => `</main><script type="application/json" id="collections">${JSON.stringify(catalog).replaceAll('<', '\\u003c')}</script>`);
    const files = [inventory.packet, ...inventory.items.flatMap(item => [item.pdf, item.preview, item.thumbnail])];
    await Promise.all(files.map(file =>
      cp(new URL('coloring/' + file, source), new URL('resources/coloring/' + file, out))));
    await writeFile(new URL('resources/coloring/index.html', out), html);
  }
}

async function verifyAndStripSidecarCss(metafile) {
  if (!metafile?.outputs) return;
  const outputs = metafile.outputs;
  const entries = Object.entries(outputs).filter(([name]) => /(?:^|\/)(?:launcher|board\/app|resources\/worksheets\/app)\.js$/.test(name));
  const entryCss = new Map();
  for (const [entryPath, info] of entries) {
    const cssPath = info.cssBundle;
    entryCss.set(entryPath, new Set(Object.keys((cssPath && outputs[cssPath]?.inputs) ?? {})));
  }
  const reachableByEntry = new Map();
  for (const [entryPath] of entries) {
    const seen = new Set();
    const queue = [entryPath];
    while (queue.length) {
      const key = queue.shift();
      if (seen.has(key)) continue;
      seen.add(key);
      for (const imp of outputs[key]?.imports ?? []) {
        if (outputs[imp.path] && !seen.has(imp.path)) queue.push(imp.path);
      }
    }
    reachableByEntry.set(entryPath, seen);
  }
  const sidecars = Object.entries(outputs).filter(([name]) => /(?:^|\/)chunks\/[^/]+\.css$/.test(name));
  for (const [cssKey, cssInfo] of sidecars) {
    const owners = Object.entries(outputs)
      .filter(([, jsInfo]) => jsInfo.cssBundle === cssKey)
      .map(([jsKey]) => jsKey);
    for (const [entryPath, seen] of reachableByEntry) {
      if (!owners.some(owner => seen.has(owner))) continue;
      const have = entryCss.get(entryPath);
      const missing = Object.keys(cssInfo.inputs ?? {}).filter(input => !have.has(input) && !/(^|[/\\])fonts\.css$/.test(input));
      if (missing.length) {
        throw new Error(`Lazy CSS chunk ${cssKey} contains styles missing from ${entryPath} CSS bundle: ${missing.join(', ')}`);
      }
    }
    await rm(path.resolve(cssKey), { force: true });
  }
}

/** Static directory entries work on Pages, ordinary hosts, refresh and bookmarks. */
export async function buildSuite(dev, sourceUrl, tugOpen = false, thumbnails = []) {
  const sharedOptions = {
    bundle: true, outdir: out.pathname,
    loader: { '.png': 'dataurl', '.svg': 'dataurl', '.ttf': 'dataurl', '.txt': 'text' },
    format: 'esm', target: 'es2022', minify: !dev, metafile: true,
    define: { ...brandDefines, HOSTED_OFFLINE_ENABLED: String(!dev), CHROMATIC_TUG_OPEN: String(tugOpen),
      LESSON_COVERS: JSON.stringify(thumbnails.filter(name => name.endsWith('.cover.webp'))) },
  };
  const prependBanner = async rel => {
    const target = new URL(rel, out);
    const src = await readFile(target, 'utf8');
    if (!src.startsWith(browserBanner.js)) await writeFile(target, browserBanner.js + '\n' + src);
  };
  const launcherOptions = {
    ...sharedOptions,
    entryPoints: { launcher: 'src/site/main.ts' },
    splitting: true, chunkNames: 'chunks/[name]-[hash]',
    plugins: [sharedFontsPlugin('/'), ...brandPlugins, { name: 'launcher-html', setup(build) {
      build.onLoad({ filter: /site[/\\]main\.ts$/ }, async args => ({
        contents: await readFile(args.path, 'utf8'), loader: 'ts',
        watchFiles: [new URL('../src/worksheets/index.html', import.meta.url).pathname, new URL('../src/site/index.html', import.meta.url).pathname],
      }));
      build.onEnd(async result => {
        if (!result.errors.length) {
          await prependBanner('launcher.js');
          await verifyAndStripSidecarCss(result.metafile);
          await writeLauncher(dev, sourceUrl);
        }
      });
    } }],
  };
  const boardOptions = {
    ...sharedOptions,
    entryPoints: { 'board/app': 'src/board/main.ts' },
    // The note editor for Entry Ticket loads when a teacher opens it.
    splitting: true, chunkNames: 'chunks/[name]-[hash]',
    plugins: [sharedFontsPlugin('/'), ...brandPlugins, { name: 'board-banner', setup(build) {
      build.onEnd(async result => {
        if (!result.errors.length) {
          await prependBanner('board/app.js');
          await verifyAndStripSidecarCss(result.metafile);
        }
      });
    } }],
  };
  const worksheetsOptions = {
    ...sharedOptions,
    entryPoints: { 'resources/worksheets/app': 'src/worksheets/main.ts' },
    splitting: false,
    plugins: [sharedFontsPlugin('/'), ...brandPlugins, { name: 'worksheets-banner', setup(build) {
      build.onEnd(async result => {
        if (!result.errors.length) await prependBanner('resources/worksheets/app.js');
      });
    } }],
  };
  let graph;
  if (dev) {
    if (!launcherContexts) {
      launcherContexts = await Promise.all([launcherOptions, boardOptions, worksheetsOptions].map(opt => esbuild.context(opt)));
      await Promise.all(launcherContexts.map(ctx => ctx.watch()));
      const disposeAll = () => { for (const ctx of launcherContexts) void ctx.dispose(); };
      process.on('SIGINT', disposeAll);
      process.on('SIGTERM', disposeAll);
    }
    await Promise.all(launcherContexts.map(ctx => ctx.rebuild()));
  } else {
    const [launcherRes, boardRes, worksheetsRes] = await Promise.all([
      esbuild.build(launcherOptions),
      esbuild.build(boardOptions),
      esbuild.build(worksheetsOptions),
    ]);
    graph = {
      inputs: { ...launcherRes.metafile.inputs, ...boardRes.metafile.inputs, ...worksheetsRes.metafile.inputs },
      outputs: { ...launcherRes.metafile.outputs, ...boardRes.metafile.outputs, ...worksheetsRes.metafile.outputs },
    };
  }
  const launcher = await readFile(new URL('index.html', out), 'utf8');
  const arcade = await readFile(new URL('arcade/index.html', out), 'utf8');
  const tune = await readFile(new URL('tune/index.html', out), 'utf8');
  const tuneHtml = tune.replaceAll('href="./', 'href="/tune/').replaceAll('src="./', 'src="/tune/').replaceAll('content="./', 'content="/tune/');
  const boardFiles = ['board/index.html', 'board/app.js', 'board/app.css'];
  // Collect chunks reachable from the launcher and the board (worksheets build without splitting).
  const suiteChunks = [];
  if (graph?.outputs) {
    const visited = new Set();
    const queue = Object.keys(graph.outputs).filter(k => /(?:^|\/)(?:launcher|board\/app)\.js$/.test(k));
    while (queue.length) {
      const key = queue.shift();
      if (visited.has(key)) continue;
      visited.add(key);
      for (const imp of graph.outputs[key]?.imports ?? []) {
        if (!graph.outputs[imp.path] || visited.has(imp.path)) continue;
        if (/(?:^|\/)chunks\/[^/]+\.js$/.test(imp.path)) {
          suiteChunks.push(imp.path.slice(imp.path.lastIndexOf('chunks/')));
          queue.push(imp.path);
        }
      }
    }
    suiteChunks.sort();
  }
  const suiteAssets = [...boardFiles, ...suiteChunks, 'rhythm/index.html', 'rhythm/app.js', 'rhythm/app.css', 'rhythm/attack-worklet.js'];
  const suiteBytes = dev ? [] : await Promise.all(suiteAssets.map(name => readFile(new URL(name, out))));
  const version = createHash('sha256').update(launcher).update(arcade).update(tuneHtml).update(await readFile(new URL('launcher.js', out))).update(await readFile(new URL('launcher.css', out))).update(Buffer.concat(suiteBytes)).digest('hex').slice(0, 16);
  await writeFile(new URL('index.html', out), launcher.replace('</head>', `<meta name="suite-version" content="${version}"></head>`));
  await writeFile(new URL('arcade/index.html', out), arcade.replace('</head>', `<meta name="suite-version" content="${version}"></head>`));
  const board = await readFile(new URL('board/index.html', out), 'utf8');
  await writeFile(new URL('board/index.html', out), board.replace('</head>', `<meta name="suite-version" content="${version}"></head>`));
  const alias = tuneHtml.replace('</head>', `<meta name="suite-version" content="${version}"></head>`);
  const titles = toolTitles(labels);
  for (const [route, title] of [['tone', titles.tone], ['tempo', titles.metronome]]) {
    await mkdir(new URL(route + '/', out), { recursive: true });
    await writeFile(new URL(route + '/index.html', out), alias.replace(/<title>.*?<\/title>/, `<title>${title}</title>`));
  }
  if (dev) return;
  const release = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
  const names = [...new Set([...boardFiles, ...suiteChunks, ...Object.keys(release.apps.rhythm.checksums).filter(name => name !== 'sw.js').map(name => 'rhythm/' + name), 'manifest.webmanifest', 'index.html', 'launcher.js', 'launcher.css', 'arcade/index.html', 'tone/index.html', 'tempo/index.html', ...Object.keys(release.apps.tuno.checksums).filter(name => name !== 'sw.js').map(name => 'tune/' + name)])];
  const integrity = Object.fromEntries(await Promise.all(names.map(async name => [name, 'sha256-' + createHash('sha256').update(await readFile(new URL(name, out))).digest('base64')])));
  const worker = (await addSharedFonts(await readFile(new URL('../src/distribution/service-worker.js', import.meta.url), 'utf8'), ''))
    .replaceAll('__APP_ID__', 'suite').replace('__BUILD_VERSION__', version).replace('__EXCLUDED_PATHS__', JSON.stringify(['notes/', 'prototypes/', 'watch/'])).replace('__RESOURCE_INTEGRITY__', JSON.stringify(integrity));
  // A new root registration can replace the retirement worker before it activates.
  // Retire only the old root tUno cache after all of its existing clients close.
  const retirement = `self.addEventListener('activate', event => event.waitUntil((async () => {
    const prefix = 'tuno:' + self.registration.scope + ':';
    for (const key of await caches.keys()) if (key.startsWith(prefix)) await caches.delete(key);
  })()));`;
  await writeFile(new URL('suite-sw.js', out), worker + '\n' + retirement);
  return graph;
}
