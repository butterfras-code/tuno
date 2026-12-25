import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join, relative, sep } from 'node:path';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild, waitForAsync } from './test-host.mjs';

// The fonts are one file shared by separately installed apps. Prove that each app still opens
// offline by itself, and that no update or rollback takes the fonts from another app.
const engine = process.env.TUNO_BROWSER || 'chromium';
const source = await hostBuild();
const current = new Map(source.files);
await source.close();
const { fonts } = JSON.parse(await readFile(new URL('../dist/release.json', import.meta.url), 'utf8'));
const apps = [['/', 'suite'], ['/tune/', 'tuno'], ['/notes/', 'tunotes'], ['/rhythm/', 'rhythm']];
const workers = { suite: 'suite-sw.js', tuno: 'tune/sw.js', tunotes: 'notes/sw.js', rhythm: 'rhythm/sw.js' };
const page = (files, route) => files.get(route.slice(1) + 'index.html').toString();
const version = (files, route, id) => new RegExp(`name="${id}-version" content="([^"]+)"`).exec(page(files, route))[1];

/** A later release with different font data, so its shared file has another name. */
function changedFonts() {
  const digest = (data, encoding) => createHash('sha256').update(data).digest(encoding);
  const sheet = Buffer.concat([current.get(fonts.path), Buffer.from('/* changed */')]);
  const path = `fonts/text-${digest(sheet, 'hex').slice(0, 16)}.css`;
  const versions = apps.map(([route, id]) => version(current, route, id));
  const files = new Map([...current].map(([name, data]) => {
    if (!/\.(html|css|js|webmanifest)$/.test(name) || name === fonts.path) return [name, data];
    let text = data.toString().replaceAll(fonts.path, path);
    for (const value of versions) text = text.replaceAll(value, value.slice(0, 8) + '-changed');
    return [name, Buffer.from(text)];
  }));
  files.delete(fonts.path);
  files.set(path, sheet);
  const old = digest(current.get(fonts.path), 'base64');
  for (const name of Object.values(workers)) {
    const base = name.slice(0, name.lastIndexOf('/') + 1);
    files.set(name, Buffer.from(files.get(name).toString().replace(old, digest(sheet, 'base64'))
      .replace(/^const INTEGRITY = (.*);$/m, (_, json) => `const INTEGRITY = ${JSON.stringify(Object.fromEntries(
        Object.keys(JSON.parse(json)).map(file => [file, 'sha256-' + digest(files.get(base + file), 'base64')])))};`)));
  }
  return files;
}

