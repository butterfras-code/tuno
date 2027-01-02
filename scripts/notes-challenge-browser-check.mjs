import { chromaticTug } from './built-brand.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';
import { printedNote, notesMode, selectPracticeBuddy, reachDeadline } from './notes-setup-helpers.mjs';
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
  // His welcome wag starts with the Ready screen and ends about 1.45 s later. Hold the
  // clock from here so a busy computer cannot use up the wag before the tail is checked.
  await page.clock.pauseAt(await page.evaluate(()=>Date.now())+1000);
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
  const save=async(state)=>{await reviewScreenshot(page, {path:`dist/validation/notes-challenge-${name}-${label}-${state}.png`,fullPage:true});};
  await save('ready');
  await button(page,'Ready').click();await page.clock.runFor(1050);assert.equal(await page.locator('.challenge-cue').textContent(),'2');
  assert.equal(await page.locator('.challenge-dog .uno').getAttribute('data-pose'),'wag');
  const tail=()=>page.locator('.challenge-dog [id$="-tail"]').evaluate(n=>n.outerHTML);
  const countIn=await tail();
  await page.clock.runFor(60);
  assert.notEqual(await tail(),countIn,'tail moves during count-in');
  const dog=await page.locator('.challenge-dog').boundingBox();assert.ok(Math.abs(dog.x+dog.width/2-frame.x-frame.width/2)<1);
  await stableFrame();await save('countdown');
  await page.keyboard.press('a');assert.match(await page.locator('#practice-counts').textContent(),/0 attempts/);
  await page.clock.runFor(2100);assert.equal(await page.locator('.staff-panel').isVisible(),true);
  assert.match(await page.locator('#challenge-status').innerText(), /^\d+ s$/);
  assert.equal(await button(page,'Finish').isVisible(),false);
  assert.equal(await page.locator('.interaction-selector').isVisible(),false);
  const original = page.viewportSize();
  await page.setViewportSize({width:844,height:390});
  await page.clock.runFor(150);
  const paper = await page.locator('.challenge-scene').boundingBox();
  const keys = await page.locator('.note-entry:visible').boundingBox();
  assert.ok(paper.x + paper.width <= keys.x + 1, 'Landscape answers stay beside the music');
  await stableFrame();
  await page.setViewportSize(original);
  await page.clock.runFor(150);
  const bar = page.locator('.challenge-time-bar');
  const width = (await bar.boundingBox()).width;
  await page.clock.runFor(5100);
  assert.match(await page.locator('#challenge-status').innerText(), /^\d\.\d s$/);
  assert.ok((await bar.boundingBox()).width < width);
  await page.clock.resume();
  // Read the rendered staff position, never a production answer/debug attribute.
  const answer=async()=>{
    const transform=await page.locator('.staff-panel .notehead').getAttribute('transform');
    const y=Number(/translate\([^ ]+ ([^)]+)\)/.exec(transform)[1]);
    const position=Math.round((140-y)/10);return 'CDEFGAB'[(4*7+2+position)%7].toLowerCase();
  };
  await page.keyboard.press(await answer());assert.match(await page.locator('#practice-counts').textContent(),/1 correct \/ 1 attempts/);
  assert.match(await page.locator('#challenge-stats').textContent(),/1 correct/);await stableFrame();await save('playing');
  const shortcut=page.locator('.challenge-hud .change-buddy');
  assert.ok(await shortcut.isVisible());
  const hit=await shortcut.boundingBox(), face=await page.locator('.challenge-dog .uno').boundingBox();
  assert.ok(hit.width>=44 && hit.height>=44 && hit.y+hit.height<=face.y,'Picker stays above the live face');
  await reachDeadline(page, 15000);
  const outro = page.locator('.challenge-outro[open]');
  const summary = () => outro.locator('.outro-said').innerText();
  const facts = () => outro.locator('.outro-details').textContent();
  const details = () => chromaticTug ? button(page,'Round details') : page.locator('.round-details summary');
  if (chromaticTug) {
    assert.match(await summary(), /1.00 points · 1 correct · 100% accuracy/);
    assert.equal(await outro.locator('.outro-details').isVisible(),false);
    assert.match(await facts(),/Treats0ResultQualified/);
  } else {
    assert.equal(await page.locator('#challenge-result .scoreboard-value strong').textContent(),'1.00');
    assert.equal(await page.locator('#challenge-correct').textContent(),'1');assert.equal(await page.locator('#challenge-accuracy').textContent(),'100%');
    assert.equal(await page.locator('.round-details').evaluate(n=>n.open),false);
    assert.equal(await page.getByText('Qualified',{exact:true}).isVisible(),false);
    assert.doesNotMatch(await page.locator('#challenge-result').innerText(),/Rank 1|Player 1|Qualified|Active time/);
    assert.equal(await page.locator('#challenge-result .result-uno').getAttribute('alt'),'Uno sitting with a treat');
    assert.match(await page.locator('#challenge-result .result-treats').textContent(),/^0 treats earned this session$/);
  }
  await save('scoreboard');await stableFrame();
  await button(page,'Play again').click();await page.locator('#challenge-status').filter({hasText:/Ready/}).waitFor();assert.match(await page.locator('#practice-counts').textContent(),/0 attempts/);
  await button(page,'Ready').click();await reachDeadline(page, 18050);assert.match(await page.locator('#challenge-result').innerText(),/No notes attempted/);
  assert.equal(await page.locator('#challenge-result .scoreboard-value').isVisible(),false);assert.match(await page.locator('.round-details').textContent(),/Unranked/);
  const rest = page.locator('#challenge-result img.result-uno[data-pose="rest"]');
  assert.ok(await rest.and(page.getByRole('img',{name:'Uno resting',exact:true})).isVisible());
  const unoPortrait = await rest.getAttribute('src');
  // Zero correct on a completed timed round is a measured and eligible score.
  await button(page,'Play again').click();await button(page,'Ready').click();await reachDeadline(page,3050);
  await page.keyboard.press(await answer() === 'a' ? 'b' : 'a');
  await reachDeadline(page,15050);
  if (chromaticTug) {
    assert.match(await summary(),/0.00 points · 0 correct · 0% accuracy/);
    assert.match(await facts(),/Qualified/);
  } else {
    assert.equal(await page.locator('#challenge-result .scoreboard-value strong').innerText(),'0.00');
    assert.equal(await page.locator('#challenge-accuracy').innerText(),'0%');
    assert.match(await page.locator('.round-details').textContent(),/Qualified/);
    assert.equal(await page.locator('#challenge-result .result-empty').isVisible(),false);
  }
  await button(page,'Change setup').click();
  await selectPracticeBuddy(page,'Daisy');
  await button(page,'Start Challenge').click();
  await button(page,'Ready').click();
  await reachDeadline(page, 18050);
  assert.ok(await rest.and(page.getByRole('img',{name:'Daisy resting',exact:true})).isVisible());
  assert.notEqual(await rest.getAttribute('src'),unoPortrait);
  await rest.evaluate(image => image.decode());
  evidence.push(`${label}: Uno and Daisy have distinct resting portraits and accessible names after zero attempts`);
  await button(page,'Change setup').click();
  await selectPracticeBuddy(page,'Uno');
  await button(page,'Goal').click();await page.getByLabel('Correct notes',{exact:true}).fill('1');assert.equal(await page.getByLabel('Timeout (seconds)').count(),0);
  await button(page,'Start Challenge').click();await button(page,'Ready').click();await reachDeadline(page, 3050);await page.keyboard.press(await answer());
  if (chromaticTug) {
    assert.match(await summary(),/1 of 1 in .* s/);
    assert.match(await facts(),/Qualified/);
  } else {
    assert.equal(await page.locator('#challenge-result .scoreboard-value span').textContent(),'seconds');assert.match(await page.locator('.round-details').textContent(),/Qualified/);
    assert.equal(await page.locator('#challenge-correct').textContent(),'1');
  }
  await button(page,'Play again').click();await button(page,'Ready').click();await reachDeadline(page, 3050);
  // Visibility loss pauses with explicit Resume, and completion stays unranked.
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});});
  assert.match(await page.locator('#challenge-status').textContent(),/Paused/);
  assert.equal(await page.locator('.challenge-scene').isVisible(),true);
  const instrument = page.getByRole('button',{name:/^Choose instrument/});
  await instrument.click();
  await page.getByRole('dialog',{name:'Choose instrument'}).getByRole('button',{name:'Piano',exact:true}).click();
  assert.equal(await page.locator('.keyboard-answers button:enabled').count(),0);
  await button(page,'Mic').click();
  assert.equal(await page.getByRole('combobox',{name:'Microphone transposition'}).isEnabled(),true);
  await button(page,'Note Names').click();
  await page.keyboard.press(await answer());
  assert.match(await page.locator('#practice-counts').textContent(),/0 attempts/);
  await save('paused');await reachDeadline(page, 20000);
  await button(page,'Resume').click();await page.keyboard.press(await answer());if (chromaticTug) assert.match(await facts(),/Paused during play · Unranked/);
  else assert.match(await page.locator('#challenge-result').textContent(),/pause[\s\S]*Unranked.*Interrupted/);
  await button(page,'Play again').click();await button(page,'Ready').click();await reachDeadline(page, 18050);assert.equal(await page.locator('#challenge-result').isVisible(),false);await page.clock.fastForward(105000);assert.match(await page.locator('#challenge-result').textContent(),/No notes attempted[\s\S]*Unranked/);
  await button(page,'Play again').click();await button(page,'Ready').click();await reachDeadline(page, 3050);
  assert.equal(await page.locator('.challenge-goal').innerText(),'0 / 1');
  assert.match(await page.locator('.challenge-elapsed').innerText(),/elapsed/);
  await page.keyboard.press('Escape');await button(page,'Finish').click();assert.match(await page.locator('#challenge-result').textContent(),/Round ended early[\s\S]*Unranked/);
  await button(page,'Change setup').click();await button(page,'Timed').click();await page.getByLabel('Duration (seconds)').fill('60');
  await button(page,'Start Challenge').click();await button(page,'Ready').click();await reachDeadline(page, 3050);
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
  if (chromaticTug) {
    assert.match(await summary(),/60.02 points · 61 correct · 98% accuracy/);
    assert.match(await facts(),/Treats8ResultQualified/);
    assert.ok(await outro.locator('.outro-goal-main:visible').count());
  } else {
    assert.equal(await page.locator('#challenge-result .scoreboard-value strong').textContent(),'60.02');
    assert.match(await page.locator('#challenge-result .result-treats').textContent(),/^8 treats earned this session$/);
    assert.equal(await page.locator('#challenge-correct').textContent(),'61');assert.equal(await page.locator('#challenge-accuracy').textContent(),'98%');
  }
  for(const width of [360,768,1280]) {await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await reviewScreenshot(page, {path:`dist/validation/notes-challenge-${name}-${label}-${width}.png`,fullPage:true});
    await details().click();assert.equal(await page.getByText('Qualified',{exact:true}).isVisible(),true);await details().click();}
  await button(page,'Change setup').click();
  await modes.getByRole('button',{name:'Correct Only',exact:true}).click();
  assert.equal(await modes.getByRole('button',{name:'Correct Only',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await modes.getByRole('button',{name:'Timed',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByLabel('Duration (seconds)').fill('15');
  await button(page,'Start Challenge').click();
  await page.locator('#challenge-status').filter({hasText:/Ready/}).waitFor();
  assert.match(await page.locator('.challenge-interlude .muted').textContent(),/Correct Only/);
  // Answers are ignored for 800 ms after a miss. Hold the clock so only the steps below use that time.
  await page.clock.pauseAt(await page.evaluate(()=>Date.now())+5000);
  await button(page,'Ready').click();await reachDeadline(page, 3050);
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
  await page.clock.resume();
  await button(page,'Pause').click();await button(page,'Finish').click();
  await details().click();
  assert.match(await (chromaticTug ? outro.locator('.outro-details') : page.locator('.round-details')).textContent(),/Correct Only/);
  if (chromaticTug) {
    await details().click();
    await outro.locator('.outro-goal-main:visible').first().click();
    await button(page,'Practice →').click();
    await page.locator('.practice-view[data-activity="practice"][data-screen="playing"]').waitFor();
    await button(page,'Finish').click();
    await button(page,'Done').click();
    await notesMode(page,'Challenge');
  } else await button(page,'Change setup').click();
  await modes.getByRole('button',{name:'Correct Only',exact:true}).click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await button(page,'Start Challenge').click();await button(page,'Ready').click();
  const still=await tail();
  await page.clock.runFor(60);
  assert.equal(await tail(),still,'no wag under reduced motion');
  await reachDeadline(page, 3100);await button(page,'Pause').click();await button(page,'Finish').click();await button(page,'Change setup').click();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await notesMode(page,'Practice');assert.equal(await button(page,'Start Practice').isVisible(),true);assert.equal(await page.locator('.challenge-settings').isVisible(),false);
  assert.deepEqual(errors,[]);evidence.push(`${label}: rules validation, Ready/countdown gating, timed score, zero attempts, Target completion/timeout, visibility pause, partial run, retry, navigation, stable note area, centered wagging count-in, compact scoreboard/details, eight treats in a 61-correct run, mistake relief, reduced motion and responsive layout passed`);
}
async function race(page) {
  await page.clock.install();
  await page.goto(new URL('/notes/?game=zoomies',host.url).href);
  await page.getByLabel('Race buddy').selectOption('Percy');
  await button(page,'Start race').click();
  await button(page,'Ready').click();
  await reachDeadline(page,3200);
  const lanes = page.locator('.race-lane');
  assert.equal(await lanes.count(),4);
  const staff = '.challenge-notation .staff';
  const answer = (await printedNote(page,staff))[0].toLowerCase();
  await page.keyboard.press(answer);
  await reachDeadline(page,500);
  assert.equal(await lanes.last().locator('b').textContent(),'1.0');
  assert.ok((await lanes.last().boundingBox()).y < (await page.locator(staff).boundingBox()).y);
  const progress = () => lanes.locator('.race-trail').evaluateAll(nodes => nodes.map(n => parseFloat(n.style.width)));
  const before = await progress();
  const next = (await printedNote(page,staff))[0].toLowerCase();
  await page.keyboard.press(next === 'a' ? 'b' : 'a');
  await reachDeadline(page,500);
  assert.equal(await lanes.last().locator('b').textContent(),'0.5');
  const after = await progress();
  assert.ok(after.every((x,i) => x >= before[i]));
  await button(page,'Pause').click();
  const frozen = await progress();
  await reachDeadline(page,12000);
  assert.deepEqual(await progress(),frozen);
  await button(page,'Resume').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await reachDeadline(page,51000);
  assert.ok(await page.locator('.race-track.last-stretch').isVisible());
  assert.ok((await progress()).every(x => x < 100));
  assert.equal(await page.locator('.race-track').evaluate(n => n.getAnimations({subtree:true}).length),0);
  await reachDeadline(page,9000);
  await page.locator('.race-finish[open]').waitFor();
  assert.equal(Math.max(...await progress()),100);
  assert.equal(await page.locator('.race-step').count(),4);
  assert.equal(await page.locator('.race-step.is-player span').textContent(),'0.50');
  assert.equal(await page.evaluate(() => localStorage.getItem('tuno.buddy.v1')),null);
  await button(page,'See results').click();
  await button(page,'Race Again').click();
  await button(page,'Ready').waitFor();
  evidence.push('Zoomies: race-only buddy, four lanes, miss, pause, reduced motion, finish timing, podium and retry passed');
}
try {
  await mkdir('dist/validation',{recursive:true});
  const page=await browser.newPage();await run(page,new URL('/notes/', host.url).href,'hosted');await page.close();
  const zoomies = await browser.newPage({viewport:{width:390,height:844}});
  await race(zoomies); await zoomies.close();
  const offline = await browser.newContext();
  const offlineUrl = new URL('/notes/', host.url).href;
  await prepareOfflineContext(offline, offlineUrl);
  host.setAvailable(false);
  await run(await offline.newPage(), offlineUrl, 'hosted-offline');
  await offline.close(); host.setAvailable(true);
  await writeFile(`dist/validation/notes-challenge-${name}.json`,JSON.stringify({browser:name,evidence},null,2));console.log(evidence.join('\n'));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}
