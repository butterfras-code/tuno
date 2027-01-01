// Offline art direction only. Reads the filmstrip stills without running or changing any journey.
import { readFileSync, writeFileSync } from 'node:fs';
import { gridToSvgMarkup } from '../src/apps/rhythm-craft/art/pixel-engine.ts';
import { hardHat } from '../src/official/shared/ui/hard-hat.ts';
import { houseArtworks } from '../src/official/apps/rhythm-craft/art/house.ts';
import { chromium } from 'playwright';
import { coverPortrait } from '../src/official/shared/ui/squirrels/index.js';
import { dream, HELD } from '../src/official/shared/ui/ollie/dream.js';
import { guard as uno } from '../src/official/shared/ui/uno/story/guard.js';
import { guard as daisy } from '../src/official/shared/ui/daisy/guard.js';
import { rig } from '../src/official/shared/ui/percy-tug.js';

const folder = new URL('../src/official/watch/thumbnails/', import.meta.url);
const svg = markup => 'data:image/svg+xml;base64,' + Buffer.from(markup).toString('base64');
const shot = id => 'data:image/webp;base64,' + readFileSync(new URL(id + '.webp', folder)).toString('base64');
const oak = svg(readFileSync(new URL('../booth/oak.svg', folder), 'utf8').replace('preserveAspectRatio="none"', ''));
const host = (who, mood, { expression, ...options } = {}) =>
  svg(coverPortrait(who, { act: 'broadcast', mood, ...options }, expression));
const reactions = {
  panic: { gaze: [1, -.48], pupil: .58, brows: [1.25, 1.05], tilts: [-1.45, -1.3], smile: -2.6, open: .98 },
  indignant: { gaze: [.1, -1], brows: [-.6, -.6], tilts: [1.6, 1.6], lids: [.31, .31], smile: -2.3, open: .68 },
  exasperated: { lids: [1, 1], brows: [.3, .55], tilts: [-1.1, -.9], smile: -2.5, open: 0 },
  suspicious: { gaze: [1, .28], lids: [.6, .38], brows: [-.55, 1.2], tilts: [1.25, -.35], smile: -1.4 },
  impressed: { gaze: [.88, -.82], lids: [.33, -.2], brows: [.15, 1.35], tilts: [.4, -.35], smile: .12, open: .25 },
};
const carl = (mood, options) => host('carl', mood, options);
const steph = (mood, options) => host('steph', mood, options);

// Streaks behind the two moving tiles. Leave daylight between their leading edges.
const slide = svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 70">' +
  '<path d="M6 12H117 M38 35H117 M18 58H117" stroke="#fff8cd" stroke-width="7" stroke-linecap="round"/></svg>');

