// Use --smoke for the short deployment check. Full layout evidence stays local.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';
import { THEMES } from '../src/shared/theme/registry.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const smoke = process.argv.includes('--smoke');
const output = process.env.HOT_DOG_EVIDENCE ?? 'dist/validation/class-hot-dog';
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
        super(...args); window.roomSocket = this;
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (data.role) window.view = data;
        });
      }
    };
  }, instrument && captureRange(presets.find(p => p.id.includes(instrument)), false, false));
  return p;
}
async function geometry(p) {
  await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  return p.evaluate(() => {
    const rect = selector => { const b = document.querySelector(selector).getBoundingClientRect(); return {x:b.x, y:b.y, width:b.width, height:b.height}; };
    return {prompt:rect('.activity-prompt'), response:rect('.activity-response'), scroll:scrollY, round:view.round, turn:view.classMode.relay.turn};
  });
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
      if (profile.viewport.height >= 600 || profile.id === 'phone-landscape') assert(bottom <= profile.viewport.height, profile.id + ' answer controls extend below the viewport: '+bottom);
      const height = await p.evaluate(()=>document.documentElement.scrollHeight);
      // Extreme sizes may use one ordinary document scroll path, never clipping.
      if (['chromebook','chromebook-short','classroom','phone','fold8-cover'].includes(profile.id))
        assert(bottom <= profile.viewport.height, profile.id+' required answers below viewport');
      const regions = await geometry(p);
      assert(regions.prompt.y >= 0);
      assert(regions.response.y >= 0);
      if (['chromebook','chromebook-short','classroom'].includes(profile.id)) {
        assert(regions.response.y >= regions.prompt.y + regions.prompt.height, profile.id+' input should sit below prompt');
        assert(Math.abs((regions.prompt.x + regions.prompt.width/2) - (regions.response.x + regions.response.width/2)) < 1, 'Prompt and input should share a centerline');
      }
      await p.evaluate(() => {
        if (!window.retainedControls) window.retainedControls = document.querySelector('.answer-input');
        if (window.retainedControls !== document.querySelector('.answer-input')) throw Error('Resize remounted controls');
      });
    }
    if (primaryViewports.includes(profile) || state === 'active')
      await p.screenshot({path: output + '/' + state + '-' + profile.id + '.png'});
  }
}
// The same student surfaces carry ready, turn and result copy. Bound every
// artwork pixel by compositing their actual CSS over black and white.
async function checkMessages(p, selectors) {
  const original = await p.locator('html').getAttribute('data-theme');
  const theme = newValue => p.evaluate(newValue => {
    dispatchEvent(new StorageEvent('storage', {key:'tuno.theme.v1', newValue}));
  }, newValue);
  for (const {id} of THEMES) {
    await theme(id);
    assert.equal(await p.locator('html').getAttribute('data-theme'), id);
    await p.locator('.class-relay').evaluate((root, selectors) => {
      const ctx = document.createElement('canvas').getContext('2d', {willReadFrequently:true});
      function luminance(...colors) {
        ctx.clearRect(0, 0, 1, 1);
        for (const color of colors) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
        }
        const [r,g,b,a] = ctx.getImageData(0, 0, 1, 1).data;
        if (a !== 255) throw Error('Translucent text');
        return [r,g,b].reduce((sum, byte, i) => {
          const c = byte / 255;
          return sum + [.2126,.7152,.0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
        }, 0);
      }
      for (const selector of selectors) {
        const node = root.querySelector(selector);
        const layers = [];
        for (let el = node; el !== root; el = el.parentElement) {
          const style = getComputedStyle(el);
          if (style.opacity !== '1') throw Error('Dimmed ' + selector);
          layers.unshift(style.backgroundColor);
        }
        const ink = luminance(getComputedStyle(node).color);
        const dark = luminance('#000', ...layers), light = luminance('#fff', ...layers);
        const ratio = Math.max((dark + .05)/(ink + .05), (ink + .05)/(light + .05));
        if (ratio < 4.5) throw Error(selector + ' contrast ' + ratio);
      }
    }, selectors);
  }
  await theme(original);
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
  await teacher.getByRole('radio', {name:'Classic', exact:true}).check();
  assert.match(await teacher.locator('.relay-pace-forecast').innerText(), /8 or more ready players/);
  assert.doesNotMatch(await teacher.locator('.relay-pace-forecast').innerText(), /Round 5/);
  await teacher.getByRole('radio', {name:'Steady', exact:true}).check();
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
    await a.setViewportSize({width:1366,height:650});
    await b.setViewportSize({width:1366,height:650});
    await a.evaluate(() => { window.readyControls = document.querySelector('.answer-input'); });
    globalThis.readyGeometry = await geometry(a);
    const readyRound = readyGeometry.round;
    await a.evaluate(() => roomSocket.close());
    await a.waitForFunction(round => view.round === round && roomSocket.readyState === WebSocket.OPEN, readyRound);
    assert.equal((await geometry(a)).round, readyRound);
    const disclosure = a.locator('.activity-secondary');
    await disclosure.locator('summary').focus(); await a.keyboard.press('Enter');
    assert(await disclosure.evaluate(e => e.open));
    await a.keyboard.press('Escape');
    assert(await disclosure.evaluate(e => !e.open && document.activeElement === e.firstElementChild));
  }
  // A render failure must hold the cue without spending a player's four beats.
  const hiddenPrompt = await a.addStyleTag({content:'.class-relay .answer {display:none}'});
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
  await a.locator('.answer[aria-disabled=false]').first().waitFor();
  if (!smoke) {
    await a.locator('.answer[aria-disabled=false]').first().focus();
    const activeGeometry = await geometry(a);
    assert.deepEqual(activeGeometry.prompt, readyGeometry.prompt, 'Prompt moved between ready and active');
    assert.deepEqual(activeGeometry.response, readyGeometry.response, 'Response moved between ready and active');
    assert.equal(activeGeometry.scroll, readyGeometry.scroll);
    await writeFile(output+'/continuity.json', JSON.stringify({ready:readyGeometry, active:activeGeometry}, null, 2));
    assert(await a.evaluate(() => readyControls === document.querySelector('.answer-input')));
    await a.screenshot({path:output+'/active-stable-chromebook.png'});
    const identity = await schedule(a);
    await a.setViewportSize({width:844,height:260});
    await a.locator('.activity-overflow-warning:visible').waitFor();
    assert.deepEqual(await schedule(a), identity, 'Resize changed server schedule');
    assert(await a.locator('.answer[aria-disabled=false]').count() > 0);
    await a.screenshot({path:output+'/confirmed-overflow.png'});
    await a.setViewportSize({width:1366,height:650});
    assert(await a.locator('.answer').evaluateAll(bs => bs.includes(document.activeElement)));
  }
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
  if (!smoke) {
    const waitingGeometry = await geometry(a);
    assert.deepEqual(waitingGeometry.prompt, readyGeometry.prompt, 'Prompt moved after handoff');
    assert.deepEqual(waitingGeometry.response, readyGeometry.response, 'Response moved after handoff');
    assert.equal(waitingGeometry.scroll, 0);
    assert(await a.locator('.activity-context h2').evaluate(e => document.activeElement === e));
    assert.equal(await a.locator('.answer[tabindex="0"]').count(), 0);
  }
  const secondName = await b.evaluate(() => window.view.name);
  await display.getByText(secondName + ' has Uno', {exact:true}).waitFor();
  assert.deepEqual(await display.evaluate(() => window.view.classMode.relay.note), await b.evaluate(() => window.view.classMode.relay.note));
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
    await a.locator('.class-relay[data-phase=over]').waitFor();
    await checkMessages(a, ['.activity-context h1', '.activity-context h2', '.activity-context p',
      '.class-relay-placeholder', '.class-relay-beats', '.activity-secondary summary', '.activity-overflow-warning']);
    await checkMessages(b, ['.doghouse-heading h2', '.relay-practice > p', '.doghouse-progress']);
    await btn(teacher, 'Rematch').click();
    await btn(a, 'I’m ready').waitFor();
    await btn(teacher, 'Change exercise').click();
    await launch('personal');
    for (const [p, instrument] of [[a,'clarinet'],[b,'trumpet']])
      assert.match(await p.locator('.class-relay p').first().innerText(), new RegExp(instrument,'i'));
    // Text/content stress fixture; this is text enlargement, not browser zoom.
    await a.setViewportSize({width:1366,height:650});
    await a.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      document.querySelector('.activity-context h2').textContent = 'Alexandria with a very long classroom nickname has Uno';
    });
    await geometry(a);
    assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await a.screenshot({path:output+'/enlarged-text-long-name-ready.png'});
    await a.evaluate(() => document.documentElement.style.fontSize = '');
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