async function ready(tab, files, [route, id]) {
  const expected = version(files, route, id);
  await tab.waitForFunction(({ id, expected }) => document.querySelector(`meta[name="${id}-version"]`)?.content === expected
    && document.querySelector('#offline-status')?.textContent === 'Offline ready', { id, expected });
  // "Offline ready" can describe the previous copy while a new one is still being saved.
  await waitForAsync(tab, `(async () => (await caches.keys()).some(key => key.startsWith('${id}:') && key.endsWith(':${expected}')))()`);
}
/** Both families are loaded and in use, not a system font standing in for them. */
async function drawn(tab, message) {
  const result = await tab.evaluate(async () => {
    const node = document.body.appendChild(document.createElement('span'));
    node.textContent = 'Read, tune and count with a friend 𝄪';
    node.style.cssText = 'position:absolute;white-space:nowrap;font:700 40px monospace';
    const plain = node.getBoundingClientRect().width;
    const families = ['Nunito', 'Nunito Sans'];
    // A page loads a face when it first uses it, so ask for each before measuring.
    const faces = await Promise.all(families.map(name => document.fonts.load(`700 40px "${name}"`, 'Read 𝄪')));
    const widths = families.map(name => { node.style.fontFamily = `"${name}", monospace`; return node.getBoundingClientRect().width; });
    node.remove();
    return { plain, widths, faces: faces.map(list => list.length), declared: document.fonts.size };
  });
  // Releases before the double accidentals declare one face for each family, later ones two.
  assert.ok(result.declared >= 2, message + ': the page declares both families');
  assert.deepEqual(result.faces, [result.declared / 2, result.declared / 2], message + ': every declared face loads');
  assert.ok(result.widths.every(width => Math.abs(width - result.plain) > 20), message + ': text is drawn in the fonts');
}
/** Each case has its own server, so cases can run side by side and deploy what they like. */
async function site() {
  const host = await hostBuild();
  const origin = new URL(host.url).origin;
  const deploy = files => { host.files.clear(); for (const [name, data] of files) host.files.set(name, data); };
  const online = async (context, value) => { host.setAvailable(value); await context.setOffline(!value); };
  async function open(context, files, app) {
    const tab = await context.newPage();
    await tab.goto(origin + app[0]);
    await ready(tab, files, app);
    return tab;
  }
  /** Reopen in new tabs without a connection, as someone would the next day. */
  async function offline(context, files, list, message) {
    await online(context, false);
    for (const [route, id] of list) {
      const tab = await context.newPage();
      await tab.goto(origin + route);
      assert.equal(await tab.locator(`meta[name="${id}-version"]`).getAttribute('content'), version(files, route, id), `${message}: ${route} build`);
      await tab.getByText('Offline ready', { exact: true }).waitFor({ state: 'attached' });
      await drawn(tab, `${message}: ${route} offline`);
      await tab.close();
    }
    await online(context, true);
  }
  return { host, origin, deploy, online, open, offline };
}
const suiteSaved = tab => waitForAsync(tab, async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.state === 'activated');
const saved = tab => tab.evaluate(async () => (await Promise.all((await caches.keys()).map(async key =>
  (await (await caches.open(key)).keys()).map(request => new URL(request.url).pathname)))).flat().filter(path => path.startsWith('/fonts/')));

// TUNO_PREVIOUS_BUILDS lists hosted directories of earlier releases, separated by commas.
const releases = [['a font change', current, changedFonts()]];
for (const directory of (process.env.TUNO_PREVIOUS_BUILDS ?? '').split(',').filter(Boolean)) {
  const files = new Map();
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.pdf')) continue;
    const file = join(entry.parentPath, entry.name);
    files.set(relative(directory, file).split(sep).join('/'), await readFile(file));
  }
  releases.push([directory, files, current]);
}

