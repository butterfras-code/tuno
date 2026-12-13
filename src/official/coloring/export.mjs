// Run from the checkout with Node 24 and the project's Playwright Chromium.
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { officialNames } from '../../shared/brand/names.ts';

const pages = [
  ['uno', 'Uno on drums', 'Give the snare drum a pattern of your own.'],
  ['percy', 'Uno and Percy in the yard', 'What color will Percy’s ball be?'],
  ['blanket', officialNames.wonderland, 'Pick two colors and repeat them across the blanket.'],
  ['squirrel', 'Classic Uno and the squirrel', 'Find eight eighth notes. Draw a colorful circle around each one.'],
];
const read = name => readFile(new URL(name, import.meta.url), 'utf8');
// Static instances avoid Chromium's Type 3 variable font output and printer glyph warnings.
const faces = [600, 800, 1000].map(weight => {
  const font = execFileSync('python3', ['-c', `
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
instantiateVariableFont(TTFont(sys.argv[1]), {'wght': int(sys.argv[2])}).save(sys.stdout.buffer)
`, fileURLToPath(new URL('../../assets/fonts/nunito.ttf', import.meta.url)), String(weight)]);
  return `@font-face {font-family:Nunito;src:url(data:font/ttf;base64,${font.toString('base64')});font-weight:${weight}}`;
}).join('\n');
const sheets = await Promise.all(pages.map(async ([file, title, prompt]) => `
  <section>
    <header>Name <span></span>
      <svg width="32" height="32" viewBox="0 0 32 32" fill="white" stroke="black" stroke-width="1.6">
        <ellipse cx="5" cy="13" rx="3" ry="4"/><ellipse cx="12" cy="7" rx="3" ry="4"/>
        <ellipse cx="21" cy="7" rx="3" ry="4"/><ellipse cx="28" cy="13" rx="3" ry="4"/>
        <path d="M7 22Q16 7 25 22C30 31 22 30 16 28C10 30 2 31 7 22Z"/>
      </svg> <b>${officialNames.tuno}</b>
    </header>
    <h1>${title}</h1>${prompt}
    ${await read(file + '.svg')}
    <footer><strong>Music is more fun with a friend like Uno!</strong><br>
      Practice with him at <a href="https://tuno.cc/">tuno.cc</a></footer>
  </section>`));

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html lang="en"><title>Color with ${officialNames.character}</title>
    <style>
      ${faces}
      @page {size:letter;margin:0}
      body {margin:0;font:600 14pt/1.3 Nunito;text-align:center}
      section {box-sizing:border-box;height:792pt;padding:36pt 46pt;break-after:page}
      header {display:flex;align-items:center;gap:7pt;font-weight:800}
      span {width:230pt;border-bottom:1.4pt solid;margin:12pt auto 0 0}
      b {font-size:23pt;font-weight:1000;letter-spacing:-1pt}
      h1 {font-size:30pt;font-weight:1000;margin:14pt 0 0}
      section > svg {display:block;width:520pt;height:540pt;margin:18pt auto}
      footer {font-size:13pt}
      a {color:black;font-weight:800}
    </style>${sheets.join('')}`);
  await page.evaluate(() => document.fonts.ready);
  for (const [index, [name]] of [...pages, ['packet']].entries()) {
    await page.pdf({
      path: fileURLToPath(new URL('pdf/' + name + '.pdf', import.meta.url)),
      preferCSSPageSize: true,
      pageRanges: name === 'packet' ? '' : String(index + 1),
    });
  }
} finally {
  await browser.close();
}
