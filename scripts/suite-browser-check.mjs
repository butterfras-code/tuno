import { names } from './built-brand.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';

async function checkFooter(page, appName, width) {
  const footer = page.locator('footer.suite-footer');
  assert.equal(await footer.count(), 1);
  const nav = footer.getByRole('navigation', { name: 'Information and installation' });
  for (const rect of await nav.locator('button:visible, a:visible').evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect(); return { x: r.x, right: r.right, height: r.height };
  }))) assert.ok(rect.x >= 0 && rect.right <= width && rect.height >= 44, 'Footer target clipped or too small');
  const more = nav.getByRole('button',{ name:'More' });
  await more.click();
  assert.equal(await nav.getByRole('link', { name: 'Feedback/Suggestions?' }).getAttribute('href'), 'mailto:feedback@tuno.cc');
  for (const [name, title] of [['About', `About ${appName}`], ['Uno', 'Meet Uno'], ['Accessibility', 'Accessibility'], ['Tech help', 'Tech tips'], ['Privacy', 'Your privacy'], ['Install', `Install ${appName}`]]) {
    const trigger = nav.getByRole('button', { name, exact: true });
    if (['Tech help', 'Accessibility'].includes(name) && await page.locator('.footer-more').isVisible()) await page.keyboard.press('Escape');
    if (!await trigger.isVisible()) await more.click();
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await dialog.waitFor();
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth), title + ' overflows');
    const bounds = await dialog.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, title + ' outside viewport');
    assert.equal(await dialog.evaluate(node => node.scrollTop), 0, title + ' must open at the beginning');
    if (name === 'Uno') assert.match(await dialog.textContent(), /Uno was my first dog and my best friend/);
    if (name === 'About') {
      // The texts load when a notice is first opened.
      await dialog.getByText('GNU GPLv3 license', { exact: true }).click();
      await dialog.locator('.license-text').first().filter({ hasText: 'GNU GENERAL PUBLIC LICENSE' }).waitFor();
      await dialog.getByText('Font licenses', { exact: true }).click();
      await dialog.locator('.license-text').last().filter({ hasText: 'SIL OPEN FONT LICENSE' }).waitFor();
    }
    await page.keyboard.press('Escape');
    assert.ok(await trigger.evaluate(node => document.activeElement === node), title + ' failed to restore focus');
  }
}

