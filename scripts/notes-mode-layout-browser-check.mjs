import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { notesMode,openCustom,rangeDialog,configureMultiplayerNotes,openPlayers,openRange,selectPlayer } from './notes-setup-helpers.mjs';
const engine=process.env.TUNO_BROWSER || 'chromium';
const browser=await ({chromium,firefox})[engine].launch(),host=await hostBuild();
try {
 for(const [width,height] of [[320,720],[360,800],[768,1024],[1366,768]]) {
  const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(new URL('/notes/',host.url).href);
  for(const mode of ['Practice','Challenge','Multi Player']) {
   await notesMode(page,mode);
   if (mode === 'Multi Player') await configureMultiplayerNotes(page);
   const action=page.getByRole('button',{name:mode==='Multi Player'?'Start round':`Start ${mode}`,exact:true});
   assert.equal(await action.isVisible(),true);
   const setup=page.locator('.activity-setup:visible');
   const inline=await setup.locator('.tug-inline').count()>0;
   // On a phone, Multi Player's toolbar only holds the player choices. Start floats on its own.
   const toolbar=await (inline&&mode==='Multi Player'&&width<760 ? setup : setup.locator('.activity-setup-toolbar')).boundingBox();
   const actionBox=await (mode==='Multi Player' ? action : setup.locator('.start-split')).boundingBox();
   assert.ok(Math.abs(actionBox.x+actionBox.width-toolbar.x-toolbar.width)<1,'start aligns with toolbar right edge');
   const setupBox=await setup.boundingBox();
   if(inline)assert.ok(actionBox.x+actionBox.width/2>width/2&&actionBox.y>=0&&actionBox.y+actionBox.height<=height,'Start is on the right, on the first screen');
   else assert.ok(Math.abs(setupBox.width-toolbar.width)<1,'toolbar uses full setup width');
   if(mode==='Multi Player') {
    const full=setup.locator('.multiplayer-setup-fullscreen');
    if(await full.isVisible()) {
     const fullBox=await full.boundingBox(), preview=await setup.locator('.preset-preview-scene:visible,.tug-score:visible').boundingBox();
     assert.ok(fullBox.y+fullBox.height<=preview.y,'fullscreen appears above note preview');
    }
   }
   if(mode!=='Practice') {
    const duration=page.getByRole('spinbutton',{name:'Duration (seconds)',exact:true});
    await duration.fill('14');await action.click();
    await page.waitForFunction(() => document.activeElement?.value === '14');
    assert.equal(await duration.evaluate(n=>n===document.activeElement),true);
    await duration.fill('60');
    const modes=page.getByRole('group',{name:mode==='Challenge'?'Challenge Mode':'Multi Player Mode',exact:true});
    const correctOnly=modes.getByRole('button',{name:'Correct Only',exact:true});
    assert.equal(await correctOnly.isDisabled(),false);
    assert.equal(await correctOnly.getAttribute('aria-pressed'),'false');
    assert.ok((await correctOnly.boundingBox()).height <= 40,'Correct Only pill stays compact');
    await correctOnly.click();
    assert.equal(await correctOnly.getAttribute('aria-pressed'),'true');
    assert.equal(await modes.getByRole('button',{name:'Timed',exact:true}).getAttribute('aria-pressed'),'true','Correct Only combines with Timed');
    assert.ok((await correctOnly.boundingBox()).height <= 40,'Active Correct Only pill stays compact');
    assert.ok(await correctOnly.evaluate(node => {
      const pill = node.getBoundingClientRect();
      return [...node.children].filter(child => !child.hidden).every(child => {
        const r = child.getBoundingClientRect();
        return r.left >= pill.left - 0.5 && r.right <= pill.right + 0.5;
      });
    }),'Correct Only mark and label fit inside pill');
    await correctOnly.click();
    assert.equal(await correctOnly.getAttribute('aria-pressed'),'false');
    assert.equal(await page.getByRole('tab',{name:'Multi Player Settings',exact:true}).count(),0);
    assert.equal(await modes.locator('.challenge-mode-card').filter({has:page.getByRole('button',{name:'Timed',exact:true})}).getByRole('spinbutton',{name:'Duration (seconds)',exact:true}).count(),1);
    assert.equal(await modes.locator('.challenge-mode-card').filter({has:page.getByRole('button',{name:'Goal',exact:true})}).getByRole('spinbutton',{name:'Correct notes',exact:true}).count(),1);
    assert.equal(await page.getByLabel('Timeout (seconds)').count(),0);
    const section=page.getByRole('region',{name:mode==='Challenge'?'Challenge Mode':'Multi Player Mode',exact:true});
    assert.equal(await section.locator('.challenge-rule-summary, details').count(),0);
    for(const card of await modes.locator('.challenge-mode-card').all()) {
     assert.ok((await card.boundingBox()).height <= 40,'mode pill stays compact');
     assert.equal(await card.locator('input').evaluate(n=>getComputedStyle(n).borderBottomStyle),'solid');
     assert.ok(await card.evaluate(node => {
      const pill=node.getBoundingClientRect();
      const label=document.createRange();label.selectNodeContents(node.querySelector('button'));
      const text=label.getBoundingClientRect();
      return text.left>=pill.left && text.right<=pill.right && [...node.querySelectorAll('input,.setting span')].every(child=>{
       const r=child.getBoundingClientRect();return r.left>=pill.left && r.right<=pill.right;
      });
     }),'Mode label, value and unit fit inside their pill');
    }
    await modes.getByRole('spinbutton',{name:'Correct notes',exact:true}).fill('12');
    assert.equal(await page.getByRole('spinbutton',{name:'Correct notes',exact:true}).isVisible(),true);
    assert.equal(await modes.getByRole('button',{name:'Goal',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await modes.getByRole('button',{name:'Timed',exact:true}).getAttribute('aria-pressed'),'false');
    await modes.getByRole('button',{name:'Timed',exact:true}).click();
   }
   if(mode==='Multi Player') {
    assert.equal(await page.getByRole('tab',{name:'Play Style',exact:true}).count(),0,'Setup does not duplicate play style');
    const inline=await setup.locator('.tug-inline').isVisible();
    const styles=page.getByRole('group',{name:'Play Style',exact:true});
    assert.equal(await styles.isVisible(),inline);
    await page.getByRole('spinbutton',{name:'Duration (seconds)',exact:true}).fill('14');
    await action.click();
    await page.waitForFunction(() => document.activeElement?.value === '14');
    assert.equal(await page.getByRole('spinbutton',{name:'Duration (seconds)',exact:true}).evaluate(n=>n===document.activeElement),true);
    await page.getByRole('spinbutton',{name:'Duration (seconds)',exact:true}).fill('60');
    if (inline) {
      const initial=await styles.locator('button[aria-pressed=true]').getAttribute('aria-label');
      assert.equal(initial,width<960?'Pass and Play':'Side by Side');
      for(const name of ['Pass and Play','Head to Head']) {
        const choice=styles.getByRole('button',{name,exact:true});
        await choice.click();
        assert.equal(await choice.getAttribute('aria-pressed'),'true');
        assert.equal(await page.locator('.multiplayer-round').isVisible(),false);
        const bounds=await choice.boundingBox();
        assert.ok(bounds.x>=0 && bounds.y>=0 && bounds.x+bounds.width<=width+1 && bounds.y+bounds.height<=height+1);
      }
      await action.click();
    } else {
    await action.click();
    const chooser=page.getByRole('dialog',{name:'Choose a play style'});
    assert.equal(await chooser.isVisible(),true);
    assert.equal(await page.locator('.multiplayer-round').isVisible(),false);
    const selected=chooser.getByRole('button',{name:'Side by Side',exact:true});
    assert.equal(await selected.evaluate(n=>n===document.activeElement),true);
    await chooser.getByRole('button',{name:'Pass and Play',exact:true}).click();
    const bounds=await chooser.boundingBox();
    assert.ok(bounds.x>=0 && bounds.y>=0 && bounds.x+bounds.width<=width+1 && bounds.y+bounds.height<=height+1,'chooser fits viewport');
    await page.keyboard.press('Escape');
    assert.equal(await chooser.isVisible(),false);
    assert.equal(await action.evaluate(n=>n===document.activeElement),true);
    await action.click();
    assert.equal(await chooser.getByRole('button',{name:'Pass and Play',exact:true}).getAttribute('aria-pressed'),'true');
    await chooser.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal(await page.locator('.multiplayer-round').isVisible(),false);
    await action.click();
    await chooser.getByRole('button',{name:'Head to Head',exact:true}).click();
    await chooser.getByRole('button',{name:'Continue to round',exact:true}).click();
    }
    await page.locator('.multiplayer-round--head-to-head').waitFor();
    assert.equal(await page.locator('.multiplayer-round--head-to-head').isVisible(),true);
    await page.getByRole('button',{name:'End round',exact:true}).click();
    await page.getByRole('button',{name:'Edit setup',exact:true}).click();
   }
   await openCustom(page);if(mode!=='Multi Player') assert.equal(await rangeDialog(page).getByRole('heading',{name:`Choose Notes for ${mode}`,exact:true}).isVisible(),true);assert.equal(await rangeDialog(page).getByRole('slider',{name:'Lowest note',exact:true}).isVisible(),true);await page.keyboard.press('Escape');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.getByRole('button',{name:'Add player',exact:true}).click();await page.getByLabel('Player 2 name').fill('Cancelled');await page.keyboard.press('Escape');assert.equal(await page.locator('.multiplayer-player-tab').count(),1);
  await page.getByRole('button',{name:'Add player',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();
  const addBox=await page.getByRole('button',{name:'Add player',exact:true}).boundingBox();assert.ok(Math.abs(addBox.width-44)<0.1,'Add player keeps a fixed 44px width');
  const choose=await page.locator('#multiplayer-notes-tab').boundingBox(),copy=await page.getByRole('button',{name:'Copy to all',exact:true}).boundingBox(),start=await page.getByRole('button',{name:'Start round',exact:true}).boundingBox();
  if(await page.locator('.multiplayer-setup .tug-inline').count()) {
   // Tug: Start on the right, by the thumb on a phone and at the top elsewhere, clear of Copy to all.
   assert.equal(choose,null,'the notes are already on screen');assert.ok(start.x+start.width/2>width/2&&start.height>=44&&(width<760 ? start.y>height/2 : start.y<height/2));
   assert.ok(copy.height<=60,'Copy to all is one button high');
   assert.ok(copy.x+copy.width<=start.x||copy.y+copy.height<=start.y||copy.y>=start.y+start.height);
  } else if(width<=760) {
   assert.ok(Math.abs(choose.width-copy.width)<1&&Math.abs(choose.x-copy.x)<1);assert.ok(start.x>choose.x+choose.width&&Math.abs(start.y-choose.y)<1&&Math.abs(start.y+start.height-copy.y-copy.height)<1);assert.ok(choose.width>start.width*1.9&&choose.width<start.width*2.3);
  } else {
   assert.ok(Math.abs(choose.y-copy.y)<1&&Math.abs(choose.y-start.y)<1,'desktop actions share one row');
   const rosterBox=await page.locator('.multiplayer-roster-section').boundingBox();
   assert.ok(Math.abs(rosterBox.y-choose.y)<1 && rosterBox.x>=copy.x+copy.width && rosterBox.x+rosterBox.width<=start.x,'Player controls share the action row between Copy to all and Start round');
   assert.ok(choose.width<=180.1&&start.width<=180.1&&start.height<80,'desktop primary actions stay compact');
   const setupBox=await page.locator('.multiplayer-setup').boundingBox(),editorBox=await page.locator('.multiplayer-setup > .activity-setup').boundingBox();
   assert.ok(Math.abs(editorBox.x-setupBox.x)<1&&Math.abs(editorBox.width-setupBox.width)<1,'desktop setup uses the full width without a roster sidebar');
  }
  await page.getByRole('button',{name:'Edit Player 2',exact:true}).click();await page.getByLabel('Player 2 name').fill('A'.repeat(40));await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();
  assert.equal(await page.locator('#multiplayer-notes-tab').getAttribute('aria-label'),`Choose Notes — ${'A'.repeat(40)}`);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await openRange(page);
  const playerTitle=rangeDialog(page).getByRole('heading',{name:`Choose Notes for ${'A'.repeat(40)}`,exact:true});
  assert.equal(await playerTitle.isVisible(),true);
  await rangeDialog(page).getByRole('button',{name:'Clef',exact:true}).click();assert.equal(await playerTitle.isVisible(),true);
  await rangeDialog(page).getByRole('button',{name:'Treble',exact:true}).click();assert.equal(await playerTitle.isVisible(),true);
  await page.keyboard.press('Escape');await selectPlayer(page,1);await openRange(page);
  assert.equal(await rangeDialog(page).getByRole('heading',{name:'Choose Notes for Player 1',exact:true}).isVisible(),true);
  await page.keyboard.press('Escape');await selectPlayer(page,2);
  await openPlayers(page);assert.equal(await page.getByRole('button',{name:'Choose player',exact:true}).getAttribute('aria-expanded'),'true');await page.keyboard.press('Escape');assert.equal(await page.locator('.multiplayer-player-menu').isVisible(),false);await openPlayers(page);
  const direction=width>760?'up':'left';assert.equal(await page.getByRole('button',{name:`Move Player 2 ${direction}`,exact:true}).isVisible(),true);
  await page.getByRole('button',{name:'Remove Player 1',exact:true}).click();assert.equal(await page.locator('.multiplayer-player-tab').count(),1);assert.equal(await page.getByRole('button',{name:'Choose player',exact:true}).count(),0);
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log(`${engine}: shared mode setup, validation focus, modal editing and roster layouts passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}
