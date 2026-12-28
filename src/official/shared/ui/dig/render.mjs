// Regenerate with node src/official/shared/ui/dig/render.mjs (Playwright Chromium).
// Only the finished sheet ships. Each SVG has its own document and paint IDs.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { picture, state, FRAME } from '../uno/story/acting.js';
import { welcome as daisy } from '../daisy/stills.js';
import { welcome as trooper } from '../trooper/stills.js';
import { pair, FILM } from './pair-film2.mjs';
import { frame } from './uno-film3.mjs';
import { friend, LOOP } from './friends-film.mjs';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const columns = 10, strips = {};
  const frames = [];
  function strip(role, count, width, height, draw, still, fps = 16, extra = 0) {
    const top = frames.at(-1)?.bottom ?? 0;
    const bottom = top + Math.ceil((count + 1 + extra) / columns) * height;
    strips[role] = { top, width, height, count, fps, columns };
    for (let i = 0; i <= count + extra; i++) {
      frames.push({ svg: i >= count ? still : draw(i / fps), width, height,
        x: i % columns * width, y: top + Math.floor(i / columns) * height, bottom });
    }
  }
  const options = { small: true, hole: true, nodirt: true };
  // The last two tiles share the same waiting Percy and pile. Uno leaves for side tunnels.
  const waiting = pair(4.55, { ...options, withUno: false });
  strip('pair', FILM * 16, 192, 162, t => pair(t, options), waiting, 16, 1);
  // Crop the existing seated portraits to the margins of their practice frames.
  frames.at(-2).seat = { svg: picture(state('rest'), FRAME.practice), crop: [87, 68, 154, 230], left: 92, tall: 119, flip: true };
  // The kicks repeat exactly until the pause. Store one kick and the tail wag.
  strip('left', 20, 140, 84, t => friend('daisy', t < .7 ? t : t + LOOP - 1.4, options), null, 10 / .7);
  frames.at(-1).seat = { svg: daisy(), crop: [78, 7, 148, 293], left: 48, tall: 82 };
  strip('right', 26, 144, 76, t => friend('trooper', t < .84 ? t : t + LOOP - 1.82, options), null, 12 / .84);
  frames.at(-1).seat = { svg: trooper(), crop: [82, 64, 206, 220], left: 28, tall: 74 };
  strip('solo', 12, 96, 68, t => frame(t, { ...options, cycleOnly: true }), null, 12 / .7);
  await page.setContent(`<canvas width="1920" height="${frames.at(-1).bottom}"></canvas>`);
  for (const tile of frames) {
    await page.evaluate(async ({ svg, width, height, x, y, seat }) => {
      const pen = document.querySelector('canvas').getContext('2d');
      async function load(source) {
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
        await img.decode();
        return img;
      }
      if (svg) pen.drawImage(await load(svg), x, y, width, height);
      if (seat) {
        const [, , w, h] = seat.crop, wide = seat.tall * w / h;
        const img = await load(seat.svg.replace('<svg ', '<svg width="300" height="300" '));
        pen.save();
        pen.translate(x + seat.left + (seat.flip ? wide : 0), y + height - seat.tall - 2);
        if (seat.flip) pen.scale(-1, 1);
        pen.drawImage(img, ...seat.crop, 0, 0, wide, seat.tall);
        pen.restore();
      }
    }, tile);
  }
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/webp', .85));
  await writeFile(new URL('strips.ts', import.meta.url), 'export const strips = ' + JSON.stringify(strips, null, 2) + ';\n');
  await writeFile(new URL('dig.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
