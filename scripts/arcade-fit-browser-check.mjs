import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
// Check the active task, not the footer or secondary setup panels.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { names } from './built-brand.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const games = {
  craft: ['Start building', '.rc-foreman, .rc-board-scroll, .rc-actions button, .rc-piece, .rc-cancel-select'],
  memory: ['Start game', '.memory-stage, .memory-clock, .memory-play .answer, .memory-play > button'],
  guard: ['Start game', '.yard-queue-panel, .yard-scene, .yard-play .answer, .yard-upgrades, .yard-hud-actions'],
  relay: ['Start relay', '.relay-play'],
  merge: [null, '.dw-board, .dw-options button, .dw-rests button, .dw-pad button'],
  sweeper: [null, '.sweeper-stats, .sweeper-toolbar, .sweeper-scroll'],
};
const targets = new Set(['chromebook','chromebook-short','classroom','phone','phone-landscape','fold8-cover','full']);
const profiles = [...viewportProfiles, {id:'full', viewport:{width:1366,height:768}}];
const engine = process.env.TUNO_BROWSER || 'chromium';
const out = 'dist/validation/arcade-fit-' + engine;
await mkdir(out, {recursive:true});
const browser = await ({chromium, firefox})[engine].launch();
const host = await hostBuild();
const failures = [];
try {
  for (const [game, [start, selector]] of Object.entries(games)) {
    const page = await browser.newPage({viewport:viewportProfiles[1].viewport, reducedMotion:'reduce'});
    await page.addInitScript(() => {
      let seed = 19;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    });
    await page.goto(new URL('/arcade/', host.url).href);
    await page.getByRole('link', {name:'Play ' + names[game]}).click();
    if (start) await page.getByRole('button', {name:start}).click();
    if (game === 'relay') await page.locator('.relay-play .notehead').waitFor();
    if (game === 'merge') {
      await page.locator('.dw-board').focus();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowDown');
    }
    if (game === 'sweeper') await page.getByRole('gridcell').first().click();
    await page.locator(selector).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const {viewport} of profiles.filter(p => targets.has(p.id))) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => {
        window.scrollTo(0,0);
        return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      const key = game + '-' + viewport.width + 'x' + viewport.height;
      async function check(state) {
        const {width,height,overflow,missed} = await page.locator(selector).evaluateAll(nodes => {
          const visible = nodes.filter(el => el.getClientRects().length);
          return {width:innerWidth, height:innerHeight, overflow:document.documentElement.scrollWidth - innerWidth,
            missed:visible.length ? visible.filter(el => {
              const r = el.getBoundingClientRect();
              return r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1;
            }).map(el => el.className) : ['missing task']};
        });
        assert.deepEqual({width,height}, viewport);
        if (overflow > 1 || missed.length) failures.push({key,state,overflow,missed});
      }
      await check('active');
      await reviewScreenshot(page, {path:out + '/' + key + '.jpg', quality:82});
      if (game === 'craft') {
        await page.locator('.rc-piece').first().click();
        await check('selection');
        await page.locator('.rc-cancel-select').click();
        await page.locator('.rc-submit-btn').click();
        await check('feedback');
      }
    }
    await page.close();
  }
  assert.deepEqual(failures, []);
  console.log('Arcade tasks fit at all seven target sizes.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
