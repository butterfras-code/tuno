// Writes the outlines Ollie's daydream starts and ends on, read from his live rig. Run it after changing the rig or dream-poses.js:
//   node scripts/ollie-outlines.mjs          writes src/official/shared/ui/ollie/outlines.js
//   node scripts/ollie-outlines.mjs --check  fails if the file no longer matches his drawing
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from './test-browsers.mjs';

const file = 'src/official/shared/ui/ollie/outlines.js';
const paths = [
  'Far-haunch-Folded-leg',
  'Torso-Mantle',
  'Chest-Bib',
  'Chest-Collar-band',
  'Chest-Collar-tag',
  'Chest-Collar-letter',
  'Far-foreleg-Leg',
  'Near-haunch-Hip-and-hock',
  'Near-foreleg-Leg',
  'Head-Far-ear-Shell',
  'Head-Far-ear-Lining',
  'Head-Near-ear-Shell',
  'Head-Near-ear-Lining',
  'Head-Skull-Face',
  'Head-Muzzle-and-jaw-Nose-Leather',
  'Head-Eyes-Far-iris',
  'Head-Eyes-Near-iris',
];
const turns = ['Head', 'Head-Far-ear', 'Head-Near-ear'];
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `import art from './src/official/shared/ui/ollie/Storybook.svg';
import { dress } from './src/official/shared/ui/ollie/collar.js';
import { mount, rig } from './src/official/shared/ui/ollie/renderer.js';
import { calibrate, preset } from './src/official/shared/ui/ollie/model.js';
import { alert, tiny } from './src/official/shared/ui/ollie/dream-poses.js';
window.read = (paths, turns) => Object.fromEntries(Object.entries({ alert, tiny }).map(([name, pose]) => {
  const svg = mount(document.createElement('div'), dress(art, 'Storybook'), ''), { render, id } = rig(svg, 'Storybook', '');
  render({ ...preset('Storybook', 0), ...pose }, calibrate('Storybook'));
  return [name, Object.fromEntries([...paths.map((key) => [key, id(key).getAttribute('d')]), ...turns.map((key) => [key + ' turn', id(key).getAttribute('transform')])])];
}));`,
  },
  bundle: true,
  write: false,
  loader: { '.svg': 'text' },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent('<main></main>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const found = await page.evaluate(([a, b]) => window.read(a, b), [paths, turns]);
  const round = (text) => text.replace(/-?\d+\.\d+(?:e-?\d+)?/g, (n) => String(Math.round(n * 100) / 100));
  const text =
    '// Written by scripts/ollie-outlines.mjs from his live rig. Do not edit.\n' +
    Object.entries(found)
      .map(
        ([name, set]) =>
          `export const ${name} = {\n${Object.entries(set)
            .map(([key, d]) => `  '${key}':\n    '${round(d)}',\n`)
            .join('')}};\n`,
      )
      .join('');
  if (process.argv.includes('--check')) {
    assert.equal(readFileSync(file, 'utf8'), text, 'His rig has changed. Run node scripts/ollie-outlines.mjs');
    console.log('The daydream starts and ends on his own outlines.');
  } else writeFileSync(file, text);
} finally {
  await browser.close();
}
