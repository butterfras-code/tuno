import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { hostBuild } from '../scripts/test-host.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
const server=await hostBuild();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const page=await browser.newPage({permissions:['clipboard-read','clipboard-write']});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.goto(new URL('/studio/',server.url).href);
  const live=page.frameLocator('#working iframe');
  const ref=page.frameLocator('#reference iframe');
  const accent=frame=>frame.locator('html').evaluate(el=>getComputedStyle(el).getPropertyValue('--color-accent').trim());
  await page.click('#compare');
  await ref.locator('.launcher-card').first().waitFor();
  await page.fill('[aria-label="Accent hex"]','#234567');
  await page.keyboard.press('Tab');
  assert.equal(await accent(live),'#234567');
  assert.equal(await accent(ref),'#73556f');
  await page.selectOption('#base','wonderland');
  await ref.locator('html[data-theme=wonderland]').waitFor();
  await page.click('#save');
  await page.fill('#name','Test');
  await page.click('.primary');
  await page.click('#copy');
  const url=await page.evaluate(()=>navigator.clipboard.readText());
  const download=page.waitForEvent('download');
  await page.click('#export');
  const file=await (await download).path();
  await page.click('[title="Reset Accent"]');
  assert.equal(await accent(live),'#73556f');
  await page.click('#library');
  await page.click('#list button:first-child');
  const restored=()=>page.waitForFunction(()=>document.querySelector('#working iframe').contentDocument?.getElementById('tuno-studio-v1')?.textContent.includes('#234567'));
  await restored();
  await page.click('#reset');
  await page.setInputFiles('#file',file);
  await restored();
  await page.goto(url.replace('/studio/','/studio/?test'));
  await restored();
  for(const {id,viewport} of viewportProfiles){
    await page.setViewportSize(viewport);
    await page.selectOption('#device',id);
    await page.waitForTimeout(100);
    assert.equal(await live.locator('body').evaluate(el=>el.ownerDocument.defaultView.innerWidth),viewport.width);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
    const mobile=viewport.width<=800;
    if(mobile)await page.click('#edit');
    await page.waitForFunction(()=>document.querySelector('#export').getBoundingClientRect().bottom<=innerHeight);
    assert(await page.evaluate(()=>['theme','reset','import','export','save','library'].every(id=>{
      const rect=document.getElementById(id).getBoundingClientRect();
      return rect.width>0 && rect.left>=0 && rect.right<=innerWidth && rect.top>=0 && rect.bottom<=innerHeight;
    })),id+' studio controls');
    if(mobile)await page.click('#edit');
    await page.screenshot({path:'dist/'+id+'.png'});
  }
  await page.setViewportSize({width:1366,height:650});
  await page.selectOption('#device','chromebook');
  await page.selectOption('#theme','fireside');
  await live.locator('html[data-theme=fireside]').waitFor();
  await page.selectOption('#screen','arcade');
  await live.getByText('Uno Says',{exact:true}).first().waitFor();
  await page.selectOption('#screen','notes');
  await live.locator('.activity-setup-toolbar').first().waitFor();
  await page.selectOption('#screen','range');
  await live.locator('.range-picker-dialog[open][data-screen=Custom]').waitFor();
  // Both previews load the real app with its default assets and independent studio styles.
  await page.goto(new URL('/studio/?theme=under&base=sunny',server.url).href);
  await live.locator('html[data-direction=under] .art').first().waitFor();
  await ref.locator('html[data-direction=sunny] .art').first().waitFor();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Accent hex"]')?.value==='#d1e99c');
  for(const name of ["canvas","surface"]){
    assert.equal(await live.locator("html").evaluate((el,n)=>getComputedStyle(el).getPropertyValue("--color-"+n).trim(),name),"#0e1615");
  }
  for(const [screen,selector] of Object.entries({
    home:'.launcher-heading-row + .launcher-cards .art',
    arcade:'[data-page=arcade] .art',
    notes:'.notes-workspace-header',
    range:'.range-picker-dialog[open][data-screen=Custom]'
  })){
    if(screen!=='home')await page.selectOption('#screen',screen);
    for(const frame of [live,ref]){
      await frame.locator(selector).first().waitFor();
      await frame.locator('html[data-direction]').waitFor();
    }
    for(const {id,viewport} of viewportProfiles){
      await page.selectOption('#device',id);
      for(const frame of [live,ref]){
        const metrics=await frame.locator('body').evaluate(el=>{
          const doc=el.ownerDocument;
          const box=doc.querySelector('dialog[open]')?.getBoundingClientRect();
          return {width:el.scrollWidth, bottom:box?.bottom||0};
        });
        assert(metrics.width<=viewport.width+1, screen+' overflow at '+id);
        assert(metrics.bottom<=viewport.height+1, screen+' dialog at '+id);
      }
    }
  }
  await page.fill('[aria-label="Accent hex"]','#456789');
  await page.keyboard.press('Tab');
  assert.equal(await accent(live),'#456789');
  assert.equal(await accent(ref),'#356139');
  await page.click('#reset');
  assert.equal(await accent(live),'#d1e99c');
  await page.selectOption('#screen','home');
  await live.locator('html[data-direction=under] .yard').waitFor();
  await page.selectOption('#base','shade');
  await ref.locator('html[data-direction=shade] .yard').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Studio checks passed');
} finally {
  await browser.close();
  await server.close();
}
