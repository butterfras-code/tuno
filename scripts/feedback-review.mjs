// Development review only. Drive real editors and the existing synthetic audio-clock fixtures.
import { chromium } from './test-browsers.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import assert from 'node:assert/strict';

const host = await hostBuild();
const out = 'dist/validation/feedback-review';
await mkdir(out,{recursive:true});
const browser = await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const source = await readFile(new URL('./rhythm-assessment-browser-scenarios.js',import.meta.url),'utf8');
try {
  for (const {id,viewport} of primaryViewports) {
    const page = await browser.newPage({viewport, reducedMotion:'reduce'});
    const open = async () => {
      await page.goto(new URL('/prototypes/rhythm-walk/?fixture=half-rest&theme=under',host.url).href);
      await page.evaluate(()=>document.fonts.ready);
    };
    const shot = async label => {
      await page.screenshot({path:out+'/'+id+'-'+label+'.png'});
      await page.locator('.feedback-snapshot').screenshot({path:out+'/'+id+'-'+label+'-panel.png'});
    };
    const click = name=>page.getByRole('button',{name,exact:true}).click();
    const slots=page.locator('.count-slot');
    const enter=async(i,key)=>{await slots.nth(i).focus();await page.keyboard.press(key);};
    await open();
    await enter(0,'1'); await enter(1,'4');
    await click('Check'); await shot('several');
    await click('Fix next count');
    await page.screenshot({path:out+'/'+id+'-correction.png'});
    await page.keyboard.press('r'); await page.keyboard.press('c');
    for (const [index,key] of ['2','3','4'].entries()) await enter(index+1,key);
    await click('Check Again'); await shot('last');
    await click('Fix last count');
    assert(await slots.last().evaluate(s=>s===document.activeElement));
    await page.keyboard.press('&'); await click('Check Again'); await shot('perfect');
    await click('Next exercise');
    assert.equal(await page.locator('.counting-totals').textContent(),'Not yet checked');
    if (id==='fold8-cover') {
      for (const scenario of ['slower','no-input','accepted']) {
        await open();
        await page.evaluate(name=>{window.__assessmentScenario=name;},scenario);
        await page.exposeFunction('snapshot_'+scenario,async()=>{
          await shot(scenario);
          if(scenario==='accepted') {
            await page.locator('.treat-details').evaluate(n=>n.open=true);
            await shot('combined');
          }
          await click('Perform');
        });
        await page.evaluate(name=>{window.__assessmentSnapshot=window['snapshot_'+name];},scenario);
        await page.addScriptTag({content:source});
        await page.evaluate(()=>window.__assessmentCheck);
      }
    }
    await page.close();
    console.log(id,'feedback reviewed');
  }
} finally { await browser.close(); await host.close(); }
