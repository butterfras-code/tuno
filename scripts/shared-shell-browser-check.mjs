import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
// Exercise the same application frame across narrow and wide activities.
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { names } from './built-brand.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium, firefox})[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/shell-' + engine + '/';
const capture = (page, name) => reviewScreenshot(page, {path:out + name + '.png'});
const routes = {
  home:'/', rhythm:'/rhythm/', notes:'/notes/', tune:'/tune/', tone:'/tone/', tempo:'/tempo/',
  arcade:'/arcade/', merge:'/notes/?game=mutt-merge', resources:'/resources/', worksheets:'/resources/worksheets/',
};
async function visit(page, route, theme) {
  await page.goto(new URL(routes[route] + (routes[route].includes('?') ? '&' : '?') + 'theme=' + theme, host.url).href);
  await page.locator('.shell-bar').waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.shell-area img')].map(img => img.decode()));
  });
}

// Read the resolved CSS color through a single pixel, independent of browser color serialization.
const alpha = control => control.evaluate(node => {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.fillStyle = getComputedStyle(node).backgroundColor;
  ctx.fillRect(0,0,1,1);
  return Math.round(ctx.getImageData(0,0,1,1).data[3] / 2.55);
});

// Sample the painted scenery, including its light and dark regions, behind each label.
// Render the translucent token over those pixels so glyph antialiasing cannot skew the ratio.
async function checkContrast(page) {
  const result = await page.evaluate(() => {
    const sky = document.querySelector('canvas.landscape');
    const canvas = document.createElement('canvas');
    canvas.width = innerWidth;
    // The footer can start below the first screen. Sample the whole page, or it reads as black.
    canvas.height = document.documentElement.scrollHeight;
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--color-canvas');
    ctx.fillRect(0,0,canvas.width,canvas.height);
    if (sky?.width && sky.clientWidth) ctx.drawImage(sky,0,0,sky.clientWidth,sky.clientHeight);
    const luma = rgb => rgb.slice(0,3).reduce((sum,byte,i) => {
      const c = byte/255;
      return sum + [0.2126,0.7152,0.0722][i]*(c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
    },0);
    let minimum = 21;
    for (const node of document.querySelectorAll('.shell-area,.shell-class,.shell-back,.information-navigation')) {
      // A closed Class popover has no painted pixels to sample.
      if (!node.getClientRects().length) continue;
      const label = node.querySelector('button') ?? node;
      const style = getComputedStyle(node);
      const {x,y,width,height} = node.getBoundingClientRect();
      ctx.fillStyle = style.backgroundColor;
      ctx.fillRect(Math.floor(x),Math.floor(y),width,height);
      ctx.fillStyle = getComputedStyle(label).color;
      ctx.fillRect(0,0,1,1);
      const ink = luma(Array.from(ctx.getImageData(0,0,1,1).data));
      const pixels = ctx.getImageData(x+4,y+4,width-8,height-8).data;
      for (let i=0;i<pixels.length;i+=4) {
        const surface = luma(Array.from(pixels.subarray(i,i+3)));
        minimum = Math.min(minimum,(Math.max(ink,surface)+.05)/(Math.min(ink,surface)+.05));
      }
    }
    return minimum;
  });
  assert(result>=4.5, 'Navigation text contrast '+result.toFixed(2));
  return result.toFixed(2);
}

try {
  const desktop = await browser.newPage({viewport:{width:1366,height:650}, reducedMotion:'reduce'});
  const phone = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true, reducedMotion:'reduce'});
  for (const page of [desktop, phone]) {
    page.setDefaultTimeout(6000);
    page.setDefaultNavigationTimeout(15000);
  }
  // Navigation is shared across routes. Load each one once per input type,
  // then check its alignment against the other routes at every size.
  const profiles = viewportProfiles.filter(p => ['chromebook','chromebook-short','classroom','phone','fold8-cover','phone-landscape'].includes(p.id));
  const anchors = new Map();
  for (const page of [desktop, phone]) {
    const sizes = profiles.filter(profile => profile.hasTouch === (page === phone));
    for (const route of Object.keys(routes)) {
      // Alternate the starting size so both ends get fresh page loads.
      if (page.viewportSize().width === sizes.at(-1).viewport.width) sizes.reverse();
      await page.setViewportSize(sizes[0].viewport);
      await visit(page, route, 'sunny');
      for (const profile of sizes) {
        const { width } = profile.viewport;
        if (profile !== sizes[0]) {
          await page.setViewportSize(profile.viewport);
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        }
        const bar = page.locator('.shell-bar');
        assert.equal(await bar.count(), 1);
        assert.equal(await page.locator('footer.suite-footer').count(), 1);
        assert.equal(await page.locator('.activity-share-button:visible').count(), ['tune','tone','tempo','notes','rhythm','merge'].includes(route) ? 1 : 0);
        assert.equal(await bar.locator('.shell-choices a[href="/board/"]').count(), 1);
        if (route !== 'home') {
          assert.deepEqual(await bar.locator('.area-navigation a').evaluateAll(links => links.map(a => a.pathname)),
            ['/tune/', '/notes/', '/rhythm/', '/arcade/']);
          const logo = bar.getByRole('link',{name:names.tuno+' home',exact:true});
          assert.equal(await logo.getAttribute('href'), '/');
          const menu = bar.locator('.shell-menu');
          assert.equal(await menu.isVisible(), width < 1100);
          const box = await (width < 1100 ? logo : bar.locator('.area-navigation')).boundingBox();
          if (!anchors.has(profile.id)) anchors.set(profile.id, box);
          const anchor = anchors.get(profile.id);
          assert(Math.abs(box.x-anchor.x) <= 1 && Math.abs(box.y-anchor.y) <= 2, profile.id+' '+route+' alignment');
        }
        if (width===1366 || width===390) await capture(page, route+'-'+width);
      }
    }
  }

  await desktop.setViewportSize({width:1366,height:650});
  const tune = desktop.locator('.shell-area[href="/tune/"]');
  for (const [theme,rest] of Object.entries({sunny:60, under:75, wonderland:75, classic:60})) {
    await visit(desktop,'merge',theme);
    await desktop.mouse.move(680,300);
    const playing = await alpha(tune);
    assert.equal(playing, {sunny:55, under:70, wonderland:63, classic:48}[theme], theme+' quiet surface');
    assert.equal(await alpha(desktop.locator('.shell-area[aria-current]')),100);
    console.log(theme, 'minimum sampled ratio', await checkContrast(desktop));
    await capture(desktop,theme+'-play');
    await desktop.mouse.move(305,25);
    assert.equal(await alpha(tune),rest);
    await capture(desktop,theme+'-rest');
    await desktop.locator('.shell-class').click();
    await desktop.locator('.shell-choices .display-link').waitFor();
    await checkContrast(desktop);
    await desktop.keyboard.press('Escape');
    await tune.hover();
    assert.equal(await alpha(tune),100);
    await capture(desktop,theme+'-hover');
    await desktop.mouse.down();
    assert(await tune.evaluate(a=>a.matches(':active') && getComputedStyle(a).translate==='none'));
    await desktop.mouse.move(680,300);
    await desktop.mouse.up();
    await desktop.locator('.shell-back').focus();
    await desktop.keyboard.press('Tab');
    assert(await tune.evaluate(a=>a.matches(':focus-visible') && getComputedStyle(a).outlineStyle==='solid'));
    assert.equal(await alpha(tune),100);
    await capture(desktop,theme+'-focus');
  }
  await tune.click();
  assert.equal(new URL(desktop.url()).pathname,'/tune/');
  await phone.setViewportSize({width:390,height:844});
  await visit(phone,'merge','under');
  for (const [selector,target,name] of [
    ['.shell-menu','.area-navigation','activities'],
    ['.shell-class','.shell-choices','class'],
    ['.information-navigation > button:last-of-type','.footer-more','more'],
  ]) {
    const trigger = phone.locator(selector);
    await trigger.tap();
    await phone.locator(target+':popover-open').waitFor();
    await capture(phone,name);
    await phone.keyboard.press('Escape');
    assert(await trigger.evaluate(b=>b===document.activeElement || document.activeElement===document.body));
  }
  await phone.locator('.shell-menu').tap();
  await phone.setViewportSize({width:1366,height:650});
  await phone.locator('.area-navigation:not([popover])').waitFor();
  await phone.setViewportSize({width:683,height:325});
  await phone.locator('.shell-menu').tap();
  await phone.locator('.shell-area[href="/tune/"]').tap();
  await phone.waitForURL('**/tune/');
  // Both routes use the existing browser library, with no Class connection.
  await visit(phone, 'home', 'under');
  await phone.setViewportSize({width:390,height:844});
  await phone.locator('.shell-class').tap();
  await phone.getByRole('button', {name:'Join class',exact:true}).tap();
  await phone.getByLabel('Room code').waitFor();
  await phone.keyboard.press('Escape');
  const shortcut = phone.locator('.shell-choices .display-link');
  if (!await shortcut.isVisible()) await phone.locator('.shell-class').tap();
  assert.equal(await shortcut.getAttribute('aria-label'), names.board + ' · Classroom Display');
  await shortcut.tap();
  await phone.waitForURL('**/board/');
  await phone.getByRole('button',{name:'Announcement',exact:true}).tap();
  const announcement = phone.locator('.widget .message');
  const message = 'Brass · warm up on concert F';
  await announcement.fill(message);
  await phone.waitForTimeout(350);
  await visit(phone,'resources','sunny');
  await phone.locator('.display-card').press('Enter');
  await phone.waitForURL('**/board/');
  await announcement.waitFor(); assert.equal(await announcement.innerText(), message);
  await phone.reload();
  await announcement.waitFor(); assert.equal(await announcement.innerText(), message);
  assert.equal(await phone.evaluate(() => sessionStorage.getItem('tuno.class.seat')), null);
  console.log(engine+': shared anchors, alpha, press, focus, touch, rotation and zoom passed.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
