import assert from 'node:assert/strict';
import { chromium } from '../scripts/test-browsers.mjs';
import { startPractice } from '../scripts/notes-setup-helpers.mjs';
import { hostBuild } from '../scripts/test-host.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';

const host = await hostBuild();
const base = new URL(host.url).origin;
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  for (const route of ['class', 'join']) {
    await p.goto(base + '/' + route + '/');
    await p.getByText(/^Class requires internet/).waitFor();
    assert.equal(await p.locator('#offline-status').count(),0);
    if (route === 'join') await p.getByRole('dialog').getByText(/Stay online/).waitFor();
    for (const {id, viewport} of viewportProfiles) {
      await p.setViewportSize(viewport);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id);
      if (route === 'class' && viewport.width >= 1280) {
        const notice = await p.locator('.class-connectivity').boundingBox();
        assert(notice && notice.y + notice.height <= viewport.height + 1, id+' connection notice');
      }
      await p.screenshot({path:'dist/validation/class-entry/'+route+'-'+id+'.png',fullPage:true});
    }
  }
  // This static host has no Worker. A saved class must not trap a returning student.
  await p.evaluate(() => sessionStorage.setItem('tuno.class.seat', JSON.stringify({role:'student',code:'ABCDEF'})));
  await p.goto(base + '/');
  await p.getByText(/Class unavailable/).waitFor();
  const [solo] = await Promise.all([p.waitForEvent('popup'), p.getByRole('link',{name:/Open solo practice/}).click()]);
  await solo.getByRole('button',{name:'Start class'}).waitFor();
  assert(await p.evaluate(() => sessionStorage.getItem('tuno.class.seat')));
  await p.close();
  await solo.goto(base + '/notes/');
  await startPractice(solo);
  await solo.keyboard.press('a');
  await solo.locator('#practice-counts').filter({hasText:'1 attempts'}).waitFor();
  await solo.goto(base + '/arcade/');
  await solo.locator('a[href*="yard-sweeper"]').click();
  await solo.getByRole('gridcell').first().click();
  await solo.getByRole('button',{name:'More',exact:true}).click();
  await solo.getByText('Offline ready',{exact:true}).waitFor();
  await solo.context().setOffline(true);
  await solo.reload();
  await solo.getByRole('gridcell').first().click();
  console.log('Entry guidance, outage escape, solo practice and cached arcade passed.');
} finally {
  await browser.close();
  await host.close();
}
