// Test setup and the surrounding frame separately from arcade-fit's active targets.
import { pastDig } from './rhythm-browser-controls.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const host = await hostBuild();
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
const profiles = [...viewportProfiles.map(p => p.viewport), {width:1440,height:900}, {width:1024,height:768}];
const failures = [];
try {
  for (const theme of ['sunny','wonderland','classic','under']) {
    const page = await browser.newPage({reducedMotion:'reduce'});
    await pastDig(page);
    const routes = {
      tune:'/tune/', tempo:'/tempo/', rhythm:'/rhythm/',
      relay:'/notes/?game=hot-dog', craft:'/rhythm/?game=rhythm-craft', guard:'/notes/?game=yard-guard',
    };
    for (const [name, path] of Object.entries(routes)) {
      const url = new URL(path, host.url);
      url.searchParams.set('theme',theme);
      await page.goto(url.href);
      await page.locator('.suite-footer').waitFor();
      await page.evaluate(() => document.fonts.ready);
      async function check(state) {
        for (const viewport of profiles) {
          await page.setViewportSize(viewport);
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
          const problems = await page.evaluate(state => {
            const box = selector => document.querySelector(selector).getBoundingClientRect();
            const issues = [];
            const wide = innerWidth >= 1024;
            if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('horizontal overflow');
            if ((wide && ['relay','craft','guard','playing'].includes(state)) ||
                (state === 'playing' && innerWidth >= 700 && innerHeight >= 800)) {
              const bottom = box('.suite-footer').bottom;
              if (bottom > innerHeight + 1) issues.push('footer +' + Math.round(bottom-innerHeight));
              if (document.documentElement.scrollHeight > innerHeight + 1) issues.push('page overflow');
            }
            if (state === 'tune') {
              const label = box('.tuner-home');
              if (label.top < box('.tuner-options').bottom) issues.push('The dial overlaps options');
            }
            if (state === 'tempo' && box('.tempo-nudges button').height < 48) issues.push('tempo target');
            if (['tune','tempo','rhythm'].includes(state)) {
              const share = box('.activity-share-button');
              if (innerWidth >= 1280 && !box('.activity-share-label').width) issues.push('missing share label');
              if (innerWidth >= 1100 && share.left < box('.area-navigation').right) issues.push('share overlap');
            }
            return issues;
          },state);
          if (problems.length) failures.push({theme,state,...viewport,problems});
        }
      }
      await check(name);
      if (name === 'guard') {
        await page.getByRole('button',{name:'Start game',exact:true}).click();
        await page.locator('.yard-play').waitFor();
        await check('playing');
      }
      if (name === 'rhythm') {
        // Class Mode and testing keep the dialog.
        const testing = new URL(url); testing.searchParams.set('testing','1'); await page.goto(testing.href);
        await page.setViewportSize({width:400,height:550});
        await page.getByRole('button',{name:'Choose rhythms'}).press('Enter');
        const dialog = page.locator('#custom-exercise');
        const more = dialog.locator('.rhythm-preset-more');
        await more.waitFor();
        await dialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
        await more.waitFor({state:'hidden'});
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
      }
    }
    await page.close();
  }
  assert.deepEqual(failures,[]);
  console.log('Workspace geometry passed across four themes and '+profiles.length+' viewports.');
} finally {
  await browser.close();
  await host.close();
}
