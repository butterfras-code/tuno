// Nine independent profiles exercise the real Worker. Build first and run Wrangler locally.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = 'dist/validation/doghouse';
const browser = await chromium.launch();
const errors = [];
const btn = (page, name) => page.getByRole('button', {name, exact:true});
async function page(instrument) {
  const p = await browser.newPage({hasTouch:true});
  p.setDefaultTimeout(12000);
  p.on('pageerror', err => errors.push(err.message));
  await p.addInitScript(range => {
    if (range) localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args); window.socket = this; window.sent = [];
        const send = this.send.bind(this); this.send = data => { window.sent.push(JSON.parse(data)); send(data); };
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (data.role) window.view = data;
        });
      }
    };
  }, instrument && captureRange(presets.find(p => p.id.includes(instrument)), false, false));
  return p;
}
async function layouts(p, state) {
  await mkdir(output, {recursive:true});
  for (const profile of viewportProfiles) {
    await p.setViewportSize(profile.viewport);
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1
      ? [...document.querySelectorAll('*')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).map(el => el.tagName + '#' + el.id + '.' + el.className + ' ' + el.getBoundingClientRect().right).slice(0,10)
      : []);
    assert.deepEqual(overflow, [], state + '/' + profile.id + ' overflow ' + overflow.join(', '));
    if (primaryViewports.includes(profile) || profile.id.startsWith('chromebook') || profile.id === 'phone-landscape') {
      const bottom = await p.locator('.doghouse .answers').evaluate(el => el.getBoundingClientRect().bottom);
      assert(bottom <= profile.viewport.height, profile.id + ' answer controls extend below the viewport');
    }
    if (primaryViewports.includes(profile) || profile.id === 'phone-landscape')
      await p.screenshot({path: output + '/' + state + '-' + profile.id + '.png'});
  }
}
const teacher = await page();
try {
  await teacher.goto(base);
  await btn(teacher,'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const students = [];
  for(let i=0;i<9;i++) { const p=await page(); students.push(p); await p.goto(join); }
  await teacher.goto(base+'/notes/?game=hot-dog');
  assert(await teacher.getByLabel('Doghouse – Practice your way back into the game!').isChecked());
  // Give unattended competitors enough time while real browser clicks exercise local practice.
  // Competitive pacing itself is covered by the dedicated relay rehearsal.
  await teacher.getByRole('radio',{name:'Custom',exact:true}).check();
  await teacher.getByRole('spinbutton',{name:'Starting BPM',exact:true}).fill('20');
  await teacher.getByRole('spinbutton',{name:'BPM increase',exact:true}).fill('0');
  await teacher.getByRole('spinbutton',{name:'After rounds',exact:true}).fill('1');
  await teacher.getByRole('spinbutton',{name:'Max BPM',exact:true}).fill('20');
  await teacher.getByLabel('Note range on student devices').selectOption('assigned');
  await btn(teacher,'Open class relay').click(); await btn(teacher,'Start round').click();
  for(const p of students) await btn(p,'I’m ready').click();
  await teacher.getByText('9 ready · 9 joined').waitFor();
  await btn(teacher,'Start relay').click();
  const state = () => teacher.evaluate(() => window.view.classMode.relay);
  const skip = async () => { const turn=(await state()).turn; await teacher.getByRole('button',{name:/^Skip /}).click(); await teacher.waitForFunction(turn => window.view.classMode.relay.turn !== turn || window.view.classMode.relay.phase === 'over',turn); };
  await skip(); await skip();
  const [a,b] = students;
  await a.locator('.doghouse .notehead').waitFor(); await b.locator('.doghouse .notehead').waitFor();
  // Exercise pause/resume without creating practice writes.
  await btn(teacher,'Eyes up').click(); await btn(teacher,'Resume class').click();
  const getPitch = p => p.locator('.doghouse-chart').getAttribute('aria-label').then(s => s.match(/practice note ([A-G][♯♭]?)/)[1]);
  const answer = async p => { const pitch = await getPitch(p); await p.locator('.doghouse').getByRole('button',{name:pitch,exact:true}).first().tap(); };
  const before = await getPitch(a);
  await a.locator('.doghouse').getByRole('button',{name:before === 'A' ? 'B' : 'A',exact:true}).first().click();
  assert.equal(await getPitch(a),before); assert.match(await a.locator('.doghouse-progress').textContent(),/^0\/10/);
  const correction = a.locator('.doghouse .answer-feedback');
  assert.equal(await correction.textContent(),'Try ' + before + ' again.');
  assert.equal(await a.locator('.doghouse .answer-feedback-announcement').textContent(), await correction.textContent());
  await a.locator('.doghouse').getByRole('button',{name:before === 'A' ? 'B' : 'A',exact:true}).first().click();
  assert(await correction.evaluate(t => getComputedStyle(t).opacity === '1' && !t.getAnimations().length));
  assert.equal(await getPitch(a),before);
  for(let i=0;i<10;i++) await Promise.all([answer(a),answer(b)]);
  await teacher.waitForFunction(() => window.view.classMode.relay.pending.length === 2);
  for(const p of [a,b]) {
    assert.equal(await p.evaluate(() => window.sent.filter(m=>m.action==='relayReenter').length),1);
    assert.equal(await p.evaluate(() => window.sent.filter(m=>m.action.includes('Answer')).length),0);
  }
  const queuedTurn=(await state()).turn;
  await a.reload(); await a.locator('.doghouse').getByText(/queued for the next round/).waitFor();
  assert.match(await a.locator('.doghouse-progress').textContent(),/^10\/10/);
  await a.setViewportSize({width:1366,height:650});
  await a.screenshot({path:output + '/queued.png'});
  // Pass remaining competitive turns over the protocol, preserving the real server clock.
  const pass = async () => {
    const r=await state();
    const active = (await Promise.all(students.map(async p=>[p,await p.evaluate(()=>window.view.name)]))).find(([,name])=>name===r.active)[0];
    await active.waitForFunction(()=> {
      const r = window.view.classMode.relay;
      return r.phase === 'playing' && r.confirmed && r.note && Date.now() >= r.opens;
    });
    await active.evaluate(()=> {
      const s=window.view,r=s.classMode.relay,n=r.note.pitch;
      window.socket.send(JSON.stringify({action:'relayAnswer',round:s.round,turn:r.turn,elapsed:Date.now()-r.opens,answer:n.letter+(n.accidental===1?'♯':n.accidental===-1?'♭':'')}));
    });
    await teacher.waitForFunction(turn=>window.view.classMode.relay.turn!==turn,r.turn);
  };
  for(let i=0;i<7;i++) await pass();
  assert.equal((await state()).remaining.length,9); assert.equal((await state()).cycle,2);
  assert((await state()).turn > queuedTurn);
  // Eliminate two again and review the supported practice layout.
  await skip(); await skip();
  const practicing = students[2]; await practicing.locator('.doghouse').waitFor();
  await btn(teacher,'Eyes up').click();
  await btn(teacher,'Resume class').click();
  await practicing.setViewportSize({width:1366,height:650});
  await answer(practicing);
  const target = await getPitch(practicing);
  await practicing.keyboard.press(target === 'A' ? 'b' : 'a');
  await practicing.locator('.doghouse .answer-feedback').filter({hasText:'Try ' + target + ' again.'}).waitFor();
  await practicing.screenshot({path:output + '/correction.png'});
  // The random nickname may be short. Exercise a wrapping identity without changing the seat.
  const bar = practicing.locator('.class-student-bar');
  const identity = await bar.evaluate(el => el.firstChild.textContent);
  await bar.evaluate(el => { el.firstChild.textContent = 'Marimba Malamute · Room WWWWWW'; });
  await layouts(practicing,'doghouse');
  await bar.evaluate((el, text) => { el.firstChild.textContent = text; }, identity);
  await practicing.setViewportSize({width:1366,height:650});
  assert.equal(await getPitch(practicing), target);
  await answer(practicing);
  assert.match(await practicing.locator('.doghouse-progress').innerText(), /^2\/10/);
  await practicing.waitForFunction(()=> {
    const text = document.querySelector('.doghouse .answer-feedback[data-correct=true]');
    return text && Number(getComputedStyle(text).opacity) > .55;
  });
  await practicing.screenshot({path:output + '/success.png'});
  const aName = await a.evaluate(() => window.view.name);
  while ((await state()).active !== aName) await pass();
  await skip();
  await a.locator('.doghouse-progress').filter({hasText:'0/10'}).waitFor();
  // Keep eliminating until the cutoff. Pending requests are canceled atomically.
  while((await state()).remaining.length>3) await skip();
  assert.equal((await state()).championship,true); assert.deepEqual((await state()).pending,[]);
  await practicing.locator('.doghouse').getByText(/Final three!/).waitFor();
  const old=await practicing.locator('.doghouse-progress').innerText(); await answer(practicing);
  assert.notEqual(await practicing.locator('.doghouse-progress').innerText(),old);
  const finalists=(await state()).remaining.slice();
  await skip(); await skip();
  assert.equal((await state()).phase,'over');
  assert.equal((await state()).placements[0],finalists[2]);
  await practicing.reload(); await practicing.locator('.doghouse').getByText(finalists[2] + ' wins!').waitFor();
  await btn(teacher,'Change exercise').click();
  await teacher.getByLabel('Doghouse – Practice your way back into the game!').uncheck();
  await btn(teacher,'Open class relay').click(); await btn(teacher,'Start round').click();
  for (const p of students) await btn(p,'I’m ready').click();
  await teacher.getByText('9 ready · 9 joined').waitFor(); await btn(teacher,'Start relay').click();
  await skip();
  assert.equal((await state()).doghouse,false);
  assert.equal(await students[0].locator('.doghouse').count(),0);
  const end = btn(teacher,'End room');
  if (!await end.isVisible()) await teacher.locator('.suite-menu > summary').click();
  await end.click(); await teacher.getByRole('dialog').getByRole('button',{name:'End room'}).click();
  await students[0].waitForURL(url => url.pathname === '/notes/' && !url.search);
  assert.deepEqual(errors,[]);
  console.log('Doghouse passed: nine independent clients, local answers, concurrent queue, reconnect, reentry, championship, practice after game.');
} finally { await browser.close(); }
