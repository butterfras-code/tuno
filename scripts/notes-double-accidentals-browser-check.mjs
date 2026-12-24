/** 𝄪 and 𝄫 on every staff that the app draws: clear space, spoken descriptions, text labels, screens and paper.
 * Nobody can choose, save or send one, so the check puts the app's own drawings into its own pages.
 * DOUBLE_SCREENSHOTS=<folder> keeps the pictures for review. */
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';
import { captureRange, notesAdapter, resolveSharedPreset } from '../src/apps/tunotes/sharing.ts';
import { activityUrl } from '../src/shared/sharing/activity-link.ts';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', folder = process.env.DOUBLE_SCREENSHOTS;
if (folder) await mkdir(folder, { recursive: true });
const bundle = await build({ entryPoints: ['scripts/double-accidental-fixture.ts'], bundle: true, write: false, outdir: 'fixture', format: 'iife', globalName: 'doubles', loader: { '.svg': 'dataurl', '.ttf': 'dataurl', '.png': 'dataurl', '.txt': 'text' }, define: { __COMMUNITY__: 'false' } });
const file = kind => bundle.outputFiles.find(output => output.path.endsWith(kind)).text;
const host = await hostBuild(), browser = await ({ chromium, firefox })[engine].launch(), errors = [];
const practice = await activityUrl(new URL('/notes/', host.url).href, notesAdapter, { mode: 'practice', pace: 'instant', intro: false, rules: { goal: 'timed', seconds: 60, scoring: 'adjusted' }, format: 'turns',
  ranges: [captureRange(resolveSharedPreset({ id: 'custom-shared', name: 'B major', clef: 'treble', range: ['B3', 'B4'], content: 'lines-and-spaces', key: keySignature('B'), accidentals: 'key-only' }), false, true)] });
