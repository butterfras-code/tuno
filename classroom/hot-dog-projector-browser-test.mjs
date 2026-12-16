import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { primaryViewports, viewportProfiles } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = process.env.PROJECTOR_EVIDENCE ?? 'dist/validation/hot-dog-projector';
await mkdir(output, {recursive:true});
const browser = await chromium.launch();
const errors = [], report = {turns:[], layouts:[], projectorActions:[]};
const button = (p,name) => p.getByRole('button',{name,exact:true});
async function client(viewport={width:1366,height:650}) {
  const p = await browser.newPage({viewport}); p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    window.actions=[]; window.messages=[];
    window.WebSocket=class extends WebSocket {
      constructor(...args) {
        super(...args); window.socket=this;
        this.addEventListener('message', e=>{const v=JSON.parse(e.data); if(v.role) {window.view=v; window.messages.push({round:v.round,relay:v.classMode?.relay});}});
      }
      send(data) { window.actions.push(JSON.parse(data).action); super.send(data); }
    };
  });
  return p;
}
const teacher=await client({width:1400,height:1000});
let display, seats=[];
async function relay(p=display) {return p.evaluate(()=>view.classMode.relay);}
async function answer(p) {
  await p.locator('.answer[aria-disabled=false]').first().waitFor();
  const r=await relay(p), n=r.note.pitch;
  await p.keyboard.press(n.accidental===1 ? 'ArrowUp+'+n.letter : n.accidental===-1 ? 'ArrowDown+'+n.letter : n.letter);
  await display.waitForFunction(t=>view.classMode.relay.turn!==t,r.turn);
}
async function active() {
  await display.waitForFunction(()=>!!view.classMode.relay.active && ['cue','playing'].includes(view.classMode.relay.phase));
  const r=await relay();
  return seats[(await Promise.all(seats.map(p=>p.evaluate(()=>view.name)))).indexOf(r.active)];
}
async function eliminate() {
  const before=await relay();
  await teacher.getByRole('button',{name:/^Skip /}).click();
  await display.waitForFunction(n=>view.classMode.relay.remaining.length<n,before.remaining.length);
  return before.active;
}
async function exactPrompt() {
  const p=await active();
  await p.locator('.answer[aria-disabled=false]').first().waitFor();
  const r=await relay(p);
  await display.waitForFunction(t=>document.querySelector('.relay-board-staff')?.dataset.turn===String(t),r.turn);
  assert.deepEqual((await relay()).note,r.note);
  assert.equal(await display.locator('.relay-board-staff svg').evaluate(e=>e.outerHTML),await p.locator('.class-staff svg').evaluate(e=>e.outerHTML));
  assert.equal(await display.locator('.relay-board-player').innerText(),r.active+' has Uno');
  const d=await relay();
  assert.equal(await display.locator('.relay-board-next li').first().locator('strong').innerText(),r.next);
  assert.deepEqual(d.opens,r.opens); assert.equal(d.bpm,r.bpm);
  // The projector paints on animation frames and the player on beat timers.
  // Sample together and allow a short paint delay at a beat boundary.
  const counts = () => Promise.all([
    display.locator('.relay-board-meter').getAttribute('aria-valuenow'),
    p.locator('.class-relay-beats').innerText(),
  ]);
  let [projected, student] = await counts();
  if (projected !== student) {
    await display.waitForTimeout(80);
    [projected, student] = await counts();
  }
  assert.equal((await relay()).turn, r.turn);
  assert.equal(projected, student);
  assert.deepEqual(d.practicing,{}); assert.deepEqual(d.pending,[]); assert.equal(d.feedback,undefined);
  report.turns.push({turn:r.turn,player:r.active,bpm:r.bpm,opens:r.opens});
  return p;
}
async function screenshotLayouts(state, all=false) {
  const profiles = all ? [...viewportProfiles, ...[[1024,768],[1280,960],[1600,1200]].map(([width,height])=>({id:`projector-${width}x${height}`,viewport:{width,height}}))]
    : [...primaryViewports.slice(0,2), {id:'projector-4x3',viewport:{width:1024,height:768}},{id:'projector-short',viewport:{width:1280,height:600}}];
  for(const profile of profiles) {
    await display.setViewportSize(profile.viewport);
    await display.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const sizes=await display.evaluate(()=>({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,w:innerWidth,h:innerHeight}));
    assert(sizes.width<=sizes.w+1,`${state}/${profile.id} horizontal overflow ${JSON.stringify(sizes)}`);
    // Tiny phone landscapes use ordinary overflow rather than unreadable projection.
    if(profile.viewport.width>=1000 || profile.viewport.height>=600)
      assert(sizes.height<=sizes.h+1,`${state}/${profile.id} vertical overflow ${JSON.stringify(sizes)}`);
    report.layouts.push({state,profile:profile.id,...sizes});
    await display.screenshot({path:`${output}/${state}-${profile.id}.png`});
  }
  await display.setViewportSize({width:1920,height:1080});
}
try {
  await teacher.goto(base); await button(teacher,'Start class').click();
  const join=await teacher.locator('.suite-menu-body a').getAttribute('href');
  const projection=await teacher.getByRole('link',{name:/Open projector/}).getAttribute('href');
  display=await client({width:1920,height:1080}); seats=await Promise.all(Array.from({length:9},()=>client()));
  await Promise.all([display.goto(new URL(projection,base).href),...seats.map(p=>p.goto(join))]);
  await teacher.goto(base+'/notes/?game=hot-dog');
  await teacher.getByRole('radio',{name:'Custom',exact:true}).check();
  await teacher.getByLabel('Starting BPM',{exact:true}).fill('120');
  await teacher.getByLabel('BPM increase',{exact:true}).fill('10');
  await teacher.getByLabel('After rounds',{exact:true}).fill('1');
  await teacher.getByLabel('Max BPM',{exact:true}).fill('150');
  await teacher.getByLabel('Note range on student devices').selectOption('assigned');
  async function launch() {
    await button(teacher,'Open class relay').click(); await button(teacher,'Start round').click();
    for(const p of seats) await button(p,'I’m ready').click();
    await teacher.getByText('9 ready · 9 joined').waitFor();
  }
  await launch();
  await display.locator('.relay-board-player').filter({hasText:'9 ready'}).waitFor();
  await screenshotLayouts('waiting');
  const toggle = display.locator('.projector-toggle');
  const joinPanel = display.locator('.projector-join');
  if (!await joinPanel.isVisible()) await toggle.press('Enter');
  await joinPanel.waitFor();
  for (const {id,viewport} of viewportProfiles) {
    await display.setViewportSize(viewport);
    const geometry = await display.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const sound = box('.relay-board-footer button:not(.projector-toggle)');
      const toggle = box('.projector-toggle');
      const panel = box('.projector-join');
      const code = box('.projector-join .class-code');
      const qr = box('.projector-join .class-qr');
      const apart = (a,b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      return apart(toggle,sound) && apart(panel,toggle) && apart(panel,sound) &&
        apart(code,qr) && code.left >= 0 && code.right <= innerWidth && qr.bottom <= innerHeight + 1;
    });
    assert(geometry, id+' projector controls and join panel');
  }
  await toggle.press('Enter');
  await joinPanel.waitFor({state:'hidden'});
  await display.setViewportSize({width:1920,height:1080});
  await button(teacher,'Start relay').click();
  await exactPrompt();
  // Confirm a full lap, exact prompts and authoritative schedules on every turn.
  for(let i=0;i<9;i++) {const p=await exactPrompt(); if(i===0) await display.screenshot({path:output+'/active.png'}); await answer(p);}
  await display.waitForFunction(()=>view.classMode.relay.cycle===2);
  assert.equal((await relay()).bpm,130);
  await display.getByRole('status').filter({hasText:'Tempo up'}).waitFor();
  const victim=await active();
  await button(teacher,'Eyes up').click(); await display.getByRole('dialog',{name:'Eyes up!'}).waitFor();
  await button(teacher,'Resume class').click(); await exactPrompt();
  // Genuine timeout into Doghouse, then complete ten local practice answers.
  await victim.getByRole('heading',{name:'You’re in the Doghouse!'}).waitFor();
  assert.equal((await relay()).doghouseCount,1);
  for(let i=0;i<10;i++) {
    const label=await victim.locator('.doghouse-chart').getAttribute('aria-label');
    const pitch=/practice note ([A-G])([♯♭]?)/.exec(label); assert(pitch,label);
    await victim.locator(`.doghouse .answer[aria-label="${pitch[1]+pitch[2]}"]`).filter({visible:true}).first().click();
    await victim.waitForFunction(n=>document.querySelector('.doghouse progress').value===n,i+1);
  }
  await victim.getByText(/queued for the next round/).waitFor();
  for(let i=0;i<8;i++) await answer(await active());
  await display.waitForFunction(()=>view.classMode.relay.remaining.length===9);
  await display.getByRole('status').filter({hasText:'Back in the relay'}).waitFor();
  await display.screenshot({path:output+'/reentry.png'});
  // Verify reconnect resumes the same universal projector session and turn.
  const turn=(await relay()).turn;
  report.projectorActions.push(...await display.evaluate(()=>actions));
  report.messagesBeforeReload=await display.evaluate(()=>messages.length);
  await display.reload(); await display.locator('.relay-scoreboard').waitFor();
  assert.equal((await relay()).turn,turn);
  await exactPrompt();
  // Keep a prompt in cue for screenshot-only geometry without consuming a turn.
  const current=await active();
  const nextName=(await relay()).next;
  const next=seats[(await Promise.all(seats.map(p=>p.evaluate(()=>view.name)))).indexOf(nextName)];
  const hide=await next.addStyleTag({content:'.class-staff .notehead{display:none}'});
  await answer(current);
  await display.waitForFunction(()=>view.classMode.relay.phase==='cue');
  await screenshotLayouts('active',true);
  await hide.evaluate(e=>e.remove()); await next.setViewportSize({width:1366,height:651});
  // Teacher elimination uses existing rules; final three closes reentry.
  while((await relay()).remaining.length>3) await eliminate();
  await display.waitForFunction(()=>view.classMode.relay.championship);
  await display.screenshot({path:output+'/championship.png'});
  const finalThree=(await relay()).remaining;
  const third=await eliminate();
  const second=await eliminate();
  await display.waitForFunction(()=>view.classMode.relay.phase==='over');
  const final=await relay(); assert.equal(final.remaining.length,1);
  assert.deepEqual(final.placements.slice(0,3),[final.remaining[0],second,third]);
  assert.deepEqual(await display.locator('.relay-board-podium li span').allTextContents(),final.placements.slice(0,3));
  assert(await display.locator('.relay-board-staff').isHidden());
  await screenshotLayouts('podium'); await display.screenshot({path:output+'/podium.png'});
  assert.equal(finalThree.length,3);
  await button(teacher,'Rematch').click();
  await display.waitForFunction(()=>window.view?.classMode?.relay?.phase==='ready');
  await button(teacher,'Change exercise').click();
  await teacher.getByLabel('Doghouse – Practice your way back into the game!',{exact:true}).uncheck();
  await launch(); await button(teacher,'Start relay').click();
  await exactPrompt(); assert.equal((await relay()).doghouse,false);
  assert(await display.locator('.relay-board-stats span').last().isHidden());
  await eliminate(); assert.equal((await relay()).doghouseCount,0);
  report.projectorActions.push(...await display.evaluate(()=>actions));
  report.messagesAfterReload=await display.evaluate(()=>messages.length);
  assert(!report.projectorActions.some(action=>action?.startsWith('relay')),JSON.stringify(report.projectorActions));
  assert.deepEqual(errors,[]);
  await writeFile(output+'/report.json',JSON.stringify(report,null,2));
  console.log('Nine-client Hot Dog projector rehearsal passed.');
} catch(error) {
  if(display) {
    await display.screenshot({path:output+'/failure.png',fullPage:true});
    console.log(await display.locator('.relay-board-player').evaluate(e=>{const a=[];for(let n=e;n;n=n.parentElement){const s=getComputedStyle(n);a.push([n.tagName,n.className,n.hidden,s.display,s.visibility,n.getBoundingClientRect().toJSON()]);}return a;}));
  }
  throw error;
} finally {
  try {
    const end=button(teacher,'End room');
    if(await end.count()) {
      if(!await end.isVisible()) await teacher.locator('.suite-menu > summary').click();
      await end.click();
      await teacher.getByRole('dialog').getByRole('button',{name:'End room',exact:true}).click();
    }
  } finally {await browser.close();}
}
