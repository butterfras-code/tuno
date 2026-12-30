import { classroomButton } from './teacher-test-actions.mjs';
// Exercise the room through teacher, student and projector entry points on a local beta build.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
import { buildCountingPlan } from '../src/music/counting/plan.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = new URL('../screenshots/class-refinements/', import.meta.url);
await mkdir(output, {recursive: true});
const browser = await chromium.launch();
const errors = [];
let teacherPage;
const button = (page, name) => page === teacherPage ? classroomButton(page, name) : page.getByRole('button', {name, exact:true});
const shot = (page, name) => page.screenshot({path: new URL(name + '.png', output).pathname});
const state = page => page.evaluate(() => window.roomView);
async function page(instrument, touch = false) {
  const context = await browser.newContext({hasTouch:touch, viewport:{width:1366,height:768}});
  const range = instrument && captureRange(presets.find(p => p.id.includes(instrument)), false, false);
  await context.addInitScript(range => {
    if (range && location.protocol.startsWith('http')) localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.progress = [];
        const send = this.send.bind(this);
        this.send = data => {
          const cmd = JSON.parse(data);
          if (cmd.action === 'challengeProgress') window.progress.push(cmd.result.attempts);
          send(data);
        };
        this.addEventListener('message', e => {
          const v = JSON.parse(e.data);
          if (v.role) window.roomView = v;
        });
      }
    };
  }, range);
  const p = await context.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', e => errors.push(e.message));
  return p;
}
async function joinManually(p, code, role) {
  await p.goto(base + '/join/');
  const form = p.getByRole('dialog', {name:'Join class'});
  await form.getByLabel('Room code').fill(code.toLowerCase());
  if (role === 'projector') await button(form,'Join as projector').click();
  else await form.getByLabel('Room code').press('Enter');
  await p.waitForFunction(role => window.roomView?.role === role, role);
}
async function fillCounts(p, exercise) {
  const plan = buildCountingPlan(exercise.score, exercise.preferences.counting);
  for (const c of plan.counts) {
    const slot = p.locator('.count-slot[data-count-id="' + c.id + '"]');
    await slot.click();
    const u = plan.units.find(u => u.id === c.unitId);
    if (u.counts[0].id === c.id) {
      if (u.expectedRest && u.restApplicable) await p.keyboard.press('r');
      if (u.durationApplicable) await p.keyboard.press('c');
    }
    for (const key of c.expectedToken) await p.keyboard.press(key);
    const last = c === plan.counts.at(-1);
    assert.equal(await p.locator('.count-slot[aria-pressed=true]').count(), last ? 0 : 1);
    if (last) assert(await p.getByRole('button',{name:/^(Submit|Send changes)$/}).evaluate(b => b === document.activeElement));
  }
}
try {
  const [teacher, projector, a, b] = await Promise.all([page(), page(), page('clarinet'), page('flute',true)]);
  teacherPage = teacher;
  const traffic = {};
  for (const [role, client] of Object.entries({teacher, projector, a, b})) {
    const counts = traffic[role] = {posts:0, upgrades:0, commands:0, frames:0, bytes:0};
    client.on('request', req => {
      if (new URL(req.url()).pathname.startsWith('/class-api/') && req.method() === 'POST') counts.posts++;
    });
    client.on('websocket', ws => {
      counts.upgrades++;
      ws.on('framesent', () => counts.commands++);
      ws.on('framereceived', ({payload}) => { counts.frames++; counts.bytes += Buffer.byteLength(payload); });
    });
  }
  await teacher.goto(base);
  await button(teacher,'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const code = new URL(join).searchParams.get('room');
  await joinManually(projector,code,'projector');
  await teacher.getByText('0 connected',{exact:true}).waitFor();
  // A join preflight without a WebSocket must never make a participant.
  assert.equal(await teacher.evaluate(async code => (await fetch('/class-api/'+code+'/join?connect=1', {
    method:'POST', headers:{Authorization:'Bearer '+crypto.randomUUID()}
  })).status, code), 200);
  await a.goto(join);
  await joinManually(b,code,'student');
  await teacher.getByText('2 connected',{exact:true}).waitFor();
  const originalNames = (await state(teacher)).roster.map(s => s.name);
  assert.equal(new Set(originalNames).size,2);
  const other = await page();
  await other.goto(base);
  await button(other,'Start class').click();
  await other.getByText('0 connected',{exact:true}).waitFor();
  assert.deepEqual((await state(other)).roster,[]);
  await other.locator('.suite-menu > summary').click();
  await button(other,'End class').click();
  await button(other.getByRole('dialog'),'End class').click();
  await other.close();
  for (const p of [a,b]) await p.getByRole('link',{name:'Practice my notes'}).click();
  for (const profile of viewportProfiles) {
    await b.setViewportSize(profile.viewport);
    for (const label of ['Pause','Finish','Change instrument or range']) {
      const box = await button(b,label).boundingBox();
      assert(box && box.y >= 0 && box.y + box.height <= profile.viewport.height, profile.id + ' ' + label);
      assert(await button(b,label).evaluate(control => {
        const r = control.getBoundingClientRect();
        return control.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }), profile.id + ' ' + label + ' must receive a tap');
    }
    if (primaryViewports.includes(profile)) await shot(b,'warmup-'+profile.id);
  }
  await b.setViewportSize({width:390,height:844});
  await button(teacher,'Eyes up').click();
  await b.getByRole('dialog',{name:'Eyes up!'}).waitFor();
  await button(teacher,'Resume class').click();
  await teacher.goto(base+'/tempo/');
  await teacher.getByLabel('Tempo (BPM)',{exact:true}).fill('123');
  await teacher.getByLabel('Tempo (BPM)',{exact:true}).press('Enter');
  await button(teacher,'Send to class').click();
  for (const p of [a,b,projector])
    assert.equal(await p.getByLabel('Tempo (BPM)',{exact:true}).inputValue(),'123');
  await button(projector,'Join info').click();
  await projector.locator('.projector-join').waitFor();
  await button(projector,'Join info').click();
  await shot(projector,'projector-metronome');
  await teacher.goto(base+'/notes/');
  await button(teacher,'Send to class').click();
  await button(b,'Begin').waitFor();
  await button(teacher,'Start round with class').click();
  await button(teacher,'Start round').click();
  await teacher.getByText('0 of 2 answered',{exact:true}).waitFor();
  const shared = (await state(teacher)).classMode.prompt;
  await a.locator('.class-staff .staff').waitFor();
  await a.keyboard.press(shared.answer);
  await b.locator('.answer:enabled:visible').filter({hasNotText:new RegExp('^'+shared.answer+'$')}).first().tap();
  await teacher.getByText('2 of 2 answered',{exact:true}).waitFor();
  await button(teacher,'Reveal answer').click();
  for (const p of [teacher,projector,a,b]) await p.getByText('Answer · '+shared.answer,{exact:true}).waitFor();
  await shot(teacher,'live-notes');
  await button(teacher,'Next note').click();
  await b.goto('about:blank');
  await teacher.getByText('0 of 1 answered',{exact:true}).waitFor();
  await teacher.getByText(/Disconnected$/).waitFor();
  await b.goto(join);
  await teacher.getByText('0 of 2 answered',{exact:true}).waitFor();
  assert.deepEqual((await state(teacher)).roster.map(s => s.name),originalNames);
  await button(teacher,'End round').click();
  await teacher.locator('dialog.class-confirm[open] [data-confirm]').click();
  await a.getByRole('link',{name:'Practice my notes'}).waitFor();
  await button(teacher,'Change exercise').click();
  await button(teacher,'Challenge').click();
  await teacher.getByLabel('Duration (seconds)').fill('15');
  await button(teacher,'Start round with class').click();
  await button(teacher,'Start round').click();
  for (const p of [a,b]) await p.locator('.answer:enabled:visible').first().click();
  await teacher.getByText('2 of 2 results received',{exact:true}).waitFor({timeout:25000});
  assert((await state(teacher)).roster.every(s => s.response.attempts === 1));
  for (const p of [a,b]) {
    assert.deepEqual(await p.evaluate(() => window.progress), [0,1]);
    assert((await state(p)).response);
  }
  await projector.getByRole('heading',{name:/Challenge/}).waitFor();
  await teacher.goto(base+'/notes/?game=yard-sweeper');
  await button(teacher,'Send to class').click();
  for (const p of [a,b,projector]) await p.locator('.sweeper-grid').waitFor();
  await teacher.goto(base+'/rhythm/');
  await button(teacher,'Send to class').click();
  await a.waitForURL('**/rhythm/?launch=*');
  await button(teacher,'Start round with class').click();
  await a.getByRole('button',{name:'Submit',exact:true}).waitFor();
  const exercise = (await state(a)).exercise;
  await fillCounts(a,exercise);
  await button(a,'Submit').click();
  await button(b,'Submit').tap();
  await button(teacher,(await state(a)).name+' · ✓ Correct').waitFor();
  const bName = (await state(b)).name;
  await button(teacher,bName+' · × Incorrect').click();
  await button(teacher,'Show on projector').click();
  await projector.waitForFunction(() => roomView.projected.kind === 'answer');
  assert(!(await projector.locator('body').innerText()).includes(bName));
  assert.equal((await state(projector)).roster,undefined);
  await shot(teacher,'rhythm-roster');
  await fillCounts(b,exercise);
  await button(b,'Send changes').tap();
  await button(teacher,bName+' · ✓ Correct').waitFor();
  const before = (await state(a)).round;
  await button(teacher,'Generate preview').click();
  await teacher.locator('.class-prepared .notation').first().waitFor();
  assert.equal((await state(a)).round,before);
  assert((await state(b)).open);
  await teacher.locator('.class-prepared').scrollIntoViewIfNeeded();
  await shot(teacher,'next-rhythm');
  await button(teacher,'Start with class').click();
  await button(teacher.getByRole('dialog'),'Start next round').click();
  await a.waitForFunction(round => roomView.round !== round, before);
  await button(teacher,'0 of 2 submitted').waitFor();
  const next = (await state(a)).round;
  for (const p of [teacher,b,projector]) await p.waitForFunction(id => window.roomView?.round === id, next);
  assert.equal((await state(teacher)).preview,null);
  assert.deepEqual((await state(projector)).projected,{kind:'rhythm'});
  for (const p of [a,b]) {
    assert.equal((await state(p)).accepted,null);
    assert.equal((await state(p)).revision,0);
  }
  await teacher.goto(base+'/notes/?game=yard-sweeper');
  await teacher.getByLabel('Board size').selectOption('Medium');
  await button(teacher,'Live class').click();
  await teacher.locator('.class-room-embedded').getByRole('button',{name:'0 of 2 submitted'}).waitFor();
  await button(teacher,'Change exercise').click();
  assert.equal(await teacher.getByLabel('Board size').inputValue(),'Medium');
  await button(teacher,'Send to class').click();
  await button(teacher,'Send activity').click();
  for (const p of [a,b]) {
    await p.locator('.sweeper[data-size=Medium]').waitFor();
    await p.getByRole('gridcell').first().click();
  }
  const board = await a.locator('.sweeper-grid').elementHandle();
  const cleared = await a.locator('[data-state=cleared]').count();
  await teacher.locator('.suite-menu > summary').click();
  await button(teacher,'End class').click();
  await button(teacher.getByRole('dialog'),'End class').click();
  for (const p of [a,b]) await p.getByText('Class has ended. You can finish your current activity.').waitFor();
  assert(await board.evaluate(node => node.isConnected));
  assert.equal(await a.locator('[data-state=cleared]').count(),cleared);
  assert.equal(await a.locator('.class-student-bar').count(),0);
  await a.locator('.class-toast').waitFor({state:'detached',timeout:9000});
  await button(a,'New game').click();
  const dialog = a.getByRole('dialog',{name:'Start a new game?'});
  await dialog.waitFor();
  // The solo game retains its themed backdrop after the class ends.
  const backdrop = await dialog.evaluate(d => {
    const sample = document.createElement('span');
    sample.style.backgroundColor = 'var(--color-backdrop)';
    d.append(sample);
    const expected = getComputedStyle(sample).backgroundColor;
    sample.remove();
    return { expected, actual: getComputedStyle(d,'::backdrop').backgroundColor };
  });
  assert.equal(backdrop.actual, backdrop.expected);
  await shot(a,'end-run');
  await button(dialog,'Cancel').click();
  for (let i=0;i<200 && !(await button(a,'Try another yard').isVisible());i++)
    await a.locator('.sweeper-cell[data-state=covered]').first().click();
  await button(a,'Try another yard').waitFor();
  assert.deepEqual(errors,[]);
  console.log(traffic);
  console.log('Two-student rehearsal passed, including projector join, presence, round release, corrected resubmission, private preparation and finishing the same game after class.');
} finally {
  await browser.close();
}
