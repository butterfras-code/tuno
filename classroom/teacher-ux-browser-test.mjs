// Real local Worker sessions: teacher intent, student continuity, and projector privacy.
import { reviewScreenshot } from '../scripts/verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine = process.env.TUNO_BROWSER === 'firefox' ? 'firefox' : 'chromium';
const browser = await (engine === 'firefox' ? firefox : chromium).launch();
const output = new URL(`../screenshots/teacher-ux-${engine}/`, import.meta.url);
await mkdir(output, {recursive:true});
const errors = [], checks = [];
async function seat() {
  const context = await browser.newContext({viewport:{width:1366,height:650}, serviceWorkers:'block'});
  await context.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(...args) { super(...args); window.roomSocket=this; this.addEventListener('message',e=>{
        const data=JSON.parse(e.data); if(data.role) window.roomView=data; if(data.error) window.rejections=(window.rejections??0)+1;
      }); }
    };
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));return page;
}
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const state=p=>p.evaluate(()=>window.roomView);
const confirm=async p=>{await p.locator('dialog.class-confirm[open] [data-confirm]').click();};
async function layout(page, name) {
  for(const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow at '+profile.id);
    checks.push(name+'/'+profile.id);
    if(primaryViewports.includes(profile))await reviewScreenshot(page, { path:new URL(name+'-'+profile.id+'.png',output).pathname,fullPage:true});
  }
  await page.setViewportSize({width:1366,height:650});
}
try {
 const [teacher,projector,a,b,fixture]=await Promise.all(Array.from({length:5},seat));
 await teacher.goto(base);await button(teacher,'Start class').click();
 await teacher.getByRole('heading',{name:'Your class is gathering'}).waitFor();
 assert.equal(await teacher.locator('.suite-menu').getAttribute('open'),null);
 const join=await teacher.locator('.suite-menu-body a').getAttribute('href');
 const display=await teacher.getByRole('link',{name:/Open projector/}).getAttribute('href');
 await Promise.all([projector.goto(new URL(display,base).href),a.goto(join),b.goto(join)]);
 assert.equal(await teacher.locator('.teacher-roster-filters').isVisible(),false);
 await layout(teacher,'waiting');
 await teacher.locator('.suite-menu > summary').click();await layout(teacher,'room-menu');await teacher.locator('.suite-menu > summary').click();
 await teacher.goto(base+'/notes/');
 await teacher.locator('.class-launch').waitFor();
 assert.equal(await teacher.locator('.suite-toolbar .class-launch').count(),0);
 assert.equal(await teacher.getByLabel('Note range on student devices').isVisible(),false);
 await layout(teacher,'practice-setup');
 await button(teacher,'Independent practice').click();
 assert(await teacher.getByLabel('Note range on student devices').isVisible());
 await button(teacher,'Demo on my screen').click();
 const initial=(await state(teacher)).round;
 await button(teacher,'Start demo on my screen').click();
 await teacher.locator('.practice-view[data-screen="intro"], .practice-view[data-screen="playing"]').waitFor();
 assert.equal((await state(teacher)).round,initial);
 await teacher.evaluate(() => roomSocket.send(JSON.stringify({action:'warmup',enabled:false,round:roomView.round})));
 await teacher.waitForFunction(() => roomView.classMode.warmup === false);
 assert.notEqual(await teacher.locator('.practice-view').getAttribute('data-screen'),'setup','Room updates interrupted the local demo');
 await layout(teacher,'local-demo');
 await button(teacher,'Change exercise').click();
 await teacher.locator('.practice-view[data-screen=setup]').waitFor();
 await teacher.goto(base+'/notes/');
 await button(teacher,'Start with class').click();await layout(teacher,'launch-confirmation');await confirm(teacher);
 await a.locator('.class-note-round').waitFor();await b.locator('.class-note-round').waitFor();
 const live=(await state(teacher)).round;
 await a.evaluate(()=>roomSocket.send(JSON.stringify({action:'noteAnswer',round:roomView.round,prompt:roomView.classMode.prompt.id,answer:'C'})));
 await teacher.waitForFunction(()=>roomView.roster.some(seat=>seat.submitted));
 // Add 22 real socket seats, three disconnected, for a full class roster.
 await fixture.goto(base);
 await fixture.evaluate(async code=>{
   window.fixtures=[];
   for(let i=0;i<22;i++) {
     const token=crypto.randomUUID();await fetch('/class-api/'+code+'/join?connect=1',{method:'POST',headers:{Authorization:'Bearer '+token}});
     const url=new URL('/class-api/'+code+'/live?student=1',location.href);url.protocol='ws:';
     const ws=new WebSocket(url,['room',token]);await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));window.fixtures.push(ws);
   }
   window.fixtures.slice(-3).forEach(ws=>ws.close());
 },new URL(join).searchParams.get('room'));
 await teacher.waitForFunction(()=>roomView.roster.length===24);
 await layout(teacher,'live-notes');
 await button(teacher,'Offline · 3').click();assert.equal(await teacher.locator('.class-round-results li:visible').count(),3);
 await button(teacher,'All · 24').click();
 await button(teacher,'Change exercise').click();
 await button(teacher,'Demo on my screen').click();
 await button(teacher,'Show demo on projector').click();
 await projector.locator('.class-demo-display').waitFor();
 await projector.frameLocator('.class-demo-display').locator('.practice-view').waitFor();
 assert.equal((await state(a)).round,live);
 assert.equal((await state(a)).response,'C');
 assert.equal((await state(a)).classMode.projectorDemo,undefined);
 const before=await a.evaluate(()=>window.rejections??0);
 await a.evaluate(()=>roomSocket.send(JSON.stringify({action:'clearProjectorDemo',round:roomView.round})));
 await a.waitForFunction(n=>(window.rejections??0)>n,before);
 await button(teacher,'Eyes up').click();await teacher.locator('.teacher-paused:visible').waitFor();await projector.locator('dialog.eyes-up[open]').waitFor();
 await layout(teacher,'paused');
 await teacher.locator('.teacher-paused').getByRole('button',{name:'Resume class'}).click();
 await teacher.locator('.suite-menu > summary').click();await button(teacher,'Return projector to class').click();
 await projector.waitForFunction(()=>!document.querySelector('.class-demo-display'));
 // A projector on the notes route must be able to display a tool snapshot.
 await teacher.goto(base+'/tempo/');
 const tempo=teacher.getByLabel('Tempo (BPM)',{exact:true});
 await tempo.fill('137');await tempo.press('Enter');
 await button(teacher,'Demo on my screen').click();
 await button(teacher,'Show demo on projector').click();
 const projectedTempo=projector.frameLocator('.class-demo-display').getByLabel('Tempo (BPM)',{exact:true});
 assert.equal(await projectedTempo.inputValue(),'137');
 assert.equal((await state(a)).round,live);
 assert.equal((await state(a)).classMode.projectorDemo,undefined);
 await teacher.goto(base+'/rhythm/');
 await button(teacher,'Start with class').click();await confirm(teacher);
 await teacher.waitForURL('**/rhythm/?room=*&host');await teacher.locator('.teacher-toolbar').waitFor();
 await layout(teacher,'live-rhythm');
 await button(teacher,'Change exercise').click();
 assert.equal(await teacher.locator('.shared-activity-notice:visible').count(),0);
 assert.equal(await button(teacher,'Use settings for next round').count(),0);
 await button(teacher,'Live class').click();await teacher.locator('.class-room-embedded').waitFor();
 assert.equal(await teacher.locator('iframe.class-live-frame').count(),0);
 await layout(teacher,'embedded-rhythm');
 await teacher.reload();await teacher.locator('.class-room-embedded').waitFor();assert.equal(await teacher.locator('#app').isVisible(),false);
 await teacher.goto(base+'/notes/?game=yard-sweeper');
 await teacher.getByLabel('Board size').selectOption('Medium');
 await button(teacher,'Live class').click();await teacher.locator('.class-room-embedded .teacher-toolbar').waitFor();
 await layout(teacher,'native-from-notes');
 await button(teacher,'Change exercise').click();assert.equal(await teacher.getByLabel('Board size').inputValue(),'Medium');
 await teacher.goto(base+'/notes/?game=hot-dog');
 await button(teacher,'Whole-class relay').waitFor();
 assert.equal(await teacher.locator('.relay-quick').isVisible(),false);
 await layout(teacher,'relay-setup');
 await button(teacher,'Open class relay').click();await confirm(teacher);
 await teacher.waitForFunction(()=>!!roomView.classMode.relay);
 await teacher.goto(base+'/rhythm/');await teacher.locator('.class-launch').waitFor();
 assert(await teacher.locator('#app').isVisible(),'Live relay hijacked preparation');
 await teacher.goto(base+'/rhythm/?game=rhythm-craft');await teacher.locator('.class-launch').waitFor();assert.equal(await button(teacher,'Live together').getAttribute('aria-pressed'),'true');
 await layout(teacher,'unsupported');
 await teacher.goto(base+'/tempo/');await teacher.locator('.class-launch').waitFor();await layout(teacher,'tools');
 assert.deepEqual(errors,[]);
 await writeFile(new URL('report.json',output),JSON.stringify({engine,checks,errors},null,2));
 console.log(`Teacher UX: intent, local demo, projector isolation, authorization, pause, 24 seats, native rhythm controls and ${checks.length} layouts passed in ${engine}.`);
} finally { await browser.close(); }