function tug() {
  const { body, head, x, y } = rig.dog(0, .7, 0, 0, 1);
  // The game's six strands, caught between the same two layers as in tug-scene.ts.
  const colors = ['#f36073', '#ff9746', '#ffd962', '#57cb8a', '#48bcec', '#9874e8'];
  const braid = Array.from({ length: 32 }, (_, i) =>
    `<path d="M${x - i * 14} ${y - 19}l-24 38" stroke="${colors[i % 6]}" stroke-width="15"/>`).join('');
  return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-530 -220 910 500">
    <defs>${rig.defs}</defs>${body}<path d="M-410 ${y}H${x}" stroke="#613c29" stroke-width="46"/>${braid}${head}</svg>`);
}

// Back to front. Positions are centers on a 400 × 350 board. Desktop crops to the middle
// 250 units (200 for the leads). Phones keep the extra sky and foreground at the sides' expense.
const layer = (src, x, y, width, angle = 0, flip = false) => ({ src, x, y, width, angle, flip });
const crop = (id, box, x, y, width, angle) => ({ ...layer(shot(id), x, y, width, angle), box });
const covers = {
  'grand-tour': [
    layer(oak, 200, 175, 700),
    layer(carl('dry', { headphones: true }), 278, 156, 553, 8),
    layer(steph('cheer', { headphones: true, speaker: 'steph', mouth: 1 }), 123, 148, 581, -7),
    layer(svg(readFileSync(new URL('../booth/desk.svg', folder))), 200, 385, 475),
    crop('grand-tour', [161, 35, 81, 31], 193, 102, 82, 0),
  ],
  'start-practice': [
    'linear-gradient(120deg,#ffc55b,#ffebaa)',
    layer(steph('hopeful'), 77, 150, 439, 8),
    layer(carl('down'), 317, 140, 452, -12),
    crop('start-practice', [29, 58, 268, 66], 197, 227, 258, -4),
  ],
  'tune-one-note': [
    'linear-gradient(130deg,#ffe074,#bfe7a8)',
    layer(steph('cheer', { speaker: 'steph', mouth: .7 }), 66, 152, 405, 7),
    layer(carl('hopeful'), 334, 148, 412, -10),
    crop('tune-one-note', [10, 6, 134, 42], 200, 112, 146, 3),
    crop('tune-one-note', [120, 64, 274, 102], 200, 232, 240, -3),
  ],
  'set-your-beat': [
    'linear-gradient(135deg,#ffd670,#c8ecd9)',
    layer(steph('cheer', { speaker: 'steph', mouth: .75 }), 82, 175, 420, 7),
    layer(carl('dry', { expression: reactions.exasperated }), 318, 175, 430, -11),
    crop('set-your-beat', [12, 6, 118, 204], 200, 178, 108, -5),
  ],
  'bugle-call': [
    'linear-gradient(145deg,#ffe8a2,#e7edb3)',
    crop('bugle-call', [157, 77, 134, 79], 220, 117, 191, 0),
    crop('bugle-call', [6, 66, 39, 122], 106, 173, 65, -8),
    layer(carl('hopeful', { expression: reactions.impressed }), 238, 236, 540, -14),
  ],
  'rehearsal-board': [
    'radial-gradient(white,#99cecf)',
    layer(carl('protest', { expression: reactions.indignant }), 188, 223, 630, 9),
    crop('rehearsal-board', [13, 3, 374, 86], 200, 103, 253, -5),
  ],
  'mutt-merge': [
    'radial-gradient(#fff3ac,#ffa857)',
    layer(steph('cheer', { speaker: 'steph', mouth: .8, expression: { gaze: [0, 1] } }), 205, 114, 490, -7),
    layer(slide, 63, 254, 118, -7),
    layer(slide, 337, 218, 118, -7, true),
    crop('mutt-merge', [83, 56, 44, 44], 147, 242, 94, -7),
    crop('mutt-merge', [131, 56, 44, 44], 253, 228, 94, 7),
  ],
  'tuner-trail': [
    'linear-gradient(#9ac465,#fff9cc)',
    layer(carl('skeptical', { expression: reactions.suspicious }), 274, 148, 516, -12),
    layer(svg(uno({ joy: 1 })), 138, 229, 383, 8, true),
    crop('tuner-trail', [164, 136, 184, 36], 200, 253, 298, -4),
  ],
  'rhythm-craft': [
    layer(oak, 200, 175, 740),
    layer(svg(gridToSvgMarkup(houseArtworks[2])), 145, 148, 352),
    layer(carl('dry', { expression: reactions.exasperated }), 262, 224, 630, -13),
    layer(svg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-150 -120 300 154">' + hardHat(false) + '</svg>'), 266, 137, 158, -10),
  ],
  'count-then-play': [
    'linear-gradient(125deg,#82c8cb,#d1efd0)',
    layer(steph('cheer', { speaker: 'steph', mouth: .7 }), 132, 206, 521, 7),
    layer(carl('startled'), 261, 223, 506, -9),
    crop('count-then-play', [27, 51, 168, 78], 200, 115, 203, 4),
  ],
  'yard-guard': [
    layer(oak, 200, 175, 750),
    layer(svg(daisy({ bark: 120 })), 43, 158, 197, -9, true),
    layer(svg(uno({ bark: 120 })), 131, 203, 284, -9, true),
    layer(carl('startled', { expression: reactions.panic }), 251, 194, 791, -13),
  ],
  'chromatic-tug': [
    'linear-gradient(150deg,#ffdf78,#fff6c4 45%,#89c39c)',
    layer(carl('skeptical'), 258, 111, 542, 164, true),
    layer(tug(), 278, 224, 649, -9, true),
  ],
  'big-dream': [
    'radial-gradient(#fff9d9,#ffd572 62%,#ea8136)',
    layer(svg(dream(HELD)), 219, 226, 550),
    layer(steph('startled'), 120, 241, 341, 12),
    layer(carl('startled'), 278, 241, 342, -12),
  ],
};

const only = process.argv.slice(2);
const targets = Object.entries(covers).filter(([id]) => !only.length || only.includes(id));
if (only.length && targets.length !== only.length) {
  throw Error(`Unknown cover id: ${only.filter(id => !Object.hasOwn(covers, id)).join(', ')}`);
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 400, height: 350 }, deviceScaleFactor: 2 });
  for (const [id, layers] of targets) {
    await page.evaluate(async layers => {
      document.body.replaceChildren();
      document.body.style.background = 'none';
      for (const layer of layers) {
        if (typeof layer === 'string') { document.body.style.background = layer; continue; }
        const { src, x, y, width, angle, flip } = layer;
        const img = new Image();
        img.src = src;
        img.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${width}px;transform:translate(-50%,-50%) rotate(${angle}deg) scaleX(${flip ? -1 : 1})`;
        if (layer.box) {
          const [left, top, w, h] = layer.box;
          const frame = document.createElement('div');
          frame.style.cssText = img.style.cssText + `;height:${width * h / w}px;overflow:hidden;border-radius:12px;box-shadow:0 4px 9px #36201244`;
          const scale = width / w;
          img.style.cssText = `position:absolute;width:${400 * scale}px;left:${-left * scale}px;top:${-top * scale}px`;
          frame.append(img);
          document.body.append(frame);
        } else document.body.append(img);
        await img.decode();
      }
    }, layers);
    const png = await page.screenshot();
    const webp = await page.evaluate(async source => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', .9);
    }, 'data:image/png;base64,' + png.toString('base64'));
    if (!webp.startsWith('data:image/webp;')) throw Error('This browser cannot write WebP');
    writeFileSync(new URL(id + '.cover.webp', folder), Buffer.from(webp.split(',')[1], 'base64'));
  }
} finally { await browser.close(); }
