import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { community } from './built-brand.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const output = 'dist/validation/resources-' + engine;
const host = await hostBuild();
const browser = await ({ chromium, firefox })[engine].launch();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(6000);
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  const visit = async path => {
    assert.ok((await page.goto(new URL(path, host.url).href)).ok());
    await page.locator('h1').waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  await visit('/');
  assert.equal(await page.locator('.story').count(), 4);
  assert.equal(await page.locator('[href="/resources/"]').count(), community ? 0 : 2);
  assert.ok(!requests.some(url => url.includes('/resources/')));
  assert.ok(!host.files.get('suite-sw.js').toString().includes('resources/coloring/'));
  if (community) {
    assert.ok(![...host.files.keys()].some(name => name.startsWith('resources/')));
  } else {
    await page.locator('.resource-card').press('Enter');
    await page.waitForURL('**/resources/');
    await page.goBack();
    await page.waitForURL(new URL('/', host.url).href);
    for (const profile of viewportProfiles) {
      await page.setViewportSize(profile.viewport);
      const themes = ['classroom', 'chromebook', 'phone', 'tablet'].includes(profile.id)
        ? ['sunny', 'under', 'wonderland', 'classic'] : ['sunny'];
      for (const theme of themes) {
        for (const route of ['/', '/resources/']) {
          await visit(route + '?theme=' + theme);
          const name = [profile.id, theme, route === '/' ? 'home' : 'resources'].join('-');
          await page.evaluate(() => Promise.all([...document.images].filter(i => i.src && i.y < innerHeight).map(i => i.decode())));
          await page.screenshot({ path: output + '/' + name + '.png' });
          const [x, y] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
          assert.ok(x <= 1, name + ' overflow ' + x);
          if (route === '/' && profile.id.startsWith('chromebook')) assert.ok(y <= 1, name + ' scroll ' + y);
        }
      }
    }
    assert.ok(!requests.some(url => /\.pdf$|\/previews\//.test(url)));
    await page.locator('.theme-toggle').click();
    await page.locator('[data-choice=classic]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'classic');
    await page.locator('.theme-toggle').click();
    await page.locator('.appearance-picker input').check();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => localStorage.getItem('tuno.theme.v1')), null);
    await page.locator('.arcade-back').click();
    await page.locator('footer [href="/resources/"]').click();
    await page.locator('.sheet-card').first().waitFor();
    const downloads = await page.locator('a[download]').all();
    assert.equal(await page.locator('.sheet-card').count(), 18);
    assert.equal(await page.locator('.packet-downloads a').count(), 2);
    assert.equal(downloads.length, 21);
    for (const a of downloads) {
      // Keep sequential downloads below Chromium's burst limit.
      await page.waitForTimeout(150);
      const result = page.waitForEvent('download');
      await a.press('Enter');
      const file = await result;
      assert.deepEqual(await readFile(await file.path()), host.files.get(new URL(file.url()).pathname.slice(1)));
    }
    for (const card of await page.locator('.sheet-card').all()) {
      await card.locator('.sheet-preview').press('Enter');
      await page.locator('.sheet-dialog img').evaluate(img => img.decode());
      assert.equal(await page.locator('.sheet-dialog a').getAttribute('href'), await card.locator('.open-pdf').getAttribute('href'));
      await page.keyboard.press('Escape');
      assert.ok(await card.locator('.sheet-preview').evaluate(el => el.matches(':focus')));
    }
    await page.evaluate(() => { window.print = () => { window.printed = document.querySelector('.print-sheet').src; }; });
    await page.locator('.sheet-actions button').first().click();
    await page.waitForFunction(() => window.printed?.endsWith('/backyard-drum-solo.webp'));
    if (engine === 'chromium') {
      const result = await page.pdf({ preferCSSPageSize: true, path: output + '/print.pdf' });
      assert.equal(result.toString('latin1').match(/\/Type \/Page\b/g)?.length, 1);
    }
    await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); window.print = undefined; });
    assert.equal(await page.locator('.print-sheet').count(), 0);
    const request = page.context().waitForEvent('request', req => req.url().endsWith('/backyard-drum-solo.pdf'));
    await page.locator('.sheet-actions button').first().click();
    await request;
  }
  assert.deepEqual(errors, []);
  console.log(engine, community ? 'community' : 'official', 'resources passed');
} finally {
  await browser.close();
  await host.close();
}
