import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { THEMES } from '../src/shared/theme/registry.ts';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { checkControlDeployment } from './controls/deployment.mjs';
import { measure, checkPairs } from './controls/measure.mjs';
import { checkComparator, comparePixels } from './controls/pixels.mjs';

const { values } = parseArgs({ options: {
  output: { type: 'string' }, reference: { type: 'string' }, profiles: { type: 'string' },
} });
assert(values.output, 'Supply --output <new directory> and optionally --reference <previous directory>');
const output = resolve(values.output);
const fromDist = relative(resolve('dist'), output);
assert(fromDist === '..' || fromDist.startsWith('..' + sep), 'Keep captures outside dist, which builds replace');
const defaults = [...primaryViewports.map(p => p.id), 'narrow', 'phone-landscape', 'tablet'];
const profiles = (values.profiles?.split(',') ?? defaults).map(id => {
  const profile = viewportProfiles.find(p => p.id === id);
  assert(profile, 'Unknown profile ' + id);
  return profile;
});
assert.equal(new Set(profiles).size, profiles.length, 'Duplicate profiles');
const engine = process.env.TUNO_BROWSER || 'chromium';
assert(['chromium', 'firefox'].includes(engine));
const release = JSON.parse(await readFile('dist/release.json', 'utf8'));
const reference = values.reference;
const previous = reference && JSON.parse(await readFile(join(reference, 'manifest.json'), 'utf8'));
const settings = {
  locale: 'en-US', timezoneId: 'America/Chicago', colorScheme: 'light',
  reducedMotion: 'reduce', deviceScaleFactor: 1,
};
const date = '2026-12-12T12:00:00Z';
const seed = 19;
const scenarios = [
  ['home', '/', '.launcher-card'],
  ['notes', '/notes/', '.start-split-main'],
  ['calibration', '/rhythm/', '.timing-dialog[open]'],
  ['tone', '/tone/', '.tone-play'],
  ['tempo', '/tempo/', '.metronome-play'],
  ['tuner', '/tune/', '.tuner-mic'],
];

async function specimen() {
  const { outputFiles } = await build({
    entryPoints: ['scripts/controls/specimen.ts'], bundle: true, write: false,
    outdir: 'controls', loader: { '.ttf': 'dataurl' }, target: 'es2022',
    define: { COMMUNITY_BUILD: String(release.edition === 'community') },
  });
  const file = ext => outputFiles.find(item => item.path.endsWith(ext)).text;
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '<title>Control reference</title><style>' + file('.css') + '</style><body><script>' + file('.js') + '</script></body></html>';
}

async function ready(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(img => img.currentSrc).map(img => img.decode()));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

async function capture(browser, origin, profile, theme, save) {
  const page = await browser.newPage({ ...settings, viewport: profile.viewport, hasTouch: profile.hasTouch });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date(date));
  await page.addInitScript(initial => {
    let n = initial;
    Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  }, seed);
  const key = profile.id + '-' + theme + '-';
  try {
    for (const [name, route, target] of scenarios) {
      await page.goto(origin + route + '?theme=' + theme);
      await page.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready');
      if (name === 'calibration') {
        await page.locator('.write-actions > button').first().waitFor();
        await ready(page);
        await save(page, key + 'counts', 'button, select');
        // Settle the score and pad before the browser composites the modal backdrop.
        await ready(page);
        await page.getByRole('button', { name: 'Perform', exact: true }).click();
        await ready(page);
        await page.getByRole('button', { name: 'Calibrate', exact: true }).click();
        await page.mouse.move(0, 0);
      }
      await page.locator(target).first().waitFor();
      await ready(page);
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
      const selector = target + ', button, select, dialog[open] :is(h2,p,label)';
      if (name !== 'tuner') {
        await save(page, key + name, selector);
        continue;
      }
      const mic = page.locator(target);
      const record = state => save(page, key + 'tuner-' + state,
        selector + ', .tuner-mic .control-icon, .tuner-mic-label, .tool-strip, .suite-header, .suite-footer');
      await page.mouse.move(0, 0);
      await record('idle');
      await page.keyboard.press('Tab');
      await mic.focus();
      assert(await mic.evaluate(node => node.matches(':focus-visible')));
      await record('focus');
      await mic.blur();
      await mic.hover();
      assert(await mic.evaluate(node => node.matches(':hover')));
      await record('hover');
      // Hold the permission request open without accessing real hardware.
      await page.evaluate(() => Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true, value: () => new Promise(() => {}),
      }));
      await page.mouse.down();
      assert(await mic.evaluate(node => node.matches(':active')));
      await record('down');
      await page.mouse.up();
      await page.mouse.move(0, 0);
      await page.locator('.tuner-mic[aria-pressed=true]').waitFor();
      await ready(page);
      await record('requesting');
    }
    await page.goto(origin + '/control-specimen.html?theme=' + theme);
    await ready(page);
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    const primary = page.locator('#shared .control--primary');
    const record = state => save(page, key + state, 'section, .control, .field, .field-label, .control-row, .segmented-option, input', true);
    const initial = await record('default');
    assert.equal(initial.root.overflow[0], 0, key + 'specimen overflow');
    assert(await page.locator('#shared .control:disabled').isDisabled());
    await page.keyboard.press('Tab');
    await primary.focus();
    assert(await primary.evaluate(node => node.matches(':focus-visible') && getComputedStyle(node).outlineStyle !== 'none'));
    await record('focus');
    await primary.blur();
    await primary.hover();
    assert(await primary.evaluate(node => node.matches(':hover')));
    await record('hover');
    await page.mouse.down();
    assert(await primary.evaluate(node => node.matches(':active')));
    await record('down');
    await page.mouse.up();
    for (const id of ['shared', 'probe', 'native']) await page.locator('#' + id + ' [aria-pressed]').click();
    await page.mouse.move(0, 0);
    await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
    const selected = await record('selected');
    selected.pairs = await page.evaluate(checkPairs);
    assert.equal(selected.pairs.length, 8);
    for (const pair of selected.pairs) assert(pair.paired && pair.ratio >= 4.5, JSON.stringify(pair));
    assert.deepEqual(errors, []);
    console.log(profile.id, theme, 'captured');
  } finally {
    await page.close();
  }
}

