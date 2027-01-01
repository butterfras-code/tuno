import { captureFailure, reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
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
  assert.equal(await page.locator('[href="/resources/"]').count(), 2);
  assert.ok(!requests.some(url => url.includes('/resources/')));
  assert.ok(!host.files.get('suite-sw.js').toString().includes('resources/'));
  const links = ['notes', 'rhythm', 'staff'].map(type => '/resources/worksheets/?type=' + type);
  if (!community) links.push('/resources/coloring/');
  const targets = selector => page.locator(selector).evaluateAll(nodes => nodes.map(a => a.getAttribute('href')));
  assert.deepEqual(await targets('.resource-shortcut'), ['/board/', '/learn/?from=home', ...links]);
  await page.locator('.resource-home').press('Enter');
  await page.waitForURL('**/resources/');
  assert.deepEqual(await targets('.resource-grid a'), ['/board/', '/learn/?from=resources', ...links]);
  assert.ok(!requests.some(url => /packet\.js|worksheets\/app|\.pdf$/.test(url)));
  for (const [index, href] of links.entries()) {
    await page.locator('.resource-grid a').nth(index + 2).press('Enter');
    await page.waitForURL(new URL(href, host.url).href);
    if (index < 3) await page.locator('#' + ['notes','rhythm','paper'][index]).waitFor();
    else await page.locator('.sheet-card').first().waitFor();
    await page.locator('.shell-back').click();
    await page.waitForURL('**/resources/');
  }
  await page.locator('.shell-home').click();
  await page.locator('.resource-shortcut').nth(4).click();
  await page.locator('#paper').waitFor();
  await page.goBack();
  await page.waitForURL(new URL('/', host.url).href);
  await page.goForward();
  await page.locator('#paper').waitFor();
  await page.goBack();
  if (community) {
    assert.deepEqual([...host.files.keys()].filter(name => name.startsWith('resources/')).sort(),
      ['resources/index.html', 'resources/worksheets/app.css', 'resources/worksheets/app.js', 'resources/worksheets/index.html']);
  } else {
    await page.locator('.resource-home').press('Enter');
    await page.waitForURL('**/resources/');
    await page.goBack();
    await page.waitForURL(new URL('/', host.url).href);
    const decodeVisible = () => page.evaluate(() => Promise.all([...document.images].filter(i => i.src && i.y < innerHeight).map(i => i.decode())));
    const checkSelectionFit = async name => {
      const fit = await page.evaluate(() => {
        const main = document.querySelector('main');
        const bar = document.querySelector('.selection-bar');
        return bar.getBoundingClientRect().bottom <= innerHeight && bar.scrollWidth <= bar.clientWidth + 1 &&
          main.scrollWidth <= main.clientWidth + 1 && main.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top;
      });
      assert.ok(fit, name + ' selection toolbar');
    };
    const checkLayout = async (route, theme, profiles) => {
      await visit(route + '?theme=' + theme);
      const keepSelected = route === '/resources/coloring/' && !savesPictures();
      if (keepSelected) await page.locator('.select-sheet input').first().press('Space');
      for (const profile of profiles) {
        await page.setViewportSize(profile.viewport);
        const name = [profile.id, theme, route === '/' ? 'home' : route === '/resources/' ? 'hub' : 'resources'].join('-');
        await decodeVisible();
        // The landing page repaints its scenery in a ResizeObserver. Cached
        // images may decode before the browser delivers that resize.
        if (route === '/') await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        if (!keepSelected) await reviewScreenshot(page, { path: output + '/' + name + '.png' });
        if (route === '/') assert.equal(await page.locator('.resource-shortcuts').isVisible(), profile.viewport.width > 900);
        if (route === '/resources/coloring/') {
          if (!keepSelected) await page.locator('.select-sheet input').first().press('Space');
          await checkSelectionFit(name);
          await reviewScreenshot(page, { path: output + '/' + name + '-selected.png' });
          if (!keepSelected) await page.locator('.select-sheet input').first().press('Space');
        }
        const [x, y] = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
        assert.ok(x <= 1, name + ' overflow ' + x);
        if (route === '/' && profile.id.startsWith('chromebook')) assert.ok(y <= 1, name + ' scroll ' + y);
      }
      if (keepSelected) await page.locator('.select-sheet input').first().press('Space');
    };
    const allRoutes = ['/', '/resources/', '/resources/coloring/'];
    for (const route of allRoutes) await checkLayout(route, 'sunny', viewportProfiles);
    const themedProfiles = viewportProfiles.filter(profile => (savesPictures() ? ['classroom', 'chromebook', 'phone', 'tablet'] : ['chromebook', 'phone']).includes(profile.id));
    const chromebookProfiles = viewportProfiles.filter(profile => profile.id.startsWith('chromebook'));
    const themedRoutes = savesPictures() ? allRoutes : ['/resources/', '/resources/coloring/'];
    // Keep 'wonderland' last and '/resources/coloring/' last so the theme-toggle check below still starts off 'classic'.
    for (const theme of ['under', 'classic', 'wonderland']) {
      if (!savesPictures()) await checkLayout('/', theme, chromebookProfiles);
      for (const route of themedRoutes) await checkLayout(route, theme, themedProfiles);
    }
    await page.setViewportSize(viewportProfiles.at(-1).viewport);
    assert.ok(!requests.some(url => /\.pdf$|\/previews\//.test(url)));
    await page.locator('.theme-toggle').click();
    await page.locator('[data-choice=classic]').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'classic');
    await page.locator('.theme-toggle').click();
    await page.locator('.appearance-picker input').check();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => localStorage.getItem('tuno.theme.v1')), null);
    await page.locator('.shell-back').click();
    await page.locator('.shell-home').click();
    await page.getByRole('button',{name:'More',exact:true}).click();
    await page.locator('footer [href="/resources/"]').click();
    await page.locator('.resource-grid a[href="/resources/coloring/"]').click();
    await page.locator('.sheet-card').first().waitFor();
    const downloads = await page.locator('a[download]').all();
    const inventory = JSON.parse(await readFile(new URL('../src/official/resources/inventory.json', import.meta.url), 'utf8'));
    const sheetCount = inventory.items.length;
    const expectedFiles = ['index.html', inventory.packet, ...inventory.items.flatMap(item => [item.pdf, item.preview, item.thumbnail])];
    const coloringFiles = [...host.files.keys()].filter(path => path.startsWith('resources/coloring/'));
    assert.deepEqual(coloringFiles.sort(), expectedFiles.map(file => 'resources/coloring/' + file).sort());
    assert.equal(await page.locator('.sheet-card').count(), sheetCount);
    assert.equal(downloads.length, sheetCount + 1);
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
    const checks = page.locator('.select-sheet input');
    const status = page.locator('.selection-count');
    const save = page.getByRole('button', { name: 'Download selected' });
    const selectAll = page.getByRole('button', { name: 'Select all' });
    const clear = page.getByRole('button', { name: 'Clear', exact: true });
    const print = page.getByRole('button', { name: 'Print selected' });
    const selectedCount = () => page.locator('.select-sheet input:checked').count();
    assert.equal(await status.getAttribute('role'), 'status');
    assert.ok(await checks.evaluateAll(nodes => nodes.every(node => node.ariaLabel?.startsWith('Select '))));
    assert.ok(!await save.isVisible());
    await checks.last().press('Space');
    assert.equal(await status.innerText(), '1 page selected');
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('.jump-to-packet').last().evaluate(button => button.matches(':focus-visible')));
    await page.keyboard.press('Enter');
    assert.ok(await selectAll.evaluate(button => button.matches(':focus')));
    await page.locator('.sheet-preview').last().press('Enter');
    await page.keyboard.press('Escape');
    assert.ok(await checks.last().isChecked());
    await page.locator('.theme-toggle').click();
    await page.locator('[data-choice=under]').click();
    assert.ok(await checks.last().isChecked());
    assert.ok(!requests.some(url => url.endsWith('/packet.js')));
    const urls = await page.locator('.sheet-card .open-pdf').evaluateAll(nodes => nodes.map(a => a.href));
    async function packet(indices) {
      const start = requests.length;
      const download = page.waitForEvent('download', { timeout: 30000 });
      await save.press('Enter');
      const file = await download;
      assert.equal(file.suggestedFilename(), `tUno-Coloring-Pages-${indices.length}.pdf`);
      await file.saveAs(output + '/' + file.suggestedFilename());
      const doc = await PDFDocument.load(await readFile(await file.path()));
      assert.equal(doc.getPageCount(), indices.length);
      for (const sheet of doc.getPages()) assert.deepEqual(sheet.getSize(), { width: 612, height: 792 });
      assert.deepEqual(requests.slice(start).filter(url => url.endsWith('.pdf')), indices.map(i => urls[i]));
    }
    await page.route('**/resources/packet.js', route => route.abort(), { times: 1 });
    await save.click();
    await page.getByText(/PDF unavailable/).waitFor();
    assert.equal(await selectedCount(), 1);
    await packet([sheetCount - 1]);
    await checks.first().press('Space');
    const selection = [0, sheetCount - 1];
    assert.equal(await selectedCount(), selection.length);
    // Suspend a request, then fail it. A second attempt must keep exactly this selection.
    let fail;
    const pending = new Promise(resolve => { fail = resolve; });
    await page.route(urls[0], async route => { await pending; await route.abort(); }, { times: 1 });
    const started = page.waitForRequest(urls[0]);
    await save.click();
    await started;
    assert.equal(await status.innerText(), 'Building PDF…');
    assert.ok(await save.isDisabled());
    fail();
    await page.getByText(/PDF unavailable/).waitFor();
    assert.equal(await selectedCount(), selection.length);
    await packet(selection);
    await page.evaluate(() => { window.print = () => { window.printed = [...document.querySelectorAll('.print-sheet')].map(img => img.src); }; });
    await print.click();
    await page.waitForFunction(count => window.printed?.length === count, selection.length);
    assert.deepEqual(await page.evaluate(() => window.printed), selection.map(i =>
      urls[i].replace('/pdf/', '/previews/').replace('.pdf', '.webp')));
    if (engine === 'chromium') {
      const bytes = await page.pdf({ preferCSSPageSize: true, path: output + '/print-selected.pdf' });
      assert.equal((await PDFDocument.load(bytes)).getPageCount(), selection.length);
    }
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await checks.first().uncheck();
    await selectAll.press('Enter');
    assert.equal(await selectedCount(), sheetCount);
    await packet([...Array(sheetCount).keys()]);
    await checks.first().uncheck();
    assert.equal(await selectedCount(), sheetCount - 1);
    await clear.press('Enter');
    assert.equal(await selectedCount(), 0);
    assert.ok(!await save.isVisible());
    await page.evaluate(() => { window.printed = null; window.print = () => { window.printed = document.querySelector('.print-sheet').src; }; });
    await page.locator('.sheet-actions button').first().click();
    await page.waitForFunction(path => window.printed?.endsWith(path), inventory.items[0].preview);
    if (engine === 'chromium') {
      const result = await page.pdf({ preferCSSPageSize: true, path: output + '/print.pdf' });
      assert.equal(result.toString('latin1').match(/\/Type \/Page\b/g)?.length, 1);
    }
    await page.evaluate(() => { window.dispatchEvent(new Event('afterprint')); window.print = undefined; });
    assert.equal(await page.locator('.print-sheet').count(), 0);
    const request = page.context().waitForEvent('request', req => req.url() === urls[0]);
    await page.locator('.sheet-actions button').first().click();
    await request;
  }
  assert.deepEqual(errors, []);
  console.log(engine, community ? 'community' : 'official', 'resources passed');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
