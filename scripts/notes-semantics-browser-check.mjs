import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
// Narrow relationship and accepted-answer regression; room state is deliberately controlled.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { tugOnScreen } from './notes-setup-helpers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles, primaryViewports } from './viewport-profiles.mjs';
const engine = process.env.TUNO_BROWSER ?? 'chromium';
const browser = await ({chromium, firefox})[engine].launch();
const host = await hostBuild();
const fixture = await build({stdin:{contents:`
import { classRound } from './src/apps/tunotes/ui/class-round.ts';
import { presets } from './src/apps/tunotes/domain/presets.ts';
import { captureRange } from './src/apps/tunotes/sharing.ts';
window.mountRound = () => {
 const range = captureRange(presets.find(p=>p.id==='treble-lines-and-spaces'), false, true);
 let notify;
 window.sent = [];
 window.room = {code:'fixture',role:'student',connected:true,state:{round:'one',classMode:{mode:'practice',paused:false,prompt:{id:1,pitch:{letter:'C',accidental:0,octave:4},clef:'treble',key:range.source.key,signature:true}}},
 send:(action,value)=>sent.push({action,...value}),subscribe:fn=>{notify=fn;return()=>{};}};
 window.updateRound = patch => {Object.assign(room.state,patch);notify({kind:'state'});};
 document.body.replaceChildren(); classRound(document.body,room,range); updateRound({});
};`,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,format:'iife',loader:{'.svg':'text'}});
try {
 const page = await browser.newPage();
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.goto(new URL('/notes/',host.url).href);
 const modes=page.getByRole('navigation',{name:'tuNotes modes'});
 for (const name of ['Multi Player','Challenge','Practice','Options','Practice']) {
  const b=modes.getByRole('button',{name,exact:true}); await b.focus(); await page.keyboard.press(name==='Challenge'?'Space':'Enter');
  await page.waitForFunction(name=>[...document.querySelectorAll('.focus-navigation button')].some(b=>b.textContent===name&&b.getAttribute('aria-pressed')==='true'),name);
  const relation=await b.evaluate(b=>({id:b.getAttribute('aria-controls'),valid:b.getAttribute('aria-controls').split(/\s+/).every(id=>!!document.getElementById(id))}));
  assert.equal(relation.valid,true);
  if(name==='Multi Player') {
   await mkdir('dist/validation/notes-semantics',{recursive:true});
   for(const profile of primaryViewports) {
    await page.setViewportSize(profile.viewport);
    const layout=await page.locator('#notes-multi-player .multiplayer-setup').evaluate(n=>getComputedStyle(n).display);
    assert.equal(layout,'grid','The renamed panel retains its existing setup layout');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Multiplayer fits '+profile.id);
    await reviewScreenshot(page, {path:`dist/validation/notes-semantics/${engine}-multiplayer-${profile.id}.png`,fullPage:true});
   }
   await page.setViewportSize({width:1280,height:720});
  }
 }
 const inline=await tugOnScreen(page);
 const choose=page.getByRole('button',{name:inline?'Expand notes':'Choose Notes',exact:true});
 assert.equal(await choose.getAttribute('aria-selected'),null);
 assert.equal(await choose.getAttribute('aria-haspopup'),'dialog');
 await choose.focus(); await page.keyboard.press('Enter');
 const dialog=page.locator(inline?'dialog.chromatic-tug:modal':'dialog.range-picker-dialog[open]'); await dialog.waitFor();
 assert.equal(await choose.getAttribute('aria-controls'),await dialog.getAttribute('id'));
 await page.keyboard.press('Escape');
 await page.addScriptTag({content:fixture.outputFiles[0].text}); await page.evaluate(()=>mountRound());
 const status=page.locator('.class-note-round > p').last();
 const c = page.getByRole('button',{name:'C',exact:true}).first();
 const box = await c.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2); await page.mouse.down();
 assert.equal(await status.textContent(),'','A local pointer selection is not accepted');
 assert.equal(await page.evaluate(()=>sent.length),0);
 await page.mouse.up();
 assert.equal(await page.evaluate(()=>sent.length),1);
 assert.equal(await status.textContent(),'','Sending alone must not acknowledge acceptance');
 await page.evaluate(()=>updateRound({response:'C'}));
 assert.equal(await status.textContent(),'Answer received · C');
 assert.equal(await page.locator('.answer-preview').textContent(),'Wait for the teacher’s next note.');
 assert.equal(await status.getAttribute('role'),'status');
 assert.equal(await page.locator('.class-answer').isVisible(),false,'Correct answer stays hidden until teacher reveal');
 // Further keyboard, pointer and assistive activation must not revise an accepted answer.
 await page.keyboard.press('d'); await page.getByRole('button',{name:'D',exact:true}).click({force:true});
 await page.getByRole('button',{name:'D',exact:true}).evaluate(b=>b.click());
 assert.equal(await page.evaluate(()=>sent.length),1);
 await page.evaluate(()=>{window.mutations=0;new MutationObserver(m=>mutations+=m.length).observe(document.querySelector('.class-note-round > p:last-of-type'),{childList:true,subtree:true});updateRound({revision:2});});
 assert.equal(await page.evaluate(()=>mutations),0,'Unrelated updates must not reannounce receipt');
 await page.evaluate(()=>{room.state.classMode.revealed=true;room.state.classMode.prompt.answer='C';updateRound({});});
 assert.equal(await page.locator('.class-answer').textContent(),'Answer · C');
 await mkdir('dist/validation/notes-semantics',{recursive:true});
 for(const profile of viewportProfiles) {
  await page.setViewportSize(profile.viewport);
  await reviewScreenshot(page, {path:`dist/validation/notes-semantics/${engine}-${profile.id}.png`,fullPage:true});
  assert(await status.evaluate(p=>p.scrollWidth<=p.clientWidth+1),'Acknowledgement fits '+profile.id);
  assert(await page.locator('.answer-preview').evaluate(p=>p.scrollWidth<=p.clientWidth+1),'Instruction fits '+profile.id);
 }
 await page.evaluate(()=>{room.state.classMode.revealed=false;room.state.classMode.prompt={...room.state.classMode.prompt,id:2,answer:undefined};updateRound({response:undefined});});
 assert.equal(await status.textContent(),''); assert.equal(await page.locator('.answer-preview').textContent(),'Tap a note to answer.');
 await page.keyboard.press('d'); assert.equal(await page.evaluate(()=>sent.at(-1).prompt),2);
 await page.evaluate(()=>{room.state.classMode.paused=true;updateRound({});});
 assert.equal(await page.locator('.answer-preview').textContent(),'Wait for the teacher to resume.');
 await page.keyboard.press('e'); assert.equal(await page.evaluate(()=>sent.length),2);
 await page.evaluate(()=>{room.state.classMode.paused=false;updateRound({});});
 await page.keyboard.press('e'); assert.equal(await page.evaluate(()=>sent.length),3);
 assert.deepEqual(errors,[]);
 console.log(`${engine}: relationships, keyboard modes, acceptance, locked revision, reveal, next note, pause and deduplicated receipt passed; ${viewportProfiles.length} viewport captures.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}
