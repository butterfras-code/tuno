import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine = process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium;
const browser = await engine.launch();
const output = process.env.TUNO_EVIDENCE_DIR ?? 'dist/validation/teacher-input-' + engine.name();
try {
  const page = await browser.newPage({ viewport: primaryViewports[1].viewport, reducedMotion: 'reduce', hasTouch: true });
  const click = name => page.getByRole('button', { name, exact: true }).click();
  await page.goto(base);
  await click('Start class');
  await page.locator('.suite-toolbar').waitFor();
  await page.goto(base + '/notes/');
  const split = page.locator('.practice-setup .start-split:visible');
  const toggle = split.locator('.start-split-toggle');
  const start = split.locator('.start-split-main');
  for (const theme of ['wonderland', 'sunny', 'under', 'classic']) {
    await page.evaluate(theme => {
      const key = 'tuno.theme.v1';
      localStorage.setItem(key, theme);
      dispatchEvent(new StorageEvent('storage', { key, newValue: theme }));
    }, theme);
    await page.waitForFunction(theme => document.documentElement.dataset.theme === theme, theme);
    for (const mode of ['Live together', 'Independent practice', 'Demo on my screen']) {
      await click(mode);
      const demo = mode === 'Demo on my screen';
      await toggle.waitFor();
      assert.equal(await start.isVisible(), demo);
      for (const profile of viewportProfiles) {
        const id = [theme, mode.split(' ')[0], profile.id].join('-');
        await page.setViewportSize(profile.viewport);
        const box = await split.boundingBox(), input = await toggle.boundingBox();
        const mainWidth = demo ? (await start.boundingBox()).width : 0;
        assert(Math.abs(box.width - mainWidth - input.width) < 1, id + ' split edge');
        assert(input.width >= 44 && input.height >= 44, id + ' target');
        assert(input.x >= 0 && input.x + input.width <= profile.viewport.width + 1, id + ' clipped');
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id);
        if (primaryViewports.includes(profile)) {
          await split.locator('..').screenshot({ path: output + '/' + id + '.png' });
        }
      }
      await page.setViewportSize(primaryViewports[1].viewport);
      await toggle.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      assert(await toggle.evaluate(b => b.matches(':focus-visible') && getComputedStyle(b).outlineStyle !== 'none'));
      await toggle.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Answer with' });
      await dialog.locator('[data-input-tile=solfege]').press('Enter');
      await page.keyboard.press('Escape');
      assert.match(await toggle.getAttribute('aria-label'), /Solfège/);
      await page.setViewportSize(primaryViewports[2].viewport);
      await toggle.tap();
      await dialog.locator('[data-input-tile=names]').tap();
      await page.keyboard.press('Escape');
      assert.match(await toggle.getAttribute('aria-label'), /Note Names/);
      await page.setViewportSize(primaryViewports[1].viewport);
      console.log(theme, mode, viewportProfiles.length, 'layouts, keyboard and touch passed');
    }
  }
  await page.locator('.suite-menu > summary').click();
  await click('End class');
  await page.locator('dialog.class-confirm[open] [data-confirm]').click();
} finally { await browser.close(); }
