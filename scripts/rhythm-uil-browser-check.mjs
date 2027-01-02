import { toFeedback } from './dig-ending.mjs';
import { captureFailure, reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { uilScenarios } from './rhythm-uil-browser-scenarios.js';
const engine=process.env.TUNO_BROWSER||'chromium',host=await hostBuild(),browser=await ({chromium,firefox})[engine].launch();
const output=`dist/validation/uil-${engine}`;await mkdir(output,{recursive:true});const report=[];
const viewports=[...primaryViewports,{viewport:{width:320,height:568}},{viewport:{width:1280,height:900}}];
const primary=primaryViewports[1];
try {
 const {viewport:{width,height}}=primary;
 const context=await browser.newContext({viewport:{width,height}}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('/prototypes/rhythm-walk/?fixture=uil-figures',host.url).href);
 report.push({width,...await uilScenarios(page)});
 await page.reload();
 await page.getByRole('button',{name:'Choose rhythms',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Choose rhythms',exact:true});
 await dialog.getByRole('tab',{name:'UIL Sight Reading',exact:true}).click();
 assert.equal(await dialog.getByRole('combobox',{name:'UIL instrument scope',exact:true}).inputValue(),'percussion');
 await reviewScreenshot(page, {path:`${output}/${width}-presets.png`,fullPage:true});
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.ok((await page.locator('.count-slot').allTextContents()).every(v=>v==='·'));
 for(const vocabulary of ['numbers','syllables']) {
  await page.getByRole('button',{name:'Counts',exact:true}).click();
  await page.evaluate(vocabulary=>{
   const choose=(selector,value)=>{const n=document.querySelector(selector);n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}));};
   const radio = document.querySelector(`[data-counting-style="${vocabulary==='syllables'?'te':'&'}"]`);
   radio.checked=true; radio.dispatchEvent(new Event('change',{bubbles:true}));
   document.querySelector('[data-save-counting]').click();
   choose('[data-preset]','uil-percussion');
  },vocabulary);
  const tokens=vocabulary==='numbers'?['1','&','a','2','e','&','a','3','4']:['1','te','ta','2','ti','te','ta','3','4'];
  assert.equal(await page.locator('.count-slot').count(),tokens.length);
  for(let i=0;i<tokens.length;i++){await page.locator('.count-slot').nth(i).focus();await page.keyboard.type(tokens[i]);}
  assert.deepEqual(await page.locator('.count-slot').allTextContents(),tokens);
  await page.getByRole('button',{name:'Check',exact:true}).click(); await toFeedback(page);
  assert.equal(await page.locator('.count-slot[data-tokens]').count(),0);
 }
 await reviewScreenshot(page, {path:`${output}/${width}.png`,fullPage:true});
 // Multi-viewport screenshot review runs resize the same page instead of repeating the 32 logic scenarios.
 if(savesPictures()){
  for(const {viewport:size} of viewports){
   if(size.width===width && size.height===height) continue;
   await page.setViewportSize(size);
   await reviewScreenshot(page, {path:`${output}/${size.width}.png`,fullPage:true});
   await page.getByRole('button',{name:'Choose rhythms',exact:true}).click();
   await dialog.getByRole('tab',{name:'UIL Sight Reading',exact:true}).click();
   await reviewScreenshot(page, {path:`${output}/${size.width}-presets.png`,fullPage:true});
   await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  }
 }
 assert.deepEqual(errors,[]);await context.close();
 await writeFile(`${output}/report.json`,JSON.stringify({passed:true,engine,report},null,2));console.log(JSON.stringify(report));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}