await mkdir(resolve(output, '..'), { recursive: true });
await mkdir(output); // Refuse even a partially populated previous run.
// Keep Chromium from reusing partially painted tiles between interaction states.
const args = engine === 'chromium' ? [
  '--disable-gpu', '--disable-partial-raster', '--run-all-compositor-stages-before-draw',
  '--num-raster-threads=1', '--disable-skia-runtime-opts',
] : [];
const browser = await ({ chromium, firefox })[engine].launch({ args });
let host;
try {
  const environment = { engine, version: browser.version(), platform: process.platform, arch: process.arch,
    edition: release.edition, args, settings, date, seed, profiles, themes: THEMES.map(t => t.id) };
  if (previous) assert.deepEqual(previous.environment, environment, 'Reference environment mismatch');
  const decoder = await browser.newPage();
  await checkComparator(decoder);
  const html = await specimen();
  await writeFile(join(output, 'specimen.html'), html);
  host = await hostBuild();
  const files = host.files;
  checkControlDeployment(files);
  files.set('control-specimen.html', Buffer.from(html));
  const captures = {};
  const failures = [];
  async function save(page, name, selector, fullPage = false) {
    const png = await page.screenshot({ animations: 'disabled', caret: 'hide', fullPage });
    const file = name + '.png';
    await writeFile(join(output, file), png);
    const result = await page.evaluate(measure, selector);
    captures[name] = result;
    if (reference) {
      const before = await readFile(join(reference, file));
      // Identical encodings guarantee identical pixels. Decode any byte difference.
      const { diff, ...comparison } = before.equals(png) ? { changed: 0 } : await comparePixels(decoder, before, png);
      result.comparison = comparison;
      if (comparison.changed !== 0) {
        failures.push(name);
        await writeFile(join(output, name + '-before.png'), before);
        if (diff) await writeFile(join(output, name + '-diff.png'), diff);
      }
    }
    return result;
  }
  for (const profile of profiles) {
    for (const { id } of THEMES) await capture(browser, new URL(host.url).origin, profile, id, save);
  }
  if (previous) assert.deepEqual(Object.keys(captures), Object.keys(previous.captures), 'Scenario list changed');
  const manifest = {
    environment, revision: release.revision, dirty: release.dirty, build: release.build,
    referenceRevision: previous?.revision, comparatorSelfTest: 'one changed pixel detected',
    unstyled: 'The native section has no shared control, field, row or variant styles. Radio inputs retain native styling throughout.',
    failures, captures,
  };
  await writeFile(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(Object.keys(captures).length, reference ? 'comparisons' : 'reference images', output);
  assert.equal(failures.length, 0, 'Pixel differences: ' + failures.join(', '));
} finally {
  await host?.close();
  await browser.close();
}
