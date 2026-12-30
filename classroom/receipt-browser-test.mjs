import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { primaryViewports, secondaryViewports } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
const output = process.env.TUNO_EVIDENCE_DIR ?? 'dist/validation/receipts';
await mkdir(output, {recursive:true});
const errors = [];
async function participant() {
  const context = await browser.newContext({viewport:primaryViewports[1].viewport, reducedMotion:'reduce'});
  await context.addInitScript(() => {
    const Native = WebSocket;
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args);
        window.socket = this;
        window.sent = 0;
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (window.delayReply && data.accepted) {
            event.stopImmediatePropagation();
            window.delayed = true;
            window.release = () => {
              window.delayReply = false;
              this.dispatchEvent(new MessageEvent('message', {data:event.data}));
            };
          } else if (data.role) window.view = data;
          else if (data.error) window.rejected = true;
        });
      }
      send(frame) {
        const cmd = JSON.parse(frame);
        if (cmd.action === 'submit') {
          window.sent++;
          if (window.hold) {
            window.release = () => super.send(frame);
            return;
          }
          if (window.stale) return super.send(JSON.stringify({...cmd, revision:-1}));
        }
        super.send(frame);
      }
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  return page;
}
const button = (p,name) => p.getByRole('button',{name,exact:true});
const shot = async (locator,name) => locator.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
const enter = async (p,key) => {
  await p.locator('.count-slot').first().click();
  await p.keyboard.press(key);
};
const state = p => p.evaluate(() => window.view);
async function layouts(teacher, student, projector) {
  const dialog = teacher.locator('.class-confirm');
  const dock = student.locator('.class-student-actions');
  const pages = [teacher, student, projector];
  const profiles = [...primaryViewports, ...secondaryViewports,
    {id:'large-text', viewport:{width:680, height:480}}];
  for (const theme of ['sunny','under','classic','wonderland']) {
    for (const p of pages) {
      await p.evaluate(theme => {
        const key = 'tuno.theme.v1';
        localStorage.setItem(key,theme);
        dispatchEvent(new StorageEvent('storage',{key,newValue:theme}));
      },theme);
      await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    }
    await button(teacher,'Generate preview').click();
    await button(teacher,'Start with class').click();
    await dialog.waitFor();
    for (const profile of profiles) {
      const id = theme+'-'+profile.id;
      for (const p of pages) {
        await p.setViewportSize(profile.viewport);
        await p.evaluate(big => {
          document.documentElement.style.fontSize = big ? '200%' : '';
          return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        },profile.id==='large-text');
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id+' '+(await state(p)).role);
      }
      for (const el of [dock,dialog,teacher.locator('.round-action')]) {
        assert(await el.evaluate(e=>e.scrollWidth<=e.clientWidth+1 && e.getBoundingClientRect().right<=innerWidth+1),id+' '+el);
      }
      for (const control of await dialog.getByRole('button').all()) {
        assert(await control.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight+1;
        }),id+' confirmation actions');
      }
      if (primaryViewports.includes(profile) || profile.id==='large-text') {
        await shot(dock,id+'-receipt');
        await shot(dialog,id+'-dialog');
      }
    }
    for (const p of pages) {
      await p.evaluate(()=>document.documentElement.style.fontSize='');
      await p.setViewportSize(primaryViewports[1].viewport);
    }
    await button(dialog,'Cancel').click();
    await dialog.waitFor({state:'detached'});
    await teacher.locator('.suite-menu > summary').click();
    const end = button(teacher,'End class');
    const paint = el => el.evaluate(b=>[getComputedStyle(b).color,getComputedStyle(b).backgroundColor]);
    const initial = await paint(end);
    await end.click();
    assert.deepEqual(await paint(button(dialog,'End class')),initial);
    await shot(dialog,theme+'-end');
    await teacher.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    await teacher.locator('.suite-menu > summary').click();
    console.log(theme+' passed 13 layouts per role and matching End class colors');
  }
}

