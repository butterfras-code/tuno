import { pastDig } from './rhythm-browser-controls.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine), `Unsupported browser: ${engine}`);
const classic = process.env.TUNO_THEME === 'classic';
const output = `dist/validation/viewports-${engine}${classic ? '-classic' : ''}`;
await mkdir(output, { recursive: true });
const release = JSON.parse(await readFile('dist/release.json', 'utf8'));
const report = {
  engine, revision: release.revision, build: release.build, dirty: release.dirty,
  passed: false, physicalAcceptance: 'not performed', results: [],
};
const host = await hostBuild();
let browser;
try {
  browser = await ({ chromium, firefox })[engine].launch();
  for (const profile of viewportProfiles) {
    const context = await browser.newContext({ viewport: profile.viewport, hasTouch: profile.hasTouch, reducedMotion: 'reduce' });
    await pastDig(context);
    try {
      if (classic) await context.addInitScript(() => localStorage.setItem('tuno.theme.v1','classic'));
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(15000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      for (const route of ['/', '/arcade/', '/tune/', '/tone/', '/tempo/', '/notes/', '/rhythm/']) {
        const result = { profile: profile.id, viewport: profile.viewport, provisional: profile.provisional, route, passed: false };
        report.results.push(result);
        try {
          const response = await page.goto(new URL(route, host.url).href);
          assert.ok(response.ok(), `${route}: HTTP ${response.status()}`);
          await page.locator('h1').waitFor();
          if (classic) assert.equal(await page.locator('html').getAttribute('data-theme'),'classic');
          await page.evaluate(() => document.fonts.ready);
          const name = route === '/' ? 'launcher' : route.replaceAll('/', '');
          await reviewScreenshot(page, { path: `${output}/${profile.id}-${name}.png` });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page horizontal overflow');
          if (route !== '/' && route !== '/arcade/') {
            await page.getByRole('button', {name:'More',exact:true}).click();
            await page.locator('footer').getByRole('button', { name: 'About', exact: true }).click();
            const dialog = page.getByRole('dialog').and(page.locator('#about-information:modal'));
            await dialog.waitFor();
            const bounds = await dialog.boundingBox();
            const { width, height } = profile.viewport;
            assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= width + 1 && bounds.y + bounds.height <= height + 1, 'About dialog outside viewport');
            assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'About dialog horizontal overflow');
            await reviewScreenshot(page, { path: `${output}/${profile.id}-${name}-about.png` });
            await page.keyboard.press('Escape');
            assert.equal(await dialog.count(), 0, 'Escape closes About dialog');
          }
          if (route === '/rhythm/') {
            assert.equal(await page.locator('.rhythm-nav, .activity-toolbar').count(), 0);
            const tools = page.locator('.level-configuration button');
            assert.deepEqual(await tools.evaluateAll(nodes => nodes.map(b => (b.getAttribute('aria-label') || b.textContent).replace(/: .*/, ''))),
              ['Change rhythms', 'Counting style', 'Next Exercise']);
            assert(await tools.evaluateAll(nodes => nodes.every((b, i) => {
              const r = b.getBoundingClientRect();
              return r.height >= 44 && r.right <= innerWidth && r.left >= 0 &&
                b.scrollWidth <= b.clientWidth + 1 && (!i || (nodes[i-1].getBoundingClientRect().right <= r.left &&
                Math.abs(nodes[0].getBoundingClientRect().top - r.top) < 1));
            })), 'All three actions fit on one row');
            const header = page.locator('.suite-header');
            for (const name of ['Help','Share activity']) {
              const box = await header.getByRole('button', { name, exact: true }).evaluate(b => b.getBoundingClientRect().toJSON());
              assert(box && box.width >= 44 && box.height >= 44 && box.right <= profile.viewport.width, name + ' ' + JSON.stringify(box));
            }
            const count = page.locator('[data-count-id]').first();
            await count.focus(); await page.keyboard.press('1');
            const answer = await count.textContent();
            const cursor = page.locator('.count-slot[aria-pressed=true]');
            const selected = await cursor.getAttribute('data-count-id');
            const scroll = await page.locator('.passage-scroll').evaluate(el => el.scrollLeft);
            await page.getByRole('button', { name: 'Help', exact: true }).click();
            const help = page.locator('#help-view');
            await help.waitFor({ state: 'visible' });
            assert.equal(await page.locator('#practice-view').isVisible(), true);
            assert.equal(await page.locator('#settings-view').isVisible(), false);
            assert(await page.locator('#help-view-dialog').evaluate(d => d.matches(':modal') && d.contains(document.activeElement)));
            assert.equal(await page.title(), release.edition === 'community' ? 'Help — Rhythm' : 'Help — Uno234');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Help has no horizontal overflow');
            await reviewScreenshot(page, { path: `${output}/${profile.id}-rhythm-help.png`, fullPage: true });
            await page.goBack(); await help.waitFor({ state: 'hidden' });
            await page.goForward(); await help.waitFor({ state: 'visible' });
            await page.keyboard.press('Escape');
            await page.getByRole('button', { name: 'Counting style', exact: true }).click();
            await page.locator('#settings-view').waitFor({ state: 'visible' });
            assert.equal(await help.isVisible(), false);
            await page.goBack(); await page.locator('#settings-view').waitFor({state:'hidden'});
            await page.goForward(); await page.locator('#settings-view').waitFor({state:'visible'});
            await page.getByRole('button', { name: 'Close Counting style', exact: true }).click();
            await page.locator('#settings-view').waitFor({state:'hidden'});
            await count.waitFor({ state: 'visible' });
            assert.equal(await count.textContent(), answer, 'Help navigation preserves the answer');
            assert.equal(await cursor.getAttribute('data-count-id'), selected);
            assert.equal(await page.locator('.passage-scroll').evaluate(el => el.scrollLeft), scroll);
            assert(await page.locator('.counting-style-trigger').evaluate(b => b === document.activeElement));
          }
          assert.deepEqual(errors, [], 'No uncaught page errors');
          result.passed = true;
        } catch (error) {
          result.error = error.message;
          throw new Error(`${profile.id} ${route}: ${error.message}`, { cause: error });
        }
      }
    } catch (error) {
      await captureFailure(browser, error);
      throw error;
    } finally { await context.close(); }
    console.log(`${engine}: ${profile.id} passed`);
  }
  report.passed = true;
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await writeFile(`${output}/results.json`, JSON.stringify(report, null, 2));
  await browser?.close();
  await host.close();
}
