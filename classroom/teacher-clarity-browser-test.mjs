// Full local Worker rehearsal for teacher navigation and round-scoped readiness.
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {chromium, firefox} from '../scripts/test-browsers.mjs';
import {viewportProfiles, primaryViewports} from '../scripts/viewport-profiles.mjs';
const base=process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine=process.env.TUNO_BROWSER === 'firefox' ? 'firefox' : 'chromium';
const output=process.env.TUNO_EVIDENCE_DIR ?? `screenshots/teacher-clarity-${engine}`;
await mkdir(output,{recursive:true});
const browser=await (engine==='firefox'?firefox:chromium).launch();
const checks=[],errors=[];
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
async function seat(delay=false){
 const context=await browser.newContext({viewport:{width:1366,height:650},serviceWorkers:'block'});
 await context.addInitScript(delay=>{
  let seed=17;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  window.sent=[];window.rejections=0;
  window.WebSocket=class extends WebSocket{
   constructor(...args){super(...args);window.roomSocket=this;this.addEventListener('message',e=>{const data=JSON.parse(e.data);if(data.role)window.roomView=data;if(data.error)window.rejections++;});}
   send(value){const frame=JSON.parse(value);window.sent.push(frame);if(frame.action==='launch')setTimeout(()=>super.send(value),300);else super.send(value);}
  };
  if(delay){const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(...args){const request=open.apply(this,args);if(args[0]==='tunotes-progress'){window.rangeLoading=true;Object.defineProperty(request,'onsuccess',{set(handler){request.addEventListener('success',event=>setTimeout(()=>{window.rangeLoading=false;handler.call(request,event);},2200),{once:true});}});}return request;};}
 },delay);
 const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));return page;
}
const confirm=p=>p.locator('dialog.class-confirm[open] .control--primary').click();
async function shot(p,name){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:`${output}/${name}.png`,fullPage:true});}
async function layouts(p,name){
 for(const profile of viewportProfiles){
  await p.setViewportSize(profile.viewport);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${name}: ${profile.id} page overflow`);
  if(name.startsWith('teacher'))assert(await p.locator('.teacher-area-navigation:visible, .shell-menu:visible').count() === 1);
  if(name==='student-rhythm-input' && ['chromebook','chromebook-short'].includes(profile.id)){
   const box=await btn(p,'Submit').boundingBox();assert(box && box.y>=0 && box.y+box.height<=profile.viewport.height,`${profile.id}: Submit must be on screen`);
  }
  if(primaryViewports.includes(profile))await shot(p,`${name}-${profile.id}`);
  checks.push(`${name}/${profile.id}`);
 }
 await p.setViewportSize({width:1366,height:650});
}
try{
 const teacher=await seat(true),student=await seat(true);
 await teacher.goto(base);await btn(teacher,'Start class').click();
 const join=await teacher.locator('.suite-menu-body a').getAttribute('href');
 await student.goto(join);
 await teacher.goto(base+'/notes/');await teacher.waitForFunction(()=>window.rangeLoading===true);
 assert.equal(await btn(teacher,'Start with class').count(),0,'Cannot launch before teacher store loads');
 await btn(teacher,'Choose Notes').click();const picker=teacher.locator('dialog.range-picker-dialog[open]');
 await btn(picker,'Band instruments').click();await btn(picker,'B♭ Trumpet').click();await picker.locator('[data-preset-id="trumpet-bb-starter"]').click();await btn(picker,'Keep this range').click();
 assert.match(await teacher.locator('.teacher-launch-summary').innerText(),/C4–G4/);
 assert.equal(await teacher.locator('.practice-mode-section:visible').count(),0,'Live notes omits solo pacing');
 await shot(teacher,'teacher-notes-setup');
 await btn(teacher,'Start with class').click();assert.match(await teacher.locator('dialog.class-confirm[open]').innerText(),/C4–G4/);await confirm(teacher);
 await teacher.waitForFunction(()=>sent.some(frame=>frame.action==='launch'));
 await teacher.locator('.teacher-primary:visible .control--primary').evaluate(b=>b.click());
 assert.equal(await teacher.evaluate(()=>sent.filter(f=>f.action==='launch').length),1,'No repeated launch while awaiting acknowledgement');
 await student.waitForURL('**/notes/?launch=*');await student.waitForFunction(()=>window.rangeLoading===true);
 assert.equal(await student.locator('.answer:visible').count(),0);
 await teacher.waitForFunction(()=>roomView.roster[0].readiness==='loading');
 await student.locator('.class-note-round').waitFor();await teacher.waitForFunction(()=>roomView.roster[0].readiness==='ready');
 await teacher.evaluate(()=>roomSocket.close());
 await teacher.getByText('Reconnecting…',{exact:true}).waitFor();
 assert(await btn(teacher,'Eyes up').isDisabled(),'Class actions stay disabled during teacher reconnect');
 await teacher.waitForFunction(()=>document.querySelector('.teacher-joined')?.textContent==='1 connected');
 assert.equal(await btn(teacher,'Eyes up').isDisabled(),false);
 assert.match(await student.locator('.class-note-round').innerText(),/Teacher’s range.*C4–G4/s);
 assert.deepEqual(await teacher.evaluate(()=>sent.find(f=>f.action==='launch').settings.ranges),await student.evaluate(()=>roomView.classMode.notes.ranges));
 await shot(teacher,'teacher-live-notes');await shot(student,'student-live-notes');
 const firstRound=await student.evaluate(()=>roomView.round);
 await btn(teacher,'Change exercise').click();assert.equal(await student.evaluate(()=>roomView.round),firstRound);
 await teacher.locator('.teacher-area-navigation a[href="/rhythm/"]').click();
 assert.equal(await student.evaluate(()=>roomView.round),firstRound,'Browsing never launches a class round');
 await btn(teacher,'Start with class').click();await confirm(teacher);
 await teacher.locator('.teacher-toolbar').waitFor();await btn(student,'Submit').waitFor();
 await shot(teacher,'teacher-rhythm-live');await shot(student,'student-rhythm-input');
 await layouts(student,'student-rhythm-input');
 await btn(student,'Submit').click();await teacher.getByRole('button',{name:/ · × Incorrect$/}).click();await teacher.locator('.teacher-projector-preview:visible').waitFor();
 await shot(teacher,'teacher-rhythm-review');await shot(student,'student-rhythm-received');
 await layouts(teacher,'teacher-rhythm-review');
 const reviewed=await student.evaluate(()=>({round:roomView.round,accepted:roomView.accepted}));
 await teacher.locator('.teacher-next-exercise').getByRole('button',{name:'Generate preview',exact:true}).click();
 await teacher.locator('.class-prepared:visible').waitFor();
 assert.deepEqual(await student.evaluate(()=>({round:roomView.round,accepted:roomView.accepted})),reviewed);
 await btn(teacher,'Change exercise').click();await shot(teacher,'teacher-prepare-rhythm');
 assert.equal(await student.evaluate(()=>roomView.round),reviewed.round);
 await teacher.locator('.teacher-area-navigation a[href="/notes/"]').click();
 assert.match(await teacher.locator('.teacher-launch-summary').innerText(),/C4–G4/,'Returning to notes keeps the teacher’s class range');
 await btn(teacher,'Independent practice').click();await teacher.getByLabel('Note range on student devices').selectOption('assigned');
 await btn(teacher,'Send to class').click();await confirm(teacher);
 await btn(student,'Begin').waitFor();await teacher.waitForFunction(()=>roomView.roster[0].readiness==='ready');
 assert.equal(await student.locator('.preset-preview-scene:visible').count(),0);
 await shot(teacher,'teacher-independent');await shot(student,'student-independent-setup');
 await layouts(student,'student-independent-setup');
 await btn(student,'Begin').click();await student.locator('.preview-start:visible, .practice-view[data-screen=playing]').first().waitFor();
 if(await student.locator('.preview-start:visible').count())await student.locator('.preview-start').click();
 await student.locator('.practice-view[data-screen=playing]').waitFor();await teacher.waitForFunction(()=>roomView.roster[0].readiness==='working');
 await shot(student,'student-independent-playing');
 await student.evaluate(()=>roomSocket.close());await teacher.waitForFunction(()=>roomView.roster[0].connected===false);
 await teacher.waitForFunction(()=>roomView.roster[0].connected && roomView.roster[0].readiness==='working');
 // A personal-range challenge waits for the student, then gets replaced while the picker is open.
 await btn(teacher,'Challenge').click();await btn(teacher,'Live together').click();
 await teacher.getByLabel('Note range on student devices').selectOption('personal');
 await btn(teacher,'Start with class').click();await confirm(teacher);
 await student.getByRole('heading',{name:'Choose an instrument',exact:true}).waitFor();
 await teacher.waitForFunction(()=>roomView.roster[0].readiness==='choosing-range');
 await shot(teacher,'teacher-student-choosing-range');
 await btn(teacher,'Change exercise').click();await btn(teacher,'Practice').click();await btn(teacher,'Start with class').click();await confirm(teacher);
 await student.locator('.class-note-round').waitFor();await teacher.waitForFunction(()=>roomView.roster[0].readiness==='ready');
 assert.equal(await student.locator('dialog[open]').count(),0);
 await layouts(teacher,'teacher-live-notes');
 await btn(teacher,'Eyes up').click();await student.locator('dialog.eyes-up[open]').waitFor();await teacher.locator('.teacher-paused').getByRole('button',{name:'Resume class'}).click();
 assert.deepEqual(errors,[]);
 await writeFile(`${output}/report.json`,JSON.stringify({engine,checks,errors,rangeDelayMs:2200},null,2));
 console.log(`Teacher clarity passed in ${engine}: delayed ranges, launch guard, readiness, reconnect, pending-picker replacement, preserved navigation, private preview and ${checks.length} layouts.`);
}finally{await browser.close();}
