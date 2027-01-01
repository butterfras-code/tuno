import { captureFailure, reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
import { checkDock, checkPersonalFit, openMethods } from './notes-hand-checks.mjs';
import { adjustHand } from './hand-stage-helpers.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { build } from 'esbuild';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';
import { choosePreset, startPractice, notesMode } from './notes-setup-helpers.mjs';
import { layoutInstruments } from './verification-browser.mjs';

// The primary sizes, the narrowest phone and a sideways phone.
const layoutProfiles = [...primaryViewports, ...viewportProfiles.filter(({ id }) => ['narrow', 'phone-landscape'].includes(id))];
const strings = ['violin','viola','cello','double-bass'];
const section = process.argv[2];
assert.ok(!section || section === 'shared' || layoutInstruments.includes(section), 'Unknown fingering section');
const selectedLayouts = process.env.TUNO_FINGERING_INSTRUMENTS?.split(',') ?? layoutInstruments;
assert.ok(selectedLayouts.every(instrument => layoutInstruments.includes(instrument)), 'Unknown fingering layout instrument');
const name = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium,firefox})[name].launch();
const host = await hostBuild();
const errors = [];
const instrumentPill = page => page.getByRole('button', {name:/^Choose instrument/});
const selectInstrument = async (page, value) => {
  await openMethods(page);
  await instrumentPill(page).click();
  const picker=page.getByRole('dialog',{name:'Choose instrument',exact:true});
  await picker.locator(`[data-instrument="${value}"]`).click();
};
/** Practice opens the warm-up the first time. notes-warm-up-browser-check covers it, so this file goes on to the round. */
async function acknowledgeTip(page) {
  const split = page.locator('.string-fit[open]');
  if (await split.isVisible()) await split.getByRole('button',{name:'Skip',exact:true}).click();
  const warmUp = page.locator('.warm-up');
  if (await warmUp.isVisible()) {
    await warmUp.getByRole('button',{name:'Skip',exact:true}).click();
    await warmUp.waitFor({state:'detached'});
  }
  if (await split.isVisible()) await split.getByRole('button',{name:'Skip',exact:true}).click();
  // Challenge and a shared activity open the hand step alone, on the full screen.
  const step = page.getByRole('dialog',{name:'Rest your hand',exact:true});
  if (await step.isVisible()) {
    const size = await step.boundingBox(), view = page.viewportSize();
    assert.ok(size.x <= 0 && size.y <= 0 && size.width >= view.width && size.height >= view.height, 'the hand step covers the screen');
    await (await step.getByRole('button',{name:'Skip',exact:true}).count() ? step.getByRole('button',{name:'Skip',exact:true}) : step.getByRole('button',{name:'Play',exact:true})).click();
    await step.waitFor({state:'detached'});
    assert.equal(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('tunotes:hand-step:'))),true);
  }
}
const chooseMethod = async (page, value) => {
  await acknowledgeTip(page);
  await openMethods(page);
  if (value==='names') {
    await page.getByRole('group', {name:'Answer method',exact:true}).getByRole('button', {name:'Note Names',exact:true}).click();
    return;
  }
  if (value==='keyboard') return selectInstrument(page,'piano');
  await instrumentPill(page).click();
  const picker=page.getByRole('dialog',{name:'Choose instrument',exact:true});
  const current=await picker.locator('[aria-pressed="true"]').getAttribute('data-instrument');
  await picker.locator(`[data-instrument="${current==='piano' ? 'trumpet-bb' : current}"]`).click();
  await acknowledgeTip(page);
};
async function checkBottomMusic(page, context) {
  await page.locator('.fingering-input[data-docked]').waitFor();
  const regions = await page.locator('.practice-play > :is(.practice-play-header,.counts,.staff-panel,.control-row)').evaluateAll(elements => elements.map(element => {
    const r = element.getBoundingClientRect(); return {x:r.x,y:r.y,right:r.right,bottom:r.bottom};
  }));
  const header = await page.locator('.notes-workspace-header').boundingBox();
  for (const [index,a] of regions.entries()) {
    assert.ok(a.y >= header.y + header.height - 1, `${context}: music/actions stay below navigation`);
    for (const b of regions.slice(index+1)) {
      assert.ok(Math.min(a.right,b.right)-Math.max(a.x,b.x) < 1 || Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y) < 1, `${context}: score, notation and actions do not overlap`);
    }
  }
  assert.ok(regions[2].bottom-regions[2].y >= 60, `${context}: landscape notation retains room`);
}
// Exercise real rendered targets: spacing may compress to fit, never overlap.
async function checkHand(page, context) {
  const geometry = await page.locator('.fingering-panel').evaluate(panel => {
    const root = panel.querySelector('.fingering-input');
    const rect = el => { const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; };
    return { personal: root.hasAttribute('data-docked'), targetSize: Number(getComputedStyle(root).getPropertyValue('--finger-target-size')) || 64, stepX: parseFloat(getComputedStyle(root).getPropertyValue('--finger-step-x')), stepY: parseFloat(getComputedStyle(root).getPropertyValue('--finger-step-y')), scale: Number(getComputedStyle(root).getPropertyValue('--hand-scale') || 1), vertical: ['left','right'].includes(root.dataset.docked), flipped: root.dataset.flipped === 'true',
      controls: [...panel.querySelectorAll('button')].filter(el => el.checkVisibility()).map(el => ({...rect(el),label:el.getAttribute('aria-label') || el.textContent, finger:el.classList.contains('fingering-valve')})),
      fingers: [...root.querySelectorAll('.fingering-valve')].map(rect) };
  });
  const { controls, fingers, vertical, flipped, scale } = geometry;
  for (const [i,a] of controls.entries()) {
    assert.ok(!a.finger || a.w >= 47 && a.h >= 47 && (geometry.personal || Math.abs(a.w - geometry.targetSize * scale) < 0.75), `${context}: touch target ${JSON.stringify(a)}`);
    for (const b of controls.slice(i+1)) {
      const overlapX = Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
      const overlapY = Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
      assert.ok(overlapX < 0.75 || overlapY < 0.75, `${context}: overlapping controls ${JSON.stringify({a,b})}`);
    }
  }
  const axis = vertical ? 'y' : 'x', cross = vertical ? 'x' : 'y';
  const distance = Math.abs(fingers[1][axis]-fingers[0][axis]);
  if (geometry.personal) { const next = Math.abs(fingers[2][axis]-fingers[1][axis]); assert.ok(distance >= 47 && Math.abs(distance-next) < 1, `${context}: fingers keep an even step, got ${distance} and ${next}`); }
  else assert.ok(Math.abs(distance - (vertical ? geometry.stepY : geometry.stepX)) < 0.75, `${context}: spacing follows the resized arrangement, got ${distance}`);
  if (await page.locator('.fingering-trigger').count()) {
    const [one,two,,thumb] = fingers;
    assert.ok((thumb[axis]-one[axis])*(two[axis]-one[axis]) < 0, `${context}: trigger follows valve 1`);
    assert.ok(Math.abs(thumb[cross]-one[cross]) > 1, `${context}: thumb offset is preserved`);
    // The left-hand 3–2–1 reference has the thumb below and right of valve 1.
    // This sign must survive Move, rotation, and Flip; reversing just one axis
    // silently changes the layout into a right hand.
    const handedness = (two.x-one.x)*(thumb.y-one.y) - (two.y-one.y)*(thumb.x-one.x);
    assert.ok(handedness < 0, `${context}: horn retains left-hand geometry`);
    const thumbReach = vertical ? Math.hypot(geometry.stepX, 0.75 * geometry.stepY) : Math.hypot(0.75 * geometry.stepX, geometry.stepY);
    if (!geometry.personal) assert.ok(Math.abs(Math.hypot(thumb.x-one.x,thumb.y-one.y) - thumbReach) < 0.75, `${context}: thumb reach follows the resized arrangement`);
    const position = await page.locator('.note-entry').getAttribute('data-grip-position');
    const below = position === 'left' ? !flipped : flipped;
    if (vertical) assert.ok(below ? thumb.y > one.y && one.y > two.y && thumb.x < one.x : thumb.y < one.y && one.y < two.y && thumb.x > one.x, `${context}: horn thumb follows panel position and override`);
    assert.equal(await page.locator('.fingering-trigger kbd').textContent(),'V');
    assert.equal(await page.locator('.fingering-trigger kbd').isVisible(),true);
    assert.equal(await page.locator('.fingering-trigger').getAttribute('aria-keyshortcuts'),'V');
  }
  return {distance, target:fingers[0].w};
}
/** The sizes behind "Fit my hand": they change the pads and nothing else, and nothing done there is an answer. */
async function checkSizes(page, context, side) {
  await page.clock.runFor(100);
  const root = page.locator('.fingering-input'), first = root.locator('.fingering-valve').first();
  assert.equal(await page.getByRole('button',{name:/^(Flip finger order|Spacing:|Move Panel:|Adjust Input|Fit to my hand)/}).count(),0,'One way in');
  await adjustHand(page,{reset:true,side}); await page.clock.runFor(100);
  const counts = await page.locator('#practice-counts').textContent();
  const before = await first.boundingBox(), staffBefore = await page.locator('.challenge-scene').boundingBox();
  const within = async label => {
    const area = await root.boundingBox();
    for (const button of await root.locator('.fingering-valve').all()) {
      const r = await button.boundingBox();
      assert.ok(r.x >= area.x-1 && r.y >= area.y-1 && r.x+r.width <= area.x+area.width+1 && r.y+r.height <= area.y+area.height+1, `${context} ${label}: every pad stays inside its area`);
    }
    // The activity makes room for the pads, and the notes stay large and clear of them.
    const staff = await page.locator('.challenge-scene').boundingBox();
    assert.ok(area.x >= staff.x+staff.width-1 || area.x+area.width <= staff.x+1 || area.y >= staff.y+staff.height-1, `${context} ${label}: pads must not cover the staff`);
    assert.ok(staff.width >= 150 && staff.height >= Math.min(120,staffBefore.height*.7), `${context} ${label}: the staff keeps its room ${JSON.stringify([staff,staffBefore])}`);
  };
  await adjustHand(page,{side,sliders:[['Finger spacing','End'],['Target size','End']],async during(dialog) {
    assert.equal(await root.locator('.fingering-valve:enabled').count(),0,'Moving a hand disables playing');
    await page.keyboard.press('e'); await page.keyboard.press('Space');
    assert.equal(await root.getAttribute('data-code'),'00000|00000');
    assert.equal(await page.locator('#practice-counts').textContent(),counts);
    assert.ok(await dialog.getByRole('button',{name:'Reverse order',exact:true}).isVisible());
  }});
  await page.clock.runFor(100); await checkHand(page,`${context} fill`); await within('fill');
  const navigationLabels = await page.locator('.focus-navigation > button').evaluateAll(buttons => buttons.map(button => {
    const range = document.createRange(); range.selectNodeContents(button);
    const r = range.getBoundingClientRect(); return {left:r.left, right:r.right, top:r.top, bottom:r.bottom};
  }));
  for (const [index, a] of navigationLabels.entries()) for (const b of navigationLabels.slice(index+1)) {
    assert.ok(Math.min(a.right,b.right)-Math.max(a.left,b.left) < 1 || Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top) < 1, `${context}: larger pads must not overlap navigation labels`);
  }
  await reviewScreenshot(page, {path:`dist/validation/resize-${context.replaceAll(' ','-')}-${name}.png`});
  const large = await first.boundingBox();
  // Along either edge and as near or far as the strip allows, every pad stays inside it.
  const spots = [];
  for (const key of ['Home','End']) {
    await adjustHand(page,{side,sliders:[['Finger spacing','Home'],['Target size','Home'],['Along edge',key],['Nearest center',key]]});
    await page.clock.runFor(50); await checkHand(page,`${context} ${key}`); await within(key); spots.push(await first.boundingBox());
    await reviewScreenshot(page, {path:`dist/validation/position-${context.replaceAll(' ','-')}-${key.toLowerCase()}-${name}.png`});
  }
  assert.ok(large.width >= before.width-1, `${context}: the largest size never shrinks the pads ${JSON.stringify([large.width,before.width,await root.boundingBox()])}`);
  assert.ok(large.width > spots[0].width, `${context}: the largest pads are larger than the smallest`);
  assert.ok(Math.hypot(spots[0].x-spots[1].x,spots[0].y-spots[1].y) > 4, `${context}: the pads can move along their strip`);
  await adjustHand(page,{reset:true,side}); await page.clock.runFor(50);
  assert.deepEqual(await first.boundingBox(),before, `${context}: Reset puts the pads back`);
  assert.equal(await page.locator('.hand-first').count(),0,'The hand screen is gone');
  assert.equal(await root.locator('.fingering-valve:enabled').count(),0,'Paused Challenge stays disabled');
  await checkHand(page, `${context} reset size`);
}
async function checkLayouts(page) {
  await choosePreset(page,'trumpet-bb-starter'); await startPractice(page);
  await chooseMethod(page,'fingering');
  assert.equal(await page.getByRole('button',{name:/^Valve [123]$/}).count(),3);
  await openMethods(page);
  const selector = page.getByRole('group', {name:'Answer method',exact:true});
  assert.deepEqual(await selector.getByRole('button').allTextContents(), ['Note Names','Solfège','B♭ Trumpet','Mic']);
  assert.equal(await instrumentPill(page).getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.input-workspace .interaction-body .fingering-panel:visible').count(),1);
  await openMethods(page);
  await instrumentPill(page).click();
  assert.equal(await page.getByRole('dialog',{name:'Choose instrument',exact:true}).isVisible(),true);
  assert.equal(await instrumentPill(page).getAttribute('aria-expanded'),'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('dialog',{name:'Choose instrument',exact:true}).count(),0);
  assert.equal(await instrumentPill(page).textContent(),'B♭ Trumpet');
  await instrumentPill(page).blur();

  await mkdir('dist/validation',{recursive:true});
  for (const width of [1280,360]) {
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const buttons = await page.locator('.fingering-valve:visible').evaluateAll(bs=>bs.map(b=>({w:b.clientWidth,h:b.clientHeight})));
    assert.ok(buttons.every(b=>b.w>=44 && b.h>=44));
    await reviewScreenshot(page, {path:`dist/validation/notes-fingering-${name}-${width}.png`});
    await openMethods(page);
    await instrumentPill(page).click();
    const menu = page.getByRole('dialog',{name:'Choose instrument',exact:true});
    const bounds = await menu.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.y >= 0);
    assert.equal(await menu.locator('[data-instrument="violin"]').textContent(),'Violin');
    assert.equal(await menu.locator('[data-instrument="tuba-3"]').textContent(),'B♭ Tuba – 3V (outside note range)');
    assert.equal(await menu.locator('.instrument-picker-hint').isVisible(),true);
    await reviewScreenshot(page, {path:`dist/validation/notes-instrument-picker-${name}-${width}.png`});
    await page.mouse.click(2,2);
    assert.equal(await menu.count(),0);
    if (await instrumentPill(page).isVisible()) await instrumentPill(page).blur();
  }
  await page.setViewportSize({width:1280,height:800});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.keyboard.down('j'); await page.waitForTimeout(410);
  assert.match(await page.locator('#practice-counts').textContent(), /1 attempts/);
  await page.waitForTimeout(500);
  assert.match(await page.locator('#practice-counts').textContent(), /1 attempts/);
  await chooseMethod(page,'names');
  await page.keyboard.up('j');
  assert.equal(await page.locator('.answer:visible').count(),18);
  await page.keyboard.press('c');
  assert.match(await page.locator('#practice-counts').textContent(), /2 attempts/);

  // Exercise real preset selection and responsive staff/input composition.
  for (const id of ['horn-f-starter','tuba-starter','euphonium-starter','flute-starter']) {
    const presetPage=await browser.newPage({viewport:{width:360,height:800}});
    presetPage.on('pageerror',e=>errors.push(e.message));
    await presetPage.goto(new URL('/notes/',host.url).href);
    await choosePreset(presetPage,id); await startPractice(presetPage);
    const select=presetPage.getByRole('group',{name:'Answer method',exact:true});
    await chooseMethod(presetPage,id==='flute-starter' ? 'keyboard' : 'fingering');
    if (id==='tuba-starter' || id==='euphonium-starter') {
      await selectInstrument(presetPage,id.replace('-starter','-4'));
      assert.equal(await presetPage.locator('.fingering-valve:visible').count(),4);
    }
    if (id==='horn-f-starter') assert.equal(await presetPage.locator('.fingering-valve:visible').count(),4);
    if (id==='flute-starter') {
      assert.equal(await presetPage.locator('.instrument-picker button').count(),12);
      assert.ok(await presetPage.locator('.instrument-picker [data-instrument="trombone"]').isDisabled());
      assert.equal(await presetPage.locator('.piano-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth),true);
      assert.equal(await presetPage.locator('.piano-key--white:visible').count(),8);
      await presetPage.getByRole('button',{name:/^Answer C [0-9]$/,exact:false}).first().click();
      assert.match(await presetPage.locator('#practice-counts').textContent(),/1 attempts/);
    }
    assert.ok(await presetPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await presetPage.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Finish')?.getBoundingClientRect().bottom <= innerHeight);
    const finish=await presetPage.getByRole('button',{name:'Finish',exact:true}).boundingBox();
    await reviewScreenshot(presetPage, {path:`dist/validation/notes-layout-${id}-${name}.png`,fullPage:true});
    assert.ok(finish && finish.y+finish.height<=800,`${id}: Finish must remain onscreen ${JSON.stringify(finish)}`);
    await presetPage.close();
  }
}

// CDP can acknowledge cancellation before the renderer dispatches the event.
// Wait for delivery, then assert the input state without polling for a match.
async function cancelTouches(page, cdp) {
  await page.evaluate(() => {
    window.touchesCancelled = false;
    document.addEventListener('touchcancel', () => { window.touchesCancelled = true; }, { once:true, capture:true });
  });
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await page.waitForFunction(() => window.touchesCancelled, undefined, { timeout:1000 });
}

const stringPads = '.string-stop, .string-attack';
async function checkStringPads(screen, context) {
  const surface = screen.locator('.string-input[data-docked]');
  await surface.locator('.string-attack').first().waitFor();
  await screen.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const pads = await surface.locator(stringPads).evaluateAll(buttons => buttons.map(button => {
    const { x, y, width, height, right, bottom } = button.getBoundingClientRect();
    return { x, y, width, height, right, bottom, ...button.dataset,
      clear: button.contains(document.elementFromPoint(x + width/2, y + height/2)) };
  }));
  const viewport = screen.viewportSize();
  assert.equal(pads.filter(pad => pad.string).length, 4);
  assert.deepEqual(pads.filter(pad => pad.shift === 'normal').map(pad => pad.finger), await surface.locator('.string-position').count() ? ['1','2','4'] : ['1','2','3','4']);
  const ordinary = pads.filter(pad => pad.shift === 'normal');
  for (const [i, pad] of ordinary.entries()) {
    if (i) assert.ok(pad.y > ordinary[i-1].y && Math.abs(pad.x - ordinary[0].x) < 1, context);
  }
  for (const [i, pad] of pads.entries()) {
    assert.ok(pad.width >= 47 && pad.height >= 47 && pad.clear && pad.x >= 0 && pad.y >= 0 &&
      pad.right <= viewport.width + 1 && pad.bottom <= viewport.height + 1, context + JSON.stringify(pad));
    for (const b of pads.slice(i+1)) {
      assert.ok(Math.min(pad.right,b.right) - Math.max(pad.x,b.x) < 1 ||
        Math.min(pad.bottom,b.bottom) - Math.max(pad.y,b.y) < 1, context + JSON.stringify([pad,b]));
    }
  }
  assert.ok(await screen.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), context);
  return pads.map(({x,y,width}) => [x,y,width]);
}

async function checkStringFit(screen) {
  await screen.locator('.string-actions .move-hand').click();
  const dialog = screen.locator('.string-fit[open]');
  const preview = [];
  for (const step of ['fingers','strings']) {
    assert.equal(await dialog.getAttribute('data-step'), step);
    await dialog.locator('summary').click(); await dialog.getByRole('slider',{name:'Pad size'}).press('Home');
    await reviewScreenshot(screen, { path: `dist/validation/violin-fit-${step}-${name}.png` });
    if (step === 'strings') {
      preview.push(...await dialog.locator(stringPads).evaluateAll(buttons => buttons.map(b => {
        const {x,y,width} = b.getBoundingClientRect(); return [x,y,width];
      })));
    }
    await dialog.getByRole('button', {name: step === 'fingers' ? 'Next' : 'Done', exact:true}).click();
  }
  assert.deepEqual(await checkStringPads(screen, 'fitted violin'), preview, 'both reaches match the preview');
  await selectInstrument(screen,'viola'); await acknowledgeTip(screen);
  await selectInstrument(screen,'violin'); await acknowledgeTip(screen);
  assert.deepEqual(await checkStringPads(screen, 'return to violin'), preview);
}

async function checkInstrumentLayouts(instruments) {
  // Panel placement is user-controlled, including after phone rotation.
  for (const instrument of instruments) {
    const left = instrument==='horn-f';
    const context=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}});
    const phone=await context.newPage(); phone.on('pageerror',e=>errors.push(e.message));
    await phone.goto(new URL('/notes/',host.url).href);
    await choosePreset(phone,`${instrument}-starter`); await startPractice(phone);
    await chooseMethod(phone,'fingering');
    if (['tuba','euphonium'].includes(instrument)) { await selectInstrument(phone,`${instrument}-4`); await phone.getByRole('dialog',{name:'Rest your hand',exact:true}).waitFor(); await acknowledgeTip(phone); }
    if (strings.includes(instrument)) {
      for (const viewport of [{width:844,height:390},{width:667,height:375},{width:390,height:844}]) {
        await phone.setViewportSize(viewport);
        await checkStringPads(phone, instrument + ' ' + viewport.width);
      }
      if (name === 'chromium') {
        const cdp = await context.newCDPSession(phone);
        const points = [];
        for (const n of [1,2]) {
          const b = await phone.locator(`.string-stop[data-placement="${n}"]`).boundingBox();
          points.push({x:b.x+b.width/2, y:b.y+b.height/2, id:n});
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
        assert.equal(await phone.locator('.string-stop[aria-pressed="true"]').count(),2);
        await cancelTouches(phone,cdp);
        assert.equal(await phone.locator('.string-stop[aria-pressed="true"]').count(),0);
        await cdp.detach();
      }
      await checkStringFit(phone);
      await chooseMethod(phone,'names');
      await phone.locator('.string-input[data-docked]').waitFor({state:'hidden'});
      await context.close();
      continue;
    }
    for (const viewport of [{width:844,height:390},{width:667,height:375}]) {
      await phone.setViewportSize(viewport);
      await checkDock(phone,left?'left':'right');
      await checkBottomMusic(phone,instrument+' landscape');
      const valves=await phone.locator('.fingering-valve:not(.fingering-trigger)').evaluateAll(bs=>bs.map(b=>{
        const r=b.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height};
      }));
      const staff=await phone.locator('.practice-play > .staff-panel').boundingBox();
      const panel=await phone.locator('.fingering-input').boundingBox();
      assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Landscape has no horizontal overflow');
      for (const [i,v] of valves.entries()) {
        assert.ok(v.x>=0 && v.y>=0 && v.x+v.w<=viewport.width && v.y+v.h<=viewport.height,JSON.stringify(v));
        assert.ok(v.y>=panel.y && v.y+v.h<=panel.y+panel.height,'Valves stay within the panel');
        assert.ok(v.w>=40 && v.h>=40, 'Valve targets remain usable after fitting the stage');
        if(i) assert.ok(v.y<valves[i-1].y && Math.abs(v.x-valves[0].x)<1,'Finger order follows the instrument default');
        assert.ok(left ? v.x+v.w<staff.x : v.x>staff.x+staff.width,'Valves sit on the instrument hand side');
      }
      if(instrument==='horn-f') {
        const trigger=await phone.locator('.fingering-trigger').boundingBox();
        assert.ok(trigger.x<valves[0].x && trigger.y>valves[0].y && trigger.x+trigger.width<staff.x);
      }
      await reviewScreenshot(phone, {path:`dist/validation/notes-grip-${instrument}-${viewport.width}-${name}.png`});
    }
    if(name==='chromium') {
      const cdp=await context.newCDPSession(phone), points=[];
      for(const n of [1,2]) {
        const r=await phone.getByRole('button',{name:`Valve ${n}`,exact:true}).boundingBox();
        points.push({x:r.x+r.width/2,y:r.y+r.height/2,id:n});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
      assert.equal(await phone.locator('.fingering-valve[aria-pressed="true"]').count(),2);
      await cancelTouches(phone, cdp);
      assert.equal(await phone.locator('.fingering-input').getAttribute('data-code'),'00000|00000');
      await cdp.detach();
    }
    await phone.setViewportSize({width:390,height:844});
    await checkDock(phone,'bottom');
    await phone.setViewportSize({width:844,height:390});
    await checkDock(phone,left?'left':'right');
    await chooseMethod(phone,'names');
    await phone.locator('.fingering-input[data-docked]').waitFor({state:'detached'});
    await context.close();
  }

  // A phone on its side starts with a different dock. The other layouts
  // can share a round within one input type, including the live menu and keys.
  const groups = [
    layoutProfiles.filter(p => !p.hasTouch),
    layoutProfiles.filter(p => p.hasTouch && p.viewport.height >= p.viewport.width),
    layoutProfiles.filter(p => p.hasTouch && p.viewport.height < p.viewport.width),
  ];
  for (const instrument of instruments) for (const group of groups) {
    const [start] = group;
    const context = await browser.newContext({viewport:start.viewport, hasTouch:start.hasTouch});
    const screen = await context.newPage();
    screen.on('pageerror', e => errors.push(e.message));
    const resize = async viewport => {
      const current = screen.viewportSize();
      if (viewport.width === current.width && viewport.height === current.height) return;
      await screen.setViewportSize(viewport);
      await screen.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    };
    await screen.goto(new URL('/notes/',host.url).href);
    await choosePreset(screen,`${instrument}-starter`,false,{commit:false});
    const capture = async state => {
      if (!savesPictures()) return;
      for (const profile of group) {
        await resize(profile.viewport);
        // Chromium full-page capture resets touch emulation.
        await reviewScreenshot(screen, {path:`dist/validation/${instrument}-${profile.id}-${state}-${name}.png`,fullPage:!profile.hasTouch});
      }
      await resize(start.viewport);
    };
    await capture('setup');
    await startPractice(screen); await chooseMethod(screen,'fingering');
    if (['tuba','euphonium'].includes(instrument)) { await selectInstrument(screen,`${instrument}-4`); await screen.getByRole('dialog',{name:'Rest your hand',exact:true}).waitFor(); await acknowledgeTip(screen); }
    for (const profile of group) {
      await resize(profile.viewport);
      console.log(`Checking ${instrument} ${profile.id}`);
      const edge = profile.id === 'phone-landscape' ? instrument === 'horn-f' ? 'left' : 'right' : 'bottom';
      if (strings.includes(instrument)) await checkStringPads(screen, instrument + ' ' + profile.id);
      else {
        await checkDock(screen,edge);
        await checkBottomMusic(screen, `${instrument} ${profile.id} default`);
      }
      if (instrument === 'horn-f' && edge === 'bottom') {
        const [one,two,three,trigger] = await screen.locator('.fingering-valve').evaluateAll(buttons => buttons.map(button => {
          const r = button.getBoundingClientRect(); return {x:r.x,y:r.y};
        }));
        assert.ok(three.x < two.x && two.x < one.x && trigger.x > one.x && trigger.y > one.y, `${profile.id}: horn opens as 3–2–1 with the trigger at bottom right`);
        await reviewScreenshot(screen, {path:`dist/validation/horn-default-${profile.id}-${name}.png`});
      }
      const keys=instrument==='horn-f' ? ['e','w','v'] : strings.includes(instrument) ? ['f','d'] : ['j','k'];
      for(const key of keys) await screen.keyboard.down(key);
      if (strings.includes(instrument)) assert.equal(await screen.locator('.string-stop[aria-pressed="true"]').count(),2);
      else assert.equal(await screen.locator('.fingering-input').getAttribute('data-code'),instrument==='horn-f' ? '00111|00000' : '00000|01100');
      await screen.waitForTimeout(410);
      for(const key of keys) await screen.keyboard.up(key);
      assert.ok(await screen.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await reviewScreenshot(screen, {path:`dist/validation/${instrument}-${profile.id}-input-${name}.png`,fullPage:!profile.hasTouch});
      await openMethods(screen);
      await instrumentPill(screen).click();
      const menu=await screen.getByRole('dialog',{name:'Choose instrument',exact:true}).boundingBox();
      assert.ok(menu.x>=0 && menu.y>=0 && menu.x+menu.width<=profile.viewport.width && menu.y+menu.height<=profile.viewport.height);
      await reviewScreenshot(screen, {path:`dist/validation/${instrument}-${profile.id}-menu-${name}.png`,fullPage:!profile.hasTouch});
      await screen.keyboard.press('Escape');
      await screen.getByRole('dialog',{name:'Choose instrument',exact:true}).waitFor({state:'hidden'});
      await screen.keyboard.press('Escape');
      await screen.locator('.music-stand[data-tools]').waitFor({state:'detached'});
    }
    await resize(start.viewport);
    await screen.getByRole('button',{name:'Finish',exact:true}).click();
    await capture('results');
    if (instrument === 'horn-f') {
      await notesMode(screen,'Challenge');
      await screen.getByRole('button',{name:'Start Challenge',exact:true}).click();
      await screen.getByRole('button',{name:'Ready',exact:true}).waitFor();
      assert.equal(await screen.getByRole('dialog',{name:'Rest your hand',exact:true}).count(),0,'Practice already had this hand');
      await screen.clock.install();
      await screen.getByRole('button',{name:'Ready',exact:true}).click();
      await screen.clock.fastForward(3000);
      await screen.clock.runFor(100);
      await screen.getByRole('button',{name:'Pause',exact:true}).click();
      await chooseMethod(screen,'fingering');
      await screen.getByRole('button',{name:'Resume',exact:true}).click();
      for (const position of ['right','left','bottom']) {
        await adjustHand(screen,{side:position}); await screen.clock.runFor(100);
        for (const profile of group) {
          await resize(profile.viewport);
          assert.equal(await screen.locator('.note-entry').getAttribute('data-grip-position'),position,profile.id + ' keeps the selected side');
          await screen.getByRole('button',{name:'Pause',exact:true}).click({trial:true});
          await reviewScreenshot(screen, {path:`dist/validation/grip-challenge-${profile.id}-${position}-${name}.png`});
          const scene = await screen.locator('.challenge-scene').boundingBox();
          const pause = await screen.getByRole('button',{name:'Pause',exact:true}).boundingBox();
          assert.ok(scene.width >= 100 && scene.height >= 80,`Challenge notation needs room: ${profile.id} ${position} ${JSON.stringify(scene)}`);
          assert.ok(pause.y + pause.height <= profile.viewport.height + 1, `Challenge Pause offscreen: ${profile.id} ${position} ${JSON.stringify(pause)}`);
        }
        await resize(start.viewport);
        const prompt = await screen.locator('.challenge-notation .notehead').getAttribute('transform');
        await screen.getByRole('button',{name:'Pause',exact:true}).click();
        assert.equal(await screen.locator('.challenge-cue').evaluate(cue=>cue===document.activeElement),true);
        if (start.id === 'classroom') await checkSizes(screen, instrument+' classroom '+position, position);
        const order = () => screen.locator('.fingering-input').getAttribute('data-flipped');
        await adjustHand(screen,{side:position,reverse:true,sliders:[['Target size','ArrowLeft']]});
        assert.equal(await order(),'true','Reverse order reaches a paused Challenge');
        await adjustHand(screen,{reset:true,side:position});
        assert.equal(await order(),'false','Reset restores the default order while paused');
        const resume = screen.getByRole('button',{name:'Resume',exact:true});
        const reachable = () => resume.evaluate(button=>{
          const bounds = button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2));
        });
        for (const profile of group) {
          await resize(profile.viewport);
          assert.ok(await reachable(),`Challenge Resume clipped: ${profile.id} ${position}`);
          assert.equal(await screen.locator('.fingering-valve:enabled').count(),0);
          assert.equal(await screen.getByRole('button',{name:'Open (Space)',exact:true}).isDisabled(),true);
          await reviewScreenshot(screen, {path:`dist/validation/grip-challenge-${profile.id}-${position}-paused-${name}.png`});
        }
        await resize(start.viewport);
        if (start.id === 'phone-landscape' && position === 'bottom') {
          for (const viewport of [{width:667,height:375},{width:683,height:325}]) {
            await resize(viewport);
            assert.ok(await reachable(),`Challenge Resume clipped: ${viewport.width}×${viewport.height}`);
            await reviewScreenshot(screen, {path:`dist/validation/grip-challenge-${viewport.width}-bottom-paused-${name}.png`});
          }
          await resize(start.viewport);
        }
        // Escape leaves the sizes, then the hand screen. Both leave the round paused.
        const placing = screen.getByRole('dialog',{name:'Fit my hand',exact:true});
        await adjustHand(screen,{leave:'Back'});
        await screen.keyboard.press('Escape');
        await placing.waitFor({state:'detached'});
        assert.equal(await screen.locator('.fingering-valve:enabled').count(),0);
        await resume.click();
        assert.equal(await screen.locator('.fingering-valve:enabled').count(),4);
        assert.equal(await screen.locator('.challenge-notation .notehead').getAttribute('transform'),prompt);
      }
      await screen.getByRole('button',{name:'Pause',exact:true}).click();
      await screen.getByRole('button',{name:'Finish',exact:true}).click();
    }
    await context.close();
  }

}

