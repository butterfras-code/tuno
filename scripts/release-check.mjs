import { officialInstall, communityInstall } from '../src/shared/brand/install.ts';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
import { communityDeclarations } from './community-source.mjs';
import { replacement } from './brand.mjs';
import { areas } from '../src/watch/areas.ts';
import { tour } from '../src/watch/library.ts';
import { lessons } from '../src/watch/lessons/catalog.ts';
import { browserBanner } from './browser-notices.mjs';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { verifyAppChecksums } from './release-checksums.mjs';
const dist = new URL('../dist/', import.meta.url);
const manifestRelease = JSON.parse(await readFile(new URL('release.json', dist), 'utf8'));
const community = manifestRelease.edition === 'community';
const pack = community ? communityInstall : officialInstall;
const archive = manifestRelease.dirty ? '/source.zip' : `/source-${manifestRelease.revision}.zip`;
const source = community ? archive : `https://github.com/butterfras-code/tuno/tree/${manifestRelease.revision}`;
if (community) {
  const files = unzipSync(await readFile(new URL('hosted' + source, dist)));
  for (const file of ['LICENSE.txt', 'scripts/build.mjs', 'scripts/chromatic-tug-switch.mjs', 'src/watch/index.html', 'src/watch/turns.ts', 'src/watch/lessons/guides.ts', 'src/watch/frame/frame.ts', 'src/shared/brand/community/install.svg', 'classroom/worker.js']) {
    assert.ok(files[file], `Missing community source: ${file}`);
  }
  const declarations = communityDeclarations();
  for (const [file, expected] of Object.entries(declarations)) {
    assert.deepEqual(files[file], expected, 'Missing or modified community declaration: ' + file);
  }
  for (const file of Object.keys(files)) {
    if (file.startsWith('src/official/')) {
      assert.ok(Object.hasOwn(declarations, file), 'Unexpected official file in community source: ' + file);
    }
  }
}
assert.deepEqual(Object.keys(manifestRelease.apps).sort(), ['rhythm', 'tuno', 'tunotes']);
assert.equal(manifestRelease.build, manifestRelease.apps.tuno.build);
// The files must agree with what this build says about Chromatic Tug. See scripts/chromatic-tug-switch.mjs.
const notesScripts = Object.keys(manifestRelease.apps.tunotes.checksums).filter(name => name === 'app.js' || /^chunks\/[^/]+\.js$/.test(name));
const notesHasTug = (await Promise.all(notesScripts.map(name => readFile(new URL('hosted/notes/' + name, dist), 'utf8')))).some(src => src.includes('tug-outro'));
assert.equal(notesHasTug, manifestRelease.chromaticTug);
assert.deepEqual(manifestRelease.checksums, manifestRelease.apps.tuno.checksums);
for (const [id, release] of Object.entries(manifestRelease.apps)) {
  const hosted = `hosted/${release.hostedDirectory ? release.hostedDirectory + '/' : ''}`;
  assert.equal(release.version, manifestRelease.version);
  assert.equal(release.revision, manifestRelease.revision);
  assert.equal(release.dirty, manifestRelease.dirty);
  await verifyAppChecksums(id, new URL(hosted, dist), release.checksums);
  assert.equal('portableFile' in release, false);
  assert.equal('portableSha256' in release, false);
  assert.equal(Object.keys(release.checksums).some(name => /^.+-[a-f0-9]+\.html$/.test(name)), false);
  for (const format of [`${hosted}index.html`]) {
    const html = await readFile(new URL(format, dist), 'utf8');
    assert.ok(html.includes(`name="${id}-version" content="${release.build}"`));
    assert.ok(html.includes(`name="${id}-release" content="${release.version}"`));
    assert.ok(html.includes(`name="${id}-source" content="${source}"`));
  }
  const manifest = JSON.parse(await readFile(new URL(`${hosted}manifest.webmanifest`, dist), 'utf8'));
  assert.equal(manifest.name, pack.apps[id].title);
  assert.equal(manifest.short_name, pack.apps[id].name);
  assert.equal(manifest.start_url, id === 'tuno' ? '/tune/' : './');
  assert.equal(manifest.scope, id === 'tuno' ? '/' : './');
  if (id === 'tuno') {
    assert.equal(manifest.id, '/');
    assert.deepEqual(manifest, JSON.parse(await readFile(new URL('hosted/manifest.webmanifest', dist), 'utf8')));
  }
  assert.equal(manifest.display, 'standalone');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((icon) => icon.sizes === `${size}x${size}`);
    assert.ok(icon);
    const png = await readFile(new URL(id === 'tuno' ? `hosted${icon.src}` : `${hosted}${icon.src}`, dist));
    assert.deepEqual(png, await readFile(pack.icons[size]));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
  console.log(`Release ${release.version} / ${release.build}: checksums, icons, manifest and shared versions passed; source ${release.revision}${release.dirty ? ' (working changes)' : ''}.`);
}

// Watch has no manifest or offline worker. Its artifacts are separate from the installed apps.
const watchFiles = Object.keys(manifestRelease.watch.checksums);
for (const file of ['index.html', 'watch.js', 'watch.css', 'frame.js', 'frame.css', 'lesson/index.html', 'lesson/lesson.js', 'lesson/lesson.css',
  ...Object.keys(areas).flatMap(app => [app + '-app.js', app + '/index.html']),
  // A community checkout has neither the pictures nor the stories, so it never reads the whole catalog.
  ...community ? [] : [...(await import('../src/watch/catalog.ts')).catalog, ...lessons, tour].map(journey => `thumbnails/${journey.id}.webp`)]) assert.ok(watchFiles.includes(file), `Missing from Watch: ${file}`);
