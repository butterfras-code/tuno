import assert from 'node:assert/strict';
import { tugOnScreen, practiceResult, notesMode, choosePreset, printedNote, startPractice, tryFingerings } from './notes-setup-helpers.mjs';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const errors = [];
const folder = 'screenshots/notes-slide/'+engine;
await mkdir(folder,{recursive:true});
const mostCommon = { 'B♭2':1, C3:6, D3:4, 'E♭3':3, F3:1 };
const centers = async page => page.locator('.practice-play .slide-rail span').evaluateAll(pads=>pads.map(p=>{
  const b=p.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2};
}));
const button = (root,name)=>root.getByRole('button',{name,exact:true});
async function check(page,id) {
  const size = page.viewportSize();
  await page.waitForFunction(()=>document.querySelector('.practice-play .slide-rail')?.style.width);
  await page.waitForTimeout(150);
  const points = await centers(page);
  assert.equal(points.length,7);
  for (const {x,y} of points) assert.ok(x>=20 && y>=20 && x<=size.width-20 && y<=size.height-20,id);
  for(const selector of ['.practice-play .staff','.practice-play .slide-horn','.practice-play .slide-input button']){
    const b=await page.locator(selector).boundingBox();
    assert.ok(b && b.y>=0 && b.x>=0 && b.x+b.width<=size.width+1 && b.y+b.height<=size.height+1,id+' '+selector+' '+JSON.stringify(b));
  }
  assert.equal(await page.locator('.fingering-open:visible').count(),0);
  await reviewScreenshot(page,{path:folder+'/'+id+'.png'});
}