/** Every arcade host must expose both hands and keep the prompt available. */
async function checkArcadeStringLayout(game, profile) {
  const screen = await browser.newPage({ viewport: profile.viewport });
  screen.setDefaultTimeout(10000);
  screen.on('pageerror', error => errors.push(error.message));
  try {
    await screen.goto(new URL(`/notes/?game=${game}`, host.url).href);
    if (game === 'hot-dog') {
      await screen.getByRole('button', { name: 'Choose Notes for all', exact: true }).click();
      await screen.getByRole('button', { name: 'Choose range', exact: true }).click();
    } else {
      await screen.getByRole('button', { name: 'Choose notes', exact: true }).click();
    }
    const picker = screen.locator('.range-picker-dialog[open]');
    await picker.getByRole('button', { name: 'Orchestra instruments', exact: true }).click();
    await picker.getByRole('button', { name: 'Violin', exact: true }).click();
    await picker.locator('[data-preset-id="violin-starter"]').click();
    if (game === 'hot-dog') {
      await screen.getByRole('dialog', { name: 'Choose Notes for All' }).getByRole('button', { name: 'Use notes' }).click();
    } else if (game === 'yard-guard') {
      await picker.getByRole('button', { name: 'Keep this range', exact: true }).click();
    }
    await screen.getByRole('button', { name: /^Input method:/ }).click();
    const input = screen.getByRole('dialog', { name: 'Answer with' });
    await input.locator('[data-input-tile="instrument"]').click();
    await input.locator('[data-instrument="violin"]').click();
    await input.getByRole('button', { name: 'Close input options' }).click();
    await screen.getByRole('button', { name: game === 'hot-dog' ? 'Start Relay' : 'Start game', exact: true }).click();
    const stimulus = screen.locator('.arcade-fingering-stimulus').filter({ visible: true });
    const dialog = screen.locator('.string-fit[open]');
    await dialog.getByRole('button', {name:'Next', exact:true}).click();
    await dialog.getByRole('button', {name:'Play', exact:true}).click();
    await stimulus.locator(game === 'yard-guard' ? '.queue-note--active' : '.notehead').first().waitFor();
    // While Uno is demonstrating, the response controls are intentionally inert.
    if (game === 'memory') await screen.locator('.memory-view[data-phase="response"]').waitFor();
    const pads = await checkStringPads(screen, game + ' ' + profile.id);
    const music = await stimulus.locator({memory:'.memory-stage', 'hot-dog':'.relay-stage', 'yard-guard':'.yard-queue-panel'}[game]).boundingBox();
    for (const [x,y,size] of pads) {
      assert.ok(y >= music.y + music.height - 1 || x >= music.x + music.width - 1 || x + size <= music.x + 1,
        game + ': split pads clear the music ' + JSON.stringify({music,x,y,size}));
    }
    await reviewScreenshot(screen, { path: `dist/validation/${game}-violin-${profile.id}-${name}.png` });
    console.log(`${game} ${profile.id}: finger and string controls`);
  } catch (error) {
    await captureFailure(browser, error);
    throw error;
  } finally {
    await screen.close();
  }
}
async function checkArcadeStringLayouts() {
  const runs = ['memory', 'hot-dog', 'yard-guard'].map(game => () => checkArcadeStringLayout(game, primaryViewports.find(({ id }) => id === 'phone')));
  await Promise.all(Array.from({ length: 4 }, async () => { while (runs.length) await runs.shift()(); }));
}

