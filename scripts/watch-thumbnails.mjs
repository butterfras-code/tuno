/** Draws the filmstrip's pictures from the running app: npm run watch:thumbnails [-- journey or lesson …]
 * Each journey plays in the ordinary app up to the milestone named in src/watch/catalog.ts. A lesson shows its first step,
 * close up, as the learner finds it. The Grand Tour (grand-tour) shows its hosts as they welcome everyone. It uses the official build in
 * dist/. Community shows plain tiles and needs no pictures. Review the changed files before committing them. Nothing
 * regenerates them on its own. */
import { mkdir, writeFile } from 'node:fs/promises';
import { catalog } from '../src/watch/catalog.ts';
import { tour } from '../src/watch/library.ts';
import { lessons } from '../src/watch/lessons/catalog.ts';
import { community } from './built-brand.mjs';
import { watchHost } from './journeys/front.mjs';
import { performJourney } from './journeys/runner.mjs';
import { chromium } from './test-browsers.mjs';

// The app at a small landscape size, so that its details survive in a small picture.
const viewport = { width: 880, height: 550 }, size = { width: 400, height: 250 };
if (community) throw Error('Pictures come from the official edition: npm run build:official');
const folder = new URL('../src/official/watch/thumbnails/', import.meta.url);
const asked = process.argv.slice(2), asks = ({ id }) => !asked.length || asked.includes(id), known = [...catalog, ...lessons, tour].map(item => item.id);
if (asked.some(id => !known.includes(id))) throw Error('Unknown journey or lesson. Choose from: ' + known.join(', '));

await mkdir(folder, { recursive: true });
const browser = await chromium.launch(), host = await watchHost(), { origin } = host;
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
async function keep(id, moment, picture) {
  const webp = await shrink(picture);
  await writeFile(new URL(id + '.webp', folder), webp);
  console.log(`${id} at “${moment}”: ${(webp.length / 1024).toFixed(1)} KB`);
}
try {
  await Promise.all([...catalog.filter(asks).map(async journey => {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, serviceWorkers: 'block' });
    let picture;
    await performJourney(context, origin, journey.id, { stopAt: journey.thumbnail, look: async (milestone, page) => {
      if (milestone !== journey.thumbnail) return;
      // Let a color or a panel finish arriving. Only Ollie's best moment does not wait.
      if (!journey.interstitial) await page.waitForTimeout(700);
      await page.addStyleTag({ content: '#offline-status, .dock-status { display: none !important }' });
      picture = await page.screenshot();
    } });
    await keep(journey.id, journey.thumbnail, picture);
    await context.close();
  }), ...lessons.filter(asks).map(async lesson => {
    if (lesson.id === 'tune-one-note') {
      const page = await browser.newPage({ viewport: { width: 640, height: 620 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
      await page.goto(`${origin}/watch/lesson/?lesson=${lesson.id}&cutscenes=off`);
      const frame = page.frameLocator('#stage iframe');
      await frame.locator('.tuner-mic, .wake-uno-button').filter({ visible: true }).first().click();
      await frame.locator('.pitch-detail', { hasText: 'sharp' }).waitFor();
      await page.waitForTimeout(1500);
      const box = await frame.locator('.tuner-stage').boundingBox();
      const height = Math.min(box.height, 620 - box.y);
      const width = Math.min(box.width, height * 8 / 5);
      const clipHeight = width * 5 / 8;
      const x = Math.max(0, box.x + (box.width - width) / 2);
      const y = Math.max(0, box.y + (box.height - clipHeight) / 2);
      await keep(lesson.id, 'out of tune', await page.screenshot({ clip: { x, y, width, height: clipHeight } }));
      await page.close();
      return;
    }
    if (lesson.id === 'set-your-beat') {
      const page = await browser.newPage({ viewport: { width: 640, height: 620 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
      await page.goto(`${origin}/watch/lesson/?lesson=${lesson.id}&cutscenes=off`);
      const frame = page.frameLocator('#stage iframe');
      await frame.locator('.metronome-play').click();
      await frame.locator('.tempo-controls[data-lesson-here]').waitFor();
      await page.waitForTimeout(400);
      const box = await frame.locator('.metronome-body').boundingBox();
      const target = await frame.locator('.tempo-and-uno').boundingBox();
      const height = Math.min(Math.max(target.height + 24, box.height), 620 - box.y);
      const width = Math.min(640, height * 8 / 5);
      const clipHeight = width * 5 / 8;
      const x = Math.max(0, Math.min(640 - width, target.x + (target.width - width) / 2));
      const y = Math.max(0, Math.min(620 - clipHeight, target.y + (target.height - clipHeight) / 2));
      await keep(lesson.id, 'change speed', await page.screenshot({ clip: { x, y, width, height: clipHeight } }));
      await page.close();
      return;
    }
    const page = await browser.newPage({ viewport: { width: 400, height: 760 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await page.goto(`${origin}/watch/lesson/?lesson=${lesson.id}&cutscenes=off`);
    const here = page.frameLocator('#stage iframe').locator('[data-lesson-here]').first();
    await here.waitFor();
    await page.waitForTimeout(700);
    // What the lesson points at, as wide as the app, with what follows it.
    const box = await here.boundingBox();
    await keep(lesson.id, 'first step', await page.screenshot({ clip: { x: 16, y: box.y - 62, width: 368, height: 230 } }));
    await page.close();
  }), ...[tour].filter(asks).map(async () => {
    // The booth without its banner.
    const page = await browser.newPage({ viewport: { width: 880, height: 680 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await page.goto(origin + '/watch/');
    await page.locator('#interlude').waitFor();
    await page.waitForTimeout(700);
    await keep(tour.id, 'welcome', await page.screenshot({ clip: { x: 0, y: 0, width: 880, height: 550 } }));
    await page.close();
  })]);
} finally { await browser.close(); await host.close(); }