const host = await hostBuild();
const origin = new URL(host.url).origin;
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
try {
  // Installing tUno must prepare Uno234 without visiting rhythm online first.
  const fresh = await browser.newContext();
  const installed = await fresh.newPage();
  await installed.goto(origin + '/tune/');
  await installed.evaluate(async () => {
    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      const registration = await navigator.serviceWorker.getRegistration('/');
      if (registration?.active?.state === 'activated' && registration.active.scriptURL.endsWith('/suite-sw.js')) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Suite worker did not activate');
  });
  await fresh.setOffline(true);
  await installed.goto(origin + '/');
  await installed.locator('.launcher-card[href="/rhythm/"]').click();
  await installed.reload();
  assert.equal(await installed.locator('h1').textContent(), 'Uno234');
  assert.equal(await installed.locator('link[rel="manifest"]').getAttribute('href'), './manifest.webmanifest');
  const manifest = await installed.evaluate(async () => (await fetch('/rhythm/manifest.webmanifest')).json());
  assert.equal(manifest.id, './');
  assert.equal(manifest.scope, './');
  await installed.getByRole('link', { name: 'tUno home', exact: true }).click();
  await installed.locator('.launcher-card').first().waitFor();
  await fresh.close();
  const context = await browser.newContext({ hasTouch: true });
  let page = await context.newPage();
  page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(15000);
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const routes = [['/tune/', 'tUno', 'Practice with a friend.'], ['/tone/', 'tUno', 'Practice with a friend.'], ['/tempo/', 'tUno', 'Practice with a friend.'], ['/notes/', 'tuNotes', 'Read Notes with a friend.'], ['/rhythm/', 'Uno234', 'Practice rhythm with a friend.']];
  for (const width of [320, 360, 768, 1280]) {
    console.log(`Checking suite navigation at ${width}px`);
    if (width === 1280) {
      await page.close(); page = await context.newPage();
      page.setDefaultTimeout(15000); page.setDefaultNavigationTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
    }
    await page.setViewportSize({ width, height: 900 });
    await page.goto(origin);
    assert.equal(await page.locator('h1').textContent(), 'tUno');
    assert.equal(await page.locator('.launcher-brand p').textContent(), "Uno's Practice Tools");
    for (const path of ['/tune/', '/notes/', '/rhythm/']) {
      await page.locator(`.launcher-card[href="${path}"]`).tap();
      await page.waitForURL(origin + path);
      assert.equal(new URL(page.url()).pathname, path);
      await page.getByRole('link', { name: 'tUno home', exact: true }).click();
      assert.equal(new URL(page.url()).pathname, '/');
    }
    for (const [path, title, subtitle] of routes) {
      await page.goto(origin + path); await page.reload();
      assert.equal(await page.locator('h1').textContent(), title);
      assert.equal(await page.locator('.suite-header .tagline').textContent(), subtitle);
      assert.equal(await page.locator('.suite-header .tagline').isVisible(), false, path + ' compact header tagline');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path + ' overflows');
      const otherAreas = {
        tUno: [['tuNotes', '/notes/'], ['Uno234', '/rhythm/']],
        tuNotes: [['tUno', '/tune/'], ['Uno234', '/rhythm/']],
        Uno234: [['tUno', '/tune/'], ['tuNotes', '/notes/']],
      }[title];
      if (otherAreas) {
        const headerHeight = await page.locator('.suite-header').evaluate(node => node.getBoundingClientRect().height);
        const maxHeight = (title === 'tUno' && width > 700 || title === 'Uno234' && width <= 400) ? 110 : 80;
        assert.ok(headerHeight <= maxHeight, 'Other practice areas stay beside the app name');
        const menu = page.locator('.shell-menu');
        if (await menu.isVisible()) {
          await menu.focus();
          await page.keyboard.press('Enter');
          await page.keyboard.press('Tab');
          assert(await page.locator('.area-navigation').evaluate(nav => nav.contains(document.activeElement)));
        }
        for (const [name, href] of otherAreas) {
          const link = page.getByRole('navigation', { name: 'Other practice areas' }).getByRole('link', { name, exact: true });
          assert.ok(await link.isVisible());
          assert.equal(await link.getAttribute('href'), href);
          assert.ok(await link.locator('img').evaluate(image => image.complete && image.naturalWidth > 0));
        }
      }
      if (await page.locator('.shell-menu').isVisible()) {
        await page.keyboard.press('Escape');
        assert(await page.locator('.shell-menu').evaluate(b => b === document.activeElement));
      }
      for (const box of await page.locator('.suite-header .control:visible').evaluateAll(nodes => nodes.map(n => { const r = n.getBoundingClientRect(); return { x: r.x, right: r.right, height: r.height }; }))) {
        assert.ok(box.x >= 0 && box.right <= width && box.height >= 40, path + ' navigation clipped');
      }
      await checkFooter(page, title, width);
      if (await page.locator('.footer-more').isVisible()) await page.keyboard.press('Escape');
      await page.getByRole('link', { name: 'tUno home', exact: true }).click();
      assert.equal(new URL(page.url()).pathname, '/');
    }
    await page.goto(origin);
    await checkFooter(page, 'tUno', width);
  }
  console.log('Checking the titles that a link preview reads, without running the page');
  for (const [path, title] of [['/tune/', 'Tune — tUno'], ['/tone/', 'Tone — tUno'], ['/tempo/', 'UnoMet — tUno'], ['/watch/', 'Watch the Grand Tour — tUno']]) {
    assert.match(await (await fetch(origin + path)).text(), new RegExp(`<title>${title}</title>`), path);
  }
  console.log('Checking in-place history and audio exit');
  await page.goto(origin + '/tune/');
  await page.evaluate(() => { window.originalDocument = document; });
  const nav = page.getByRole('navigation', { name: 'tUno tools' });
  await nav.getByRole('link', { name: 'Reference tone', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, '/tone/');
  await nav.getByRole('link', { name: 'Metronome', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, '/tempo/');
  assert.equal(await page.title(), 'UnoMet — tUno');
  await page.goBack(); assert.equal(new URL(page.url()).pathname, '/tone/');
  assert.equal(await page.title(), 'Tone — tUno');
  assert.ok(await page.locator('#view-tone').isVisible());
  await page.goForward(); assert.ok(await page.locator('#view-metronome').isVisible());
  assert.ok(await page.evaluate(() => document === window.originalDocument));
  assert.equal(await page.getByRole('button', { name: 'Settings', exact: true }).count(), 0);
  // Leaving the app stops live playback, including when restored from history.
  await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
  await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().waitFor();
  await page.getByRole('link', { name: 'tUno home', exact: true }).click();
  await page.goBack();
  await page.getByRole('button', { name: 'Start metronome', exact: true }).first().waitFor();
  // Keyboard links and old rhythm links retain their query/hash state.
  await page.goto(origin);
  const tuneCard = page.locator('a.launcher-card[href="/tune/"]');
  for (let i = 0; i < 10 && !(await tuneCard.evaluate(node => node === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  assert.ok(await tuneCard.evaluate(node => node === document.activeElement), 'tUno launcher card is reachable via Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL(origin + '/tune/');
  assert.equal(new URL(page.url()).pathname, '/tune/');
  for (const path of ['/prototypes/rhythm-walk/', '/prototypes/count-writing/']) {
    await page.goto(origin + path + '?fixture=half#settings');
    assert.equal(await page.locator('h1').textContent(), 'Uno234');
    assert(await page.getByRole('dialog', { name: 'Counting style', exact: true }).isVisible());
    await page.keyboard.press('Escape');
    await page.waitForURL(url => url.hash === '#practice');
    assert.equal(new URL(page.url()).hash, '#practice');
    await page.goto(origin + path + '?fixture=half#help');
    await page.getByRole('dialog', { name: 'Help', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#help-view-dialog').waitFor({state:'hidden'});
    assert(await page.getByRole('button',{name:'Help',exact:true}).evaluate(b => b === document.activeElement));
  }
  // Prepare each independent app, then test aliases and Tools with networking off.
  for (const path of ['/tune/', '/notes/', '/tone/', '/tempo/']) {
    await page.goto(origin + path);
    await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
  }
  console.log('Checking offline route entry and Tools');
  await context.setOffline(true); host.setAvailable(false);
  for (const path of ['/tone/', '/tempo/', '/tune/', '/notes/', '/rhythm/']) {
    await page.goto(origin + path); await page.reload();
    if (path !== '/rhythm/') await page.getByText('Offline ready', { exact: true }).waitFor({state:'attached'});
    else assert.equal(await page.locator('h1').textContent(), 'Uno234');
    if (path === '/tempo/') {
      await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
      await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().waitFor();
    }
    await page.getByRole('link', { name: 'tUno home', exact: true }).click();
    await page.locator('.launcher-card').first().waitFor();
    assert.equal(await page.locator('a.launcher-card').count(), 4);
    assert.equal(await page.locator('.launcher-card').nth(3).getAttribute('href'), '/arcade/');
  }
  await page.locator('.launcher-card[href="/arcade/"]').click();
  await page.reload();
  assert.equal(await page.locator('h1').textContent(), 'Play Time');
  const games = page.getByRole('navigation', {name:'Arcade games'});
  assert.deepEqual(await games.getByRole('heading').allTextContents(), ['Uno Says', 'Hot Dog', 'Yard Guard', 'Mutt Merge', 'Yard Sweeper', 'Rhythm Craft', names.zoomies, names.explorer, names.tutorials]);
  assert.equal(await games.getByRole('link').count(), 9);
  await games.getByRole('link', {name:'Play ' + names.explorer}).click();
  await page.getByRole('heading', {name:names.explorer, exact:true}).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('game'), 'fingering-explorer');
  await page.goBack();
  for (const [name, start] of [['Uno Says', 'Start game'], ['Hot Dog', 'Start relay'], ['Yard Guard', 'Start game'], ['Yard Sweeper', 'New game']]) {
    const card = games.getByRole('link', {name:`Play ${name}`});
    const cardArtwork = await card.locator('img').getAttribute('src');
    await card.click();
    await page.getByRole('button', {name:start}).waitFor();
    const artwork = page.locator('.arcade-artwork');
    assert.ok(await artwork.isVisible(), `${name} shows Uno on setup`);
    assert.ok(await artwork.getAttribute('src') === cardArtwork, `${name} reuses its card image`);
    await artwork.evaluate(image => image.decode());
    await page.goBack();
  }
  const craftCard = games.getByRole('link', { name: 'Play Rhythm Craft' });
  const craftArtwork = await craftCard.locator('img').getAttribute('src');
  await craftCard.click();
  await page.getByRole('button', { name: 'Start building', exact: true }).waitFor();
  const craftWelcomeArt = page.locator('.rc-entry-welcome .arcade-artwork');
  assert.ok(await craftWelcomeArt.isVisible(), 'Rhythm Craft shows Uno on configurator');
  assert.equal(await craftWelcomeArt.getAttribute('src'), craftArtwork, 'Rhythm Craft reuses its card image');
  await page.getByRole('button', { name: 'Start building', exact: true }).click();
  await page.getByRole('button', { name: 'Next puzzle', exact: true }).waitFor();
  const craftForemanArt = page.locator('.rc-hud .rc-foreman-art .rc-buddy-svg');
  assert.ok(await craftForemanArt.isVisible(), 'Rhythm Craft shows the animated foreman on the workspace');
  await page.goBack();
  await games.getByRole('link', { name: 'Play Mutt Merge' }).click();
  await page.getByRole('heading', { name: 'Mutt Merge', exact: true }).waitFor();
  await page.getByRole('button', { name: 'New Game', exact: true }).waitFor();
  await page.goBack();
  await page.getByRole('link', {name:'tUno home'}).click();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Suite: desktop/mobile, touch/keyboard, direct loads, refresh, history, audio exit, legacy rhythm links and offline routes passed.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