try {
  for (const {id,viewport,hasTouch} of viewportProfiles) {
    const page=await browser.newPage({viewport,hasTouch,reducedMotion:id==='phone'?'reduce':'no-preference'});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(new URL('/notes/',host.url).href);
    const inline = await tugOnScreen(page);
    await choosePreset(page,'trombone-starter',false,{commit:!inline});
    const method=page.locator('.tug-inline:visible').getByLabel('Answer method',{exact:true});
    const lesson=page.locator('.slide-lesson'), sheet=page.locator('.slide-place');
    if(id==='chromebook'){
      if (inline) {
        const saved = () => page.evaluate(()=>localStorage.getItem('tunotes:class-personal-range'));
        const staff = page.locator('.tug-inline .staff');
        const before = await staff.getAttribute('aria-label');
        assert.equal(await saved(),null);
        await tryFingerings(page,'Try slide positions');
        await button(lesson,'Skip').click();
        assert.equal(await saved(),null);
        assert.equal(await staff.getAttribute('aria-label'),before);
        assert.equal(await method.inputValue(),'trombone');
        await notesMode(page,'Challenge');
        assert.equal(await method.inputValue(),'names');
        await notesMode(page,'Practice');
        assert.equal(await method.inputValue(),'trombone');
        await notesMode(page,'Challenge');
        assert.equal(await method.locator('option[value=trombone]').count(),0);
        assert.equal(await button(page,'Try slide positions').count(),0);
        await page.locator('.start-split-toggle:visible').click();
        await page.locator('[data-input-tile=instrument]:visible').click();
        assert.equal(await page.locator('.input-inst-option[data-instrument=trombone]:visible').count(),0);
        await page.keyboard.press('Escape');
        await notesMode(page,'Multi Player');
        assert.deepEqual(await page.locator('.multiplayer-setup:visible select[aria-label="Answer with"] option').allTextContents(),['Note names','Solfège']);
        await notesMode(page,'Practice');
        await method.selectOption('trombone');
        assert.equal(await saved(),null);
      }
      await tryFingerings(page,'Try slide positions');
      await reviewScreenshot(page,{path:folder+'/warm-up.png'});
      for(const n of ['1','6','4','3']){
        await page.keyboard.down(n); await page.waitForTimeout(410); await page.keyboard.up(n);
      }
      await lesson.getByText('You got all four!').waitFor();
      assert.deepEqual(await lesson.locator('button:visible').filter({hasText:/^(Skip|Start Practice|Play again)$/}).allInnerTexts(),['Start Practice','Play again']);
      assert.equal(await lesson.locator('.control--cta:visible').innerText(),'Start Practice');
      await reviewScreenshot(page,{path:folder+'/warm-up-done.png'});
      await button(lesson,'Start Practice').click();
    } else {
      await page.locator('.start-split-toggle:visible').click();
      await page.locator('[data-input-tile=instrument]:visible').click();
      await page.locator('.input-inst-option[data-instrument=trombone]:visible').click();
      await page.keyboard.press('Escape');
      if (inline) assert.equal(await method.inputValue(),'trombone');
      await startPractice(page);
    }
    const attempts = async n=>assert.match(await page.locator('#practice-counts').innerText(),new RegExp('/ '+n+' attempts'));
    const position=async()=>mostCommon[await printedNote(page)];
    const touch = engine==='chromium' && id==='phone' ? await page.context().newCDPSession(page) : undefined;
    const send=(type,point)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
    if (touch) {
      await sheet.waitFor();
      await send('touchStart',{x:100,y:500}); await send('touchEnd');
      await sheet.getByText(/longer swipe/).waitFor();
      await send('touchStart',{x:353,y:730}); await send('touchMove',{x:45,y:780}); await send('touchEnd');
      await reviewScreenshot(page,{path:folder+'/placement.png'});
      await button(sheet,'Play').click();
    } else if(hasTouch) await button(sheet,'Use default').click();
    await check(page,id); await attempts(0);
    if (id==='chromebook'){
      const n=String(await position());
      await page.keyboard.press('Space');
      await page.keyboard.down('7'); await page.keyboard.down(n); await page.keyboard.up('7');
      await page.waitForTimeout(440); await attempts(1);
      await page.keyboard.down(n); await page.waitForTimeout(420); await attempts(1);
      await page.keyboard.up(n); await page.keyboard.press('1'); await page.waitForTimeout(400); await attempts(1);
      const pads = await centers(page);
      await page.mouse.move(pads[0].x,pads[0].y); await page.mouse.down();
      await page.mouse.move(pads[6].x,pads[6].y,{steps:7}); await page.waitForTimeout(420);
      await attempts(2);
      assert.equal(await page.locator('.practice-play .slide-cue b').textContent(),'7th');
      await reviewScreenshot(page,{path:folder+'/extended.png'});
      await page.mouse.up();
      await page.keyboard.down('3'); await button(page,'Pause').click(); await page.keyboard.up('3');
      await page.waitForTimeout(400); await button(page,'Resume').click(); await attempts(2);
    }
    if(touch){
      const points=await centers(page);
      assert.ok(points[0].x>points[6].x && points[0].y<points[6].y);
      await send('touchStart',points[0]); await send('touchCancel'); await page.waitForTimeout(420); await attempts(0);
      await send('touchStart',points[6]);
      let previous=7;
      for(let i=1;i<=3;i++){
        const n=await position(); assert.notEqual(n,previous);
        while(previous!==n) {
          previous+=Math.sign(n-previous); await send('touchMove',points[previous-1]);
        }
        await page.waitForTimeout(160);
        await send('touchMove',{...points[n-1],x:points[n-1].x+2});
        await page.waitForTimeout(260); await attempts(i);
        assert.match(await page.locator('#practice-counts').innerText(),new RegExp(i+' correct'));
        await page.waitForTimeout(380); await attempts(i);
      }
      await reviewScreenshot(page,{path:folder+'/continuous.png'});
      assert.equal(await page.locator('.practice-play .slide-bow').evaluate(b=>getComputedStyle(b).transitionDuration),'0s');
      await send('touchEnd');
      await button(page,'Fit my hand').click();
      await send('touchStart',{x:50,y:300}); await send('touchMove',{x:50,y:660}); await send('touchEnd');
      await button(sheet,'Play').click(); await check(page,'vertical');
      assert.equal((await centers(page))[0].x,50);
      await page.setViewportSize({width:844,height:390}); await check(page,'rotated');
      await page.setViewportSize(viewport); await check(page,'restored'); await attempts(3);
      assert.equal((await centers(page))[0].x,50);
    }
    if (id==='classroom'){
      await button(page,'Finish').click();
      await practiceResult(page, 'Edit setup').click();
      await choosePreset(page,'trombone-two-octaves',false,{commit:false});
      await page.getByRole('button',{name:/^Input method: /}).click();
      await page.locator('[data-input-tile=instrument]:visible').click();
      assert.ok(await button(page,'Try slide positions').isDisabled());
      await page.keyboard.press('Escape');
      await page.getByText(/Use notes from the B♭ scale/).first().waitFor({state:'attached'});
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log(engine,'slide input passed',viewportProfiles.length,'viewports');
} catch (e) { await captureFailure(browser,e); throw e; }
finally { await browser.close(); await host.close(); }
