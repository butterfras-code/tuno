// Use --smoke for the short deployment check. Full layout evidence stays local.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const smoke = process.argv.includes('--smoke');
const output = 'dist/validation/class-hot-dog';
await mkdir(output, {recursive:true});
const browser = await chromium.launch();
const errors = [];
const btn = (page, name) => page.getByRole('button', {name, exact:true});
async function page(instrument) {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror', err => errors.push(err.message));
  await p.addInitScript(range => {
    if (range) localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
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
  for (const profile of [...viewportProfiles, ...[[1366,768],[1024,600]].map(([width,height])=>({id:`classroom-${width}x${height}`,viewport:{width,height}}))]) {
    await p.setViewportSize(profile.viewport);
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1
      ? [...document.querySelectorAll('*')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).map(el => el.tagName + '#' + el.id + '.' + el.className + ' ' + el.getBoundingClientRect().right).slice(0,10)
      : []);
    assert.deepEqual(overflow, [], state + '/' + profile.id + ' overflow ' + overflow.join(', '));
    if (state === 'active') {
      const bottom = await p.locator('.answers').evaluate(el => el.getBoundingClientRect().bottom);
      assert(bottom <= profile.viewport.height, profile.id + ' answer controls extend below the viewport: '+bottom);
      const height = await p.evaluate(()=>document.documentElement.scrollHeight);
      assert(height <= profile.viewport.height + 1, profile.id+' vertical gameplay scroll: '+height);
    }
    if (primaryViewports.includes(profile) || state === 'active')
      await p.screenshot({path: output + '/' + state + '-' + profile.id + '.png'});
  }
}
const teacher = await page();
try {
  await teacher.addInitScript(() => {
    window.clicksPlayed = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(...args) {
      window.clicksPlayed++;
      return start.apply(this, args);
    };
  });
  await teacher.goto(base);
  await btn(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const projection = await teacher.getByRole('link', {name:/Open projector/}).getAttribute('href');
  const [display, a, b, c] = await Promise.all([page(),page('clarinet'),page('trumpet'),page('flute')]);
  await Promise.all([display.goto(new URL(projection,base).href), ...[a,b,c].map(p => p.goto(join))]);
  await teacher.goto(base + '/notes/?game=hot-dog');
  const launch = async policy => {
    await teacher.getByLabel('Note range on student devices').selectOption(policy);
    await btn(teacher, 'Open class relay').click();
    await btn(teacher, 'Start round').click();
    await teacher.waitForFunction(policy => window.view.classMode.rangePolicy === policy && window.view.classMode.relay, policy);
    const round = await teacher.evaluate(() => window.view.round);
    for (const p of [a,b,c]) {
      await p.waitForURL(url => url.searchParams.get('launch') === round);
      await btn(p, 'I’m ready').click();
    }
    await teacher.getByText('3 ready · 3 joined').waitFor();
  };
  await launch('assigned');
  if (!smoke) {
    const unblock = btn(display, 'Tap to enable sound');
    const mute = btn(display, 'Mute projector click');
    await unblock.or(mute).waitFor();
    if (await unblock.isVisible()) await unblock.click();
    await mute.click();
    await display.reload();
    await btn(display, 'Enable projector click').click();
    await mute.waitFor();
    assert.equal(await a.getByRole('button', {name:/projector click|enable sound/i}).count(), 0);
    await Promise.all([layouts(a,'ready'),layouts(teacher,'teacher-ready')]);
  }
  // A render failure must hold the cue without spending a player's four beats.
  const hiddenPrompt = await a.addStyleTag({content:'.class-staff .notehead {display:none}'});
  await btn(teacher, 'Start relay').click();
  await a.waitForFunction(()=>view.classMode.relay.phase==='cue');
  const initialTurn = await a.evaluate(()=>view.classMode.relay.turn);
  await a.waitForFunction(turn=>view.classMode.relay.turn > turn, initialTurn, {timeout:9000});
  assert.equal(await a.evaluate(()=>view.classMode.relay.remaining.length),3);
  assert.equal(await a.locator('.answer[aria-disabled=false]').count(),0);
  await hiddenPrompt.evaluate(e=>e.remove());
  // Force a late readiness packet once; the server must re-cue the same note.
  await a.evaluate(()=>{
    const send=WebSocket.prototype.send;
    WebSocket.prototype.send=function(data) {
      if (JSON.parse(data).action === 'relaySeen' && !window.delayedSeen) {
        window.delayedSeen=true; setTimeout(()=>send.call(this,data),900); return;
      }
      return send.call(this,data);
    };
  });
  await a.locator('.class-staff .staff').waitFor();
  const name = await a.evaluate(() => window.view.name);
  await display.getByText(name+' has Uno', {exact:true}).waitFor();
  await b.getByRole('status').filter({hasText:'You’re next'}).waitFor();
  await b.waitForFunction(() => /^[1-4]$/.test(document.querySelector('.class-relay-beats')?.textContent));
  const schedule = p => p.evaluate(() => {
    const {turn, opens, bpm} = window.view.classMode.relay;
    return {turn, opens, bpm};
  });
  const [current, onDeck, projected] = await Promise.all([a,b,display].map(schedule));
  assert.deepEqual(onDeck, current);
  assert.deepEqual(projected, current);
  assert(await b.locator('.class-relay-beats').isVisible());
  assert(await b.locator('.answer-input').isHidden());
  assert(await c.locator('.class-relay-beats').isHidden());
  const correct = await a.evaluate(() => {
    const n = window.view.classMode.relay.note.pitch;
    return n.letter + (n.accidental === 1 ? '♯' : n.accidental === -1 ? '♭' : '');
  });
  const modifier = correct.endsWith('♯') ? 'ArrowUp' : correct.endsWith('♭') ? 'ArrowDown' : null;
  await a.locator('.answer[aria-disabled=false]').first().waitFor();
  if (modifier) await a.keyboard.down(modifier);
  await a.keyboard.press(correct[0]);
  if (modifier) await a.keyboard.up(modifier);
  await b.locator('.class-staff .staff').waitFor();
  const secondName = await b.evaluate(() => window.view.name);
  await display.getByText(secondName + ' has Uno', {exact:true}).waitFor();
  assert.equal(await display.evaluate(() => window.view.classMode.relay.note), undefined);
  if (smoke) {
    for (let i=0;i<9;i++) {
      const p=[b,c,a][i%3];
      await p.locator('.class-staff .notehead:visible').waitFor();
      await p.locator('.answer[aria-disabled=false]').first().waitFor();
      const note=await p.evaluate(()=>view.classMode.relay.note.pitch);
      const key=note.accidental===1?'ArrowUp':note.accidental===-1?'ArrowDown':null;
      await p.screenshot({path:output+'/turn-'+i+'.png'});
      if(key) await p.keyboard.down(key);
      await p.keyboard.press(note.letter);
      if(key) await p.keyboard.up(key);
    }
    assert.equal(await teacher.evaluate(()=>view.classMode.relay.remaining.length),3);
  }
  if (!smoke) {
    await btn(teacher, 'Eyes up').click();
    await b.getByRole('dialog', {name:'Eyes up!'}).waitFor();
    await btn(teacher, 'Resume class').click();
    await b.locator('.class-staff .staff:visible').waitFor();
    await Promise.all([layouts(b,'active'),layouts(c,'on-deck'),layouts(display,'projector'),layouts(teacher,'teacher-playing')]);
    await c.locator('.class-staff .staff:visible').waitFor();
    await b.getByRole('heading', {name:'You’re in the Doghouse!'}).waitFor();
    await b.locator('.doghouse-chart').waitFor();
    await teacher.getByRole('button', {name:/^Skip /}).click();
    await display.getByText(name + ' wins!').waitFor();
    await display.reload();
    await display.getByText(name + ' wins!').waitFor();
    await layouts(display,'winner');
    await btn(teacher, 'Rematch').click();
    await btn(a, 'I’m ready').waitFor();
    await btn(teacher, 'Change exercise').click();
    await launch('personal');
    for (const [p, instrument] of [[a,'clarinet'],[b,'trumpet']])
      assert.match(await p.locator('.class-relay p').first().innerText(), new RegExp(instrument,'i'));
    await display.close();
    const playClick = btn(teacher, 'Play click on this device');
    await playClick.click();
    await btn(teacher, 'Mute click on this device').waitFor();
    const before = await teacher.evaluate(() => window.clicksPlayed);
    await btn(teacher, 'Start relay').click();
    await teacher.waitForFunction(count => window.clicksPlayed >= count + 2, before);
    await btn(teacher, 'Mute click on this device').click();
    await playClick.waitFor();
  }
  assert.deepEqual(errors, []);
  console.log('Class Hot Dog relay passed' + (smoke ? ' the deployment smoke.' : ' the classroom rehearsal.'));
} finally {
  try {
    const end = btn(teacher,'End room');
    if (await end.count()) {
      if (!await end.isVisible()) await teacher.locator('.suite-menu > summary').click();
      await end.click();
      await teacher.getByRole('dialog').getByRole('button',{name:'End room'}).click();
    }
  } finally { await browser.close(); }
}
