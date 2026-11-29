import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';
import { notesMode } from './notes-setup-helpers.mjs';
const name=process.env.TUNO_BROWSER || 'chromium';
const browser=await ({chromium,firefox})[name].launch(), host=await hostBuild();
const evidence=[];
const button=(p,name)=>p.getByRole('button',{name,exact:true});
async function run(page,url,label) {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install();await page.goto(url);
  await notesMode(page,'Challenge');
  assert.equal(await page.locator('.challenge-settings').isVisible(),true);
  assert.equal(await page.getByRole('tab',{name:'Challenge settings',exact:true}).count(),0);
  const modes = page.getByRole('group',{name:'Challenge Mode',exact:true});
  assert.equal(await modes.getByRole('button',{name:'Timed',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await modes.getByRole('button',{name:'Correct Only',exact:true}).isDisabled(),false);
  assert.equal(await modes.getByRole('button',{name:'Correct Only',exact:true}).getAttribute('aria-pressed'),'false');
  assert.equal(await button(page,'Show Intro').isVisible(),false);
  await page.getByLabel('Duration (seconds)').fill('14');await button(page,'Start Challenge').click();assert.match(await page.getByRole('alert').textContent(),/15 to 300/);
  await page.getByLabel('Duration (seconds)').fill('15');await button(page,'Start Challenge').click();
  await page.locator('#challenge-status').filter({hasText:/Ready/}).waitFor();
  assert.match(await page.locator('#challenge-status').textContent(),/Ready/);
  await page.keyboard.press('a');assert.match(await page.locator('#practice-counts').textContent(),/0 attempts/);
  assert.equal(await page.locator('.challenge-scene').isVisible(),true);
  assert.equal(await page.locator('.challenge-notation').isVisible(),false);
  assert.equal(await page.locator('.challenge-backdrop .staff').isVisible(),true);
  const bounds=()=>page.locator('.challenge-scene').evaluate(n=>{const r=n.getBoundingClientRect();const panel=n.closest('#notes-challenge');return {x:r.x,y:r.y+scrollY+(panel?.scrollTop ?? 0),width:r.width,height:r.height};});
  await page.clock.runFor(50);
  const frame=await bounds(), scene=await page.locator('.challenge-scene').elementHandle();
  // The same scene now flexes to reserve room for the full answer keyboard.
  // Results may scroll; active play must stay inside the viewport and card.
  const stableFrame=async()=>{
    assert.equal(await scene.evaluate(node=>node.isConnected && node===document.querySelector('.challenge-scene')),true);
    const fits=await page.locator('.practice-view').evaluate(view=>{
      if(view.dataset.screen!=='playing') return true;
      const panel=view.closest('#notes-challenge').getBoundingClientRect();
      return [...view.querySelectorAll('.challenge-scene,.answer,button')].filter(n=>n.getClientRects().length && !n.closest('[hidden]')).every(n=>{
        const r=n.getBoundingClientRect();return r.top>=0 && r.left>=0 && r.right<=innerWidth+1 && r.bottom<=Math.min(innerHeight,panel.bottom)+1;
      });
    });
    assert.equal(fits,true,'Scene and all play controls fit the viewport');
  };
  const save=async(state)=>{await page.screenshot({path:`dist/validation/notes-challenge-${name}-${label}-${state}.png`,fullPage:true});};
  await save('ready');
  await button(page,'Ready').click();await page.clock.runFor(1050);assert.equal(await page.locator('.challenge-cue').textContent(),'2');
  assert.equal(await page.locator('.challenge-dog .uno').getAttribute('data-pose'),'wag');
  assert.equal(await page.locator('.challenge-dog .uno').evaluate(n=>getComputedStyle(n.querySelector('.uno-tail')).animationName),'uno-wag');
  const dog=await page.locator('.challenge-dog').boundingBox();assert.ok(Math.abs(dog.x+dog.width/2-frame.x-frame.width/2)<1);
  await stableFrame();await save('countdown');
  await page.keyboard.press('a');assert.match(await page.locator('#practice-counts').textContent(),/0 attempts/);
  await page.clock.runFor(2100);assert.equal(await page.locator('.staff-panel').isVisible(),true);
  // Read the rendered staff position, never a production answer/debug attribute.
  const answer=async()=>{
    const transform=await page.locator('.staff-panel .notehead').getAttribute('transform');
    const y=Number(/translate\([^ ]+ ([^)]+)\)/.exec(transform)[1]);
    const position=Math.round((140-y)/10);return 'CDEFGAB'[(4*7+2+position)%7].toLowerCase();
  };
  await page.keyboard.press(await answer());assert.match(await page.locator('#practice-counts').textContent(),/1 correct \/ 1 attempts/);
  assert.match(await page.locator('#challenge-stats').textContent(),/1 correct/);await stableFrame();await save('playing');
  await page.clock.runFor(15000);
  assert.equal(await page.locator('#challenge-result .scoreboard-value strong').textContent(),'1.00');
  assert.equal(await page.locator('#challenge-correct').textContent(),'1');assert.equal(await page.locator('#challenge-accuracy').textContent(),'100%');
  assert.equal(await page.locator('.round-details').evaluate(n=>n.open),false);
  assert.equal(await page.getByText('Qualified',{exact:true}).isVisible(),false);
  assert.doesNotMatch(await page.locator('#challenge-result').innerText(),/Rank 1|Player 1|Qualified|Active time/);
  assert.equal(await page.locator('#challenge-result .result-uno').getAttribute('alt'),'Uno sitting with a treat');
  assert.match(await page.locator('#challenge-result .result-treats').textContent(),/^0 treats earned this session$/);
  await save('scoreboard');await stableFrame();
  await button(page,'Play again').click();await page.locator('#challenge-status').filter({hasText:/Ready/}).waitFor();assert.match(await page.locator('#practice-counts').textContent(),/0 attempts/);
  await button(page,'Ready').click();await page.clock.runFor(18050);assert.equal(await page.locator('#challenge-result .scoreboard-value strong').textContent(),'0.00');assert.match(await page.locator('.round-details').textContent(),/Unranked/);
  assert.equal(await page.locator('#challenge-result .result-uno').getAttribute('alt'),'Uno sleeping');
  await button(page,'Change setup').click();await button(page,'Goal').click();await page.getByLabel('Correct notes',{exact:true}).fill('1');assert.equal(await page.getByLabel('Timeout (seconds)').count(),0);
  await button(page,'Start Challenge').click();await button(page,'Ready').click();await page.clock.runFor(3050);await page.keyboard.press(await answer());
  assert.equal(await page.locator('#challenge-result .scoreboard-value span').textContent(),'seconds');assert.match(await page.locator('.round-details').textContent(),/Qualified/);
  assert.equal(await page.locator('#challenge-correct').textContent(),'1');
  await button(page,'Play again').click();await button(page,'Ready').click();await page.clock.runFor(3050);
  // Visibility loss pauses with explicit Resume, and completion stays unranked.
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.match(await page.locator('#challenge-status').textContent(),/Paused/);assert.equal(await page.locator('.challenge-scene').isVisible(),true);await save('paused');await page.clock.runFor(20000);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});});
  await button(page,'Resume').click();await page.keyboard.press(await answer());assert.match(await page.locator('#challenge-result').textContent(),/pause[\s\S]*Unranked.*Interrupted/);
  await button(page,'Play again').click();await button(page,'Ready').click();await page.clock.runFor(18050);assert.equal(await page.locator('#challenge-result').isVisible(),false);await page.clock.fastForward(105000);assert.match(await page.locator('#challenge-result').textContent(),/Nice practice.*0 of 1[\s\S]*Unranked/);
  await button(page,'Play again').click();await button(page,'Ready').click();await page.clock.runFor(3050);await button(page,'Finish').click();assert.match(await page.locator('#challenge-result').textContent(),/ended this round early[\s\S]*Unranked/);
  await button(page,'Change setup').click();await button(page,'Timed').click();await page.getByLabel('Duration (seconds)').fill('60');
  await button(page,'Start Challenge').click();await button(page,'Ready').click();await page.clock.runFor(3050);
  await page.evaluate(()=>{
    window.treatCatches=0;
    const dog=document.querySelector('.challenge-dog .uno');
    window.treatObserver=new MutationObserver(records=>{for(const record of records) if(record.attributeName==='data-pose' && dog.dataset.pose==='catch' && record.oldValue!=='catch')window.treatCatches++;});
    window.treatObserver.observe(dog,{attributes:true,attributeOldValue:true,attributeFilter:['data-pose']});
  });
  for(let i=0;i<61;i++){await page.keyboard.press(await answer());await page.clock.runFor(300);}
  assert.equal(await page.evaluate(()=>window.treatCatches),8);
  assert.equal(await page.locator('#challenge-treat-progress').textContent(),'7 more for a treat');
  const right=await answer();await page.keyboard.press(right==='a'?'b':'a');
  assert.equal(await page.locator('#challenge-treat-progress').textContent(),'6 more for a treat');
  assert.equal(await page.evaluate(()=>window.treatCatches),8);
  await page.evaluate(()=>window.treatObserver.disconnect());
  await page.clock.fastForward(60000);
  assert.equal(await page.locator('#challenge-result .scoreboard-value strong').textContent(),'60.02');
  assert.match(await page.locator('#challenge-result .result-treats').textContent(),/^8 treats earned this session$/);
  assert.equal(await page.locator('#challenge-correct').textContent(),'61');assert.equal(await page.locator('#challenge-accuracy').textContent(),'98%');
  for(const width of [360,768,1280]) {await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:`dist/validation/notes-challenge-${name}-${label}-${width}.png`,fullPage:true});
    await page.locator('.round-details summary').click();assert.equal(await page.getByText('Qualified',{exact:true}).isVisible(),true);await page.locator('.round-details summary').click();}
  await button(page,'Change setup').click();
  await modes.getByRole('button',{name:'Correct Only',exact:true}).click();
  assert.equal(await modes.getByRole('button',{name:'Correct Only',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await modes.getByRole('button',{name:'Timed',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByLabel('Duration (seconds)').fill('15');
  await button(page,'Start Challenge').click();
  await page.locator('#challenge-status').filter({hasText:/Ready/}).waitFor();
  assert.match(await page.locator('.challenge-interlude .muted').textContent(),/Correct Only/);
  await button(page,'Ready').click();await page.clock.runFor(3050);
  const retryTarget = await answer();
  const retryTransform = await page.locator('.staff-panel .notehead').getAttribute('transform');
  const wrongKey = retryTarget === 'a' ? 'b' : 'a';
  await page.keyboard.press(wrongKey);
  assert.match(await page.locator('#practice-counts').textContent(),/0 correct \/ 1 attempts/);
  assert.equal(await page.locator('.answer-feedback-announcement').textContent(),'Try again');
  await page.clock.runFor(700);
  await page.keyboard.press(retryTarget);
  assert.match(await page.locator('#practice-counts').textContent(),/0 correct \/ 1 attempts/);
  await page.clock.runFor(150);
  assert.equal(await page.locator('.staff-panel .notehead').getAttribute('transform'),retryTransform,'Correct Only keeps the missed note in Challenge');
  await page.keyboard.press(retryTarget);
  assert.match(await page.locator('#practice-counts').textContent(),/1 correct \/ 2 attempts/);
  assert.notEqual(await page.locator('.staff-panel .notehead').getAttribute('transform'),retryTransform,'Correct Only advances immediately on correct answer in Challenge');
  await button(page,'Finish').click();
  await page.locator('.round-details summary').click();
  assert.match(await page.locator('.round-details').textContent(),/Correct Only/);
  await button(page,'Change setup').click();
  await modes.getByRole('button',{name:'Correct Only',exact:true}).click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await button(page,'Start Challenge').click();await button(page,'Ready').click();
  assert.equal(await page.locator('.challenge-dog .uno-tail').evaluate(n=>getComputedStyle(n).animationName),'none');
  await page.clock.runFor(3100);await button(page,'Finish').click();await button(page,'Change setup').click();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await notesMode(page,'Practice');assert.equal(await button(page,'Start Practice').isVisible(),true);assert.equal(await page.locator('.challenge-settings').isVisible(),false);
  assert.deepEqual(errors,[]);evidence.push(`${label}: rules validation, Ready/countdown gating, timed score, zero attempts, Target completion/timeout, visibility pause, partial run, retry, navigation, stable note area, centered wagging count-in, compact scoreboard/details, eight treats in a 61-correct run, mistake relief, reduced motion and responsive layout passed`);
}
try {
  await mkdir('dist/validation',{recursive:true});
  const page=await browser.newPage();await run(page,new URL('/notes/', host.url).href,'hosted');await page.close();
  const offline = await browser.newContext();
  const offlineUrl = new URL('/notes/', host.url).href;
  await prepareOfflineContext(offline, offlineUrl);
  host.setAvailable(false);
  await run(await offline.newPage(), offlineUrl, 'hosted-offline');
  await offline.close(); host.setAvailable(true);
  await writeFile(`dist/validation/notes-challenge-${name}.json`,JSON.stringify({browser:name,evidence},null,2));console.log(evidence.join('\n'));
} finally {await browser.close();await host.close();}