const open = async (context, path) => {
  const page = await context.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL(path, host.url).href); await page.addScriptTag({ content: file('.js') });
  return page;
};
const shot = async (target, name, options = {}) => { if (folder) await target.screenshot({ path: join(folder, `${engine}-${name}.png`), ...options }); };
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true });
  const page = await open(context, '/notes/?theme=sunny');
  assert.deepEqual(await page.evaluate(() => doubles.labelFont()), [58, 74, 58, 74], 'both text fonts draw 𝄪 and 𝄫 from the bundled font');

  await Promise.all(['prompt', 'turn', 'next', 'queue', 'range', 'preview', 'reference'].map(async drawing => {
    const own = await open(context, '/notes/?theme=sunny'), { singles, doubles: least, drawn, close } = await own.evaluate(name => doubles.clearSpace(name), drawing);
    await own.close();
    console.log(`${engine} ${drawing}: ${drawn} double signs, closest ${least.toFixed(1)} units; single signs ${singles.toFixed(1)}`);
    assert.deepEqual(close, [], drawing); assert.ok(drawn >= 2 * 5 * 15 * 7 * 2);
  }));

  // What a screen reader says: the printed sign, and never the answer.
  const said = await page.evaluate(() => {
    const label = svg => svg.getAttribute('aria-label'), next = doubles.staff('F#4', 'G', 'treble', true, 'normal', 'F##4');
    return [label(doubles.staff('F##4', 'G#', 'treble', false)), label(doubles.staff('Bbb3', 'Db', 'bass')), label(next.querySelector('.upcoming-note')),
      label(doubles.preview('F##4', 'E')), label(doubles.range('G#4', 'F##5', 'G#', 'treble', false))];
  });
  assert.deepEqual(said, [
    'treble clef, G sharp major, accidentals on notes, first space from bottom, double sharp before the note',
    'bass clef, D flat major, 1 half-space steps above staff, double flat before the note',
    'Next note, treble clef, G major, first space from bottom, double sharp before the note',
    'F double sharp: treble clef, E major, first space from bottom, double sharp before the note',
    'treble clef, G sharp major, accidentals on notes, G sharp 4 to F double sharp 5',
  ]);

  // The real Practice screen and the other staves, at every supported size.
  const sizes = [...primaryViewports, ...secondaryViewports];
  for (let i = 0; i < sizes.length; i += 4) await Promise.all(sizes.slice(i, i + 4).map(async ({ id, viewport, hasTouch }) => {
    const sized = await browser.newContext({ viewport, hasTouch, reducedMotion: 'reduce' }), screen = await open(sized, practice);
    await screen.getByRole('button', { name: 'Start Practice', exact: true }).click();
    await screen.locator('.practice-play .staff').first().waitFor();
    for (const [name, note, key, next] of [['practice-sharp', 'F##4', 'B', undefined], ['practice-flat', 'Bbb4', 'Gb', 'Bb4']]) {
      const fits = await screen.evaluate(([note, key, next]) => {
        const old = document.querySelector('.practice-play .staff'), before = old.getBoundingClientRect(), drawing = doubles.staff(note, key, 'treble', true, 'turn', next);
        drawing.setAttribute('class', old.getAttribute('class')); old.replaceWith(drawing);
        const sign = drawing.querySelector('.note-accidental').getBoundingClientRect(), box = drawing.getBoundingClientRect();
        return { height: sign.height, inside: sign.left >= box.left - 1 && sign.right <= box.right + 1 && box.right <= innerWidth + 1, wide: document.documentElement.scrollWidth <= innerWidth, before: before.width, after: box.width };
      }, [note, key, next]);
      assert.ok(fits.inside && fits.wide, `${id} ${name} ${JSON.stringify(fits)}`);
      assert.ok(fits.height >= 8, `${id}: the sign is ${fits.height}px tall`);
      await screen.evaluate(() => document.fonts.ready);
      await shot(screen, `${id}-${name}`);
    }
    await sized.close();
  }));

  // Chromatic Tug's staff in the space its dialog gives it, wide and narrow, with and without labels.
  const tug = await open(context, '/notes/?theme=sunny'); await tug.addStyleTag({ content: file('.css') });
  await tug.evaluate(() => { document.body.replaceChildren(); document.body.style.cssText = 'padding:12px;display:grid;gap:12px;justify-content:start'; });
  for (const [size, width, height] of [['wide', 900, 190], ['phone', 360, 170]]) for (const [title, [key, names, clef]] of Object.entries(await tug.evaluate(() => doubles.lines))) for (const labels of [true, false]) {
    const seen = await tug.evaluate(([names, key, clef, signature, labels, width, height]) => {
      const draw = names => doubles.tug(names, key, clef, signature, labels, width, height), box = draw(names), svg = box.querySelector('svg.staff');
      // The same line with one sharp or flat in place of two. `key` hides its signature, so every note prints a sign.
      const plain = draw(names.replaceAll('##', '#').replaceAll('bb', 'b')), single = Math.min(...doubles.gaps(plain.querySelector('svg.staff'), true).map(row => row.gap));
      plain.remove();
      return { gaps: doubles.gaps(svg, true), single, notes: [...svg.querySelectorAll('.queue-note')].map(note => note.dataset.pitch), said: svg.getAttribute('aria-label') };
    }, [names, key, clef, !['G#', 'Fb'].includes(key), labels, width, height]);
    assert.ok(seen.gaps.length, title);
    for (const { gap, what } of seen.gaps) assert.ok(gap >= Math.min(seen.single, 3.7) - .1, `Tug ${size} ${title}: ${gap.toFixed(1)} from ${what}, single ${seen.single.toFixed(1)}`);
    assert.match(seen.said, /double (sharp|flat) \d/);
    if (size === 'wide') assert.equal(seen.notes.length, 8);
  }
  await tug.evaluate(() => document.fonts.ready);
  await shot(tug, 'tug-staves', { fullPage: true });

  // Paper: the real worksheet page, the browser's print and the downloaded PDF.
  for (const [title, name, clef, names, options] of [
    ['line', 'E', 'treble', 'G#4 F##4 G#4 F#4 F4 C##5 C#5 D##5 D#5 D5 F##5 F##5 F#5 G##4 G#4 A4 A#4 B#4 F##4 G#4', {}],
    ['prompts', 'Gb', 'treble', 'Bbb4 Bb4 B4 Ebb5 Eb5 Abb4 Ab4 Dbb5 Db5 Cb5 F##4 G4 Gb4 Bbb3 Cb4 Bbb5 Ab5 Gbb4 Fb4 F4', { continuous: false }],
    ['bass', 'Db', 'bass', 'Bbb2 Bb2 Ebb3 Eb3 Abb3 Ab3 F##2 G2 Dbb3 Db3', {}],
  ]) {
    const sheet = await open(context, '/resources/worksheets/');
    const checked = await sheet.evaluate(([names, name, clef, options]) => {
      const svg = doubles.worksheet(names, name, clef, options); document.querySelector('#page').replaceChildren(svg);
      return { answers: [...svg.querySelectorAll('.solution text')].map(text => text.textContent), signs: svg.querySelectorAll('.answer-sign').length, notes: [...svg.querySelectorAll('.question')].map(question => question.dataset.pitch),
        close: options.continuous === false ? [] : doubles.gaps(svg).filter(({ gap }) => gap < 1) };
    }, [names, name, clef, options]);
    const written = names.split(' ').map(note => note.replace('##', '𝄪').replace('bb', '𝄫').replace('#', '♯').replace(/(?<=[A-G])b/, '♭'));
    assert.deepEqual(checked.notes, written); assert.deepEqual(checked.answers, written.map(note => note.slice(0, -1).replace(/[𝄪𝄫]/u, ''))); assert.equal(checked.signs, written.filter(note => /[𝄪𝄫]/u.test(note)).length); assert.deepEqual(checked.close, []);
    await sheet.evaluate(() => document.fonts.ready);
    await shot(sheet.locator('#page > svg'), `worksheet-${title}`);
    if (folder && engine === 'chromium') await sheet.pdf({ path: join(folder, `worksheet-${title}.pdf`), preferCSSPageSize: true });
    // The page must be complete the first time it is drawn, so a second download is the same file.
    const files = [];
    for (const copy of [1, 2]) {
      const saving = sheet.waitForEvent('download');
      await sheet.evaluate(() => doubles.download([document.querySelector('#page > svg')], 'double-accidentals'));
      const saved = await saving;
      files.push(await readFile(await saved.path()));
      if (folder && copy === 1) await saved.saveAs(join(folder, `${engine}-worksheet-${title}-download.pdf`));
    }
    assert.equal(files[0].subarray(0, 8).toString(), '%PDF-1.4'); assert.ok(files[0].equals(files[1]), `${title}: the first download is complete`);
    await sheet.close();
  }

  // Pictures for musicians: each staff beside its description.
  if (folder) {
    await page.setViewportSize({ width: 1180, height: 900 });
    await page.evaluate(() => {
      document.body.replaceChildren(); document.body.style.cssText = 'padding:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;background:var(--music-paper)';
      const add = (title, svg, wide) => { const box = document.createElement('figure'); box.style.cssText = `margin:0;border:1px solid var(--color-line);border-radius:12px;padding:6px;${wide ? 'grid-column:span 2' : ''}`; const text = document.createElement('figcaption'); text.textContent = title; text.style.cssText = 'font:700 14px Nunito'; svg.style.cssText = 'width:100%;height:auto;max-height:none'; box.append(text, svg); document.body.append(box); };
      for (const [clef, sharp, flat] of [['treble', 'F##4', 'Bbb4'], ['bass', 'F##3', 'Bbb2'], ['alto', 'C##4', 'Ebb4'], ['tenor', 'G##3', 'Abb3'], ['treble-8', 'C##4', 'Ebb4']]) { add(`${clef}, E major`, doubles.staff(sharp, 'E', clef)); add(`${clef}, D♭ major`, doubles.staff(flat, 'Db', clef)); }
      add('Cancel to sharp', doubles.staff('F##4', 'D', 'treble', true, 'normal', 'F#4'), true); add('Cancel to natural', doubles.staff('F##4', 'C', 'treble', true, 'normal', 'F4'), true);
      add('Yard Guard queue', doubles.queue('F##4 F#4 F4 Bbb4 Bb4 B4', 'C'), true); add('Queue in G♭ major', doubles.queue('Bbb4 Bb4 Ebb5 Eb5 Cb5', 'Gb'), true);
      add('Range ends', doubles.range('G#4', 'F##5', 'G#', 'treble', false)); add('Range ends', doubles.range('Bbb3', 'Bbb4', 'Db')); add('Meet your notes', doubles.preview('F##4', 'E')); add('Meet your notes', doubles.preview('Bbb4', 'Db'));
    });
    await page.evaluate(() => document.fonts.ready); await shot(page, 'staves', { fullPage: true });
  }
  assert.deepEqual(errors, []);
  console.log(`${engine}: double accidentals passed on every staff, 12 screen sizes, Chromatic Tug's staff and three worksheets`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
