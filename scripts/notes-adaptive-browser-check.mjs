import { practiceResult, reachDeadline, notesMode, openData, setToggle, setPacing, choosePreset } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { readNotesData } from './notes-storage-helpers.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';
import { presets, fingerprint } from '../src/apps/tunotes/domain/presets.ts';
import { keySignature, pitchLabel } from '../src/apps/tunotes/domain/notation.ts';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
const name=process.env.TUNO_BROWSER||'chromium', browser=await ({chromium,firefox})[name].launch();
const host=await hostBuild();
const results=[],errors=[];
const button=(page,name)=>page.getByRole('button',{name,exact:true}).first();
const readData=page=>readNotesData(page, data => data);
async function previewLabels(page) {
  await page.locator('.note-preview').waitFor();
  const previous=button(page,'Previous'),next=button(page,'Next');
  while(await previous.isVisible() && await previous.isEnabled()) await previous.click();
  const labels=[];
  do {
    assert.equal(await page.locator('.preview-staff').count(),1);
    assert.equal(await page.locator('.preview-staff .notehead').count(),1);
    assert.equal(await page.locator('figure.preview-note').count(),0);
    labels.push(...await page.locator('.preview-note-label').allTextContents());
    if(!await next.isVisible() || !await next.isEnabled()) break;
    await next.click();
  } while(true);
  while(await previous.isVisible() && await previous.isEnabled()) await previous.click();
  return labels;
}
async function run(page,url,mode) {
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message)); await page.goto(url);
  await page.clock.install();
  assert.equal(await page.locator('#adaptive, #meet-notes').count(),0);
  await openData(page);
  await button(page,'Add profile').click(); await page.getByLabel('Profile name',{exact:true}).fill('Reader'); await page.getByLabel('Profile name',{exact:true}).press('Enter');
  await choosePreset(page,'treble-lines-and-spaces',true); await setPacing(page,'Normal');
  await button(page,await page.locator('.tug-inline:visible').count() ? 'Meet your notes' : 'Start Practice').click();
  await page.locator('.note-preview').waitFor();
  assert.equal(await page.locator('.note-preview').isVisible(),true);
  assert.match(await page.locator('.preview-caption').textContent(),/Start Practice/);
  await button(page,'Back to setup').click();
  assert.equal(await page.locator('.note-preview').count(),0);
  assert.equal(await button(page,await page.locator('.tug-inline:visible').count() ? 'Expand notes' : 'Change notes').evaluate(node => node === document.activeElement),true);
  await page.clock.runFor(2000);
  assert.equal(await page.locator('.note-preview').count(),0);
  // Each note is named for 750 ms. Hold the clock so a busy computer cannot skip past one.
  await page.clock.pauseAt(await page.evaluate(()=>Date.now())+5000);
  await button(page,await page.locator('.tug-inline:visible').count() ? 'Meet your notes' : 'Start Practice').click();
  await page.locator('.note-preview').waitFor();
  assert.equal(await page.locator('.note-preview').isVisible(),true);
  assert.equal(await button(page,'Start Practice').isEnabled(),true);
  assert.equal(await page.locator('.preview-skip-hint').isVisible(),true);
  assert.equal(await page.locator('.preview-skip-hint').textContent(),'(Skip Intro)');
  assert.equal(await button(page,'Skip').count(),0);
  assert.equal(await button(page,'Back to setup').isVisible(),true);
  assert.equal(await button(page,'Replay').isVisible(),false);
  assert.equal(await page.locator('.preview-staff .notehead').count(),1);
  await page.locator('.note-preview [id$="-tail"]').evaluate(tail=>{
    window.tailSamples=new Set();
    new MutationObserver(()=>window.tailSamples.add(tail.outerHTML)).observe(tail,{attributes:true,subtree:true});
  });
  const frames=await page.locator('.preview-toy').evaluate(n=>n.getAnimations()[0].effect.getKeyframes().map(f=>f.transform));
  assert.match(frames[0],/^translate\([0-9]/); assert.match(frames[2],/^translate\(-/);
  assert.match(frames[4],/^translate\(0/); assert.match(frames.at(-1),/^translate\([0-9]/);
  assert.match(frames[3],/-105px/);
  await page.clock.runFor(750);
  assert.equal(await page.evaluate(()=>window.tailSamples.size),0,'no wag during the preview');
  assert.equal(await page.locator('.preview-note.revealed').count(),1);
  assert.equal(await page.locator('.preview-note-label').textContent(),'E');
  assert.equal(await page.locator('.preview-note-status').textContent(),'1 of 9');
  await page.clock.runFor(1500);
  assert.equal(await page.locator('.preview-note-label').textContent(),'F');
  await page.clock.resume();
  await page.keyboard.press('a'); await page.clock.runFor(15000);
  assert.ok(await page.evaluate(()=>window.tailSamples.size)>2,'animated wag at the end of the preview');
  assert.equal(await button(page,'Start Practice').isEnabled(),true);
  assert.equal(await page.locator('.preview-skip-hint').isVisible(),false);
  assert.equal(await button(page,'Replay').isVisible(),true);
  assert.match(await page.locator('.preview-caption').textContent(),/press Start Practice/);
  assert.equal(await page.locator('.note-preview .uno').getAttribute('data-pose'),'happy');
  assert(await page.locator('.note-preview .notes-gesture').evaluate(face => {
    const collar = face.ownerSVGElement.querySelector('[id$="-collar"]').getBoundingClientRect();
    const head = face.getBoundingClientRect();
    return head.bottom >= collar.top && head.top < collar.top && head.right > collar.left && head.left < collar.right;
  }), 'the seated head meets the collar');
  assert.equal((await previewLabels(page)).length,9);
  assert.equal(await page.locator('.preview-staff').count(),1);
  assert.equal(await page.locator('#practice-counts').isVisible(),false);
  let data=await readData(page);assert.deepEqual(data.profiles[0].contexts,[]);assert.deepEqual(data.profiles[0].results,[]);
  for(const width of [360,768,1280]) {
    await page.setViewportSize({width,height:900});
    // The fitted play surface schedules resize work on animation frames, which
    // this test's installed clock pauses. Let that work settle before measuring.
    let layout;
    for(let frame=0;frame<10;frame++) {
      await page.clock.runFor(100);
      layout=await page.evaluate(()=>{
        const bounds=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
        return {staff:bounds('.preview-staff'),dog:bounds('.note-preview .uno'),head:bounds('.preview-staff .notehead'),
          previous:bounds('.preview-navigation button:first-child'),next:bounds('.preview-navigation button:last-child')};
      });
      if(layout.previous.y===layout.next.y && layout.dog.x>=layout.staff.x+layout.staff.width
        && Math.abs(layout.head.x+layout.head.width/2-layout.staff.x-layout.staff.width/2)<1) break;
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const {staff,dog,head,previous,next}=layout;
    assert.ok(dog.x >= staff.x+staff.width); assert.ok(Math.abs(head.x+head.width/2-staff.x-staff.width/2)<1);
    assert.equal(previous.y,next.y);
    await reviewScreenshot(page, {path:`dist/validation/notes-adaptive-${name}-${mode}-${width}.png`,fullPage:true});
  }
  await page.evaluate(()=>{document.documentElement.style.zoom='2';});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.evaluate(()=>{document.documentElement.style.zoom='';});
  await button(page,'Replay').click();
  const stillTail=page.locator('.note-preview [id$="-tail"]');
  const stopped=await stillTail.evaluate(n=>n.outerHTML);
  await page.clock.runFor(100);
  assert.equal(await stillTail.evaluate(n=>n.outerHTML),stopped);
  await page.clock.runFor(3000);
  assert.equal(await page.locator('.preview-skip-hint').isVisible(),true);
  // Active time must be only the 100 ms below, however long each step takes.
  await page.clock.pauseAt(await page.evaluate(()=>Date.now())+2000);
  await button(page,'Start Practice').click();
  await page.clock.runFor(100);
  await page.keyboard.press('a');
  await button(page,'Finish').click();
  await page.clock.resume();
  data=await readData(page);
  const first=data.profiles[0].results[0];assert.equal(first.attempts,1);assert.ok(first.activeMs<1000);
  assert.deepEqual(first.preview,{shown:true,skipped:true,completed:true});
  await reachDeadline(page, 20000); assert.equal(await page.locator('.note-preview').count(),0);
  assert.match(await page.locator('#result-summary').textContent(),/1 attempts/);
  await practiceResult(page, 'Edit setup').click();
  await page.emulateMedia({reducedMotion:'reduce'});
  await choosePreset(page,'trombone-starter',true);
  await button(page,await page.locator('.tug-inline:visible').count() ? 'Meet your notes' : 'Start Practice').click();
  const labels=await previewLabels(page); assert.equal(labels.length,5);
  assert.equal(labels[0],'B♭'); assert.equal(labels.at(-1),'F');
  assert.equal(await page.locator('.preview-note-status').textContent(),'1 of 5');
  assert.equal(await page.locator('.preview-navigation').evaluate(n=>n.parentElement.classList.contains('preview-actions')),true);
  assert.equal(await page.locator('.note-preview').evaluate(n=>n.getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0);
  await button(page,'Replay').click();await button(page,'Start Practice').click();
  assert.equal(await page.locator('.practice-play .staff').count(),1);
  assert.equal(await page.locator('.preview-note').count(),0);
  await page.keyboard.down('ArrowDown');await page.keyboard.press('b');await page.keyboard.up('ArrowDown');await button(page,'Finish').click();
  data=await readData(page);assert.deepEqual(data.profiles[0].results.at(-1).preview,{shown:true,skipped:false,completed:true});
  await practiceResult(page, 'Edit setup').click();
  await page.reload();assert.equal((await readData(page)).profiles[0].adaptive,true);
  await openData(page);await button(page,'Add profile').click();
  assert.notEqual((await readData(page)).profiles[1].adaptive,true);
  await setToggle(page,'remember-progress',false);
  await choosePreset(page,'treble-lines-and-spaces',true);
  await openData(page); page.once('dialog',dialog=>dialog.accept());
  await button(page,'Delete all tuNotes data').click();
  assert.equal((await readData(page)).profiles.length,0);
  results.push(`${mode}: preview completion/catch, Replay/Skip, no automatic play or observations, keyboard isolation, exposure and timing, 360/768/1280 and 200% zoom, reduced motion, one centered note, right-side Uno, edge wrap, tail waiting until catch, altered labels/review, profile preferences and Guest memory passed`);
}
async function expansion(page) {
  await page.setViewportSize({width:360,height:900});
  page.setDefaultTimeout(10000);
  const p=presets.find(p=>p.id==='keyboards-starter');
  const data=emptySnapshot();data.configuration={remember:true,profileId:'learner',presetId:p.id,selfPaced:true};
  const notes=Object.fromEntries(p.pool.map(pitch=>[pitchLabel(pitch),Array.from({length:5},()=>({pitch,answer:{letter:pitch.letter,accidental:pitch.accidental},correct:true,responseMs:500000,activity:'practice',preset:p.id}))]));
  data.profiles=[{id:'learner',name:'Learner',adaptive:true,preview:false,defaultPresetId:p.id,results:[{version:1,context:fingerprint(p,true),attempts:20,correct:20,first20:20,interrupted:false,at:1,activeMs:1000}],contexts:[{fingerprint:fingerprint(p,true),version:1,updated:1,notes,learning:{algorithmVersion:1,expansionCount:0}}]}];
  await page.addInitScript(data=>localStorage.setItem('tunotes:data:v1',JSON.stringify(data)),data);await page.goto(new URL('/notes/', host.url).href);
  await page.clock.install();
  await page.locator('.activity-setup-toolbar:visible').waitFor();
  await button(page,await page.locator('.tug-inline:visible').count() ? 'Meet your notes' : 'Start Practice').click(); await page.locator('.note-preview').waitFor(); await page.locator('.note-preview').getByRole('button',{name:'Start Practice',exact:true}).click();
  // Let font loading and the animation-frame play-surface resize settle before measuring.
  await page.evaluate(() => document.fonts.ready);
  await page.clock.runFor(100);
  let before=await page.locator('.answer').evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y})));
  const expected=async()=>{
    const label=await page.locator('.practice-play .staff').getAttribute('aria-label');
    if(label.includes('below')) return label.includes('2 half')?'c':'d';
    const positions=['first line','first space','second line','second space','third line','third space','fourth line','fourth space','fifth line'];
    return 'efgabcdef'[positions.findIndex(v=>label.includes(v))];
  };
  for(let i=0;i<20;i++) {
    await page.keyboard.press(await expected());
    if(i===18) before=await page.locator('.answer').evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y})));
    if(i<19)await page.clock.runFor(25);
  }
  assert.equal(await page.locator('.answer-feedback').textContent(),'A treat for Uno! New Note! Uno added a lower B!');
  assert.equal(await page.locator('.answer-added').count(),1);
  assert.equal(await page.locator('.answer-added').getAttribute('data-letter'),'B');
  const after=await page.locator('.answer').evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x,y:n.getBoundingClientRect().y})));
  assert.equal(await page.locator('#expansion-announcement, .encouragement').count(),0);
  const placement=await page.locator('.practice-play .staff').evaluate(svg=>{
    const text=svg.querySelector('.answer-feedback').getBoundingClientRect(), frame=svg.getBoundingClientRect();
    const notes=[...svg.querySelectorAll('.notehead,.note-accidental,.ledger')].map(note=>note.getBoundingClientRect());
    return {overlaps:notes.some(note=>text.left<note.right && text.right>note.left && text.top<note.bottom && text.bottom>note.top),contained:text.left>=frame.left && text.right<=frame.right && text.top>=frame.top && text.bottom<=frame.bottom};
  });
  assert.equal(placement.contained,true); // Frozen feedback masks the following note rather than moving around it.
  await page.waitForTimeout(200);
  await reviewScreenshot(page, {path:`dist/validation/notes-adaptive-${name}-floating-expansion.png`});
  // Floating announcements preserve every answer target’s position.
  assert.equal(after.length,before.length);
  after.forEach((n,i)=> {
    assert.ok(Math.abs(n.x-before[i].x)<0.01,'Answer target keeps its horizontal position');
    assert.ok(Math.abs(n.y-before[i].y)<0.01,'Answer target keeps its vertical position');
  });
  await button(page,'Finish').click(); await practiceResult(page, 'Edit setup').click();
  await page.emulateMedia({reducedMotion:'reduce'});await button(page,await page.locator('.tug-inline:visible').count() ? 'Meet your notes' : 'Start Practice').click();
  const restored=await previewLabels(page); assert.equal(restored.length,6);assert.equal(restored[0],'B');
  await button(page,'Start Practice').click();await button(page,'Finish').click();await practiceResult(page, 'Edit setup').click();await choosePreset(page,'keyboards-starter',false);await button(page,await page.locator('.tug-inline:visible').count() ? 'Meet your notes' : 'Start Practice').click();
  assert.equal((await previewLabels(page)).length,5);
  results.push('Seeded mastered profile: 20-answer gate at arbitrarily slow recorded latencies, lower expansion announcement, in-place B activation, restored preview growth and adaptive-off original pool passed');
}
async function keylessRange(page) {
  const data=emptySnapshot();
  data.customPresets=[{id:'chromatic',name:'Chromatic brass',clef:'bass',range:['Bb2','F3'],content:'lines-and-spaces',key:keySignature('C'),keyless:true,exactRange:true,accidentals:'both'}];
  data.configuration={...data.configuration,remember:true,presetId:'chromatic'};
  await page.addInitScript(snapshot=>localStorage.setItem('tunotes:data:v1',JSON.stringify(snapshot)),data);
  await page.goto(new URL('/notes/',host.url).href);
  assert.match(await page.locator('#preset-summary').textContent(),/No key signature/);
  await button(page,'Start Practice').click();
  assert.match(await page.locator('.practice-play .staff').getAttribute('aria-label'),/no key signature/);
  assert.equal(await page.locator('.staff .key-accidental').count(),0);
  results.push('Keyless chromatic preset with a B♭ lower endpoint loads and renders without a key signature');
}
try {
  await mkdir('dist/validation',{recursive:true});
  const hosted=await browser.newPage();await run(hosted,new URL('/notes/', host.url).href,'hosted');await hosted.close();
  const offline = await browser.newContext();
  const offlineUrl = new URL('/notes/', host.url).href;
  await prepareOfflineContext(offline, offlineUrl);
  host.setAvailable(false);
  await run(await offline.newPage(), offlineUrl, 'hosted-offline');
  await offline.close(); host.setAvailable(true);
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await expansion(page);await page.close();
  const keyless=await browser.newPage();keyless.on('pageerror',e=>errors.push(e.message));await keylessRange(keyless);await keyless.close();
  assert.deepEqual(errors,[]);
  const release=JSON.parse(await readFile('dist/release.json','utf8'));
  await writeFile(`dist/validation/notes-adaptive-${name}.json`,JSON.stringify({build:release.apps.tunotes.build,browser:browser.version(),results},null,2));console.log(results.join('\n'));
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}
