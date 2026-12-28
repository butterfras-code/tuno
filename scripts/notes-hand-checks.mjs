import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { choosePreset,startPractice,notesMode } from './notes-setup-helpers.mjs';
import { adjustHand } from './hand-stage-helpers.mjs';

export async function openMethods(page) {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  if (await page.locator('.music-stand[data-fold]:not([data-tools])').count()) {
    await page.locator('.stand-tools').click();
  }
}

export async function checkDock(page, expected, gap = 4) {
  await page.locator('.fingering-input[data-docked="'+expected+'"]').waitFor();
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = el => el.getBoundingClientRect();
    const svg = document.querySelector('.practice-play .staff');
    const [a,b] = [...svg.querySelectorAll(':scope > line:not(.ledger)')].map(rect);
    const note = rect(svg.querySelector('.notehead'));
    const panel = document.querySelector('.play-viewport');
    const hand = document.querySelector('.fingering-input');
    const edge = hand.dataset.docked;
    const warnings = [];
    const bar = rect(document.querySelector('.shell-bar'));
    if (bar.left < -1 || bar.right > innerWidth+1) warnings.push('shell outside viewport');
    const pads = [...hand.querySelectorAll('.fingering-valve')].map(rect);
    const obstacles = [...document.querySelectorAll('.staff-panel,.shell-bar,.notes-workspace-header,.control-row,.fingering-actions,.interaction-selector,footer')].map(rect);
    for (const [i,r] of pads.entries()) {
      if (r.width < 47.95 || r.height < 47.95 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) warnings.push('target bounds');
      if (!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.fingering-valve')) warnings.push('covered pad');
      for (const other of [...pads.slice(i+1),...obstacles]) {
        if (Math.min(r.right,other.right)-Math.max(r.left,other.left)>1 && Math.min(r.bottom,other.bottom)-Math.max(r.top,other.top)>1) warnings.push('overlap');
      }
    }
    if (panel.scrollHeight > panel.clientHeight+1 || panel.scrollWidth > panel.clientWidth+1 ||
        document.documentElement.scrollHeight > innerHeight+1 || document.documentElement.scrollWidth > innerWidth+1) warnings.push('unexpected scrolling');
    const centers = pads.map(r => [r.x+r.width/2,r.y+r.height/2]);
    return {warnings,centers, diameter:pads[0].width,step:b.y-a.y,note:[note.width,note.height],
      reach:Math.min(...centers.map(([x,y])=>edge==='bottom'?innerHeight-y:edge==='left'?x:innerWidth-x))};
  });
  if (result.warnings.length) await page.screenshot({path:'dist/validation/hand-failure-'+page.viewportSize().width+'.png'});
  const label = JSON.stringify({viewport:page.viewportSize(),...result});
  assert.deepEqual(result.warnings,[],label);
  assert.ok(Math.abs(result.step)>6 && result.note.every(n=>n>6),label);
  assert.ok(result.reach>=48 && result.reach<=80,label);
  const [one,two] = result.centers;
  assert.ok(Math.hypot(one[0]-two[0],one[1]-two[1])>=result.diameter+gap-0.1,label);
  return result;
}

