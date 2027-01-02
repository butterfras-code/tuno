import { toFeedback } from './dig-ending.mjs';
import { pastDig } from './rhythm-browser-controls.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
// Measure the prompt and response as a pair before any locator can scroll them.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const output = 'dist/validation/practice-' + engine;
await mkdir(output, {recursive:true});
const host = await hostBuild();
const browser = await ({chromium,firefox})[engine].launch();
const report = [];
const profiles = [
  ...viewportProfiles,
  {id:'landscape-small', viewport:{width:667,height:375}, hasTouch:true},
  {id:'landscape-short', viewport:{width:740,height:360}, hasTouch:true},
];
try {
  for (const {id, viewport, hasTouch} of profiles) {
    const page = await browser.newPage({viewport,hasTouch:engine==='chromium' && hasTouch});
    await pastDig(page);
    page.setDefaultTimeout(5000);
    const open = async route => {
      await page.goto(new URL('/'+route+'/', host.url).href);
      await page.evaluate(() => document.fonts.ready);
    };
    async function inspect(state, selectors) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const bounds = await page.evaluate(selectors => Object.fromEntries(Object.entries(selectors).map(([name,selector]) => {
        const nodes = [...document.querySelectorAll(selector)].filter(n=>n.getClientRects().length);
        if (!nodes.length) throw Error('Missing '+selector);
        const boxes = nodes.map(n=>n.getBoundingClientRect());
        const top = Math.min(...boxes.map(b=>b.top));
        const bottom = Math.max(...boxes.map(b=>b.bottom));
        const visible = top>=-1 && bottom<=innerHeight+1 && boxes.every(b=>b.width && b.height && b.left>=-1 && b.right<=innerWidth+1);
        return [name, {top:Math.round(top), bottom:Math.round(bottom), visible}];
      })), selectors);
      const missing = Object.keys(bounds).filter(k=>!bounds[k].visible);
      if (missing.length) console.log(id,state,JSON.stringify(bounds));
      report.push({id,viewport,state,bounds,missing});
      await reviewScreenshot(page, {path:output+'/'+id+'-'+state+'.png'});
    }
    await open('rhythm');
    const tab = name => page.getByRole('button',{name,exact:true}).evaluate(button=>button.click());
    await inspect('counts',{score:'.passage-scroll',tokens:'.plan-token-palette button',check:'.write-actions > button'});
    await tab('Perform');
    await inspect('perform',{score:'.passage-scroll',pad:'.performance-surface > .pad',tools:'.pad-tools button'});
    await page.locator('.performance-surface > .pad').click();
    await page.locator('.tap-response.active').waitFor();
    await inspect('count-in',{score:'.passage-scroll',pad:'.performance-surface > .pad',stop:'.pad-stop'});
    await page.getByRole('button',{name:'Stop',exact:true}).click();
    await page.evaluate(()=>scrollTo(0,0));
    await tab('Counts');
    await page.locator('.count-slot').first().focus(); await page.keyboard.press('4');
    await tab('Check'); await toFeedback(page);
    await inspect('feedback',{score:'.passage-scroll',feedback:'.counting-totals',action:'.feedback-action'});
    await page.locator('.feedback-action').evaluate(button=>button.click());
    await inspect('correcting',{score:'.passage-scroll',tokens:'.plan-token-palette button',recheck:'.write-actions > button'});
    await open('tune');
    // A phone has one main button. While the buddy sleeps, that is Wake.
    await inspect('tuner',{...(viewport.width > 650 && {mic:'.tuner-options .tuner-mic'}),meter:'.tuner-rim',wake:'.wake-uno-button'});
    await open('tone');
    await inspect('tone',{play:'.tone-controls .tone-play',keyboard:'.piano-scroll'});
    const repeatedTaps = async selector => {
      const actions = await page.locator(selector).evaluateAll(nodes => nodes.map(n => getComputedStyle(n).touchAction));
      assert.ok(actions.length && actions.every(action => action === 'manipulation'), id + ' ' + selector);
    };
    await repeatedTaps('.keyboard-heading button, .piano-key');
    await open('tempo');
    assert.equal(await page.locator('.tempo-nudges button').count(), 4);
    await repeatedTaps('.tempo-nudges button');
    await repeatedTaps('.tool-tap');
    await repeatedTaps('.beat-number');
    await inspect('tempo',{bpm:'.tempo-input',tap:'.pet-head',play:'.metronome-play'});
    await page.getByLabel('Accent',{exact:true}).selectOption('7/4');
    await inspect('numbered',{beats:'.beat-grid',bpm:'.tempo-input',tap:'.pet-head',play:'.metronome-play'});
    if (viewport.height <= 500 && viewport.width > viewport.height) {
      const dog = await page.locator('.pulse-friend .pulse-dog').boundingBox();
      const beats = await page.locator('.beat-grid').boundingBox();
      assert.ok(dog.x + dog.width <= beats.x, id + ': Uno stays clear of numbered beats');
    }
    await page.close();
  }
  assert.deepEqual(report.filter(r=>r.missing.length).map(r=>r.id+' '+r.state+' '+r.missing), []);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await writeFile(output+'/visibility.json',JSON.stringify(report,null,2));
  await browser.close(); await host.close();
}
