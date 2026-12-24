/** G♯, D♯ and A♯ major and their neighbors: signatures with double signs on every staff and clef, and a round of Practice in G♯ major.
 * Only the Chromatic Tug preview can choose one, so the check draws them itself. chromatic-tug-keys-rehearsal.mjs covers the Tug.
 * KEYS_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.KEYS_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const loader = Object.fromEntries(['svg', 'ttf', 'png', 'woff', 'woff2'].map(kind => ['.' + kind, 'dataurl']));
const bundle = async (entry, globalName) => (await build({ entryPoints: [entry], bundle: true, write: false, outdir: 'fixture', format: 'iife', globalName, define: { __COMMUNITY__: 'false' }, loader })).outputFiles;
const [drawings, rounds] = await Promise.all([bundle('scripts/double-accidental-fixture.ts', 'doubles'), bundle('scripts/contextual-answers-fixture.ts', 'context')]);
const js = files => files.find(file => file.path.endsWith('.js')).text;
const host = await hostBuild(), browser = await ({ chromium, firefox })[engine].launch(), errors = [];
const open = async (files, options) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce', ...options })).newPage();
  page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('/notes/?theme=sunny', host.url).href);
  // The app mounts after it has read saved work. The fixture takes its place only then.
  await page.locator('#home .practice-stage').first().waitFor({ state: 'attached' }); await page.addScriptTag({ content: js(files) });
  return page;
};
const shot = async (page, name, options = {}) => { if (folder) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(folder, `${engine}-${name}.png`), ...options }); } };
try {
  // ── Every staff ──
  const page = await open(drawings, { viewport: { width: 1240, height: 900 } });
  const seen = await page.evaluate(() => doubles.signatureSpace()), theoretical = { 'G#': 1, 'D#': 2, 'A#': 3, 'E#': 4, 'B#': 5, Fb: 1 };
  assert.equal(seen.length, 8 * 5 * 21);
  const kinds = new Map();
  for (const row of seen) {
    const count = theoretical[row.key], repeats = new Set(row.signs).size, name = `${row.drawing} ${row.clef} ${row.key}`;
    assert.equal(row.noteSigns, 0, `${name}: the signature supplies every sign`);
    if (count) assert.equal(row.signs.filter(sign => sign === row.signs.at(-1)).length, count, `${name}: double signs last`), assert.equal(row.signs.length, 7, name);
    assert.ok(repeats <= (count ? 2 : 1), name);
    const kind = kinds.get(row.drawing) ?? kinds.set(row.drawing, { ordinary: Infinity, double: Infinity }).get(row.drawing);
    kind[count ? 'double' : 'ordinary'] = Math.min(kind[count ? 'double' : 'ordinary'], row.gap);
    const usual = Math.min(...seen.filter(other => other.drawing === row.drawing && other.clef === row.clef && !theoretical[other.key]).map(other => other.gap));
    assert.ok(row.gap >= usual - .1, `${name}: ${row.gap.toFixed(1)}, ordinary signatures ${usual.toFixed(1)}`);
  }
  console.log(engine, [...kinds].map(([name, { ordinary, double }]) => `${name} ${double.toFixed(1)} (ordinary ${ordinary.toFixed(1)})`).join(', '));
  assert.deepEqual(await page.evaluate(() => [doubles.staff('F##5', 'G#'), doubles.staff('F##5', 'G#', 'treble', false)].map(svg => svg.getAttribute('aria-label'))),
    ['treble clef, G sharp major, fifth line from bottom', 'treble clef, G sharp major, accidentals on notes, fifth line from bottom, double sharp before the note']);
  if (folder) {
    await page.evaluate(() => {
      document.body.replaceChildren(); document.body.style.cssText = 'padding:16px;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;background:var(--music-paper)';
      const names = { 'C#': 'C♯', 'G#': 'G♯', 'D#': 'D♯', 'A#': 'A♯', Cb: 'C♭', Fb: 'F♭' }, start = { treble: 4, 'treble-8': 3, alto: 3, tenor: 3, bass: 2 };
      for (const key of Object.keys(names)) for (const clef of Object.keys(start)) {
        const box = document.createElement('figure'), text = document.createElement('figcaption'); box.style.cssText = 'margin:0;border:1px solid var(--color-line);border-radius:12px;padding:4px 8px'; text.style.cssText = 'font-weight:700;font-size:15px';
        text.textContent = `${names[key]} major, ${clef.replace('treble-8', 'octave treble')}`; box.append(text, doubles.staff(key + start[clef], key, clef)); document.body.append(box);
      }
    });
    await shot(page, 'signatures', { fullPage: true });
  }

  // ── A round of Practice ──
  // One page at a time: with several in one busy browser, Firefox sometimes delivers no event for a press.
  for (const { id, viewport, hasTouch } of primaryViewports) {
    const round = await open(rounds, { viewport, hasTouch });
    await round.evaluate(() => {
      const home = document.querySelector('#home');
      home.replaceChildren(); home.style.cssText = 'display:block;height:auto;min-height:0;overflow:visible;width:100%;max-width:none';
      const stage = document.createElement('div'); stage.className = `play-stage practice-stage${innerWidth <= 760 ? ' play-stage--compact' : ''}`; stage.style.cssText = 'display:block;width:100%;max-width:none';
      home.append(stage); window.begin = exercise => { window.round?.dispose(); window.round = context.mount(stage, exercise); };
    });
    const asked = note => round.waitForFunction(note => document.querySelector('.staff')?.dataset.asked === note && window.round.session.state === 'running', note);
    for (const signature of [true, false]) {
      const title = `${id}-${signature ? 'signature' : 'on-notes'}`;
      await round.evaluate(signature => begin({ notes: 'F##5 G#4 B#4 C#5', key: 'G#', signature, ordered: true }), signature);
      await asked('F𝄪5');
      assert.deepEqual(await round.locator('.staff').evaluate(svg => [svg.querySelectorAll('.key-accidental').length, svg.querySelectorAll('.note-accidental').length]), signature ? [7, 0] : [0, 1], title);
      assert.ok(await round.evaluate(() => document.documentElement.scrollWidth <= innerWidth), title);
      const names = await round.locator('.answer:visible').evaluateAll(all => all.map(node => node.getAttribute('aria-label')));
      assert.equal(new Set(names.filter(name => name.includes('double sharp'))).size, 7, 'the whole family, never one button');
      await shot(round, title);
      await round.getByRole('button', { name: 'G or F double sharp', exact: true }).first().click();
      await round.waitForFunction(() => document.querySelector('.answer-feedback-announcement').textContent.includes('F double sharp sounds like G'));
      await shot(round, title + '-praise');
      await asked('G♯4');
      assert.ok(await round.locator('.answer-also').count() === 0, 'an ordinary question clears the second names');
      await round.getByRole('button', { name: 'C sharp', exact: true }).first().click();
      assert.deepEqual(await round.evaluate(() => window.round.log.map(row => row.asked)), ['F𝄪5', 'G♯4'], 'one answer for each press');
      assert.equal(await round.evaluate(() => window.round.log.at(-1).correct), false);
    }
    await round.context().close();
  }
  assert.deepEqual(errors, []);
  console.log(`${engine}: 21 major keys on 8 staves in 5 clefs, and Practice in G♯ major at 4 sizes`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
