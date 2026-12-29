import { pastDig } from './rhythm-browser-controls.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { community, names } from './built-brand.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { arcadeActivities } from '../src/shared/classroom/activities.ts';

const host = await hostBuild();
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 650 }, reducedMotion: 'reduce' });
  await pastDig(page);
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const visit = async path => {
    await page.goto(new URL(path, host.url).href);
    await page.locator('h1').first().waitFor();
    await page.evaluate(() => Promise.all(Array.from(document.images).filter(i => i.src).map(i => i.decode())));
    assert.deepEqual(errors, [], path);
  };
  const scenes = new Set();
  for (const theme of ['sunny', 'under', 'wonderland', 'classic']) {
    await visit('/?theme=' + theme);
    assert.equal(await page.locator('h1').innerText(), names.tuno);
    assert.equal(await page.locator('canvas.landscape').count(), community ? 0 : 1);
    scenes.add(await page.locator('.launcher-card img').first().getAttribute('src'));
  }
  assert.equal(scenes.size, community ? 1 : 4);
  await page.getByRole('button', {name:'More',exact:true}).click();
  await page.getByRole('button', { name: 'About', exact: true }).click();
  const source = await page.getByRole('link', { name: 'Source code for this version' }).getAttribute('href');
  if (community) assert.match(source, /^\/source(?:-[a-f0-9]{40})?\.zip$/);
  else assert.match(source, /^https:\/\/github.com\/butterfras-code\/tuno/);
  await visit('/tempo/');
  if (community) {
    await page.locator('.pulse-dog image').evaluate(async face => {
      const img = new Image();
      img.src = face.getAttribute('href');
      await img.decode();
    });
  } else await page.locator('.pulse-dog svg[data-uno] .uno-head').waitFor({ state: 'attached' });
  await page.locator('.theme-toggle').click();
  await page.locator('[data-choice=classic]').click();
  await visit('/arcade/');
  const games = { zoomies: names.zoomies, memory: names.memory, 'hot-dog': names.relay, 'mutt-merge': names.merge,
    'yard-sweeper': names.sweeper, 'yard-guard': names.guard, 'rhythm-craft': names.craft, 'fingering-explorer': names.explorer };
  for (const [id, label] of Object.entries(games)) {
    const path = arcadeActivities[id].path;
    assert.equal(await page.getByRole('link', { name: 'Play ' + label, exact: true }).getAttribute('href'), path);
  }
  for (const [id, label] of Object.entries(games)) {
    await visit(arcadeActivities[id].path);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'classic');
    assert.equal(await page.locator('h1').first().innerText(), label);
  }
  // Standalone layout must fit even with the neutral header and no scenery canvas.
  for (const viewport of [{width:844,height:390}, {width:1280,height:600}]) {
    await page.setViewportSize(viewport);
    await visit('/rhythm/');
    await page.getByRole('button',{name:'Perform',exact:true}).evaluate(button=>button.click());
    await page.evaluate(()=>document.fonts.ready);
    for (const control of await page.locator('.performance-surface > .pad, .pad-tools button:visible').all()) {
      const box = await control.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height + 1,
        names.rhythm + ' performance control outside ' + viewport.width + '×' + viewport.height);
    }
  }
  console.log('Launcher, install source, metronome, eight Arcade entries and compact rhythm controls passed.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
