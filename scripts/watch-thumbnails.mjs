/** Draws the filmstrip's pictures from the running app: npm run watch:thumbnails [-- journey …]
 * Each journey plays in the ordinary app up to the milestone named in src/watch/catalog.ts. It uses the official build in
 * dist/. Community shows plain tiles and needs no pictures. Review the changed files before committing them. Nothing
 * regenerates them on its own. */
import { mkdir, writeFile } from 'node:fs/promises';
import { catalog } from '../src/watch/catalog.ts';
import { community } from './built-brand.mjs';
import { performJourney } from './journeys/runner.mjs';
import { chromium } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';

// The app at a small landscape size, so that its details survive in a small picture.
const viewport = { width: 880, height: 550 }, size = { width: 400, height: 250 };
if (community) throw Error('Pictures come from the official edition: npm run build:official');
const folder = new URL('../src/official/watch/thumbnails/', import.meta.url);
const asked = process.argv.slice(2), wanted = asked.length ? catalog.filter(journey => asked.includes(journey.id)) : catalog;
if (asked.some(id => !catalog.some(journey => journey.id === id))) throw Error('Unknown journey. Choose from: ' + catalog.map(journey => journey.id).join(', '));

await mkdir(folder, { recursive: true });
const browser = await chromium.launch(), host = await hostBuild(), origin = new URL(host.url).origin;
/** Browsers can write WebP, so this needs no image library. */
async function shrink(png) {
  const page = await browser.newPage();
  const data = await page.evaluate(async ({ source, width, height }) => {
    const image = await createImageBitmap(await (await fetch(source)).blob(), { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', .84);
  }, { source: 'data:image/png;base64,' + png.toString('base64'), ...size });
  await page.close();
  if (!data.startsWith('data:image/webp')) throw Error('This browser cannot write WebP');
  return Buffer.from(data.split(',')[1], 'base64');
}
try {
  await Promise.all(wanted.map(async journey => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, serviceWorkers: 'block' });
    let picture;
    await performJourney(context, origin, journey.id, { stopAt: journey.thumbnail, look: async (milestone, page) => {
      if (milestone !== journey.thumbnail) return;
      // Let a color or a panel finish arriving. Only Ollie's best moment does not wait.
      if (!journey.interstitial) await page.waitForTimeout(700);
      await page.addStyleTag({ content: '#offline-status, .dock-status { display: none !important }' });
      picture = await page.screenshot();
    } });
    const webp = await shrink(picture);
    await writeFile(new URL(journey.id + '.webp', folder), webp);
    await context.close();
    console.log(`${journey.id} at “${journey.thumbnail}”: ${(webp.length / 1024).toFixed(1)} KB`);
  }));
} finally { await browser.close(); await host.close(); }
