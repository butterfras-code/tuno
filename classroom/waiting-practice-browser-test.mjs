// Optional waiting practice stays local. Build first and run Wrangler locally.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = 'dist/validation/waiting-practice';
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
const teacher = await page();
try {
  await teacher.goto(base);
  await btn(teacher,'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const students = [];
  for (let i=0;i<5;i++) {
    const p = await page(i === 3 ? undefined : 'clarinet');
    if (i === 3) await p.addInitScript(() => localStorage.setItem('tunotes:input-instrument','Xylophone'));
    students.push(p);
    await p.goto(join);
  }
  const [first, next, reader, fourth, last] = students;
  await mkdir(output,{recursive:true});
  const choose = p => p.getByRole('link',{name:/Practice while you wait/});
  for (const [p, state] of [[fourth,'new'], [reader,'saved']]) {
    await p.waitForFunction(() => window.view?.name);
    const name = await p.evaluate(() => view.name);
    await p.getByRole('heading',{name:'You’re ' + name + '!',exact:true}).waitFor();
    await p.getByText('Your teacher’s activity will open here automatically.').waitFor();
    await choose(p).locator('img').evaluate(img => img.decode());
    if (state === 'saved') await p.getByRole('link',{name:'Practice my notes'}).waitFor();
    for (const {id,viewport} of viewportProfiles) {
      await p.setViewportSize(viewport);
      const box = await choose(p).boundingBox();
      assert(box.height >= 48 && box.y >= 0 && box.y + box.height <= viewport.height, state + '/' + id);
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), id);
      await p.screenshot({path:output+'/lobby-'+state+'-'+id+'.png'});
    }
  }
  await choose(fourth).click();
  await fourth.getByRole('heading',{name:'Mallet Percussion presets'}).waitFor();
  await fourth.locator('[data-preset-id="keyboards-one-octave"]').click();
  await fourth.locator('.practice-view[data-screen=playing]').waitFor();
  const saved = await fourth.evaluate(() => JSON.parse(localStorage.getItem('tunotes:class-personal-range')));
  assert.equal(saved.source.id,'keyboards-one-octave');
  assert.equal(saved.source.instrument,'keyboards');
  await reader.locator('.lobby-choice-copy').filter({hasText:/Clarinet/}).waitFor();
  await reader.getByRole('link',{name:'Change instrument or range'}).click();
  await reader.getByRole('heading',{name:/Clarinet presets/}).waitFor();
  await btn(reader,'Close range selection').click();
  await reader.locator('.practice-view[data-screen=playing]').waitFor();
  await last.evaluate(() => {
    localStorage.setItem('tunotes:input-method','solfege');
    localStorage.setItem('tunotes:do-system','fixed');
  });
  await teacher.goto(base+'/notes/?game=hot-dog');
  await teacher.getByLabel('Note range on student devices').selectOption('personal');
  await btn(teacher,'Open class relay').click();
  await btn(teacher,'Start round').click();
  for(const p of students)await btn(p,'I’m ready').click();
  await teacher.getByText('5 ready · 5 joined').waitFor();
  await teacher.getByLabel('Doghouse returns').selectOption('1');
  await btn(teacher,'Start relay').click();
  const chair=await Promise.any(students.map(async p=>{
    await p.waitForFunction(()=>view.classMode.relay.self?.distance===2);
    return p;
  }));
  await btn(chair,'Practice').click();
  await chair.locator('[data-mode=practice] .answers:visible').waitFor();
  assert.equal(await chair.locator('.ts-task .note-entry').getAttribute('data-input-method'),'names');
  await chair.locator('.answers button:visible:not([aria-disabled=true])').first().tap();
  await teacher.getByRole('button',{name:'Eyes up',exact:true}).click();
  await chair.locator('dialog.eyes-up[open]').waitFor();
  await teacher.evaluate(()=>socket.send(JSON.stringify({action:'resume',round:view.round})));
  await chair.getByRole('heading',{name:'You’re next!'}).waitFor();
  assert.equal(await chair.locator('[data-mode=practice]').count(),0);
  await chair.locator('[data-mode=turn]').waitFor();
  assert.equal(await chair.evaluate(()=>sent.filter(m=>['relayAnswer','relayPractice'].includes(m.action)).length),0);
  assert.deepEqual(errors,[]);
  console.log('Lobby choice, optional device-local practice, pause and automatic handoff passed.');
} finally { await browser.close(); }
