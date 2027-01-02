import { pastDig } from './rhythm-browser-controls.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { openCustom } from './notes-setup-helpers.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const output = 'dist/validation/themes-' + engine;
await mkdir(output,{recursive:true});
const host = await hostBuild();
const origin = new URL(host.url).origin;
const browser = await ({chromium, firefox})[engine].launch();
const errors = [];
const theme = page => page.evaluate(() => document.documentElement.dataset.theme);
const ids = ['sunny','under','wonderland','classic'];
try {
  const context = await browser.newContext({ colorScheme:'dark' });
  await pastDig(context);
  const page = await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
  await page.goto(origin);
  assert.equal(await theme(page),'wonderland');
  const toggle = page.locator('.theme-toggle');
  await toggle.press('Enter');
  assert(await page.locator('.appearance-picker input').isChecked(),'Automatic is enabled on first visit');
  const choices = page.locator('.appearance-picker [data-choice]');
  assert.deepEqual(await choices.allTextContents(),['Sunny Yard','Under the Shed','Uno’s Christmas Blanket','tUno Classic']);
  assert.equal(new Set(await choices.evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n,'::before').backgroundImage))).size,4);
  await choices.nth(1).press('Enter');
  assert.equal(await theme(page),'under');
  await page.reload();
  assert.equal(await theme(page),'under');
  await page.goto(origin+'/arcade/?theme=sunny');
  assert.equal(await theme(page),'sunny');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tuno.theme.v1')),'under');
  const badges = page.locator('.launcher-card .arcade-artwork');
  const badgeSources = () => badges.evaluateAll(images => Promise.all(images.map(async image => {
    await image.decode();
    return image.currentSrc;
  })));
  const sunnyBadges = await badgeSources();
  assert.equal(new Set(sunnyBadges).size, 7, 'Each Arcade activity has a distinct badge');
  await toggle.click();
  await choices.nth(2).click();
  const holidayBadges = await badgeSources();
  assert.equal(holidayBadges.length, 7);
  assert.ok(holidayBadges.every((src, i) => src !== sunnyBadges[i]), 'All badges switch to seasonal art');
  await toggle.click();
  await choices.nth(1).click();
  await page.goto(origin);
  await toggle.click();
  await page.locator('.appearance-picker input').check();
  assert.equal(await page.evaluate(()=>localStorage.getItem('tuno.theme.v1')),null);
  assert.equal(await theme(page),'wonderland');
  await page.keyboard.press('Escape');
  await page.clock.setFixedTime(new Date('2027-01-06T12:00:00Z'));
  await page.reload();
  assert.equal(await theme(page),'under');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='sunny');
  const peer=await context.newPage();
  await peer.goto(origin+'/notes/');
  await toggle.click();
  await choices.nth(1).click();
  await peer.waitForFunction(()=>document.documentElement.dataset.theme==='under');
  await toggle.click();
  await choices.nth(3).press('Enter');
  await peer.waitForFunction(()=>document.documentElement.dataset.theme==='classic');
  await peer.close();
  await page.reload();
  assert.equal(await theme(page),'classic');
  assert.equal(await page.locator('.story .classic-arrow:visible').count(),4);
  await page.goto(origin+'/rhythm/');
  const first=page.locator('[data-count-id]').first();
  await first.focus();
  await page.keyboard.press('1');
  const answer=await first.textContent();
  const selected=page.locator('.count-slot[aria-pressed=true]');
  const cursor=await selected.getAttribute('data-count-id');
  for(const choice of ['sunny','classic']){
    await toggle.click();
    await page.locator('[data-choice='+choice+']').click();
    assert.equal(await theme(page),choice);
    assert.equal(await first.textContent(),answer);
    assert.equal(await selected.getAttribute('data-count-id'),cursor);
    assert.equal(await page.locator('.classic-drum').isVisible(),choice==='classic');
  }
  await context.close();

  const profiles=[...primaryViewports,...viewportProfiles.filter(v=>['narrow','phone-landscape'].includes(v.id))];
  for(const profile of profiles){
    const ctx=await browser.newContext({viewport:profile.viewport,hasTouch:profile.hasTouch,reducedMotion:'reduce'});
    await pastDig(ctx);
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(7000);
    await p.goto(origin);
    const trigger=p.locator('.theme-toggle');
    if(profile.hasTouch)await trigger.tap();else await trigger.click();
    const picker=p.locator('.appearance-picker');
    const box=await picker.boundingBox();
    assert(box && box.y>=0 && box.y+box.height<=profile.viewport.height+1);
    assert(await picker.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await picker.locator('[data-choice=sunny]').click();
    const profileThemes = profile.id === 'chromebook' || profile.id === 'phone' ? ids : ['sunny', 'classic'];
    for(const id of profileThemes){
      await p.evaluate(value=>localStorage.setItem('tuno.theme.v1',value),id);
      for(const route of ['/','/arcade/','/tune/','/tone/','/tempo/','/notes/','/rhythm/']){
        const name=route==='/'?'home':route.replaceAll('/','');
        const tag=profile.id+'-'+id+'-'+name;
        await p.goto(origin+route);
        await p.locator('h1').first().waitFor();
        await p.evaluate(()=>document.fonts.ready);
        assert.equal(await theme(p),id,tag);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag+' overflow');
        assert(await p.locator('.suite-footer .information-navigation :is(button,a):visible').evaluateAll(nodes=>nodes.length>0 && nodes.every(n=>{
          const r=n.getBoundingClientRect();
          return r.x>=-1 && r.right<=innerWidth+1 && r.height>=44;
        })),tag+' footer targets');
        // The pill hugs its words. The targets reach past the visible part, but never past the footer's own box.
        assert(await p.locator('.suite-footer').evaluate(footer=>{
          const pill=footer.querySelector('.information-navigation'), room=footer.getBoundingClientRect();
          return pill.clientHeight<=32 && pill.getBoundingClientRect().height>=44 && [...pill.querySelectorAll(':scope > button')].every(n=>{
            const r=n.getBoundingClientRect();
            return r.top>=room.top-1 && r.bottom<=room.bottom+1;
          });
        }),tag+' footer pill');
        if((id==='wonderland'||id==='classic') && (route==='/' || route==='/arcade/')){
          const cards=p.locator('.launcher-card');
          await cards.first().focus();
          await p.keyboard.press('Tab');
          assert(await cards.nth(1).evaluate(card=>{
            const style=getComputedStyle(card);
            return card.matches(':focus-visible') && style.outlineStyle==='solid' &&
              parseFloat(style.outlineWidth)>=2 && parseFloat(style.outlineOffset)>0;
          }),tag+' visible keyboard ring');
        }
        const practice=['/tune/','/tone/','/tempo/'].includes(route);
        const scene=p.locator('body > canvas.landscape');
        if(id==='classic') assert(await scene.isHidden(),tag+' plain background');
        else assert(await scene.evaluate(n=>n.width>0 && n.height>0 &&
          n.clientWidth===document.body.clientWidth && n.clientHeight>=innerHeight-1 &&
          getComputedStyle(n).pointerEvents==='none'),tag+' page scenery');
        if(route!=='/'&&route!=='/arcade/'){
          const maxHeight=practice ? (profile.viewport.height<=800 ? 86 : 110) : 80;
          assert(await p.locator('.suite-header').evaluate((n,limit)=>n.getBoundingClientRect().height<=limit,maxHeight),tag+' header');
          if(route==='/tune/'){
            await p.getByRole('button', {name:'More',exact:true}).click();
            await p.locator('footer').getByRole('button',{name:'About',exact:true}).click();
            assert(await p.getByRole('dialog').and(p.locator('#about-information:modal')).evaluate(el=>{
              const r=el.getBoundingClientRect();
              return r.x>=-1&&r.right<=innerWidth+1&&r.y>=-1&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1;
            }),tag+' About dialog');
            await p.keyboard.press('Escape');
            await p.locator('.footer-more:popover-open').waitFor();
            await p.keyboard.press('Escape');
            await p.evaluate(()=>window.scrollTo(0,0));
          }
        }
        if(profile.id==='chromebook'||profile.id==='phone')await reviewScreenshot(p, {path:output+'/'+tag+'.png'});
        if(route==='/rhythm/'){
          const drummer=p.locator('.rhythm-drummer');
          assert(await drummer.evaluate(n=>!!n.closest('.brand') && n.getAttribute('aria-hidden')==='true'),tag+' header Uno');
          await p.getByRole('button',{name:'Perform',exact:true}).click();
          assert(await drummer.evaluate(n=>{
            const action=n.parentElement.querySelector('.pad-action')?.getBoundingClientRect(), uno=n.getBoundingClientRect();
            return action && (uno.right<=action.left || uno.bottom<=action.top) &&
              getComputedStyle(n).pointerEvents==='none';
          }),tag+' pad Uno clear of instructions');
          await p.getByRole('button',{name:'Counts',exact:true}).click();
          assert(await drummer.evaluate(n=>!!n.closest('.brand')),tag+' Uno returns to header');
        }
        if(route==='/notes/'){
          await openCustom(p);
          assert(await p.locator('.range-picker-dialog[open]').evaluate(el=>el.scrollWidth<=el.clientWidth+1),tag+' custom range');
        }
      }
    }
    await ctx.close();
    console.log(engine,profile.id,'passed');
  }
  assert.deepEqual(errors,[]);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
