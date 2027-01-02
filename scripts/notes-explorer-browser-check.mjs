import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();
const host = await hostBuild();
try {
  const page = await browser.newPage({ viewport:{width:400,height:650}, hasTouch:true, serviceWorkers:'block' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.attacks = [];
    // Voices that are still sounding, so silence and a held note can be told apart.
    window.voices = [];
    const stop = OscillatorNode.prototype.stop;
    OscillatorNode.prototype.stop = function(...args) {
      window.voices = window.voices.filter(voice => voice !== this);
      return stop.apply(this,args);
    };
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function(...args) {
      window.attacks.push(this.frequency.value);
      window.voices.push(this);
      return start.apply(this,args);
    };
  });
  await page.goto(new URL('/notes/?game=fingering-explorer',host.url).href);
  page.setDefaultTimeout(6000);
  const keys = page.keyboard, labels = () => page.locator('.explorer-pitch').allTextContents();
  const instrument = page.getByLabel('Instrument',{exact:true});
  await instrument.waitFor();
  assert.deepEqual(await labels(),['G3','D4','A4','E5']);
  const hints = selector => page.locator(selector).allTextContents();
  assert.deepEqual(await hints('.string-attack kbd'),['J','K','L',';']);
  assert.deepEqual(await hints('.string-stop .key-low'),['V','C','Z']);
  assert.deepEqual(await hints('.string-stop .key-high'),['W','Q']);
  const play = async (key,code,number) => {
    await keys.press(key);
    await page.waitForFunction(([c,n]) => document.querySelector('.explorer-reading').dataset.code === c && window.attacks.length === n,[code,number]);
  };
  await keys.down('f'); await keys.down('c');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.attacks.length),0,'fingers alone make no sound');
  assert.deepEqual(await labels(),['B♭3','F4','C5','G5']);
  assert.equal(await page.locator('.explorer-reading').getAttribute('data-code'),null);
  assert.deepEqual(await hints('.string-stop kbd:last-child'),['F','D','S','A']);
  const fingers = () => page.locator('.explorer-finger-pitch').allTextContents();
  await keys.down('k');
  assert.deepEqual(await fingers(),['E4','F4','G4','A4']);
  await page.waitForFunction(() => window.attacks.length === 1);
  await keys.up('c');
  assert.deepEqual(await fingers(),['E4','F♯4','G4','A4']);
  await keys.up('k');
  assert.deepEqual(await fingers(),['','','','']);
  await keys.down('c');
  await play('k','D:2-',2);
  await keys.up('c'); await keys.up('f');
  await keys.down('a'); await play('k','D:4',3); await keys.up('a');
  await play('l','A:0',4);
  const attacks = await page.evaluate(() => window.attacks);
  assert.deepEqual(attacks.slice(-2),[440,440]);
  for (const [id,clef] of [['viola','alto'], ['cello','bass'], ['double-bass','bass']]) {
    await instrument.selectOption(id);
    assert.match(await page.locator('.explorer-staff').getAttribute('aria-label'),new RegExp(clef));
  }
  assert.deepEqual(await hints('.string-stop kbd'),['F','D','A']);
  await keys.down('f');
  assert.deepEqual(await labels(),['F♯2','B2','E3','A3']);
  await page.getByLabel('Bass hand position').selectOption('half');
  assert.deepEqual(await labels(),['F2','B♭2','E♭3','A♭3']);
  await play('j','E:1@half',5); await keys.up('f');
  assert.equal(await page.locator('.explorer-reading strong').innerText(),'F2');
  assert.equal(await page.locator('.explorer-reading small').innerText(),'Sounds F1');
  assert.ok(Math.abs(await page.evaluate(() => window.attacks.at(-1))-43.65)<.01);
  await instrument.selectOption('violin');
  await page.locator('.string-sticky').tap();
  await page.locator('.string-stop[data-finger="2"]').tap();
  assert.equal((await labels())[1],'F♯4');
  await page.locator('.string-attack[data-string=D]').tap();
  await page.waitForFunction(() => window.attacks.length === 6);
  assert.equal((await labels())[1],'D4');
  assert.equal(await page.locator('.explorer-reading strong').innerText(),'F♯4');
  await page.getByRole('button',{name:'Fit my hand'}).click();
  const fit = page.locator('.string-fit');
  await fit.getByText('Next',{exact:true}).click();
  await fit.getByText('Done',{exact:true}).click();
  for (const {viewport,id} of viewportProfiles) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const blocked = await page.locator('.string-stop,.string-attack,.move-hand,.string-sticky,.explorer-paper select').evaluateAll(nodes =>
      nodes.filter(n => {const b = n.getBoundingClientRect(); return !n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}).map(n => n.outerHTML));
    assert.deepEqual(blocked,[],id);
  }
  // A flat desk is independent of both preset edges. The music must stay
  // above the hands, and the same shape must survive a round trip to cello.
  await page.setViewportSize({width:1024,height:768});
  await page.getByRole('button',{name:'Fit my hand'}).click();
  const left = [[355,579],[275,542],[187,555],[102,599]];
  const right = [[645,574],[726,538],[813,555],[902,608]];
  for (const [x,y] of left) await page.mouse.click(x,y);
  await fit.getByText('Next',{exact:true}).click();
  for (const [x,y] of right) await page.mouse.click(x,y);
  await fit.getByText('Done',{exact:true}).click();
  for (const id of ['violin','cello','violin']) {
    await instrument.selectOption(id);
    if (id !== 'violin') continue;
    const pads = await page.locator('.string-stop,.string-attack').evaluateAll(nodes => nodes.map(n => {
      const b = n.getBoundingClientRect();
      return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)];
    }));
    assert.deepEqual(pads,[...left,...right]);
    const paper = await page.locator('.explorer-paper').boundingBox();
    assert.ok(paper.y+paper.height <= 538);
  }
  await page.goto(new URL('/notes/?game=fingering-explorer&theme=under',host.url).href);
  await page.locator('.string-attack[data-string=D]').click();
  await page.locator('.explorer-staff .notehead').waitFor();
  const paper = await page.locator('.explorer-staff').evaluate(svg => {
    const style = getComputedStyle(svg);
    const sample = document.createElement('div');
    sample.style.background = 'var(--music-paper)';
    svg.parentElement.append(sample);
    const expected = getComputedStyle(sample).backgroundColor;
    sample.remove();
    return [document.documentElement.dataset.theme, style.backgroundColor, expected];
  });
  assert.equal(paper[0],'under');
  assert.equal(paper[1],paper[2], 'the dark theme keeps ink on notation paper');
  const current = () => page.locator('.explorer-reading strong').innerText();
  const partial = () => page.locator('.partial-rail').getAttribute('aria-valuenow');
  await instrument.selectOption('tuba-4');
  assert.equal(await current(),'B♭1');
  await keys.press('3');
  assert.equal(await current(),'F2');
  await keys.down('j'); await keys.down('l');
  await keys.press('ArrowUp');
  assert.equal(await current(),'F2');
  await keys.up('j'); await keys.up('l');
  await keys.down(';');
  assert.equal(await current(),'F2');
  await keys.up(';');
  assert.equal(await partial(),'4');
  await keys.press('ArrowDown');
  assert.equal(await partial(),'3');
  await keys.down('j');
  await instrument.selectOption('trumpet-bb');
  await keys.up('j');
  assert.equal(await partial(),'2');
  assert.equal(await current(),'C4');
  // The partial is the air. Valves are silent without it.
  const silent = () => page.evaluate(() => window.voices.length === 0);
  const sounding = hz => page.waitForFunction(hz => window.voices.length === 1 && Math.abs(window.voices[0].frequency.value-hz) < .5,hz);
  const attackCount = () => page.evaluate(() => window.attacks.length);
  assert.ok(await silent());
  const before = await attackCount();
  await keys.press('Space');
  await keys.down('j'); await page.waitForTimeout(150); await keys.up('j');
  assert.equal(await attackCount(),before,'valves alone make no sound');
  assert.equal(await page.locator('.partial-axis[data-waiting]').count(),1,'valves alone point to the partials');
  await keys.down('2');
  await sounding(233.08);
  await page.waitForTimeout(1700);
  await sounding(233.08);
  await keys.down('j'); await sounding(207.65);
  await keys.up('j'); await sounding(233.08);
  await keys.down('3'); await sounding(349.23);
  await keys.up('3'); await sounding(233.08);
  assert.equal(await attackCount(),before+1,'one breath is one voice');
  await keys.up('2');
  assert.ok(await silent());
  // Nothing can leave a note stuck on.
  await keys.down('4'); await sounding(466.16);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.ok(await silent());
  await keys.up('4');
  await instrument.selectOption('horn-f');
  for (const [i,key] of [...'yuiop['].entries()) {
    await keys.press(key);
    assert.equal(await partial(),String(i+1));
  }
  await keys.press('i');
  await keys.down('v');
  assert.equal(await current(),'C4');
  await keys.up('v');
  assert.equal(await current(),'G3');
  await instrument.selectOption('trombone');
  // With no position held the slide rests in 1st.
  const slideAt = () => page.locator('.slide-rail').getAttribute('aria-valuenow');
  // The slide chooses the note and is silent without air, 1st too, by key and by mouse. The partials are pointed out instead.
  const alone = await attackCount(), pointed = () => page.locator('.partial-axis').evaluate(n => n.hasAttribute('data-waiting'));
  const hint = () => page.locator('.explorer-reading small').last().innerText(), still = () => page.evaluate(() =>
    ['.explorer-paper','.explorer-staff','.explorer-reading strong','.partial-rail','.slide-rail'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [s === '.explorer-reading strong' ? 0 : b.x,b.y,b.height].map(Math.round); }));
  const at = async n => { const b = await page.locator('.slide-rail span:nth-child('+n+')').boundingBox(); return [b.x+b.width/2,b.y+b.height/2]; };
  assert.equal(await pointed(),false);
  const placed = await still();
  // In the default horizontal layout, project the grip onto its pad after travel settles.
  for (const n of [3, 4]) {
    await keys.down(String(n));
    await page.waitForFunction(n => {
      const mid = selector => {
        const r = document.querySelector('.slide-rail ' + selector).getBoundingClientRect();
        return r.x + r.width/2;
      };
      const grip = mid('.slide-grip'), rim = mid('.slide-rim');
      return Math.abs(grip - mid('span:nth-child('+n+')')) < 1 && (n === 3 ? grip < rim : grip > rim);
    }, n);
    await keys.up(String(n));
  }
  await keys.down('6'); assert.equal(await slideAt(),'6'); assert.equal(await current(),'F2'); await page.waitForTimeout(150);
  assert.equal(await pointed(),true); assert.equal(await hint(),'Hold a partial to blow');
  assert.deepEqual(await still(),placed,'the pointer to the partials moves nothing');
  await keys.up('6'); assert.equal(await slideAt(),'1');
  await page.mouse.move(...await at(1)); await page.mouse.down(); await page.mouse.move(...await at(4),{steps:4}); await page.waitForTimeout(150); await page.mouse.up();
  await page.waitForTimeout(150);
  assert.equal(await attackCount(),alone,'the slide alone makes no sound');
  assert.equal(await pointed(),true);
  // A partial alone is 1st position. It ends the pointer, and a position, a second key and a new partial all bend one voice.
  await keys.down('y'); await sounding(58.27); await keys.up('y'); assert.ok(await silent()); assert.equal(await pointed(),false);
  await keys.down('u'); await sounding(116.54); assert.equal(await pointed(),false);
  await keys.down('3'); await sounding(103.83);
  await keys.down('1'); await sounding(116.54); await keys.up('1'); await sounding(103.83);
  await keys.down('i'); await sounding(155.56);
  assert.equal(await attackCount(),alone+2);
  // Letting the partials go is silence with the slide still held. Taking one again sounds the position at once.
  await keys.up('u'); await keys.up('i'); assert.ok(await silent());
  await keys.down('i'); await sounding(155.56);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.ok(await silent()); assert.equal(await pointed(),false);
  await keys.up('3'); await keys.up('i');
  // macOS never reports a key lifted while Command is down.
  await keys.down('i'); await keys.down('5'); await sounding(138.59);
  await keys.down('Meta'); assert.ok(await silent());
  await keys.up('Meta'); await keys.up('5'); await keys.up('i');
  // A finger and a key share the slide in one breath. Lifting one leaves the other in charge.
  await keys.down('i'); await keys.down('4'); await sounding(146.83);
  const joined = await attackCount();
  await page.mouse.move(...await at(4)); await page.mouse.down(); await sounding(146.83);
  await page.mouse.move(...await at(2),{steps:6}); await sounding(164.81);
  await page.mouse.up(); await sounding(146.83);
  await page.mouse.move(...await at(3)); await page.mouse.down(); await sounding(155.56);
  await keys.down('6'); await sounding(130.81); await keys.up('6'); await sounding(155.56);
  await page.mouse.up(); await sounding(146.83);
  assert.equal(await attackCount(),joined);
  await keys.up('4'); await sounding(174.61); await keys.up('i'); assert.ok(await silent());
  // A new partial while the slide is between positions does not let 1st through.
  await keys.down('u'); await keys.down('6'); await sounding(87.31);
  assert.deepEqual(await page.evaluate(async () => {
    const heard = [], voice = window.voices[0].frequency, real = voice.setTargetAtTime;
    voice.setTargetAtTime = function (hz,...rest) { heard.push(Math.round(hz)); return real.call(this,hz,...rest); };
    const key = (type,key,code) => document.activeElement.dispatchEvent(new KeyboardEvent(type,{key,code,bubbles:true,cancelable:true}));
    key('keyup','6','Digit6'); await new Promise(done => setTimeout(done,10));
    key('keydown','i','KeyI'); key('keydown','5','Digit5');
    await new Promise(done => setTimeout(done,150));
    voice.setTargetAtTime = real;
    return heard;
  }),[131,139]);
  await sounding(138.59);
  for (const key of ['6','5','u','i']) await keys.up(key);
  assert.ok(await silent());
  await keys.press('o'); assert.equal(await current(),'B♭3'); assert.ok(await silent());
  await keys.down('o'); await sounding(233.08);
  await keys.down('6'); await sounding(174.61);
  await keys.up('6'); await sounding(233.08);
  await keys.up('o'); assert.ok(await silent());
  await page.locator('.slide-rail').focus();
  // Arrows go on from the last position chosen.
  for (const n of ['5','4']) {
    await keys.down('ArrowLeft'); assert.equal(await slideAt(),n);
    await keys.up('ArrowLeft'); assert.equal(await slideAt(),'1');
  }
  await keys.down('6');
  assert.equal(await current(),'F3');
  assert.equal(await partial(),'4');
  await keys.up('6');

  // Real browser pointer capture, including a slide starting *after* the
  // partial contact (a non-primary touch). Firefox has no CDP touch injector.
  if (browser.browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page);
    const point = async (selector,id) => {
      const b = await page.locator(selector).boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id};
    };
    const touch = (type,...touchPoints) => session.send('Input.dispatchTouchEvent',{type,touchPoints});
    const stop = n => point('.partial-rail span:nth-child('+n+')',1);
    const position = n => point('.slide-rail span:nth-child('+n+')',2);
    await touch('touchStart',await stop(2));
    await touch('touchStart',await stop(2),await position(1));
    await touch('touchMove',await stop(3),await position(1));
    await page.waitForFunction(() => document.querySelector('.explorer-reading strong').textContent === 'F3');
    await touch('touchMove',await stop(3),await position(3));
    await page.waitForFunction(() => document.querySelector('.explorer-reading strong').textContent === 'E♭3');
    await sounding(155.56);
    // Lifting the slide hand keeps blowing, back in 1st. Lifting the partial is silence, with the slide still held.
    await touch('touchEnd',await position(3));
    await sounding(174.61);
    await touch('touchStart',await stop(3),await position(3));
    await touch('touchEnd',await stop(3));
    assert.ok(await silent());
    await touch('touchEnd');
    // One finger on the slide is silent, from the first touch to the lift.
    const drag = await attackCount();
    await touch('touchStart',await position(1));
    await touch('touchMove',await position(4)); await page.waitForTimeout(150);
    assert.equal(await pointed(),true);
    await touch('touchEnd');
    assert.equal(await attackCount(),drag);
    await instrument.selectOption('tuba');
    const valve = await point('.fingering-valve:first-child',2);
    await touch('touchStart',valve);
    await touch('touchStart',valve,await stop(3));
    await touch('touchMove',valve,await stop(4));
    await page.waitForFunction(() => document.querySelector('.explorer-reading strong').textContent === 'A♭2');
    await touch('touchEnd');
    assert.equal(await partial(),'4');
    assert.equal(await current(),'B♭2');
    await session.detach();
  }
  // Fit my hand asks for both hands, one at a time.
  const placing = page.locator('.partial-place');
  const swipe = async (from,to) => {
    await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to,{steps:4}); await page.mouse.up();
  };
  const railBox = () => page.locator('.brass-input .partial-rail').boundingBox();
  const middle = b => [Math.round(b.x+b.width/2),Math.round(b.y),Math.round(b.height)];
  await page.setViewportSize({width:1024,height:768});
  for (const id of ['trombone','trumpet-bb']) {
    await instrument.selectOption(id);
    await page.getByRole('button',{name:'Fit my hand'}).click();
    const first = async () => {
      if (id !== 'trombone') await page.locator('.hand-first').getByRole('button',{name:'Place them for me'}).click();
      await page.locator('.slide-place, .hand-first').getByRole('button',{name:'Next'}).click();
      await placing.waitFor();
    };
    await first();
    // Back reaches the first hand again.
    await placing.getByRole('button',{name:'Back'}).click();
    await first();
    await swipe([850,520],[850,230]);
    await placing.getByRole('button',{name:'Done'}).click();
    assert.equal(await placing.count(),0);
    assert.deepEqual(middle(await railBox()),[850,230,290],id);
    assert.ok(await silent());
  }
  // Cancel on the first hand asks for nothing more, and the reach is kept for the next visit to an instrument.
  await instrument.selectOption('trombone');
  await page.getByRole('button',{name:'Fit my hand'}).click();
  await page.locator('.slide-place').getByRole('button',{name:'Cancel'}).click();
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.deepEqual(middle(await railBox()),[850,230,290]);
  for (const brass of ['trombone','horn-f','tuba-4']) {
    await instrument.selectOption(brass);
    for (const {viewport,id} of viewportProfiles) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const blocked = await page.locator('.partial-rail span,.slide-rail span,.fingering-valve,.hand-control,.explorer-paper select').evaluateAll(nodes =>
        nodes.filter(n => {const b = n.getBoundingClientRect(); return !n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}).map(n => n.outerHTML));
      assert.deepEqual(blocked,[],brass+' '+id);
    }
  }
  await instrument.selectOption('violin');
  assert.deepEqual(await labels(),['G3','D4','A4','E5']);
  assert.equal(await page.locator('.brass-input').count(),0);
  assert.deepEqual(errors,[]);
} catch (error) {
  await captureFailure(browser,error); throw error;
} finally {
  await browser.close(); await host.close();
}