async function checkShared() {
  const page = await browser.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('/notes/',host.url).href);
  await mkdir('dist/validation',{recursive:true});
  if (!process.env.TUNO_FINGERING_FIXTURE_ONLY) {
    await checkPersonalFit(browser,host,name);
    await checkArcadeStringLayouts();
    await checkLayouts(page);
    if (!section) await checkInstrumentLayouts(selectedLayouts);
  }

  // Deterministic fixture uses the production entry surface and scoring engine.
  // Fixed pitches expose repeated-card, held-state, and correct-only edge cases.
  const fixture = await build({stdin:{contents:`
    import { noteEntry } from './src/apps/tunotes/ui/note-entry.ts';
    import { parsePitch, chromatic } from './src/apps/tunotes/domain/notation.ts';
    import { Practice } from './src/apps/tunotes/engine/practice.ts';
    import { normalizePreset } from './src/apps/tunotes/domain/presets.ts';
    const preset = normalizePreset({id:'fixture',name:'E4',instrument:'trumpet-bb',clef:'treble',range:['E4','E4'],content:'lines-and-spaces'});
    let session;
    const entry = noteEntry((answer,token)=>{
      if (!session.answer(token,answer)) return;
      entry.respond(session,{treat:false,text:''}); render();
    },{fingering:true,currentPitch:()=>session?.pitch,guidance:()=>false,showKeySignature:()=>false,disableGuidance:()=>{}});
    function render(){entry.update(session.preset,session.token,session.state!=='running');}
    window.fixture = {entry, changingFingerings(){
      const run = new Practice({...preset,pool:['C4','G4','E5','D4'].map(parsePitch)},false,()=>0,()=>.999,
        {continueAfter:'instant',inputFingering:()=>entry.inputFingering});
      const primary = () => entry.inputFingering.pitches[chromatic(run.pitch)][0];
      for(let i=0;i<20;i++) {
        const previous=primary(); run.answer(run.token,{kind:'fingering',code:previous}); run.advance(run.token);
        if(primary()===previous) throw new Error('Repeated primary fingering');
      }
    }, get session(){return session;}, sequence(first='E4',next='C4',instrument='trumpet-bb'){
      entry.reset(); session = new Practice({...preset,instrument,range:[next,first],pool:[parsePitch(next),parsePitch(first)]},false,()=>performance.now(),()=>0.999,{continueAfter:'instant'}); render();
    }, start(pitch='E4',pace='instant',instrument='trumpet-bb'){
      entry.reset(); session = new Practice({...preset,instrument,pool:[parsePitch(pitch)]},false,()=>performance.now(),Math.random,{continueAfter:pace}); render();
    }};
    document.body.replaceChildren(entry.node,entry.status);
    document.addEventListener('keydown',e=>{if(!e.target.closest('select')) entry.heldKeydown(e);});
    document.addEventListener('keyup',e=>entry.heldKeyup(e));
    window.addEventListener('blur',entry.reset);
    window.fixture.start('E4','instant',window.fixtureInstrument ?? 'trumpet-bb');
  `,resolveDir:process.cwd(),loader:'ts'},loader:{'.svg':'dataurl'},bundle:true,write:false,format:'iife'});
  // Adopt an existing arrangement once, including the old horn baseline. A
  // different instrument's legacy preferences must never replace the shared fit.
  for (const denied of [false,true]) for (const legacyFlip of [false,true]) {
    const context = await browser.newContext({viewport:{width:1000,height:800}});
    const migration = await context.newPage();
    await migration.goto(new URL('/notes/',host.url).href);
    await migration.evaluate(({denied,legacyFlip}) => {
      localStorage.clear();
      localStorage.setItem('tunotes:grip:horn-f:landscape',JSON.stringify({position:'bottom',flipped:legacyFlip}));
      localStorage.setItem('tunotes:finger-scale:horn-f:landscape',JSON.stringify({x:0.85,y:0.9}));
      localStorage.setItem('tunotes:finger-position:horn-f:landscape',JSON.stringify({x:0.3,y:0.7}));
      localStorage.setItem('tunotes:finger-spacing:horn-f','wide');
      localStorage.setItem('tunotes:grip:trumpet-bb:landscape',JSON.stringify({position:'right',flipped:legacyFlip}));
      if (denied) Storage.prototype.setItem = () => { throw new DOMException('Fixture storage denial','QuotaExceededError'); };
      window.fixtureInstrument = 'horn-f';
    },{denied,legacyFlip});
    await migration.addScriptTag({content:fixture.outputFiles[0].text});
    await chooseMethod(migration,'fingering');
    await migration.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await migration.locator('.fingering-input').getAttribute('data-flipped'),'false','Migration retires legacy flip workarounds');
    const previous = await migration.getByRole('button',{name:'Valve 1',exact:true}).boundingBox();
    const thumb = await migration.locator('.fingering-trigger').boundingBox();
    assert.ok(thumb.y > previous.y,'Migration restores the default thumb side');
    for (const instrument of ['trumpet-bb','violin','horn-f']) {
      await selectInstrument(migration,instrument);
      if (instrument === 'violin') {
        assert.equal(await migration.locator('.string-attack').count(), 4, 'Strings have their own layout');
        continue;
      }
      assert.equal(await migration.locator('.note-entry').getAttribute('data-grip-position'),'bottom','Legacy per-instrument placement cannot replace shared placement');
      assert.equal(await migration.locator('.fingering-input').getAttribute('data-flipped'),'false');
      assert.equal(await migration.locator('.note-entry').getAttribute('data-hand-scale'),'0.85');
      assert.equal(await migration.locator('.fingering-input').getAttribute('data-spacing'),'wide');
    }
    await migration.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await migration.getByRole('button',{name:'Valve 1',exact:true}).boundingBox(),previous,'Returning to the horn keeps the physical fit');
    if (!denied) {
      assert.deepEqual(await migration.evaluate(() => JSON.parse(localStorage.getItem('tunotes:finger-position:landscape'))),{x:0.3,y:0.7});
      // Reload under a different instrument and restore the same shared values.
      await migration.reload();
      await migration.addScriptTag({content:fixture.outputFiles[0].text});
      await chooseMethod(migration,'fingering');
      assert.equal(await migration.locator('.note-entry').getAttribute('data-grip-position'),'bottom');
      assert.equal(await migration.locator('.fingering-input').getAttribute('data-flipped'),'false');
      assert.equal(await migration.locator('.note-entry').getAttribute('data-hand-scale'),'0.85');
    }
    await context.close();
  }
  await page.addScriptTag({content:fixture.outputFiles[0].text});
  await chooseMethod(page,'fingering');
  await page.evaluate(()=>window.fixture.changingFingerings());
  const start = async (pitch='E4',pace='instant') => { await page.evaluate(([p,s])=>window.fixture.start(p,s),[pitch,pace]); };
  const attempts = () => page.evaluate(()=>window.fixture.session.attempts);
  const correct = () => page.evaluate(()=>window.fixture.session.correct);
  const code = () => page.locator('.fingering-input').getAttribute('data-code');
  const settle = () => page.waitForTimeout(410);
  // A held answer can intentionally release into the next primary-open card.
  await page.evaluate(()=>window.fixture.sequence());
  await page.keyboard.down('j'); await page.keyboard.down('k'); await settle();
  assert.equal(await correct(),1);
  await page.keyboard.up('j'); await page.waitForTimeout(50); await page.keyboard.up('k');
  await settle(); assert.equal(await correct(),2); assert.equal(await attempts(),2);
  await settle(); assert.equal(await attempts(),2);
  // Releasing a violin stop prepares an open string. Only an attack plays it.
  for (const [first,next,key] of [['E4','D4','k'],['B4','A4','l'],['F#5','E5',';']]) {
    await page.evaluate(([first,next])=>window.fixture.sequence(first,next,'violin'),[first,next]);
    await chooseMethod(page,'fingering');
    await page.keyboard.down('f'); await page.keyboard.press(key); await settle(); assert.equal(await correct(),1,first);
    await page.keyboard.up('f'); await settle(); assert.equal(await attempts(),1,'Lifting alone is silent');
    await page.keyboard.press(key); await settle(); assert.equal(await correct(),2,next);
  }
  await page.evaluate(()=>window.fixture.sequence());
  await chooseMethod(page,'fingering');
  // Real pointer release works too; pointer cancellation and layout reset do not.
  for (const action of ['release','cancel','move']) {
    await page.evaluate(()=>window.fixture.sequence());
    const valve=page.getByRole('button',{name:'Valve 3',exact:true});
    await valve.evaluate(el=>el.addEventListener('pointerdown',event=>{ window.fixture.pointerId=event.pointerId; },{once:true}));
    await valve.hover(); await page.mouse.down(); await settle(); assert.equal(await correct(),1);
    if (action==='cancel') await valve.dispatchEvent('pointercancel',{pointerId:await page.evaluate(()=>window.fixture.pointerId)});
    if (action==='move') await page.getByRole('button',{name:'Fit my hand',exact:true}).dispatchEvent('pointerdown');
    await page.mouse.up(); await settle();
    assert.equal(await attempts(),action==='release' ? 2 : 1,action);
  }
  await start();
  // Layout actions during the settling window cancel held state and grading.
  await page.keyboard.down('j');
  await page.getByRole('button',{name:'Fit my hand',exact:true}).dispatchEvent('pointerdown');
  await settle(); assert.equal(await attempts(),0); assert.equal(await code(),'00000|00000');
  await page.keyboard.up('j');
  // The same while the hand screen is open: keys and clicks there try the pads, and never answer.
  const flips = () => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('tunotes:hand-fit:')).map(([,value]) => JSON.parse(value).flip));
  await page.keyboard.down('j');
  await adjustHand(page,{async during(dialog) {
    await page.keyboard.up('j'); await page.keyboard.down('j'); await settle(); await page.keyboard.up('j');
    await dialog.getByRole('button',{name:'Reverse order',exact:true}).focus(); await page.keyboard.press('Space');
  }});
  assert.deepEqual(await flips(),[true],'the reversed hand is kept');
  await settle(); assert.equal(await attempts(),0,'Space on Reverse order must not submit Open'); assert.equal(await code(),'00000|00000');
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.down('j'); await page.waitForTimeout(90); await page.keyboard.down('k');
  assert.equal(await code(),'00000|01100'); assert.equal(await attempts(),0);
  await settle(); assert.equal(await correct(),1);
  await page.keyboard.down('k'); await settle(); assert.equal(await attempts(),1);
  assert.equal(await code(),'00000|01100');
  // A new intentional change can answer the repeated E without releasing all valves.
  await page.keyboard.down('l'); await page.keyboard.up('j'); await page.keyboard.up('k');
  await settle(); assert.equal(await correct(),2); assert.equal(await code(),'00000|00010');
  await page.keyboard.up('l'); await settle(); assert.equal(await attempts(),2);
  // Open answers are explicit, including repeated open notes.
  await start('C4');
  await selectInstrument(page,'trumpet-bb');
  await page.keyboard.press('Space');
  assert.equal(await correct(),1);
  assert.equal(await instrumentPill(page).getAttribute('aria-expanded'),'false');
  await start('C4'); await settle(); assert.equal(await attempts(),0);
  await page.getByRole('button',{name:'Open (Space)',exact:true}).click();
  assert.equal(await correct(),1); await settle(); assert.equal(await attempts(),1);
  await page.getByRole('button',{name:'Open (Space)',exact:true}).click(); assert.equal(await correct(),2);
  await page.getByRole('button',{name:'Valve 1',exact:true}).focus();
  await page.keyboard.down('Space'); assert.equal(await correct(),3);
  assert.equal(await code(),'00000|00000');
  await page.keyboard.down('Space'); await settle(); assert.equal(await attempts(),3);
  await page.keyboard.up('Space'); assert.equal(await attempts(),3);
  await page.keyboard.press('Space'); assert.equal(await correct(),4);
  await page.getByRole('button',{name:'Open (Space)',exact:true}).focus();
  await page.keyboard.press('Space'); assert.equal(await correct(),5);
  // Wrong settled combination retains existing correct-only feedback and score.
  await start('E4','correct'); await page.keyboard.down('j'); await settle();
  assert.equal(await attempts(),1); assert.equal(await correct(),0);
  assert.match(await page.locator('.answer-feedback-announcement').textContent(),/Try again/);
  await page.keyboard.up('j');
  // Cancellation and focus loss cancel pending submissions, not just visual state.
  await start(); await page.keyboard.down('j');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur'))); await settle();
  assert.equal(await attempts(),0); assert.equal(await code(),'00000|00000'); await page.keyboard.up('j');
  await page.keyboard.down('j'); await chooseMethod(page,'names');
  await chooseMethod(page,'fingering');
  await page.keyboard.down('j'); await settle(); assert.equal(await attempts(),0);
  await page.keyboard.up('j');
  // Native mouse pointer capture and cancellation.
  const valve = page.getByRole('button',{name:'Valve 1',exact:true});
  await valve.evaluate(b=>b.addEventListener('pointerdown',e=>b.dataset.testPointer=String(e.pointerId)));
  const bounds = await valve.boundingBox();
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2); await page.mouse.down();
  await valve.dispatchEvent('pointercancel',{pointerId:Number(await valve.getAttribute('data-test-pointer'))}); await settle();
  assert.equal(await attempts(),0); assert.equal(await code(),'00000|00000'); await page.mouse.up();
  // Real simultaneous touchscreen contacts, including partial release.
  if (name === 'chromium') {
    await page.setViewportSize({width:360,height:740});
    // Orientation restores a different arrangement; wait before measuring touch coordinates.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const cdp = await page.context().newCDPSession(page);
    const point = async (n,part,id) => {
      const b=await page.getByRole('button',{name:'Valve '+n,exact:true}).locator(part).boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2,id};
    };
    const a=await point(1,'.valve-cap',10), b=await point(2,'.valve-stem',11);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
    await page.waitForTimeout(70);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,b]});
    assert.equal(await code(),'00000|01100'); await settle(); assert.equal(await correct(),1);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[a]});
    assert.equal(await code(),'00000|00100');
    await cancelTouches(page, cdp);
    await settle(); assert.equal(await attempts(),1); assert.equal(await code(),'00000|00000');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await cdp.detach();
  }
  // Horn trigger is an independent held thumb bit; F and B-flat sides share written pitch.
  await page.evaluate(()=>window.fixture.start('C4','instant','horn-f'));
  await chooseMethod(page,'fingering');
  assert.equal(await page.locator('.fingering-valve').count(),4);
  await page.keyboard.down('v'); assert.equal(await code(),'00001|00000');
  await settle(); assert.equal(await correct(),1);
  assert.match(await page.locator('.horn-side').textContent(),/B♭ side/);
  await settle(); assert.equal(await attempts(),1);
  await page.keyboard.up('v'); await settle(); assert.equal(await attempts(),2); assert.equal(await correct(),2);
  await page.getByRole('button',{name:'Open (Space)',exact:true}).click(); assert.equal(await correct(),3);
  await reviewScreenshot(page, {path:`dist/validation/notes-horn-${name}.png`});
  assert.equal(await page.locator('.fingering-input').evaluate(root=>getComputedStyle(root).touchAction),'none','Gaps in the fingering surface also block pinch/pan');
  for (const type of ['touchstart','touchmove','gesturestart','gesturechange']) {
    const canceled = await page.evaluate(type=>{
      const inside = new Event(type,{bubbles:true,cancelable:true});
      const outside = new Event(type,{bubbles:true,cancelable:true});
      document.querySelector('.fingering-input').dispatchEvent(inside);
      document.body.dispatchEvent(outside);
      return {inside:inside.defaultPrevented,outside:outside.defaultPrevented};
    },type);
    assert.deepEqual(canceled,{inside:true,outside:false},`${type}: gesture guard stays within the fingering surface`);
  }
  if (name === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    for (const viewport of [{width:1366,height:650},{width:360,height:740}]) for (const slider of [['Target size','Home'],['Target size','ArrowDown'],['Finger spacing','ArrowRight']]) {
      await page.setViewportSize(viewport);
      await page.evaluate(()=>window.fixture.start('D4','correct','horn-f'));
      await adjustHand(page,{sliders:[slider]});
      const points = [];
      for (const [id,label] of ['Valve 1','Valve 2','Thumb trigger — B♭ side'].entries()) {
        const r = await page.getByRole('button',{name:label,exact:true}).boundingBox();
        points.push({x:r.x+r.width/2,y:r.y+r.height/2,id:id+1});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[2]]});
      await page.waitForTimeout(40);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[2],points[0]]});
      await page.waitForTimeout(40);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
      assert.equal(await code(),'00111|00000');
      await settle(); assert.equal(await correct(),1,'Held valves and trigger still evaluate automatically');
      const initialScale = await page.evaluate(()=>visualViewport.scale);
      const moved = points.map((point,index)=>({...point,x:point.x+(index===2 ? -10 : 10),y:point.y+(index===2 ? 10 : -10)}));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:moved});
      await page.waitForTimeout(80);
      assert.equal(await code(),'00111|00000','Pinch-like finger movement must retain T+1+2');
      assert.equal(await page.evaluate(()=>visualViewport.scale),initialScale,'Playing fingers must not zoom the page');
      const gap = await page.locator('.fingering-input').evaluate(root=>{
        const r=root.getBoundingClientRect(),x=r.left+2,y=r.top+2;
        return {x,y,isGap:document.elementFromPoint(x,y)===root};
      });
      assert.ok(gap.isGap,'Extra contact starts on the surface between targets');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[...moved,{x:gap.x,y:gap.y,id:4}]});
      assert.equal(await code(),'00111|00000','A contact in the gap does not release or add a valve');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[...moved,{x:gap.x+1,y:gap.y+1,id:4}]});
      await page.waitForTimeout(80);
      assert.equal(await code(),'00111|00000','A moving gap contact cannot steal held fingers');
      assert.equal(await page.evaluate(()=>visualViewport.scale),initialScale);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[{x:gap.x+1,y:gap.y+1,id:4}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[points[0]]});
      assert.equal(await code(),'00101|00000','Partial release retains valve 2 and trigger');
      await page.keyboard.down('v'); await page.keyboard.up('v');
      assert.equal(await code(),'00101|00000','Keyboard release cannot release a held thumb touch');
      await cancelTouches(page, cdp);
      assert.equal(await code(),'00000|00000');
    }
    await cdp.detach();
  }
  for (const [label,key] of [['Valve 1','E'],['Valve 2','W'],['Valve 3','Q'],['Thumb trigger — B♭ side','V']]) {
    const control = page.getByRole('button',{name:label,exact:true});
    assert.equal(await control.locator('kbd').textContent(),key,`${label}: visible shortcut matches the mirrored keyboard`);
    assert.equal(await control.getAttribute('aria-keyshortcuts'),key);
  }
  // All horn key chords reach the held state, regardless of trigger press order or finger order.
  for (const triggerFirst of [true,false]) {
    await adjustHand(page,{reverse:true});
    for (let bits=0;bits<8;bits++) {
      await page.evaluate(()=>window.fixture.start('C4','correct','horn-f'));
      const valves=['e','w','q'].filter((_,i)=>bits & (1<<i));
      const keys=triggerFirst ? ['v',...valves] : [...valves,'v'];
      for (const key of keys) await page.keyboard.down(key);
      const expected='0'+[2,1,0].map(i=>bits & (1<<i) ? '1' : '0').join('')+'1|00000';
      assert.equal(await code(),expected,keys.join('+'));
      for (const key of [...keys].reverse()) await page.keyboard.up(key);
      assert.equal(await code(),'00000|00000');
    }
  }
  for (const [pitch,keys] of [['D4',['v','e','w']],['Db4',['v','w','q']],['C3',['v','e','q']]]) {
    await page.evaluate(p=>window.fixture.start(p,'instant','horn-f'),pitch);
    for (const key of keys) await page.keyboard.down(key);
    await settle(); assert.equal(await correct(),1,pitch+': '+keys.join('+'));
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  }
  for (const [instrument,pitch] of [['euphonium','Bb2'],['tuba','Bb1']]) {
    await page.evaluate(([i,p])=>window.fixture.start(p,'instant',i),[instrument,pitch]);
    assert.equal(await page.locator('.fingering-valve').count(),3);
    await page.getByRole('button',{name:'Open (Space)',exact:true}).click(); assert.equal(await correct(),1);
  }
  // Four-valve setups retain standard alternatives and safely switch while held.
  for (const [instrument,pitch,combined] of [['euphonium','F2','E2'],['tuba','F1','E1']]) {
    await page.evaluate(([i,p])=>window.fixture.start(p,'instant',i),[instrument,pitch]);
    const valves={selectOption: value=>selectInstrument(page,value),blur:()=>instrumentPill(page).blur()};
    await valves.selectOption(`${instrument}-4`); await valves.blur();
    assert.equal(await page.locator('.fingering-valve').count(),4);
    await page.keyboard.down(';'); assert.equal(await code(),'00000|00001');
    await settle(); assert.equal(await correct(),1);
    await page.keyboard.down(';'); await settle(); assert.equal(await attempts(),1);
    await valves.selectOption(`${instrument}-3`); await page.keyboard.up(';'); await settle();
    assert.equal(await code(),'00000|00000'); assert.equal(await attempts(),1);
    await valves.selectOption(`${instrument}-4`); await valves.blur();
    await page.keyboard.down(';'); await valves.selectOption(`${instrument}-3`); await settle();
    assert.equal(await attempts(),1); await page.keyboard.up(';');
    await page.evaluate(([i,p])=>window.fixture.start(p,'instant',i),[instrument,combined]);
    await valves.selectOption(`${instrument}-4`); await valves.blur();
    await page.keyboard.down('k'); await page.waitForTimeout(70); await page.keyboard.down(';');
    assert.equal(await code(),'00000|00101'); await settle(); assert.equal(await correct(),1);
    await page.keyboard.up('k'); await page.keyboard.up(';');
    // Real simultaneous touchscreen contacts on valves 2 and 4.
    if (name === 'chromium') {
      await page.evaluate(([i,p])=>window.fixture.start(p,'instant',i),[instrument,combined]);
      const cdp=await page.context().newCDPSession(page);
      const points=[];
      for (const n of [2,4]) {
        const b=await page.getByRole('button',{name:`Valve ${n}`,exact:true}).boundingBox();
        points.push({x:b.x+b.width/2,y:b.y+b.height/2,id:n});
      }
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
      assert.equal(await code(),'00000|00101'); await settle(); assert.equal(await correct(),1);
      await cancelTouches(page, cdp);
      assert.equal(await code(),'00000|00000'); await cdp.detach();
    }
    await valves.selectOption(`${instrument}-3`);
  }
  // A held left hand prepares the sound. Re-attack without changing it.
  for (const [instrument,pitch,stop,key,openPitch] of [
    ['violin','F#4','d','k','D4'], ['viola','F#4','d','l','D4'],
    ['cello','F#3','s','l','D3'], ['double-bass','F#3','a','l','D3'],
  ]) {
    await page.evaluate(([i,p])=>window.fixture.start(p,'instant',i),[instrument,pitch]);
    await chooseMethod(page,'fingering');
    assert.equal(await page.locator('.string-attack').count(),4);
    await page.keyboard.down('f'); await page.keyboard.down(stop); await settle();
    assert.equal(await attempts(),0);
    await page.keyboard.down(key); await settle(); assert.equal(await correct(),1);
    await page.keyboard.down(key); await settle(); assert.equal(await attempts(),1);
    await page.keyboard.up(key); await page.keyboard.press(key); await settle(); assert.equal(await correct(),2);
    await page.keyboard.up(stop); await page.keyboard.up('f');
    await page.evaluate(([i,p])=>window.fixture.start(p,'instant',i),[instrument,openPitch]);
    await settle(); assert.equal(await attempts(),0);
    await page.keyboard.press(key); await settle(); assert.equal(await correct(),1);
    await page.locator('.string-attack[data-string="D"]').click(); await settle(); assert.equal(await correct(),2);
  }
  await page.evaluate(()=>window.fixture.start('F4','instant','violin'));
  await page.keyboard.down('d'); await page.keyboard.press('k'); await settle();
  assert.equal(await attempts(),0); assert.match(await page.locator('.string-correction').textContent(), /Low 2.*C/);
  await page.keyboard.press('k'); await settle(); await page.keyboard.up('d');
  assert.equal(await attempts(),1); assert.equal(await correct(),0);
  await page.locator('.string-sticky').click();
  await page.locator('.string-stop[data-placement="2"]').click();
  await page.locator('.string-attack[data-string="D"]').click(); await settle();
  assert.equal(await attempts(),1);
  assert.match(await page.locator('.string-correction').textContent(), /Low 2.*Select above 2, tap D/);
  const second = page.locator('.string-stop[data-placement="2"]');
  const box = await second.boundingBox();
  await page.mouse.click(box.x + box.width/2, box.y + box.height/2 - (Number(await second.getAttribute('data-above')) || box.height)*.39);
  await page.locator('.string-attack[data-string="D"]').click(); await settle();
  assert.equal(await correct(),1); assert.equal(await page.locator('.string-stop[aria-pressed="true"]').count(),0);
  // The shared piano submits once per physical press, including a repeated target.
  await start('C4'); await chooseMethod(page,'keyboard');
  const c4=page.getByRole('button',{name:'Answer C 4',exact:true});
  await c4.click(); assert.equal(await correct(),1); assert.equal(await attempts(),1);
  await c4.focus(); await page.keyboard.down('Enter'); assert.equal(await correct(),2);
  await page.keyboard.down('Enter'); await settle(); assert.equal(await attempts(),2);
  await page.keyboard.up('Enter');
  await page.keyboard.press('Space'); assert.equal(await correct(),3);
  await page.getByRole('button',{name:'Answer C 5',exact:true}).click();
  assert.equal(await attempts(),4); assert.equal(await correct(),4);
  assert.ok(await page.getByRole('button',{name:'Answer D 4',exact:true}).isDisabled());
  assert.equal(await attempts(),4);
  assert.equal(await correct(),4);
  assert.equal(await page.getByRole('checkbox',{name:'Match octave',exact:true}).count(),0);
  assert.equal(await page.locator('.keyboard-help, .keyboard-answers select').count(),0);
  assert.ok(await page.locator('.piano-key').evaluateAll(keys=>keys.every(key=>!key.textContent)));
  await start('Db4'); await page.getByRole('button',{name:'Answer D flat 4',exact:true}).click(); assert.equal(await correct(),1);
  for (const width of [1280,360]) {
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await reviewScreenshot(page, {path:`dist/validation/notes-keyboard-${name}-${width}.png`});
  }
  await chooseMethod(page,'fingering'); await page.keyboard.down('j');
  await chooseMethod(page,'keyboard'); await page.keyboard.up('j'); await settle(); assert.equal(await attempts(),1);
  await start('C4');
  await selectInstrument(page,'horn-f');
  await page.keyboard.down('v'); await settle(); assert.equal(await correct(),1);
  assert.equal(await page.evaluate(()=>window.fixture.session.last.answer.instrument),'horn-f');
  await selectInstrument(page,'trumpet-bb');
  assert.equal(await code(),'00000|00000');
  await page.keyboard.up('v'); await settle(); assert.equal(await attempts(),1);
  // Failed writes retain the chosen session spacing, even if an older value is readable.
  await selectInstrument(page,'horn-f');
  const originalViewport = page.viewportSize();
  await page.evaluate(() => {
    const key = 'tunotes:finger-spacing';
    localStorage.setItem(key,document.querySelector('.fingering-input').dataset.spacing);
    const write = Storage.prototype.setItem;
    window.fixture.restoreStorage = () => { Storage.prototype.setItem = write; };
    Storage.prototype.setItem = function(key,value) {
      if (key.startsWith('tunotes:finger-spacing') || key.startsWith('tunotes:finger-scale:') || key.startsWith('tunotes:finger-position:') || key.startsWith('tunotes:hand-fit:')) throw new DOMException('Fixture storage denial','QuotaExceededError');
      return write.call(this,key,value);
    };
  });
  try {
    const selected = await page.locator('.fingering-input').getAttribute('data-spacing');
    // No activity docks this bare entry, so the hand screen says where the pads are.
    const pads = async () => { let found; await adjustHand(page,{leave:'Cancel',async during(dialog) { await page.waitForTimeout(500); found = await dialog.locator('.hand-valve').evaluateAll(buttons => buttons.map(button => { const {x,y,width} = button.getBoundingClientRect(); return [x,y,width].map(Math.round); })); }}); return found; };
    const saved = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.startsWith('tunotes:hand-fit:'))));
    const before = await pads();
    await adjustHand(page,{side:'left',sliders:[['Target size','Home']]});
    const selectedPads = await pads(); assert.notDeepEqual(selectedPads,before);
    assert.equal(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.startsWith('tunotes:hand-fit:')))),saved,'the fixture really refused the write');
    await page.setViewportSize({width:360,height:800});
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.fingering-input').getAttribute('data-spacing'),selected,'Session spacing survives failed storage writes and rotation');
    await page.setViewportSize(originalViewport);
    await page.waitForTimeout(100);
    assert.equal(await page.locator('.fingering-input').getAttribute('data-spacing'),selected);
    assert.ok(selectedPads.every(([x]) => x < 200),`Session side survives failed writes and rotation: ${JSON.stringify(selectedPads)}`);
    assert.deepEqual(await pads(),selectedPads,'Session size and places survive failed writes and rotation');
  } finally { await page.evaluate(()=>window.fixture.restoreStorage()); }
  console.log(`${name}: fingering keyboard, touch, scoring, repeated notes, open, cancellation, and method switching passed`);
}

try {
  if (layoutInstruments.includes(section)) {
    await mkdir('dist/validation', { recursive: true });
    await checkInstrumentLayouts([section]);
  } else {
    await checkShared();
  }
  assert.deepEqual(errors, []);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