export async function checkPersonalFit(browser, host, engine) {
  const viewport = {width:1400,height:780};
  const page = await browser.newPage({viewport,hasTouch:true});
  page.setDefaultTimeout(6000);
  try {
    await page.goto(new URL('/notes/',host.url).href);
    await page.evaluate(() => {
      localStorage.setItem('tunotes:fingering-tip-dismissed','true');
      localStorage.setItem('tunotes:input-instrument','trumpet-bb');
      localStorage.setItem('tunotes:input-method','instrument');
    });
    async function launch(){
      await page.reload();
      await choosePreset(page,'trumpet-bb-starter');
      await startPractice(page);
      await page.locator('.fingering-input[data-docked]').waitFor();
    }
    await launch();
    const initial = await checkDock(page,'bottom');
    const fit = page.getByRole('button',{name:'Fit my hand',exact:true});
    const editor = page.getByRole('dialog',{name:'Fit my hand',exact:true});
    const click = name => editor.getByRole('button',{name,exact:true}).filter({visible:true}).click();
    const centers = (selector='.fingering-valve') => page.locator(selector).evaluateAll(items=>items.map(el=>{
      const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
    }));
    const closeTo = (actual,expected) => {
      assert.equal(actual.length,expected.length);
      actual.forEach((p,i)=>assert.ok(Math.hypot(p[0]-expected[i][0],p[1]-expected[i][1])<=1,JSON.stringify({actual,expected})));
    };
    const settle = () => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    // Sides, order and size without resting a hand. Trying the pads there is not an answer.
    await adjustHand(page,{side:'Right',reverse:true,sliders:[['Target size','ArrowLeft']],leave:'Back'});
    await page.keyboard.press('j'); await page.waitForTimeout(450); await click('Done'); await editor.waitFor({state:'detached'}); await settle();
    assert.match(await page.locator('#practice-counts').innerText(),/0 attempts/);
    const right = await checkDock(page,'right');
    assert.ok(right.centers[0][1]<right.centers[1][1]);
    await launch(); closeTo(await centers(),right.centers);
    await page.getByRole('button',{name:'Finish',exact:true}).click();
    await notesMode(page,'Challenge');
    await page.getByRole('button',{name:'Start Challenge',exact:true}).click();
    await page.getByRole('button',{name:'Ready',exact:true}).click();
    await page.locator('.challenge-active [data-grip-position=right] .fingering-input[data-docked]').waitFor();
    await settle();
    const inherited = await centers();
    assert.ok(inherited[0][1]<inherited[1][1], 'Challenge retains personal finger order');
    await launch();
    await adjustHand(page,{reset:true}); await settle();
    closeTo(await centers(),initial.centers);
    if (engine !== 'chromium') return;
    const cdp = await page.context().newCDPSession(page);
    const touch = (points=[],type=points.length?'touchStart':'touchEnd') => cdp.send('Input.dispatchTouchEvent',
      {type,touchPoints:points.map(([x,y],id)=>({id,x,y}))});
    await page.setViewportSize({width:844,height:390}); await settle();
    const stage = editor.locator('.hand-stage'), phase = want => page.waitForFunction(want => document.querySelector('.hand-stage')?.dataset.phase === want,want);
    const color = () => editor.locator('.hand-valve').first().evaluate(p=>getComputedStyle(p).backgroundColor);
    const high = [[785,216],[785,165],[785,114]];
    await fit.click(); await phase('rest');
    // One finger is only one finger: nothing to accept yet, and the thumb is never mentioned for a trumpet.
    await touch(high.slice(0,1)); await page.waitForTimeout(500);
    assert.equal(await editor.locator('.hand-dot').count(),1);
    assert.equal(await stage.getAttribute('data-phase'),'rest');
    assert.equal(await editor.getByRole('button',{name:'Done',exact:true}).filter({visible:true}).count(),0,'No hand, nothing to accept');
    assert.doesNotMatch(await editor.innerText(),/thumb/i);
    await touch(); await click('Cancel'); await editor.waitFor({state:'detached'}); await settle();
    async function rest(points) {
      await fit.click(); await phase('rest');
      await touch(points); await page.waitForTimeout(500); await touch(); await phase('play'); await page.waitForTimeout(500);
    }
    await rest(high);
    closeTo(await centers('.hand-valve'),high);
    const originalColor = await color();
    await touch(high); await page.waitForTimeout(60); assert.notEqual(await color(),originalColor,'a held pad shows it');
    await touch(); await page.waitForTimeout(250); await click('Done'); await editor.waitFor({state:'detached'}); await settle();
    const actual = await checkDock(page,'right',3);
    closeTo(actual.centers,high);
    assert.equal(actual.diameter,48);
    await launch(); closeTo(await centers(),high);
    await page.setViewportSize(viewport); await settle();
    const curve = [[597,696],[697,680],[793,703]];
    for (const points of [[[600,700],[700,700],[800,700]],curve]) {
      await rest(points); closeTo(await centers('.hand-valve'),points);
      await touch(points); await page.waitForTimeout(60);
      assert.notEqual(await color(),originalColor);
      await touch(); await page.waitForTimeout(250); await click('Done'); await editor.waitFor({state:'detached'}); await settle();
      closeTo(await centers(),points);
    }
    assert.match(await page.locator('#practice-counts').innerText(),/0 attempts/);
    // Resizing a busy browser can take longer than the recognition window.
    // Hold the musical clock so this is a cancelled contact, never a sustained answer.
    await page.clock.install();
    await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 500);
    await touch(curve);
    await page.setViewportSize({width:1440,height:800}); await page.clock.runFor(80);
    closeTo(await centers(),curve);
    await touch([],'touchCancel'); await page.clock.resume(); await settle();
    assert.equal(await page.locator('.fingering-input').getAttribute('data-code'),'00000|00000');
    assert.ok((await centers())[0][1]>curve[0][1]+19);
    await page.setViewportSize(viewport); await settle(); closeTo(await centers(),curve);
    await page.setViewportSize({width:876,height:1304}); await settle();
    await page.locator('.interaction-selector button').last().click();
    await page.setViewportSize(viewport); await settle();
    await openMethods(page);
    await page.locator('.interaction-selector button').nth(2).click();
    await page.locator('.instrument-picker [data-instrument="trumpet-bb"]').click();
    await settle(); closeTo(await centers(),curve);
    assert.match(await page.locator('#practice-counts').innerText(),/0 attempts/);
    await launch(); closeTo(await centers(),curve);
  } catch (error) {
    await captureFailure(browser, error);
    throw error;
  } finally { await page.close(); }
}
