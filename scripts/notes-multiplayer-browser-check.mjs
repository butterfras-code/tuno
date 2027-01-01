import { startRound, openRange, rangeDialog, configureMultiplayerNotes, selectPlayer, playerAction, selectPracticeBuddy } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { readNotesData } from './notes-storage-helpers.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';

const name=process.env.TUNO_BROWSER || 'chromium';
const browser=await ({chromium,firefox})[name].launch(),host=await hostBuild();
const evidence=[];
const button=(scope,label)=>scope.getByRole('button',{name:label,exact:true,includeHidden:label.startsWith('Select Player ')});
async function open(page,url) { await page.goto(url); await button(page,'Multi Player').click(); }
async function addPlayers(page,size) {
  for(let i=1;i<size;i++) {
    await button(page,'Add player').click();
    assert.equal(await page.getByLabel(`Player ${i+1} name`).evaluate(input=>input===document.activeElement),true);
    await button(page.getByRole('dialog'),'Save').click();
  }
  assert.equal(await page.locator('.multiplayer-player-tab').count(),size);
}
async function writtenPitch(panel) {
  const transform=await panel.locator('.staff-panel .notehead').getAttribute('transform');
  const y=Number(/translate\([^ ]+ ([^)]+)\)/.exec(transform)[1]);
  const position=Math.round((140-y)/10);
  const diatonicIndex = 4 * 7 + 2 + position; // The bottom treble staff line is E4.
  return 'CDEFGAB'[diatonicIndex % 7] + Math.floor(diatonicIndex / 7);
}
async function answerLetter(panel) {
  return (await writtenPitch(panel))[0];
}
async function start(page,format='turns') {
  await configureMultiplayerNotes(page);

  await page.locator('.multiplayer-view').getByLabel('Duration (seconds)').fill('15');
  await startRound(page,format==='pairs'?'Side by Side':format==='turns'?'Pass and Play':'Head to Head'); await page.locator('.multiplayer-round').waitFor(); await page.clock.runFor(50); assert.equal(await page.locator('.multiplayer-round').isVisible(),true);
}
async function startPlaying(page) {
  await page.getByRole('button',{name:/^(Ready|I’m ready!)$/}).click();
  await page.clock.fastForward(3000);
  await page.clock.runFor(50);
}
async function readyAndExpire(page) { await page.getByRole('button',{name:/^(Ready|I’m ready!)$/}).click(); await page.clock.fastForward(18100); }
async function run(page,url,label) {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // If a press ever goes unanswered, the failure report says what the page received.
  await page.addInitScript(() => {
    window.pressed = [];
    for (const type of ['pointerdown','pointerup','pointercancel','click','blur','resize','fullscreenchange','visibilitychange']) window.addEventListener(type, event => {
      const target = event.target instanceof Element ? event.target.closest('button') ?? event.target : undefined;
      window.pressed.push(`${type} ${target ? `${target.tagName} ${target.textContent.trim().slice(0,30)}` : 'page'} ${event.clientX ?? ''},${event.clientY ?? ''}`);
      if (window.pressed.length > 30) window.pressed.shift();
    }, true);
  });
  await page.clock.install();await page.setViewportSize({width:1280,height:900});
  await open(page,url);await addPlayers(page,3);
  const chooseAll = button(page,'Start round');
  const inline = await page.locator('.multiplayer-setup .tug-inline:visible').isVisible();
  if (inline) {
    assert.equal(await chooseAll.getAttribute('data-notes-remaining'),'0');
    assert.equal(await button(page,'Copy to all').isEnabled(),true);
    await selectPlayer(page,1);
    await openRange(page);
    await button(rangeDialog(page),'Close range selection').click();
    assert.equal(await button(page,'Select Player 1').getAttribute('aria-pressed'),'true');
    await openRange(page);
    await button(rangeDialog(page),'Custom').click();
    await button(rangeDialog(page),'Lowest note: move up').click();
    await button(rangeDialog(page),'Accept').click();
    await selectPlayer(page,2);
    await openRange(page);
    await button(rangeDialog(page),'Copy from player').click();await button(rangeDialog(page),'Player 1').click();
    await selectPlayer(page,3);
    assert.equal(await chooseAll.getAttribute('data-notes-remaining'),'0');
  } else {
  assert.equal(await button(page,'Copy to all').isDisabled(),true);
  assert.equal(await button(page,'Start round').getAttribute('data-notes-remaining'),'3');
  await chooseAll.click();
  assert.equal(await button(page,'Select Player 1').getAttribute('aria-pressed'),'true');
  await button(rangeDialog(page),'Close range selection').click();
  await selectPlayer(page,2);
  await chooseAll.click();
  assert.equal(await button(page,'Select Player 1').getAttribute('aria-pressed'),'true');
  await button(rangeDialog(page),'Custom').click();await button(rangeDialog(page),'Accept').click();
  assert.equal(await chooseAll.isVisible(),true);
  await chooseAll.click();
  assert.equal(await button(page,'Select Player 2').getAttribute('aria-pressed'),'true');
  await button(rangeDialog(page),'Copy from player').click();await button(rangeDialog(page),'Player 1').click();
  await chooseAll.click();
  assert.equal(await button(page,'Select Player 3').getAttribute('aria-pressed'),'true',await page.locator('.multiplayer-setup').innerText());
  await button(rangeDialog(page),'Close range selection').click();
  }
  await playerAction(page,'Remove Player 3');
  assert.equal(await button(page,'Start round').isVisible(),true);
  await button(page,'Add player').click();await button(page.getByRole('dialog'),'Save').click();
  assert.equal(await chooseAll.isVisible(),true);
  await configureMultiplayerNotes(page);
  assert.equal(await button(page,'Start round').isVisible(),true);
  evidence.push(`${label}: notes gate skips configured players, survives cancellation and switching, accepts custom/copy choices, and updates on add/remove`);
  await button(page,'Add player').click();await button(page.getByRole('dialog'),'Save').click();
  assert.equal(await button(page,'Copy to all').isDisabled(),!inline);
  await selectPlayer(page,1);
  const copiedSummary = await page.locator('.multiplayer-editor .preset-summary').textContent();
  await button(page,'Copy to all').click();
  assert.equal(await button(page,'Start round').isVisible(),true);
  for (let index=1;index<=4;index++) {
    await selectPlayer(page,index);
    assert.equal(await page.locator('.multiplayer-editor .preset-summary').textContent(),copiedSummary);
  }
  await start(page);await button(page,'End round').click();
  evidence.push(`${label}: copy to all applies the selected custom range to configured and unconfigured players and permits starting`);
  for(const size of [1, 2, 3, 8]) {
    await open(page,url);
    const buddy = size === 2 ? 'Percy' : 'Uno';
    // Switch for the two-player round and restore the default for later heats.
    if (size === 2 || size === 3) await selectPracticeBuddy(page,buddy);
    await addPlayers(page,size); await start(page);
    for(let turn=0;turn<size;turn++) {
      assert.equal(await page.locator('.multiplayer-panel').count(),1);
      assert.match(await page.locator('.multiplayer-round h2').textContent(),new RegExp(`Turn ${turn+1} of ${size}`));
      await readyAndExpire(page);
    }
    assert.equal(await page.locator('.multiplayer-result-row').count(),size);
    assert.equal(await page.locator('.multiplayer-result-row').filter({hasText:'unranked'}).count(),size);
    const portraits = page.locator('img.result-uno[data-pose="rest"]')
      .and(page.getByRole('img',{name:buddy+' resting',exact:true}));
    assert.equal(await page.locator('.multiplayer-result-row').filter({has:portraits}).count(),size);
    assert.equal(await page.locator('.multiplayer-result-row .result-empty').filter({hasText:'No notes attempted'}).count(),size);
    assert.equal(await page.locator('.multiplayer-result-row .practice-result-stats:visible').count(),0);
  }
  evidence.push(`${label}: representative 1/2/3/8 turn rosters completed once in order with the selected resting buddy on each unranked row`);

  for(const size of [1, 2, 3, 8]) {
    await open(page,url);await addPlayers(page,size);await start(page,'pairs');
    const heats=Math.ceil(size/2);
    for(let heat=0;heat<heats;heat++) {
      assert.match(await page.locator('.multiplayer-round h2').textContent(),new RegExp(`Heat ${heat+1} of ${heats}`));
      assert.equal(await page.locator('.multiplayer-panel').count(),Math.min(2,size-heat*2));
      await readyAndExpire(page);
    }
    assert.equal(await page.locator('.multiplayer-result-row').count(),size);
  }
  evidence.push(`${label}: representative 1/2/3/8 paired rosters completed once, including odd final solo heat`);

  await open(page,url);await addPlayers(page,2);await page.setViewportSize({width:1280,height:800});await start(page,'head-to-head');
  const head=page.locator('.multiplayer-round--head-to-head');
  assert.equal(await head.count(),1);
  const headPanels=head.locator('.multiplayer-panel');
  assert.equal(await headPanels.count(),2);
  const seats=await head.locator('.multiplayer-seat').evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,height:box.height};}));
  assert.equal(seats.length,2);assert.ok(Math.abs(seats[0].width-seats[1].width)<2);
  assert.ok(Math.abs(seats[0].x+seats[0].width-seats[1].x)<3);
  for(let i=0;i<2;i++) {
    const panel=await headPanels.nth(i).boundingBox();
    assert.ok(Math.abs(panel.x-seats[i].x)<3 && Math.abs(panel.y-seats[i].y)<3);
    assert.ok(Math.abs(panel.width-seats[i].width)<3 && Math.abs(panel.height-seats[i].height)<3);
  }
  await startPlaying(page);
  for(let i=0;i<2;i++) {
    const target=headPanels.nth(i).locator('.answer-natural').first();
    const box=await target.boundingBox();
    assert.ok(box.x>seats[i].x && box.x+box.width<seats[i].x+seats[i].width);
    await target.click();
    assert.match(await headPanels.nth(i).locator('.muted').first().textContent(),/1 attempts/);
  }
  if(await button(page,'Enter fullscreen').isVisible()) {
    await button(page,'Enter fullscreen').click();
    await button(page,'Exit fullscreen').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.fullscreenElement===document.documentElement),true);
    await button(page,'Exit fullscreen').click();
    await button(page,'Enter fullscreen').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.fullscreenElement),null);
    await button(page,'Resume').waitFor({state:'visible'});
    await button(page,'Resume').click();
  }
  await page.setViewportSize({width:600,height:960});
  await page.evaluate(()=>window.dispatchEvent(new Event('orientationchange')));
  await page.clock.runFor(250);
  assert.equal(await head.locator('.multiplayer-fit-warning').isVisible(),false);
  const portraitSeats=await head.locator('.multiplayer-seat').evaluateAll(nodes=>nodes.map(node=>{const box=node.getBoundingClientRect();return {x:box.x,y:box.y,width:box.width,height:box.height};}));
  assert.ok(Math.abs(portraitSeats[0].y+portraitSeats[0].height-portraitSeats[1].y)<3);
  for(let i=0;i<2;i++) {
    const panel=await headPanels.nth(i).boundingBox();
    assert.ok(Math.abs(panel.x-portraitSeats[i].x)<3 && Math.abs(panel.y-portraitSeats[i].y)<3);
    assert.ok(Math.abs(panel.width-portraitSeats[i].width)<3 && Math.abs(panel.height-portraitSeats[i].height)<3);
    assert.equal(await headPanels.nth(i).evaluate(node=>node.scrollHeight<=node.clientHeight+1),true);
    await headPanels.nth(i).locator('.answer-natural').first().click();
    assert.match(await headPanels.nth(i).locator('.muted').first().textContent(),/2 attempts/);
  }
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-head-to-head-portrait.png`});
  await page.setViewportSize({width:1280,height:800});
  await page.clock.runFor(250);
  assert.equal(await head.locator('.multiplayer-fit-warning').isVisible(),false);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-head-to-head.png`});
  await button(page,'End round').click();
  await open(page,url);await addPlayers(page,3);await page.setViewportSize({width:960,height:550});

  assert.equal(await button(page,'Start round').isDisabled(),false);
  if(await button(page,'Enter fullscreen').isVisible()) {
    await button(page,'Enter fullscreen').click();
    await button(page,'Exit fullscreen').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.fullscreenElement===document.documentElement),true);
    await button(page,'Exit fullscreen').click();
    await button(page,'Enter fullscreen').waitFor({state:'visible'});
  }
  await page.setViewportSize({width:960,height:600});await start(page,'head-to-head');
  assert.equal(await page.locator('.multiplayer-panel').count(),2);
  await startPlaying(page);
  for(const panel of await page.locator('.multiplayer-panel').all()) {
    assert.equal(await panel.evaluate(node=>node.scrollHeight<=node.clientHeight+1),true);
    await panel.locator('.answer-natural').first().click();
    assert.match(await panel.locator('.muted').first().textContent(),/1 attempts/);
  }
  await page.clock.fastForward(15050);
  assert.equal(await page.locator('.multiplayer-panel').count(),1);
  await readyAndExpire(page);
  assert.equal(await page.locator('.multiplayer-result-row').count(),3);
  await open(page,url);await addPlayers(page,2);await page.setViewportSize({width:600,height:960});await start(page,'head-to-head');
  await startPlaying(page);
  for(const panel of await page.locator('.multiplayer-panel').all()) {
    assert.equal(await panel.evaluate(node=>node.scrollHeight<=node.clientHeight+1),true);
    await panel.locator('.answer-natural').first().click();
    assert.match(await panel.locator('.muted').first().textContent(),/1 attempts/);
  }
  await button(page,'End round').click();
  await open(page,url);await addPlayers(page,2);await page.setViewportSize({width:390,height:844});await start(page,'head-to-head');
  assert.equal(await page.locator('.multiplayer-panel').count(),2);
  await startPlaying(page);
  for(const panel of await page.locator('.multiplayer-panel').all()) {
    await panel.locator('.answer-natural').first().click();
    assert.match(await panel.locator('.muted').first().textContent(),/1 attempts/);
  }
  await button(page,'End round').click();
  evidence.push(`${label}: head-to-head panels face the short ends in either viewport orientation, fit tablet answers, remain available on small phones, and run an odd solo heat`);
  await page.setViewportSize({width:1280,height:900});

  await open(page,url);await addPlayers(page,3);
  assert.equal(await button(page,'Coming Soon').count(),0);
  await playerAction(page,'Edit Player 3');
  await page.getByLabel('Player 3 name').fill('Ready');
  await page.getByLabel('Player 3 name').press('Enter');
  assert.equal(await button(page,'Select Player 3').textContent(),'Ready');
  assert.equal(await page.locator('dialog:modal').count(),0);
  await playerAction(page,'Edit Player 3');
  await page.getByLabel('Player 3 name').fill('Player 3');
  await page.getByLabel('Player 3 name').press('Enter');
  assert.equal(await button(page,'Move Player 3 down').count(),0);
  await selectPlayer(page,1);
  assert.equal(await button(page,'Move Player 1 up').count(),0);
  await selectPlayer(page,2);
  await playerAction(page,'Edit Player 2');
  await page.getByLabel('Player 2 name').fill('Player 1');
  assert.equal(await button(page,'Select Player 2').textContent(),'Player 2');
  await button(page.getByRole('dialog'),'Save').click();
  await selectPlayer(page,3);
  assert.equal(await button(page,'Select Player 2').textContent(),'Player 1');
  await playerAction(page,'Move Player 3 up');
  assert.equal(await button(page,'Select Player 2').textContent(),'Player 3');
  await selectPlayer(page,2);
  await playerAction(page,'Move Player 2 down');
  assert.equal(await button(page,'Select Player 3').textContent(),'Player 3');
  const selected=page.locator('.multiplayer-slot.selected');
  assert.equal(await selected.getByRole('button').count(),4);
  assert.equal(await selected.getByRole('button').first().textContent(),'Player 3');
  await selectPlayer(page,2);
  assert.match(await page.locator('#multiplayer-notes-tab').getAttribute('aria-label'),/^Choose Notes — /);
  await selectPlayer(page,3);
  assert.match(await page.locator('#multiplayer-notes-tab').getAttribute('aria-label'),/^Choose Notes — /);
  const remove=button(page,'Remove Player 3');
  assert.equal(await page.locator('.multiplayer-editor .multiplayer-player-controls').count(),0);
  const destructiveColor = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--color-destructive)';
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  });
  assert.equal(await remove.locator('svg').evaluate(node=>getComputedStyle(node).backgroundColor), destructiveColor);
  const removeBox=await remove.boundingBox();
  assert.ok(removeBox.width >= 43.99 && removeBox.height >= 43.99,`44px touch target (allowing subpixel rounding): ${JSON.stringify(removeBox)}`);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-setup.png`,fullPage:true});
  await page.setViewportSize({width:360,height:800});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-phone-setup.png`,fullPage:true});
  await page.setViewportSize({width:1280,height:900});
  await start(page,'pairs');
  assert.equal(await page.locator('.multiplayer-panel').count(),2);
  await startPlaying(page);
  const panels=page.locator('.multiplayer-panel');
  await page.keyboard.down('KeyQ');
  assert.match(await panels.nth(0).locator('.muted').first().textContent(),/1 attempts/);
  assert.match(await panels.nth(1).locator('.muted').first().textContent(),/0 attempts/);
  await page.keyboard.down('KeyQ');await page.clock.runFor(900);await page.keyboard.press('KeyQ');await page.keyboard.up('KeyQ');
  assert.match(await panels.nth(0).locator('.muted').first().textContent(),/1 attempts/);
  await page.keyboard.press('KeyZ');assert.match(await panels.nth(1).locator('.muted').first().textContent(),/1 attempts/);
  await page.clock.runFor(900);
  await page.evaluate(()=>{const input=document.createElement('input');input.id='entry-probe';document.body.append(input);input.focus();});
  await page.keyboard.press('KeyQ');
  assert.match(await panels.nth(0).locator('.muted').first().textContent(),/1 attempts/);
  await page.locator('#entry-probe').evaluate(n=>n.remove());
  if(name==='chromium') {
    const cdp=await page.context().newCDPSession(page);
    const targets=await Promise.all([0,1].map(async i=>{const box=await panels.nth(i).locator('.answer-natural').first().boundingBox();return {x:box.x+box.width/2,y:box.y+box.height/2,id:i+1};}));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:targets});
    assert.match(await panels.nth(0).locator('.muted').first().textContent(),/1 attempts/);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.match(await panels.nth(0).locator('.muted').first().textContent(),/2 attempts/);
    assert.match(await panels.nth(1).locator('.muted').first().textContent(),/2 attempts/);
    await cdp.detach();
  }
  await page.clock.runFor(900);
  const beforeLeft=Number((await panels.nth(0).locator('.muted').first().textContent()).match(/(\d+) attempts/)[1]);
  const beforeRight=Number((await panels.nth(1).locator('.muted').first().textContent()).match(/(\d+) attempts/)[1]);
  await page.keyboard.down('Digit3');
  assert.ok(await panels.nth(0).locator('.answer-sharp.answer-modifier').count()>0);
  assert.equal(await panels.nth(1).locator('.answer-modifier').count(),0);
  await page.keyboard.press('KeyQ');await page.keyboard.up('Digit3');
  await page.keyboard.down('Digit8');
  assert.ok(await panels.nth(1).locator('.answer-flat.answer-modifier').count()>0);
  assert.equal(await panels.nth(0).locator('.answer-modifier').count(),0);
  await page.keyboard.press('KeyZ');await page.keyboard.up('Digit8');
  assert.match(await panels.nth(0).locator('.muted').first().textContent(),new RegExp(`${beforeLeft} attempts`));
  assert.match(await panels.nth(1).locator('.muted').first().textContent(),new RegExp(`${beforeRight} attempts`));
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-pair.png`});
  await page.clock.fastForward(16000);
  await page.locator('.multiplayer-round h2').getByText('Heat 2 of 2').waitFor({state:'visible'});
  assert.match(await page.locator('.multiplayer-round h2').textContent(),/Heat 2 of 2/);
  assert.equal(await page.locator('.multiplayer-panel').count(),1);
  await readyAndExpire(page);
  assert.equal(await page.locator('.multiplayer-result-row').count(),3);
  assert.match(await page.locator('.multiplayer-result').innerText(),/Player 1 · Seat/);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-results.png`,fullPage:true});
  await page.setViewportSize({width:360,height:800});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-phone-results.png`,fullPage:true});
  await page.setViewportSize({width:1280,height:900});
  await button(page,'Retry').click();await page.locator('.multiplayer-round').waitFor();assert.match(await page.locator('.multiplayer-round h2').textContent(),/Heat 1 of 2/);
  assert.match(await page.locator('.multiplayer-panel').first().locator('.muted').first().textContent(),/0 attempts/);
  await button(page,'End round').click();await button(page,'Edit setup').click();

  await button(page,'Goal').click();await page.locator('.multiplayer-view').getByLabel('Correct notes',{exact:true}).fill('1');assert.equal(await page.locator('.multiplayer-view').getByLabel('Timeout (seconds)').count(),0);
  await startRound(page);await startPlaying(page);
  const first=page.locator('.multiplayer-panel').nth(0),second=page.locator('.multiplayer-panel').nth(1);
  const left='QWERTYU',right='ZXCVBNM',letters='ABCDEFG';
  await page.keyboard.press(`Key${left[letters.indexOf(await answerLetter(first))]}`);
  assert.equal(await first.getAttribute('data-phase'),'finished');assert.equal(await second.getAttribute('data-phase'),'playing');
  assert.match(await second.locator('.muted').first().textContent(),/0 attempts/);
  await page.keyboard.press(`Key${right[letters.indexOf(await answerLetter(second))]}`);
  assert.match(await page.locator('.multiplayer-round h2').textContent(),/Heat 2 of 2/);
  await startPlaying(page);
  await page.keyboard.press(`Key${left[letters.indexOf(await answerLetter(page.locator('.multiplayer-panel')))]}`);
  assert.equal(await page.locator('.multiplayer-result-row').count(),3);
  assert.match(await page.locator('.multiplayer-result').innerText(),/#1/);
  assert.ok(await page.locator('.multiplayer-result-winner img[alt="Uno sitting with a treat"]').count());
  evidence.push(`${label}: pairs, odd heat, lane-isolated keyboard/finish, held keys, focused text, ties, duplicate names, retry${name==='chromium' ? ', concurrent touch pointers' : ''}`);

  await button(page,'Edit setup').click();await button(page,'Timed').click();
  const multiModes = page.getByRole('group',{name:'Multi Player Mode',exact:true});
  await multiModes.getByRole('button',{name:'Correct Only',exact:true}).click();
  assert.equal(await multiModes.getByRole('button',{name:'Correct Only',exact:true}).getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('.multiplayer-setup .practice-setup-summary').textContent(),/Correct Only/);
  await startRound(page);
  await page.locator('.multiplayer-round').waitFor();
  assert.match(await page.locator('.multiplayer-round-summary').textContent(),/Correct Only/);
  await startPlaying(page);
  const firstLane = page.locator('.multiplayer-panel').nth(0);
  const targetPitch = await writtenPitch(firstLane);
  const targetIdx = letters.indexOf(targetPitch[0]);
  const wrongIdx = targetIdx === 0 ? 1 : 0;
  await page.keyboard.press(`Key${left[wrongIdx]}`);
  assert.match(await firstLane.locator('.muted').first().textContent(),/0 correct · 1 attempts/);
  assert.equal(await firstLane.locator('.answer-feedback-announcement').textContent(),'Try again');
  await page.clock.runFor(850);
  assert.equal(await writtenPitch(firstLane),targetPitch,'Correct Only keeps missed note in Multi Player');
  await page.keyboard.press(`Key${left[targetIdx]}`);
  assert.match(await firstLane.locator('.muted').first().textContent(),/1 correct · 2 attempts/);
  assert.notEqual(await writtenPitch(firstLane),targetPitch,'Correct Only advances immediately on correct answer in Multi Player');
  await button(page,'End round').click();await button(page,'Edit setup').click();
  await multiModes.getByRole('button',{name:'Correct Only',exact:true}).click();
  await startRound(page);await startPlaying(page);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal(await page.locator('.multiplayer-panel[data-phase="paused"]').count(),2);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});});
  await button(page,'Resume').click();
  await page.setViewportSize({width:760,height:900});
  await page.locator('.multiplayer-fit-warning').waitFor({state:'visible'});
  assert.equal(await page.locator('.multiplayer-fit-warning').isVisible(),true);
  assert.equal(await button(page,'Pause').isVisible(),true);
  assert.equal(await page.locator('.multiplayer-panel[data-phase="paused"]').count(),0);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-phone-recovery.png`,fullPage:true});
  await button(page,'Switch to Pass and Play').click();await page.locator('.multiplayer-round h2').filter({hasText:/Turn 1 of 3/}).waitFor();assert.match(await page.locator('.multiplayer-round h2').textContent(),/Turn 1 of 3/);
  await page.setViewportSize({width:360,height:800});
  await page.clock.runFor(150);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const ready = await page.getByRole('button',{name:/^(Ready|I’m ready!)$/}).boundingBox();
  assert.ok(ready && ready.x >= 0 && ready.x + ready.width <= 361 && ready.y + ready.height <= 800);
  await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-phone-turn.png`,fullPage:true});
  await page.setViewportSize({width:768,height:900});await page.clock.runFor(150);await reviewScreenshot(page, {path:`dist/validation/notes-multiplayer-${name}-${label}-tablet-turn.png`,fullPage:true});
  await page.setViewportSize({width:1280,height:900});
  await button(page,'End round').click();assert.equal(await page.locator('.multiplayer-result-row').count(),3);
  await open(page,url);
  await openRange(page);
  await button(rangeDialog(page),'Copy from player').click();
  assert.match(await rangeDialog(page).innerText(),/Add another player/);
  await button(rangeDialog(page),'Back to range options').click();
  await button(rangeDialog(page),'Close range selection').click();
  await addPlayers(page,3);
  await openRange(page);
  await button(rangeDialog(page),'Clef').click();await button(rangeDialog(page),'Bass').click();
  await rangeDialog(page).locator('[data-preset-id="bass-lines-and-spaces"]').click();await button(rangeDialog(page),'Keep this range').click();
  await selectPlayer(page,1);
  const originalRange = await page.locator('.multiplayer-editor .preset-summary').textContent();
  await openRange(page);await button(rangeDialog(page),'Copy from player').click();
  assert.deepEqual(await rangeDialog(page).locator('[data-player-id]').allTextContents(),['Player 2Treble — Lines + Spaces','Player 3Bass — Lines + Spaces']);
  await button(rangeDialog(page),'Close range selection').click();
  assert.equal(await page.locator('.multiplayer-editor .preset-summary').textContent(),originalRange);
  await openRange(page);await button(rangeDialog(page),'Copy from player').click();
  await button(rangeDialog(page),'Player 3').click();
  assert.equal(await rangeDialog(page).count(),0);
  assert.match(await page.locator('.multiplayer-editor').innerText(),/Bass — Lines \+ Spaces/);
  await selectPlayer(page,2);
  assert.equal(await page.locator('.multiplayer-editor .preset-summary').textContent(),originalRange);
  await selectPlayer(page,1);
  assert.match(await page.locator('.multiplayer-editor').innerText(),/Bass — Lines \+ Spaces/);
  evidence.push(`${label}: copy from player excludes self, handles solo rosters, cancels safely, and retains the copied range`);
  await open(page,url);await addPlayers(page,2);
  await selectPlayer(page,2);
  await openRange(page);
  const dialog=rangeDialog(page);
  await button(dialog,'Clef').click();await button(dialog,'Bass').click();await dialog.locator('[data-preset-id="bass-lines-and-spaces"]').click();await button(dialog,'Yes, let Uno help').click();
  assert.equal(await page.locator('.multiplayer-view').getByRole('button',{name:'Adapt Range',exact:true}).count(),0);

  assert.match(await page.locator('.multiplayer-setup .practice-setup-summary').textContent(),/Adapt Range on/);
  assert.match(await page.locator('.multiplayer-editor').innerText(),/Bass — Lines \+ Spaces/);
  await selectPlayer(page,1);

  assert.match(await page.locator('.multiplayer-setup .practice-setup-summary').textContent(),/Adapt Range on/);
  await button(page,'Add player').click();
  await button(page.getByRole('dialog'),'Save').click();
  assert.equal(await page.locator('.multiplayer-player-tab').count(),3);

  assert.match(await page.locator('.multiplayer-setup .practice-setup-summary').textContent(),/Adapt Range on/);
  await start(page,'pairs');await startPlaying(page);
  assert.match(await page.locator('.multiplayer-panel').nth(0).locator('.staff-panel .staff').getAttribute('aria-label'),/treble/i);
  assert.match(await page.locator('.multiplayer-panel').nth(1).locator('.staff-panel .staff').getAttribute('aria-label'),/bass/i);
  await button(page,'End round').click();
  await open(page,url);await addPlayers(page,2);await page.setViewportSize({width:760,height:900});

  await configureMultiplayerNotes(page);
  if (!await page.locator('.tug-inline:visible').count()) await button(page,'Start round').click();
  await page.getByRole('group',{name:'Play Style'}).getByRole('button',{name:'Side by Side'}).click();
  assert.equal(await button(page,'Start round').isDisabled(),false);
  const styleButtons = page.getByRole('group',{name:'Play Style'}).getByRole('button');
  for (const styleButton of await styleButtons.all()) {
    const icon = styleButton.locator('img');
    assert.equal(await icon.evaluate(img => img.complete && img.naturalWidth > 0),true);
    const card = await styleButton.boundingBox(), art = await icon.boundingBox();
    assert.ok(art.x >= card.x + card.width / 2 - 4);
    assert.ok(art.x + art.width <= card.x + card.width);
  }
  await page.getByRole('group',{name:'Play Style'}).getByRole('button',{name:'Pass and Play'}).click();
  if (await page.locator('.tug-inline:visible').count()) assert.equal(await button(page,'Pass and Play').getAttribute('aria-pressed'),'true');
  else await button(page,'Cancel').click();
  assert.equal(await button(page,'Start round').isDisabled(),false);
  await page.setViewportSize({width:1280,height:900});
  await button(page,'Options').click();
  await page.locator('.local-data > summary').click();
  await button(page,'Add profile').click();
  await page.getByLabel('Profile name').fill('Bass Player');
  await page.getByLabel('Profile name').press('Enter');
  await page.locator('#profile-preset').click();
  const profileDialog=page.locator('.preset-dialog:visible');
  await button(profileDialog,'Clef').click(); await button(profileDialog,'Bass').click();
  await profileDialog.locator('[data-preset-id="bass-lines-and-spaces"]').click();
  await page.locator('.profile-save-status').filter({hasText:'Changes saved.'}).waitFor();
  assert.equal(await page.locator('.profile-save-status').textContent(),'Changes saved.');
  assert.equal(await readNotesData(page, data => data.profiles.find(p=>p.name==='Bass Player').defaultPresetId),'bass-lines-and-spaces');
  await button(page,'Challenge').click();
  assert.match(await page.locator('#notes-challenge .preset-name').textContent(),/Bass — Lines \+ Spaces/);
  await button(page,'Multi Player').click();
  await playerAction(page,'Edit Player 2');
  await page.getByLabel('Player 2 saved profile').selectOption({label:'Bass Player'});
  await button(page.getByRole('dialog'),'Save').click();
  assert.match(await page.locator('.multiplayer-editor .preset-name').textContent(),/Bass — Lines \+ Spaces/);
  assert.deepEqual(errors,[]);evidence.push(`${label}: shared visibility pause, nonblocking resize advice, explicit turns restart and phone/tablet layout`);
  evidence.push(`${label}: separate presets, global adaptation across roster changes, profile defaults and nonblocking small-screen pair advice`);
}
async function runOfflineSmoke(page, url) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, url);
  await addPlayers(page, 2);
  await start(page, 'pairs');
  await startPlaying(page);
  await page.keyboard.press('KeyQ');
  assert.match(await page.locator('.multiplayer-panel').nth(0).locator('.muted').first().textContent(), /1 attempts/);
  await button(page, 'End round').click();
  assert.equal(await page.locator('.multiplayer-result-row').count(), 2);
  assert.deepEqual(errors, []);
  evidence.push('hosted-offline: offline /notes/ boots Multi Player, runs a Side by Side round, scores, and finishes cleanly');
}
try {
  await mkdir('dist/validation',{recursive:true});
  const page=await browser.newPage();await run(page,new URL('/notes/', host.url).href,'hosted');await page.close();
  const offline = await browser.newContext();
  const offlineUrl = new URL('/notes/', host.url).href;
  await prepareOfflineContext(offline, offlineUrl);
  host.setAvailable(false);
  await runOfflineSmoke(await offline.newPage(), offlineUrl);
  await offline.close(); host.setAvailable(true);
  await writeFile(`dist/validation/notes-multiplayer-${name}.json`,JSON.stringify({browser:name,evidence},null,2));console.log(evidence.join('\n'));
} catch (error) {
  await captureFailure(browser, error);
  for (const page of browser.contexts().flatMap(context => context.pages())) {
    console.error('Last presses:', await Promise.race([
      page.evaluate(() => ({ pressed: window.pressed, focus: document.activeElement?.textContent?.trim().slice(0,30), round: !document.querySelector('.multiplayer-round')?.hidden, title: document.querySelector('.multiplayer-round h2')?.textContent })),
      new Promise(done => setTimeout(done, 4000, 'the page did not answer')),
    ]).catch(cause => cause.message));
  }
  throw error;
} finally {await browser.close();await host.close();}