try {
  const teacher = await participant();
  await teacher.goto(base+'/rhythm/');
  for (const label of ['Start Practice','Class','Start class']) await button(teacher,label).click();
  await teacher.waitForFunction(() => window.view?.role === 'teacher');
  const join = base+'/rhythm/?room='+new URL(teacher.url()).searchParams.get('room');
  const projector = await participant();
  await projector.goto(new URL(await teacher.getByText('Open projector').getAttribute('href'),base).href);
  const students = await Promise.all(Array.from({length:7},async () => {
    const p = await participant();
    await p.goto(join);
    await button(p,'Submit').waitFor();
    return p;
  }));
  await teacher.getByText('0 of 7 submitted').waitFor();
  const [a,b,c,d] = students;
  const dock = a.locator('.class-student-actions');
  const dialog = teacher.locator('.class-confirm');
  const menu = teacher.locator('.suite-menu > summary');
  await enter(a,'1');
  await shot(dock,'ready');
  const eraseLeft = () => button(a,'Erase').evaluate(el=>el.getBoundingClientRect().left);
  const target = await eraseLeft();
  await a.evaluate(() => window.hold = true);
  await button(a,'Submit').press('Enter');
  await shot(dock,'sending');
  await teacher.locator('summary').filter({hasText:'Timer'}).click();
  await button(teacher,'30 sec').click();
  await a.waitForFunction(() => view.deadline);
  assert(await button(a,'Sending…').isDisabled());
  await a.keyboard.press('Enter');
  await dock.locator('button').first().evaluate(b => b.click());
  assert.equal(await a.evaluate(() => sent), 1);
  assert.equal((await state(teacher)).roster.filter(s=>s.submitted).length,0);
  await a.evaluate(() => {window.hold=false; release()});
  await a.waitForFunction(() => view.revision === 1);
  await shot(dock,'received');
  await shot(a.locator('.class-room > .activity-surface'),'student');
  const status = dock.getByRole('status');
  assert.equal(await status.getAttribute('aria-atomic'),'true');
  assert.equal(await status.innerText(),'Received by teacher');
  assert(await button(a,'Sent').isDisabled());
  assert.equal(await eraseLeft(),target);
  await status.evaluate(el=>{
    window.announcements = 0;
    new MutationObserver(()=>window.announcements++).observe(el,{childList:true,characterData:true,subtree:true});
  });
  const preview = async p => {
    const name = (await state(p)).name;
    const previous = (await state(teacher)).preview?.id;
    await teacher.locator('.teacher-seat').filter({hasText:name}).click();
    await teacher.waitForFunction(id => view.preview?.id !== id, previous);
    assert.deepEqual((await state(teacher)).preview.answer,(await state(p)).accepted);
  };
  await preview(a);
  assert.equal((await state(projector)).projected.kind,'rhythm');
  await button(teacher,'Show on projector').click();
  await projector.waitForFunction(() => view.projected.kind==='answer');
  const published = (await state(projector)).projected.answer;
  assert.deepEqual(published,(await state(a)).accepted);
  assert.equal((await state(projector)).roster,undefined);
  assert(!(await projector.locator('body').innerText()).includes((await state(a)).name));
  await shot(projector.locator('.passage'),'projector');
  console.log('Seven seats. Timer broadcast and duplicate activation held at one send. Private and projected answers verified.');
  await enter(a,'2');
  await enter(a,'3');
  await enter(a,'2');
  assert.equal(await a.evaluate(()=>announcements),1);
  assert.equal(await eraseLeft(),target);
  await shot(dock,'edited');
  await a.evaluate(() => window.delayReply=true);
  await button(a,'Send changes').click();
  await a.waitForFunction(() => window.delayed);
  await enter(a,'1');
  assert.match(await status.innerText(),/New edits not sent/);
  await shot(dock,'late-edit');
  await a.evaluate(() => release());
  await a.waitForFunction(() => view.revision === 2);
  assert.equal(await a.locator('.count-slot').first().textContent(),'1');
  assert.equal(await status.innerText(),'Changes not sent');
  await preview(a);
  assert.equal(Object.values((await state(teacher)).preview.answer.counts)[0],'2');
  assert.deepEqual((await state(projector)).projected.answer,published);
  await button(a,'Send changes').click();
  await a.waitForFunction(() => view.revision === 3);
  await preview(a);
  assert.deepEqual((await state(teacher)).preview.answer,published);
  console.log('Late revision 2 retained local 1 while private preview read 2. Revision 3 matched 1. Projection stayed frozen.');

  await enter(b,'2');
  await b.evaluate(() => window.stale=true);
  await button(b,'Submit').click();
  await button(b,'Retry').waitFor();
  assert(!(await state(b)).accepted);
  await shot(b.locator('.class-student-actions'),'retry');
  await b.evaluate(() => window.stale=false);
  await button(b,'Retry').click();
  await b.getByText('Received by teacher').waitFor();
  await preview(b);
  // A page from before an update can leave a draft with fewer count boxes. After a refresh it still sends.
  await enter(b,'3');
  await b.evaluate(() => {
    const key = Object.keys(sessionStorage).find(k=>k.endsWith('draft')), draft = JSON.parse(sessionStorage.getItem(key));
    delete draft.answer.counts[Object.keys(draft.answer.counts).at(-1)];
    sessionStorage.setItem(key,JSON.stringify(draft));
  });
  await b.reload();
  await button(b,'Send changes').click();
  await b.getByText('Received by teacher').waitFor();
  assert.equal(await b.locator('.count-slot').first().innerText(),'3');
  assert.equal(await b.evaluate(() => window.rejected),undefined);
  await preview(b);
  await enter(c,'3');
  await c.evaluate(() => window.hold=true);
  await button(c,'Submit').click();
  await c.evaluate(() => {window.hold=false; socket.close()});
  await c.getByText(/Offline · Draft kept/).waitFor();
  await button(c,'Retry').click();
  await c.getByText('Received by teacher').waitFor();
  assert.equal(await c.locator('.count-slot').first().innerText(),'3');
  await preview(c);
  await enter(d,'1');
  await d.evaluate(() => window.delayReply=true);
  await button(d,'Submit').click();
  await d.waitForFunction(() => window.delayed);
  await d.evaluate(() => {window.delayReply=false; socket.close()});
  await d.getByText('Received by teacher').waitFor();
  await preview(d);
  console.log('Stale revision rejected. Retry, disconnect before delivery and disconnect after acceptance verified against teacher.');
  if (process.argv.includes('--layouts')) await layouts(teacher, a, projector);
  await shot(teacher.locator('.teacher-controls'),'teacher');
  const close = button(teacher,'Close submissions');
  await shot(close,'close');
  await button(teacher,'Generate preview').click();
  const launch = button(teacher,'Start with class');
  await launch.click();
  const cancel = button(dialog,'Cancel');
  assert(await cancel.evaluate(b=>b===document.activeElement));
  await dialog.getByText('4 of 7 received · 3 missing').waitFor();
  await button(students[4],'Submit').click();
  await dialog.getByText('5 of 7 received · 2 missing').waitFor();
  await shot(dialog,'advance-open');
  await teacher.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert(await launch.evaluate(b=>b===document.activeElement));
  assert((await state(a)).open);
  await enter(a,'2');
  await a.evaluate(() => window.hold=true);
  await button(a,'Send changes').click();
  await close.click();
  await a.waitForFunction(() => !view.open);
  await a.evaluate(() => release());
  await a.waitForFunction(() => window.rejected);
  assert.match(await status.innerText(),/earlier answer only/);
  assert.equal(await a.locator('.count-slot').first().textContent(),'2');
  await preview(a);
  assert.deepEqual((await state(a)).accepted,published);
  await shot(dock,'closed-edits');
  await b.getByText(/closed · Teacher received this answer/).waitFor();
  await students[5].getByText(/closed · No answer received/).waitFor();
  console.log('Live confirmation counted fifth response. Escape retained round. Close beat held resubmission and kept earlier 1.');
  const next = button(teacher,'Start next round');
  await shot(next,'next');
  await next.click();
  await shot(dialog,'advance-closed');
  await cancel.click();
  await dialog.waitFor({state:'detached'});
  const round = (await state(a)).round;
  await next.click();
  await button(dialog,'Start next round').click();
  for (const p of [teacher,projector,...students]) await p.waitForFunction(old=>view.round!==old && view.open,round);
  assert(!(await state(teacher)).preview);
  assert.equal((await state(projector)).projected.kind,'rhythm');
  assert((await state(teacher)).roster.every(s=>!s.submitted));
  await button(a,'Submit').waitFor();
  // Let the full wait expire, then deliver the original request after the retry.
  await enter(a,'3');
  await a.evaluate(()=>window.hold=true);
  await button(a,'Submit').click();
  await button(a,'Retry').waitFor({timeout:15000});
  assert.equal((await state(a)).revision,0);
  await a.evaluate(()=>{window.hold=false; window.rejected=false});
  await button(a,'Retry').click();
  await a.getByText('Received by teacher').waitFor();
  await a.evaluate(()=>release());
  await a.waitForFunction(()=>window.rejected);
  assert.equal((await state(a)).revision,1);
  await preview(a);
  console.log('Timeout, retry and delayed original produced one accepted revision. Repeated edits made one status change.');
  await button(teacher,'End round').click();
  await shot(dialog,'end-round');
  await cancel.click();
  await dialog.waitFor({state:'detached'});
  await menu.click();
  const end = button(teacher,'End class');
  await shot(end,'end-action');
  await end.press('Enter');
  await shot(dialog,'end-room');
  assert(await cancel.evaluate(b=>b===document.activeElement));
  await teacher.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert(await end.evaluate(b=>b===document.activeElement));
  assert.equal((await state(a)).revision,1);
  await end.press('Enter');
  await teacher.keyboard.press('Tab');
  assert(await button(dialog,'End class').evaluate(b=>b===document.activeElement));
  await teacher.keyboard.press('Enter');
  for (const p of [teacher,projector,...students]) await p.waitForFunction(()=>!sessionStorage.getItem('tuno.class.seat'));
  assert.deepEqual(errors,[]);
  console.log('Next cleared previews, projection and responses. End round cancelled. Keyboard End class disconnected all nine clients.');
} finally { await browser.close(); }
