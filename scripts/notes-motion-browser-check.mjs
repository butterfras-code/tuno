import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { notesMode } from './notes-setup-helpers.mjs';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';

const browser = await ({chromium, firefox})[process.env.TUNO_BROWSER || 'chromium'].launch();
const host = await hostBuild();
async function exercise(theme) {
  const context = await browser.newContext({viewport:{width:1366,height:650}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const data = emptySnapshot();
  const preset = {id:'motion', name:'Motion', clef:'treble', range:['E5','E5'], content:'lines-and-spaces',
    key:keySignature('C'), accidentals:'key-only', exactRange:true};
  data.customPresets.push(preset);
  data.profiles.push({id:'student',name:'Student',defaultPresetId:preset.id,preview:false,contexts:[],results:[]});
  Object.assign(data.configuration,{presetId:preset.id,profileId:'student',continueAfter:'instant'});
  await page.addInitScript(d => localStorage.setItem('tunotes:data:v1',JSON.stringify(d)),data);
  const now = Date.now();
  await page.clock.install({time:now});
  await page.clock.pauseAt(now+1000);
  await page.goto(new URL('/notes/?theme='+theme,host.url).href);
  const press = name => page.getByRole('button',{name,exact:true}).click();
  await press('Start Practice');
  const dog = page.locator('.practice-companion .notes-dog');
  const tick = ms => page.clock.runFor(ms);
  const answer = async () => { await page.keyboard.press('e'); };
  const state = () => dog.evaluate(node => {
    const attr = selector => node.querySelector(selector).getAttribute('transform');
    const classic = document.documentElement.dataset.theme === 'classic';
    return {pose:node.dataset.pose,head:attr('[id$="-expectant-head"]'),
      paw:attr(classic ? '[data-part=left-paw]' : '.near-paw'),
      jaw:attr(classic ? '[data-part=muzzle]' : '.chin'),
      gaze:classic ? attr('[data-part=left-gaze]') : null,
      tongue:classic ? attr('[data-part=tongue]') : null,
      open:classic ? attr('[data-part=muzzle]') !== 'translate(0 0)' : node.querySelector('.bite').style.display !== 'none',
      treat:node.querySelector('.treat').style.display === 'none' ? null : attr('.treat')};
  });
  await tick(500);
  assert.ok(await dog.locator('svg').isVisible());
  const seated = await state();
  for (let i=0;i<8;i++) { await answer(); await tick(90); }
  const rising = await state();
  assert.equal(rising.pose,'beg');
  assert.notEqual(rising.paw,seated.paw);
  await answer();
  assert.deepEqual(await state(),rising,'same pose preserves the current frame');
  await tick(70);
  const before = await state();
  await answer();
  const start = await state();
  assert.equal(start.pose,'catch');
  assert.equal(start.paw,before.paw);
  assert.equal(start.head,before.head);
  await tick(240);
  const flight = await state();
  assert.ok(flight.open && flight.treat && flight.treat !== start.treat);
  await answer();
  if (theme === 'classic') {
    assert.notEqual(flight.gaze,seated.gaze);
    assert.notEqual(flight.tongue,seated.tongue);
  }
  const interrupted = await state();
  assert.equal(interrupted.pose,'happy');
  assert.equal(interrupted.treat,null);
  for (const key of ['head','paw','jaw','gaze','tongue']) assert.equal(interrupted[key],flight[key],key);
  await press('Pause');
  await tick(650);
  assert.equal((await state()).pose,'rest','old recovery cannot override pause');
  assert.equal((await state()).paw,seated.paw);
  assert.equal((await state()).gaze,seated.gaze);
  assert.equal((await state()).tongue,seated.tongue);
  await press('Resume');
  const nextTreat = async (limit=6) => {
    for(let i=0;i<limit;i++) {
      await tick(100); await answer();
      if ((await state()).pose === 'catch') return;
    }
    assert.fail('expected another reward');
  };
  // Change preference from another tab without pausing practice or advancing
  // the fake clock. Both viewBoxes must put the flying bone at the same pixel.
  const peer = await context.newPage();
  await peer.goto(new URL('/',host.url).href);
  await page.bringToFront();
  const other = theme === 'classic' ? 'sunny' : 'classic';
  const change = async id => {
    await peer.evaluate(value => localStorage.setItem('tuno.theme.v1',value),id);
    await page.locator('html[data-theme='+id+']').waitFor({state:'attached'});
    assert.equal(await dog.locator('svg').getAttribute('viewBox'),id==='classic'?'489 427 320 320':'505 427 540 540');
  };
  const bone = () => dog.locator('.treat > g').evaluate(n => {
    const {x,y} = new DOMPoint(0,0).matrixTransform(n.getScreenCTM());
    return {x,y};
  });
  const mounted = await dog.elementHandle();
  await nextTreat(); await tick(160);
  const a = await bone();
  await change(other);
  const b = await bone();
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1,'theme change preserves the bone position');
  await tick(70); await answer();
  assert.equal((await state()).treat,null);
  await tick(90); await change(theme);
  assert.equal((await state()).pose,'happy');
  assert.notEqual((await state()).paw,seated.paw,'preserve partial lift during recovery');
  await tick(500);
  assert.equal((await state()).paw,seated.paw);
  assert.ok(await dog.evaluate((node,original) => node === original,mounted));
  await nextTreat(); await tick(180);
  await change(other); await tick(180);
  const contact = await state();
  assert.ok(contact.open);
  const target = id => id === 'classic' ? 'translate(0 0)' : 'translate(0 8)';
  const mouth = await dog.locator('.notes-gesture').evaluate((gesture,id) => {
    const {x,y} = new DOMPoint(649,id === 'classic' ? 577 : 585).matrixTransform(gesture.getScreenCTM());
    return {x,y};
  },other);
  // Hit-test the visible jaw path, independently of the renderer's shared
  // destination. A correct transform on the bone alone can hide a misplaced face.
  async function atMouth() {
    const result = await dog.evaluate(node => {
      const classic = document.documentElement.dataset.theme === 'classic';
      const uno = node.dataset.buddy === 'Uno';
      const jaw = node.querySelector(uno
        ? classic ? '[data-part=jaw] > path' : '.bite .inside'
        : node.dataset.buddy==='Ollie' ? '[id$="-Muzzle-and-jaw-Mouth"]'
        : classic ? '.buddy-jaw > path' : '.buddy-bite > path');
      const center = new DOMPoint().matrixTransform(node.querySelector('.treat > g').getScreenCTM());
      const p = center.matrixTransform(jaw.getScreenCTM().inverse());
      return {inside:jaw.checkVisibility() && jaw.isPointInFill(p), dog:node.dataset.buddy,classic,x:p.x,y:p.y};
    });
    assert.ok(result.inside,JSON.stringify(result));
  }
  await atMouth();
  const center = await bone();
  assert.ok(Math.hypot(center.x-mouth.x,center.y-mouth.y)<1,'bone at muzzle');
  await tick(91);
  assert.equal((await state()).pose,'happy');
  await tick(500);
  assert.equal((await state()).open,false);
  await change(theme);
  await nextTreat(); await tick(100);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(endpoint => document.querySelector('.practice-companion .treat').getAttribute('transform').startsWith(endpoint),target(theme),{polling:20,timeout:1500});
  const still = await state();
  await tick(200); assert.deepEqual(await state(),still);
  await tick(200); assert.equal((await state()).pose,'happy');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await nextTreat(); await tick(90);
  for(let i=0;i<2;i++) {
    await notesMode(page,'Options'); await tick(600); await notesMode(page,'Practice');
    assert.equal((await state()).pose,'rest');
    assert.equal((await state()).gaze,seated.gaze);
    assert.equal((await state()).tongue,seated.tongue);
    await press('Resume'); await tick(450);
    assert.equal((await state()).pose,'happy');
  }
  const choose = async buddy => {
    await peer.evaluate(id => localStorage.setItem('tuno.buddy.v1',id),buddy);
    await page.locator('.practice-companion [data-buddy='+buddy+']').waitFor({state:'attached'});
  };
  const expression = () => dog.evaluate(node => node.dataset.buddy==='Ollie' ? {
    jaw:node.querySelector('[id$="-Muzzle-and-jaw-Mouth"]').getAttribute('d'),
    gaze:[...node.querySelectorAll('[id$="-pupil"]')].map(eye=>eye.getAttribute('d')),
  } : ({
    jaw:node.querySelector('.buddy-jaw').getAttribute('transform'),
    gaze:[...node.querySelectorAll('.buddy-gaze')].map(eye=>eye.getAttribute('transform')),
  }));
  const checkOllieMouth = async open => {
    const mouths=dog.locator('.buddy-face [id$="-Muzzle-and-jaw-Mouth"]');
    assert.equal(await mouths.count(),1);
    assert.equal((await mouths.getAttribute('d')).endsWith('Z'),open,theme+' jaw aperture');
  };
  const percyArm = () => dog.evaluate(node => {
    const arm = node.querySelector('.buddy-body').querySelector('[id$="-expectant-leg-left"], [id$="-raised-far-foreleg"]');
    const collar = node.querySelector('.buddy-body').querySelector('[id$="-expectant-collar"], [id$="-equipment"]');
    const upper = arm.querySelector('path');
    const chest = node.querySelector('[id$="-expectant-chest"] > path');
    // The far arm overlaps the chest at its shoulder.
    const attached = chest
      ? chest.isPointInFill(upper.getPointAtLength(0).matrixTransform(upper.getScreenCTM()).matrixTransform(chest.getScreenCTM().inverse()))
      : upper.getBoundingClientRect().left < collar.getBoundingClientRect().left;
    const shoulder = upper.getScreenCTM();
    const toes = arm.querySelector('.offered-paw path:last-child').getBoundingClientRect();
    // The highlight begins on the upper arm. An elbow-only rotation would
    // leave this point still even though the paw reached its destination.
    const upperArm = chest && upper.nextElementSibling.getPointAtLength(0);
    return { attached, upperArm:upperArm && [upperArm.x,upperArm.y], shoulder:[shoulder.a,shoulder.b,shoulder.c,shoulder.d,shoulder.e,shoulder.f], toes:toes.bottom };
  });
  for (const buddy of ['Percy','Trooper','Daisy','Ollie']) {
    await nextTreat(16); await tick(130);
    const point = await bone();
    await choose(buddy);
    const switched = await bone();
    assert.ok(Math.hypot(switched.x-point.x,switched.y-point.y)<1,buddy+' switch moved the treat');
    const tracking = await expression();
    assert.equal(tracking.gaze.length,2);
    await tick(230);
    await atMouth();
    const catching = await expression();
    if (buddy==='Ollie') await checkOllieMouth(true);
    const raised = buddy==='Percy' && await percyArm();
    assert.notEqual(catching.jaw,tracking.jaw);
    for (const [index,eye] of catching.gaze.entries()) assert.notEqual(eye,tracking.gaze[index]);
    await tick(91);
    assert.equal(await dog.getAttribute('data-pose'),'happy');
    await tick(500);
    const recovered = await expression();
    if (buddy==='Ollie') {
      await checkOllieMouth(true); // Happy between treats
      await press('Pause');
      await tick(650);
      await checkOllieMouth(false);
      await press('Resume');
      await tick(450);
      await checkOllieMouth(true);
    }
    if (raised) {
      const lowered = await percyArm();
      assert.ok(raised.attached && lowered.attached,'Percy’s shoulder stays attached');
      assert.deepEqual(raised.shoulder,lowered.shoulder,'Percy keeps his shoulder seated');
      if (raised.upperArm) {
        assert.ok(raised.upperArm[0] < lowered.upperArm[0] && raised.upperArm[1] < lowered.upperArm[1],
          'Storybook Percy carries his upper arm forward and up');
      }
      assert.ok(raised.toes < lowered.toes,'Percy lowers his paw after the catch');
    }
    assert.notEqual(recovered.jaw,catching.jaw);
    if (buddy==='Ollie') assert.notDeepEqual(recovered.gaze,catching.gaze);
    else assert.deepEqual(recovered.gaze,['translate(0 0)','translate(0 0)']);
    assert.equal(await dog.locator('.treat').isVisible(),false);
    await choose('Uno');
  }
  assert.deepEqual(errors,[]);
  await context.close();
  console.log(theme,'Notes pose continuity, reward contact, interruption, recovery, reduced motion and re-entry passed.');
}
try {
  for (const theme of ['sunny','classic']) await exercise(theme);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
