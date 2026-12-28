// Regenerate with node src/official/shared/ui/dig/render.mjs (Playwright Chromium).
// Only the finished sheet ships. Each SVG has its own document and paint IDs.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { pair, FILM } from './pair-film2.mjs';
import { frame } from './uno-film3.mjs';
import { friend, LOOP } from './friends-film.mjs';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const columns = 10, strips = {};
  const frames = [];
  function strip(role, count, width, height, draw, still, fps = 16) {
    const top = frames.at(-1)?.bottom ?? 0;
    const bottom = top + Math.ceil((count + 1) / columns) * height;
    strips[role] = { top, width, height, count, fps, columns };
    for (let i = 0; i <= count; i++) {
      frames.push({ svg: draw(i === count ? still : i / fps), width, height,
        x: i % columns * width, y: top + Math.floor(i / columns) * height, bottom });
    }
  }
  const options = { small: true, hole: true, nodirt: true };
  strip('pair', FILM * 16, 192, 162, t => pair(t, options), .9);
  // The kicks repeat exactly until the pause. Store one kick and the tail wag.
  strip('left', 20, 140, 84, t => friend('daisy', t < .7 ? t : t + LOOP - 1.4, options), .27, 10 / .7);
  strip('right', 26, 144, 76, t => friend('trooper', t < .84 ? t : t + LOOP - 1.82, options), .32, 12 / .84);
  strip('solo', 12, 96, 68, t => frame(t, { ...options, cycleOnly: true }), .3, 12 / .7);
  await page.setContent(`<canvas width="1920" height="${frames.at(-1).bottom}"></canvas>`);
  for (const tile of frames) {
    await page.evaluate(async ({ svg, width, height, x, y }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      document.querySelector('canvas').getContext('2d').drawImage(img, x, y, width, height);
    }, tile);
  }
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/webp', .85));
  await writeFile(new URL('strips.ts', import.meta.url), 'export const strips = ' + JSON.stringify(strips, null, 2) + ';\n');
  await writeFile(new URL('dig.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
