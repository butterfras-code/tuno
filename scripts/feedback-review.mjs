// Development review only. Drive real editors and the existing synthetic audio-clock fixtures.
import { chromium } from './test-browsers.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import assert from 'node:assert/strict';

const host = await hostBuild();
const out = 'dist/validation/feedback-review';
await mkdir(out,{recursive:true});
const browser = await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const source = await readFile(new URL('./rhythm-assessment-browser-scenarios.js',import.meta.url),'utf8');
try {
  for (const {id,viewport} of primaryViewports) {
    const page = await browser.newPage({viewport, reducedMotion:'reduce'});
    const open = async (theme='under') => {
      await page.goto(new URL('/prototypes/rhythm-walk/?fixture=half-rest&theme='+theme,host.url).href);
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
      for (const scenario of ['slower','faster','uneven','zero-length','single','pair','no-input','accepted']) {
        await open(({faster:'sunny',uneven:'wonderland',pair:'sunny'})[scenario]);
        await page.evaluate(name=>{window.__assessmentScenario=name;},scenario);
        await page.exposeFunction('snapshot_'+scenario,async()=>{
          await shot(scenario);
          const lead = await page.locator('.control--cta:not(.control--alternative):visible').allInnerTexts();
          if (scenario === 'accepted') assert.deepEqual(lead, ['Next Exercise']);
          if (['slower','faster','uneven','no-input'].includes(scenario)) assert.deepEqual(lead, ['Try again']);
          const feedback = page.locator('.feedback-snapshot');
          if (scenario==='no-input') assert.equal(await feedback.locator('.rhythm-grade,[data-metric],progress').count(),0);
          if (['slower','faster'].includes(scenario)) {
            assert.equal(await feedback.locator('.result-summary').textContent(),'You kept the rhythm!');
            assert.match(await feedback.locator('.result-suggestion').textContent(),scenario==='slower'?/faster/:/slower/);
          }
          if (scenario==='uneven') assert.equal(await feedback.locator('.result-summary').textContent(),'You matched the tempo!');
          for (const {viewport: size} of viewportProfiles) {
            await page.setViewportSize(size);
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            const fits = await page.locator('.feedback-snapshot').evaluate(root=>{
              const cards = [...root.querySelectorAll('[data-metric]')];
              const widths = cards.map(n=>n.getBoundingClientRect().width);
              const retry = root.querySelector('.feedback-action').getBoundingClientRect();
              return retry.bottom<=innerHeight+1 && retry.top>=0 && retry.height>=44 &&
                cards.every(n=>n.scrollWidth<=n.clientWidth+1) && (!widths.length || Math.max(...widths)-Math.min(...widths)<1);
            });
            assert.ok(fits,scenario+' '+size.width);
          }
          await page.setViewportSize(viewport);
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
