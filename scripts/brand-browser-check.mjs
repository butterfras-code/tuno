import assert from 'node:assert/strict';
import { community, names } from './built-brand.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { arcadeActivities } from '../src/shared/classroom/activities.ts';

const host = await hostBuild();
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 650 }, reducedMotion: 'reduce' });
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
  for (const theme of ['sunny', 'under', 'wonderland']) {
    await visit('/?theme=' + theme);
    assert.equal(await page.locator('h1').innerText(), names.tuno);
    assert.equal(await page.locator('canvas.landscape').count(), community ? 0 : 1);
    scenes.add(await page.locator('.launcher-card img').first().getAttribute('src'));
  }
  assert.equal(scenes.size, community ? 1 : 3);
  const coloring = page.getByRole('button', { name: 'Coloring pages' });
  assert.equal(await coloring.count(), community ? 0 : 1);
  const pdfs = [...host.files.keys()].filter(name => name.startsWith('coloring/')).sort();
  assert.deepEqual(pdfs, community ? [] : ['blanket', 'packet', 'percy', 'squirrel', 'uno'].map(name => 'coloring/' + name + '.pdf'));
  if (!community) {
    await coloring.click();
    const links = page.getByRole('dialog').getByRole('link');
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(link => link.pathname.slice(1)).sort()), pdfs);
    for (const link of await links.all()) {
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      assert.equal(await download.failure(), null);
    }
    await page.keyboard.press('Escape');
  }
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
  } else await page.locator('#beat-tail').waitFor({ state: 'attached' });
  await visit('/arcade/');
  const games = { memory: names.memory, 'hot-dog': names.relay, 'mutt-merge': names.merge,
    'yard-sweeper': names.sweeper, 'yard-guard': names.guard, 'rhythm-craft': names.craft };
  for (const [id, label] of Object.entries(games)) {
    const path = arcadeActivities[id].path;
    assert.equal(await page.getByRole('link', { name: 'Play ' + label, exact: true }).getAttribute('href'), path);
  }
  for (const [id, label] of Object.entries(games)) {
    await visit(arcadeActivities[id].path);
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
  console.log('Launcher, install source, metronome, six game entries and compact rhythm controls passed.');
} finally {
  await browser.close();
  await host.close();
}
