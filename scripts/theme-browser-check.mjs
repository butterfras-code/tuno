import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine), `Unsupported browser: ${engine}`);

const output = `dist/validation/theme-wonderland-${engine}`;
await mkdir(output, { recursive: true });

const host = await hostBuild();
const origin = new URL(host.url).origin;
const browser = await ({ chromium, firefox })[engine].launch();

try {
  // 1. Desktop interaction lifecycle: initial Fireside, single-click On/Off, double-click Easter egg,
  // persistence, single-click exit, double-click step-back, keyboard Shift+Enter/Shift+Space, and query override.
  const desktop = await browser.newContext({ viewport: primaryViewports[1].viewport });
  const page = await desktop.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(origin + '/');
  const toggle = page.locator('.theme-toggle');
  await toggle.waitFor();

  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'fireside');
  assert.equal(await toggle.textContent(), 'Holiday theme: On');

  // Single-click cycles between Fireside and Default only.
  await toggle.click();
  await page.waitForFunction(() => !document.documentElement.dataset.theme);
  assert.equal(await toggle.textContent(), 'Holiday theme: Off');

  await toggle.click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'fireside');
  assert.equal(await toggle.textContent(), 'Holiday theme: On');

  // Double-click unlocks Festive Wonderland Easter egg.
  await toggle.dblclick();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'wonderland');
  assert.equal(await toggle.textContent(), 'Holiday theme: MAX!');
  await page.locator('.theme-toast--wonderland').waitFor({ state: 'visible' });
  assert.match(await page.locator('.theme-toast--wonderland').textContent(), /Festive Wonderland/);
  assert.equal(await page.locator('.theme-garland--wonderland').isVisible(), true);
  assert.equal(await page.locator('.theme-snowfall--wonderland').isVisible(), true);
  assert.equal(await page.locator('.theme-frame--wonderland').isVisible(), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('tuno.theme.v1')), 'wonderland');

  // Reload persists Wonderland.
  await page.reload();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'wonderland');
  assert.equal(await toggle.textContent(), 'Holiday theme: MAX!');

  // Single-click exits Wonderland directly to Default.
  await toggle.click();
  await page.waitForFunction(() => !document.documentElement.dataset.theme);
  assert.equal(await toggle.textContent(), 'Holiday theme: Off');

  // Double-click from Default unlocks Wonderland; double-click in Wonderland returns to Fireside.
  await toggle.dblclick();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'wonderland');
  await toggle.dblclick();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'fireside');
  assert.equal(await toggle.textContent(), 'Holiday theme: On');

  // Keyboard Shift+Enter activates Wonderland, Shift+Space returns to Fireside.
  await toggle.focus();
  await page.keyboard.press('Shift+Enter');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'wonderland');
  await page.keyboard.press('Shift+Space');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'fireside');

  // ?theme=wonderland query override applies visually without overwriting saved preference.
  await page.evaluate(() => localStorage.setItem('tuno.theme.v1', 'default'));
  await page.goto(origin + '/tune/?theme=wonderland');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'wonderland');
  assert.equal(await page.evaluate(() => localStorage.getItem('tuno.theme.v1')), 'default');
  await page.locator('.uno-costume--wonderland').first().waitFor({ state: 'visible' });

  assert.deepEqual(errors, [], 'Desktop theme interaction had page errors');
  await desktop.close();

  // 2. Mobile touch double-tap unlocks Wonderland.
  const phoneProfile = primaryViewports.find(p => p.id === 'phone');
  const touchCtx = await browser.newContext({ viewport: phoneProfile.viewport, hasTouch: true });
  const touchPage = await touchCtx.newPage();
  const touchErrors = [];
  touchPage.on('pageerror', error => touchErrors.push(error.message));

  await touchPage.goto(origin + '/');
  const touchToggle = touchPage.locator('.theme-toggle');
  await touchToggle.tap();
  await touchPage.waitForTimeout(80);
  await touchToggle.tap();
  await touchPage.waitForFunction(() => document.documentElement.dataset.theme === 'wonderland');
  assert.equal(await touchToggle.textContent(), 'Holiday theme: MAX!');
  assert.deepEqual(touchErrors, [], 'Touch double-tap had page errors');
  await touchCtx.close();

  // 3. Responsive containment, footer targets, header height, dialogs, and visual screenshots in Wonderland.
  const checkProfiles = [
    ...primaryViewports,
    viewportProfiles.find(p => p.id === 'narrow'),
    viewportProfiles.find(p => p.id === 'phone-landscape'),
  ];
  const routes = ['/', '/arcade/', '/tune/', '/tone/', '/tempo/', '/notes/', '/rhythm/'];

  for (const profile of checkProfiles) {
    const context = await browser.newContext({ viewport: profile.viewport, hasTouch: profile.hasTouch });
    try {
      const p = await context.newPage();
      p.setDefaultTimeout(10000);
      const routeErrors = [];
      p.on('pageerror', error => routeErrors.push(error.message));
      await p.addInitScript(() => localStorage.setItem('tuno.theme.v1', 'wonderland'));

      for (const route of routes) {
        await p.goto(new URL(route, host.url).href);
        await p.locator('h1').waitFor();
        await p.evaluate(() => document.fonts.ready);
        assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'wonderland');
        assert.equal(await p.locator('.theme-toggle').textContent(), 'Holiday theme: MAX!');

        const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        assert.equal(overflow, false, `${profile.id} ${route}: horizontal overflow in Wonderland`);

        if (['/tune/', '/tone/', '/tempo/', '/notes/', '/rhythm/'].includes(route)) {
          const headerHeight = await p.locator('.suite-header').evaluate(node => node.getBoundingClientRect().height);
          assert.ok(headerHeight <= 80, `${profile.id} ${route}: .suite-header height ${headerHeight} exceeds 80px`);
        }

        const footerLinksOk = await p.locator('footer.suite-footer .information-navigation button:visible, footer.suite-footer .information-navigation a:visible').evaluateAll(
          (nodes, width) => nodes.every(node => {
            const r = node.getBoundingClientRect();
            return r.x >= -1 && r.right <= width + 1 && r.height >= 44;
          }),
          profile.viewport.width,
        );
        assert.equal(footerLinksOk, true, `${profile.id} ${route}: footer target clipped or smaller than 44px`);

        if (primaryViewports.some(v => v.id === profile.id)) {
          const name = route === '/' ? 'launcher' : route.replaceAll('/', '');
          await p.screenshot({ path: `${output}/${profile.id}-${name}.png` });
        }

        if (route !== '/' && route !== '/arcade/') {
          await p.locator('footer').getByRole('button', { name: 'About', exact: true }).click();
          const dialog = p.getByRole('dialog');
          await dialog.waitFor();
          const bounds = await dialog.boundingBox();
          assert.ok(
            bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= profile.viewport.width + 1 && bounds.y + bounds.height <= profile.viewport.height + 1,
            `${profile.id} ${route}: About dialog outside viewport`,
          );
          assert.equal(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1), true, `${profile.id} ${route}: About dialog overflow`);
          await p.keyboard.press('Escape');
        }
      }
      assert.deepEqual(routeErrors, [], `${profile.id}: page errors in Wonderland`);
    } finally {
      await context.close();
    }
  }

  // 4. Reduced motion check in Wonderland.
  const reducedCtx = await browser.newContext({ viewport: primaryViewports[0].viewport, reducedMotion: 'reduce' });
  const reducedPage = await reducedCtx.newPage();
  const reducedErrors = [];
  reducedPage.on('pageerror', error => reducedErrors.push(error.message));
  await reducedPage.addInitScript(() => localStorage.setItem('tuno.theme.v1', 'wonderland'));
  await reducedPage.goto(origin + '/');
  assert.equal(await reducedPage.locator('.theme-snow-layer--mid').evaluate(node => getComputedStyle(node).animationName), 'none');
  await reducedPage.goto(origin + '/tune/');
  assert.equal(await reducedPage.locator('.uno-costume--wonderland').first().isVisible(), true);
  assert.deepEqual(reducedErrors, [], 'Reduced motion Wonderland had page errors');
  await reducedCtx.close();

  console.log(`${engine}: Festive Wonderland Easter egg, touch/keyboard triggers, persistence, responsive containment, and reduced motion passed.`);
} finally {
  await browser.close();
  await host.close();
}
