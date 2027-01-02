import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const browser = await ({chromium,firefox})[engine].launch();
const output = 'dist/validation/drummer-' + engine;
await mkdir(output,{recursive:true});
async function check(theme,buddy='Uno') {
  const prefix = output+'/'+theme+'-'+buddy+'-';
  const viewport = primaryViewports.find(p=>p.id==='chromebook').viewport;
  const page = await browser.newPage({viewport,deviceScaleFactor:3,hasTouch:true});
  if (buddy !== 'Uno') await page.addInitScript(id=>localStorage.setItem('tuno.buddy.v1',id),buddy);
  await page.goto(new URL('/prototypes/rhythm-walk/?fixture=dense-sixteenths&theme='+theme,host.url).href);
  await page.getByRole('button',{name:'Perform',exact:true}).click();
  const pad = page.locator('.performance-surface .pad');
  const dog = page.locator('#performance-panel > .rhythm-drummer');
  assert.equal(await dog.getAttribute('data-buddy'),buddy);
  // Somebody else keeps the beat beside the pad: the count-in, and then only what the metronome clicks.
  const friend = page.locator('#performance-panel > .beat-friend');
  assert.notEqual(await friend.getAttribute('data-buddy'),buddy);
  await page.locator('.rhythm-toggle',{hasText:'Metronome'}).click();
  // Observe synchronous starts and pause only decorative animations for frame inspection.
  await dog.evaluate(node=>{
    window.strokes = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function(...args) {
      const animation = animate.apply(this,args);
      if (node.contains(this)) {
        animation.pause();
        if (this.matches('.stick-up,[data-part=left-wrist]')) window.strokes.push('stick-up');
        if (this.matches('.stick-down,[data-part=right-wrist]')) window.strokes.push('stick-down');
      }
      return animation;
    };
    // Storybook Uno draws his own strokes. He names the hand as each one starts.
    const uno = node.querySelector('svg[data-uno=storybook]');
    if (uno) new MutationObserver(records => {
      for (const {target} of records) if (target.dataset.stroke) window.strokes.push(target.dataset.stroke==='left' ? 'stick-up' : 'stick-down');
    }).observe(uno,{attributes:true,attributeFilter:['data-stroke']});
  });
  const own = await dog.evaluate(node=>Boolean(node.querySelector('svg[data-uno=storybook]')));
  // Hold the drawing's clock from before a stroke, then step it through the whole stroke and
  // report how near each tip came to the drumhead. A busy computer can draw too few frames
  // to show the moment of contact, 50 ms in, so give each step time to be drawn.
  const hold = ()=>page.evaluate(()=>{
    window.heldTime = performance.now();
    performance.now = () => window.heldTime;
  });
  const follow = ()=>page.evaluate(async()=>{
    const uno = document.querySelector('#performance-panel > .rhythm-drummer svg[data-uno=storybook]');
    const head = uno.querySelector('.drumhead'), start = window.heldTime, near = [9,9];
    for (const t of [0,25,50,108,185,259]) {
      window.heldTime = start + t;
      for (let frame=0; frame<4; frame++) await new Promise(requestAnimationFrame);
      [...uno.querySelectorAll('.stick-tip')].forEach((tip,i)=>{
        const p = new DOMPoint(tip.cx.baseVal.value,tip.cy.baseVal.value).matrixTransform(tip.getScreenCTM()).matrixTransform(head.getScreenCTM().inverse());
        near[i] = Math.min(near[i],Math.hypot((p.x-head.cx.baseVal.value)/head.rx.baseVal.value,(p.y-head.cy.baseVal.value)/head.ry.baseVal.value));
      });
    }
    delete performance.now;
    return near;
  });
  const strokes = ()=>page.evaluate(()=>window.strokes);
  await pad.click();
  await page.locator('.count-in-display:visible').waitFor();
  await page.locator('.beat-friend.uno-playing').waitFor();
  await page.keyboard.press('Space');
  assert.deepEqual(await strokes(),[],'Start and count-in are not strikes');
  await page.locator('.count-in-display').waitFor({state:'hidden',timeout:10000});
  await page.locator('.beat-friend:not(.uno-playing)').waitFor();
  await page.waitForTimeout(80);
  const box = await pad.boundingBox();
  const x = box.x + box.width/2, y = box.y + box.height/2;
  await reviewScreenshot(page, {path:prefix+'playing.png'});
  for (const side of ['right','left']) {
    if (own) await hold();
    if (side==='right') {
      await page.keyboard.down('Space');
      await page.keyboard.down('Space');
      await page.keyboard.up('Space');
    } else await page.mouse.click(x,y);
    assert.deepEqual(await strokes(),side==='right'?['stick-up']:['stick-up','stick-down']);
    if (own) {
      const near = await follow();
      assert.deepEqual(near.map(d=>d<1),[side==='right',side==='left'],'only striking tip lands on drum '+near);
      continue;
    }
    for (const t of [0,25,50,108,185]) {
      const distances = await dog.evaluate((node,time)=>{
        for (const a of node.getAnimations({subtree:true})) {
          if (a.currentTime !== 185) a.currentTime = time;
        }
        const drawing = [...node.children].find(svg=>svg.getBoundingClientRect().width>0);
        const head = drawing.querySelector('.drumhead');
        return [...drawing.querySelectorAll('.shaft ellipse')].map(tip=>{
          const point = new DOMPoint(tip.cx.baseVal.value,tip.cy.baseVal.value).matrixTransform(tip.getScreenCTM()).matrixTransform(head.getScreenCTM().inverse());
          return Math.hypot((point.x-head.cx.baseVal.value)/head.rx.baseVal.value,(point.y-head.cy.baseVal.value)/head.ry.baseVal.value);
        });
      },t);
      if (t===50) assert.deepEqual(distances.map(d=>d<1),[side==='right',side==='left'],'only striking tip lands on drum');
      if (t<185) await reviewScreenshot(dog, {path:prefix+side+'-'+t+'.png'});
    }
  }
  for (let i=0;i<8;i++) {
    if (i%2) await page.keyboard.press('Space');
    else await page.touchscreen.tap(x,y);
  }
  assert.deepEqual(await strokes(),Array.from({length:10},(_,i)=>i%2?'stick-down':'stick-up'));
  assert.ok(await dog.evaluate(n=>n.getAnimations({subtree:true}).length<=5),'bounded wrist, shaft and impact animations');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  await page.keyboard.press('Space');
  assert.equal((await strokes()).length,10);
  await page.getByRole('button',{name:'Stop',exact:true}).click();
  await page.getByRole('button',{name:'Counts',exact:true}).click();
  assert.equal(await page.locator('.brand .rhythm-drummer').evaluate(n=>n.getAnimations({subtree:true}).length),0);
  await page.close();
  console.log(engine,theme,buddy,'alternation, contact, repeat suppression, reduced motion and cleanup passed');
}
try {
  await check('sunny');
  await check('classic');
  await check('sunny','Percy');
  await check('classic','Daisy');
  await check('classic','Ollie');
  await check('sunny','Ollie');
  await check('classic','Squirrels');
  await check('sunny','Squirrels');
  await check('sunny','Trooper');
  await check('sunny','Daisy');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