for (const file of watchFiles) {
  const bytes = await readFile(new URL('hosted/watch/' + file, dist));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), manifestRelease.watch.checksums[file], file);
}

const { fonts } = manifestRelease;
const fontSheet = await readFile(new URL('hosted/' + fonts.path, dist));
assert.equal(createHash('sha256').update(fontSheet).digest('hex'), fonts.sha256);
assert.ok(fonts.path.includes(fonts.sha256.slice(0, 16)), 'The shared font name follows its content');
assert.equal(fontSheet.toString().match(/SIL OPEN FONT LICENSE Version 1\.1/g).length, 2, 'Both font licenses accompany the fonts');
assert.deepEqual(await readdir(new URL('hosted/fonts/', dist)), [fonts.path.slice(6)]);
for (const path of ['launcher', 'board/app', 'tune/app', 'notes/app', 'rhythm/app', 'resources/worksheets/app', 'watch/watch']) {
  const css = await readFile(new URL(`hosted/${path}.css`, dist), 'utf8');
  assert.ok(css.includes(fonts.path) && !css.includes('data:font/'), `${path}.css must use the shared fonts`);
}
for (const worker of ['suite-sw.js', 'tune/sw.js', 'notes/sw.js', 'rhythm/sw.js']) {
  assert.ok((await readFile(new URL('hosted/' + worker, dist), 'utf8')).includes(fonts.path), `${worker} must keep the shared fonts`);
}

const landing = await readFile(new URL('hosted/index.html', dist), 'utf8');
assert.ok(landing.includes(`name="tuno-source" content="${source}"`));
for (const path of ['launcher.js', 'board/app.js', ...Object.values(manifestRelease.apps).map(app => app.hostedDirectory + '/app.js')]) {
  const bundle = await readFile(new URL('hosted/' + path, dist), 'utf8');
  assert.ok(bundle.includes(browserBanner.js), `Missing QR dependency notices in ${path}`);
}

const metadata = JSON.parse(await readFile(new URL('build-meta.json', dist), 'utf8'));
const inputs = [metadata.launcher, ...Object.values(metadata.apps)].flatMap(app => Object.keys(app.inputs));
if (community) {
  for (const file of inputs) assert.ok(!file.startsWith('src/') || (!file.startsWith('src/official/') && !replacement(file.slice(4))), `Unexpected official input: ${file}`);
} else {
  for (const file of [
    'src/official/site/yard.ts', 'src/official/shared/ui/expectant-uno.ts',
    'src/official/ui/beat-dog.ts', 'src/official/shared/ui/drummer.ts',
    ...['contract', 'companions', 'beats', 'drummers', 'foremen', 'guards'].map(
      name => `src/official/shared/ui/storybook/${name}.ts`),
    ...['host', 'uno', 'percy', 'trooper', 'daisy', 'ollie'].map(name => `src/official/shared/ui/classic-pack/${name}.js`),
    ...['uno', 'percy', 'trooper', 'daisy', 'ollie'].map(name => `src/official/shared/ui/classic-pack/toasts/${name}.js`),
    ...['figure', 'actor', 'acting', 'minute', 'metronome', 'watch', 'drumming', 'on-site', 'stills'].map(
      name => `src/official/shared/ui/uno/story/${name}.js`),
    ...['figure', 'acting', 'minute', 'nap', 'beat', 'guard', 'drum', 'foreman', 'wiggle', 'pet', 'stills'].map(
      name => `src/official/shared/ui/trooper/${name}.js`),
    'src/official/shared/ui/uno.css', 'src/official/ui/companion.css', 'src/official/shared/ui/drummer.css',
  ]) {
    assert.ok(inputs.includes(file), `Missing official artwork: ${file}`);
  }
}
for (const input of Object.keys(metadata.apps.tunotes.inputs)) {
  assert.ok(!/^src\/(practice|audio|ui)\//.test(input), `tuNotes must not import tUno policy: ${input}`);
}

assert.equal((await readdir(dist)).includes('portable'), false, 'No standalone HTML output');


// Printable documents are integrity-checked separately from the offline app shell.
const hosted = new URL('hosted/', dist);
const resources = new URL('resources/', hosted);
assert.deepEqual((await readdir(new URL('worksheets/', resources))).sort(), ['app.css', 'app.js', 'index.html']);
const hub = await readFile(new URL('index.html', resources), 'utf8');
assert.ok(hub.includes('data-page="resources"') && !hub.includes('id="collections"'));
if (community) assert.deepEqual((await readdir(resources)).sort(), ['index.html', 'worksheets']);
if (!community) {
  const html = await readFile(new URL('resources/coloring/index.html', hosted), 'utf8');
  const assembler = await readFile(new URL('resources/packet.js', hosted), 'utf8');
  assert.ok(assembler.includes('pdf-lib/LICENSE.md'));
  const catalog = JSON.parse(html.match(/id="collections">(.+?)<\/script>/)[1]);
  for (const collection of catalog) {
    const root = new URL(`resources/${collection.id}/`, hosted);
    const check = async (path, hash) => {
      const bytes = await readFile(new URL(path, root));
      assert.ok(bytes.length > 0 && bytes.length < 25 * 1024 * 1024, path);
      if (hash) assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, path);
    };
    await check(collection.packet, collection.packetSha256);

    for (const item of collection.items) {
      await check(item.pdf, item.sha256);
      await check(item.preview);
      await check(item.thumbnail);
    }
  }
}
