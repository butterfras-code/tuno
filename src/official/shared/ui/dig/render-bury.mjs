// Regenerate with node src/official/shared/ui/dig/render-bury.mjs (Playwright Chromium).
// Uno's approved solo cycle alone, at twice the size of dig.webp, so tuNotes need not load that sheet.
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { frame } from './uno-film3.mjs';

const count = 12, width = 192, height = 136, fps = 12 / .7;
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const svgs = Array.from({ length: count }, (_, i) => frame(i / fps, { small: true, hole: true, nodirt: true, cycleOnly: true }));
  const url = await page.evaluate(async ({ svgs, width, height }) => {
    const sheet = document.createElement('canvas');
    sheet.width = width * svgs.length; sheet.height = height;
    const pen = sheet.getContext('2d');
    for (const [i, svg] of svgs.entries()) {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      pen.drawImage(img, i * width, 0, width, height);
    }
    return sheet.toDataURL('image/webp', .85);
  }, { svgs, width, height });
  await writeFile(new URL('bury.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