const browser = await ({ chromium, firefox })[engine].launch();
const cases = [async ({ origin }) => {
  // Nothing may be painted, or measured by the app, before the fonts arrive.
  for (const route of ['/', '/board/', '/arcade/', '/tune/', '/notes/', '/rhythm/', '/tone/', '/prototypes/rhythm-walk/', '/resources/worksheets/']) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const tab = await context.newPage();
    let requests = 0;
    await tab.route('**/fonts/*.css', async handler => { requests++; await new Promise(resolve => setTimeout(resolve, 700)); await handler.continue(); });
    await tab.goto(origin + route);
    await tab.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length);
    const times = await tab.evaluate(() => ({
      paint: performance.getEntriesByName('first-contentful-paint')[0].startTime,
      fonts: performance.getEntriesByType('resource').find(entry => entry.name.includes('/fonts/')).responseEnd,
    }));
    assert.ok(times.fonts >= 600 && times.paint >= times.fonts, `${route}: first paint ${times.paint} waits for the fonts ${times.fonts}`);
    assert.equal(requests, 1, route + ': one font download');
    assert.equal(await tab.evaluate(() => document.fonts.size), 4, route + ': both families and their accidentals');
    await drawn(tab, route);
    await context.close();
  }
  console.log(`${engine}: every page waits for one font download before its first paint`);
}, async ({ host, origin, deploy, online, open, offline }) => {
  // Visit one app only, with the suite's worker unavailable. Its own worker must be enough.
  for (const app of apps.slice(1)) {
    deploy(current); host.files.delete('suite-sw.js');
    const context = await browser.newContext();
    await (await open(context, current, app)).close();
    await offline(context, current, [app], 'Only ' + app[0]);
    await context.close();
  }
  deploy(current);
  const suite = await browser.newContext();
  await (await open(suite, current, apps[0])).close();
  await offline(suite, current, [apps[0], ['/tone/', 'suite'], ['/tempo/', 'suite']], 'Only the launcher');
  // Show & Tail and the Arcade have no status line of their own.
  await online(suite, false);
  for (const route of ['/board/', '/arcade/']) {
    const tab = await suite.newPage(); await tab.goto(origin + route); await drawn(tab, route + ' offline'); await tab.close();
  }
  await online(suite, true);
  for (const app of apps.slice(1)) await suiteSaved(await open(suite, current, app));
  assert.deepEqual(await saved(suite.pages()[0]), ['/' + fonts.path], 'Every app together keeps one copy');
  await suite.close();
  console.log(`${engine}: each app opens offline by itself, and all of them share one copy`);
}, async ({ host, origin, deploy, online, offline }) => {
  // Without the fonts an app must not claim to be ready. It recovers on the next online visit.
  for (const app of apps) {
    deploy(current); host.files.delete(fonts.path);
    const context = await browser.newContext();
    const tab = await context.newPage();
    await tab.goto(origin + app[0]);
    await tab.getByText('Offline preparation failed · Reopen online to retry', { exact: true }).waitFor({ state: 'attached' });
    deploy(current);
    await tab.reload();
    await ready(tab, current, app);
    // A lost copy is reported, then repaired.
    await online(context, false);
    await tab.evaluate(async () => { await caches.delete('shared-fonts'); dispatchEvent(new Event('offline')); });
    await tab.getByText('Offline preparation incomplete · Reopen online to retry', { exact: true }).waitFor({ state: 'attached' });
    await online(context, true);
    await tab.reload();
    await tab.getByText('Offline ready', { exact: true }).waitFor({ state: 'attached' });
    await offline(context, current, [app], 'Repaired');
    await context.close();
  }
  console.log(`${engine}: missing fonts are reported and repaired`);
}, ...releases.flatMap(([label, before, after]) => [async ({ deploy, online, open, offline }) => {
  // Update one app while another stays open on the earlier build.
  for (const [updating, waiting] of [[apps[1], apps[2]], [apps[2], apps[3]], [apps[3], apps[1]]]) {
    deploy(before);
    const context = await browser.newContext();
    const still = await open(context, before, waiting);
    await (await open(context, before, updating)).close();
    deploy(after);
    const tab = await open(context, after, updating);
    await suiteSaved(tab);
    assert.equal(await still.locator(`meta[name="${waiting[1]}-version"]`).getAttribute('content'), version(before, ...waiting));
    await drawn(still, 'The open app after another updated');
    await tab.close();
    await online(context, false);
    await still.reload();
    await still.getByText('Offline ready', { exact: true }).waitFor({ state: 'attached' });
    await drawn(still, 'The earlier app reloaded offline');
    await still.close();
    await online(context, true);
    await offline(context, after, [updating], 'The updated app');
    await context.close();
  }
  console.log(`${engine}: ${label}: one app updating while another is open passed`);
}, async ({ deploy, open, offline }) => {
  // Everything updates, rolls back, then moves forward again. Each step must work offline.
  const context = await browser.newContext();
  for (const [step, files] of [['Installed', before], ['Updated', after], ['Rolled back', before], ['Updated again', after]]) {
    deploy(files);
    for (const app of apps) await (await open(context, files, app)).close();
    await offline(context, files, apps, `${step} (${label})`);
  }
  await context.close();
  console.log(`${engine}: ${label}: update, rollback and returning passed`);
}])];
async function work() {
  for (let run = cases.shift(); run; run = cases.shift()) {
    const place = await site();
    try { await run(place); } finally { await place.host.close(); }
  }
}
try {
  const lanes = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 4)));
  await Promise.all(Array.from({ length: lanes }, work));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
}
