// Automatic practice is local even when Doghouse is off. Build first and run Wrangler locally.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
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
      const bottom = await p.locator('.waiting-practice .answers').evaluate(el => el.getBoundingClientRect().bottom);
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
  await teacher.getByLabel('Doghouse – Practice your way back into the game!').uncheck();
  // Give unattended competitors enough time while real browser clicks exercise local practice.
  // Competitive pacing itself is covered by the dedicated relay rehearsal.
  await teacher.getByRole('radio',{name:'Custom',exact:true}).check();
  await teacher.getByRole('spinbutton',{name:'Starting BPM',exact:true}).fill('20');
  await teacher.getByRole('spinbutton',{name:'BPM increase',exact:true}).fill('0');
  await teacher.getByRole('spinbutton',{name:'After rounds',exact:true}).fill('1');
  await teacher.getByRole('spinbutton',{name:'Max BPM',exact:true}).fill('20');
  await teacher.getByLabel('Note range on student devices').selectOption('personal');
  await btn(teacher,'Open class relay').click(); await btn(teacher,'Start round').click();
  for(const p of students) await btn(p,'I’m ready').click();
  await teacher.getByText('5 ready · 5 joined').waitFor();
  // Keep this competitive cue pending while checking every layout.
  await first.addStyleTag({content:'.class-staff .notehead {display:none}'});
  await btn(teacher,'Start relay').click();
  const state = () => teacher.evaluate(() => window.view.classMode.relay);
  const skip = async () => { const turn=(await state()).turn; await teacher.getByRole('button',{name:/^Skip /}).click(); await teacher.waitForFunction(turn => window.view.classMode.relay.turn !== turn || window.view.classMode.relay.phase === 'over',turn); };
  const practice = reader.locator('.waiting-practice');
  await practice.getByText(/2 players ahead/).waitFor();
  await practice.getByRole('heading',{name:'Private practice'}).waitFor();
  await practice.getByText('Next: ' + (await state()).next, {exact:false}).waitFor();
  await last.locator('.waiting-practice [aria-label="Solfège answers"]').waitFor();
  assert.equal(await next.locator('.waiting-practice').count(),0);
  assert.equal(await practice.locator('progress:visible, .doghouse-progress').count(),0);
  assert(await practice.locator('.doghouse-pitch-label').count() > 0);
  const pitch = async () => (await practice.locator('svg.staff').getAttribute('aria-label')).match(/practice note ([A-G][♯♭]?)/)[1];
  const initial = await pitch();
  await practice.locator(`.answer:visible:enabled:not([aria-label="${initial}"])`).first().tap();
  assert.equal(await pitch(), initial);
  await practice.locator('.answer-feedback').filter({hasText:'Try ' + initial + ' again.'}).waitFor();
  await layouts(reader,'practice');
  await reader.setViewportSize({width:1366,height:650});
  const sent = () => reader.evaluate(() => window.sent.length);
  const before = await sent();
  for (let i=0; i<11; i++) await btn(practice, await pitch()).first().tap();
  assert.equal(await sent(),before);
  assert.deepEqual((await state()).pending,[]);
  await btn(teacher,'Eyes up').click();
  await reader.getByRole('dialog',{name:'Eyes up!'}).waitFor();
  await btn(teacher,'Resume class').click();
  await reader.keyboard.down('a');
  await skip();
  await reader.keyboard.up('a');
  await reader.getByRole('status').filter({hasText:'You’re next'}).waitFor();
  assert.equal(await practice.count(),0);
  await reader.getByText(/Wait for your note, then answer in four beats/).waitFor();
  await fourth.locator('.waiting-practice').waitFor();
  await skip();
  await reader.locator('.class-staff .notehead').waitFor();
  await last.waitForFunction(() => view.classMode.relay.championship);
  assert.equal(await last.locator('.waiting-practice').count(),0);
  assert.equal(await reader.evaluate(() => sent.filter(m=>['relayAnswer','relayReenter'].includes(m.action)).length),0);
  assert.deepEqual(errors,[]);
  console.log('Lobby choice, local practice, pause, on-deck transition and final three passed.');
} finally { await browser.close(); }
