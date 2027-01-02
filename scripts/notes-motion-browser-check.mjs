import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { notesMode, openIntro } from './notes-setup-helpers.mjs';
import { emptySnapshot } from '../src/apps/tunotes/persistence/store.ts';
import { keySignature } from '../src/apps/tunotes/domain/notation.ts';

const browser = await ({chromium, firefox})[process.env.TUNO_BROWSER || 'chromium'].launch();
const host = await hostBuild();
// Check the visible palms against the landing point in drawing units, independent of screen scale.
async function atPaws(dog, preview = false) {
  const distances = await dog.evaluate((node, preview) => {
    const svg = node.querySelector('svg[data-pair-act=highFive]');
    const stage = svg.getScreenCTM().inverse();
    const center = element => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return new DOMPoint(left + width / 2, top + height / 2).matrixTransform(stage);
    };
    const palms = ['steph', 'carl'].map(who =>
      center(svg.querySelector(`[data-squirrel="${who}"] [data-part=arm-far] use[href$="palmfar-line"]:not([stroke])`)));
    // The preview owns its toy. Finish only its flight, while the shared clock holds the hands together.
    if (preview) node.querySelector('.preview-toy').getAnimations()[0].finish();
    const hit = preview ? center(node.querySelector('.toy-ball'))
      : new DOMPoint().matrixTransform(svg.querySelector('.treat > g').getScreenCTM()).matrixTransform(stage);
    const middle = { x: (palms[0].x + palms[1].x) / 2, y: (palms[0].y + palms[1].y) / 2 };
    return [...palms, middle].map(p => Math.hypot(hit.x - p.x, hit.y - p.y));
  }, preview);
  assert.ok(distances[0] < 40 && distances[1] < 40 && distances[2] < 16,
    `${preview ? 'toy' : 'treat'} lands between the palms: ${distances}`);
}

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
    if (classic) {
      // One live figure. Blinks come at random and are drawn in the eyes, so gaze is read from the head's other parts.
      const part=name=>node.querySelector('g[id$="-'+name+'"]'), bone=node.querySelector('.treat');
      return {pose:node.dataset.pose,head:part('head').getAttribute('transform'),
        paw:['near-foreleg','far-foreleg'].map(name=>part(name).outerHTML).join().replace(/[a-z]+\d+-/g,''),
        jaw:part('jaw').innerHTML.replace(/[a-z]+\d+-/g,''),gaze:'',tongue:'',open:part('jaw').getBoundingClientRect().height>12,
        treat:getComputedStyle(bone).display==='none'?null:bone.getAttribute('transform')};
    }
    const jaw=node.querySelector('[id$="-mouth"] > path');
    return {pose:node.dataset.pose,head:attr('[id$="-head"]'),
      paw:[...node.querySelectorAll('[id$="-leg-left"] g[transform]')].map(g=>g.getAttribute('transform')).join(),jaw:jaw.getAttribute('d'),
      gaze:attr('[id$="-gaze-left"]'),tongue:attr('[id$="-tongue"]'),
      open:jaw.getBBox().height>70,
      treat:getComputedStyle(node.querySelector('.treat')).display === 'none' ? null : attr('.treat')};
  });
  // The page starts a few milliseconds into the paused clock, and that offset decides which
  // animation frames the steps below land on. Begin on a whole frame so every run sees the same ones.
  await tick(16 - await page.evaluate(() => performance.now() % 16));
  // Classic gets up at the pace of a real dog.
  await tick(theme === 'classic' ? 1900 : 700);
  assert.ok(await dog.locator('svg').isVisible());
  const seated = await state();
  for (let i=0;i<8;i++) { await answer(); await tick(90); }
  const rising = await state();
  assert.equal(rising.pose,'beg');
  // Storybook Uno gathers himself with his head before his paws leave the floor.
  assert.notDeepEqual([rising.paw,rising.head],[seated.paw,seated.head]);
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
  const interrupted = await state();
  assert.equal(interrupted.pose,'happy');
  assert.equal(interrupted.treat,null);
  for (const key of ['head','paw','jaw','gaze','tongue']) assert.equal(interrupted[key],flight[key],key);
  await press('Pause');
  await tick(theme === 'classic' ? 900 : 650);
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
    assert.equal(await dog.locator('svg').getAttribute('viewBox'),id==='classic'?'0 0 320 320':'-305 -215 1310 1310');
  };
  const bone = () => dog.locator('.treat > g').first().evaluate(n => {
    const {x,y} = new DOMPoint(0,0).matrixTransform(n.getScreenCTM());
    return {x,y};
  });
  // The mobile shortcut keeps a full touch target outside the character.
  for (const [width,height] of [[390,844],[400,650],[844,390],[768,800]]) {
    await page.setViewportSize({width,height});
    await tick(240);
    const picker = dog.getByRole('button',{name:/Change practice buddy/});
    const target = await picker.boundingBox();
    const art = await dog.locator('svg').first().boundingBox();
    assert.ok(target.width>=44 && target.height>=44 && target.x+target.width<=width);
    assert.ok(target.x>=art.x+art.width-0.5 || target.y+target.height<=art.y+0.5, 'Keep picker beside or above the moving dog at '+width);
  }
  await page.setViewportSize({width:1366,height:650});
  await tick(240);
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
  await tick(theme === 'classic' ? 900 : 500);
  assert.equal((await state()).paw,seated.paw);
  const smile = await state();
  assert.ok(await dog.evaluate((node,original) => node === original,mounted));
  await nextTreat(); await tick(180);
  await change(other); await tick(180);
  const contact = await state();
  assert.ok(contact.open);
  const contactOrigin = 'translate(0 0)';
  const mouth = await dog.locator(other === 'classic' ? 'g[id$="-treat"]' : '[id$="-bite-point"]').evaluate(gesture => {
    const {x,y} = new DOMPoint().matrixTransform(gesture.getScreenCTM());
    return {x,y};
  });
  // Hit-test the visible jaw path, independently of the renderer's shared
  // destination. A correct transform on the bone alone can hide a misplaced face.
  async function atMouth() {
    const result = await dog.evaluate(node => {
      // His lips are already closing on the treat, so its center can sit a little past the lip line. The slack is
      // much smaller than the treat, in the drawing's own units.
      const held = (path,x,y,slack) => [0,slack,-slack].some(dy => path.isPointInFill(new DOMPoint(x,y+dy)));
      const classic = document.documentElement.dataset.theme === 'classic';
      if (classic || ['Trooper','Percy','Daisy'].includes(node.dataset.buddy)) {
        const center = new DOMPoint().matrixTransform(node.querySelector('.treat > g').getScreenCTM());
        return {dog:node.dataset.buddy,inside:[...node.querySelectorAll('[id$="-jaw"] path')].some(path => {
          if (!path.checkVisibility()) return false;
          const {x,y} = center.matrixTransform(path.getScreenCTM().inverse());
          return held(path,x,y,6);
        })};
      }
      const uno = node.dataset.buddy === 'Uno';
      const jaw = node.querySelector(uno
        ? '[id$="-mouth"] > path'
        : '[id$="-Muzzle-and-jaw-Mouth"]');
      const center = new DOMPoint().matrixTransform(node.querySelector('.treat > g').getScreenCTM());
      const p = center.matrixTransform(jaw.getScreenCTM().inverse());
      return {inside:jaw.checkVisibility() && held(jaw,p.x,p.y,node.dataset.buddy==='Uno' ? 14 : 0), dog:node.dataset.buddy,x:p.x,y:p.y};
    });
    assert.ok(result.inside,JSON.stringify(result));
  }
  await atMouth();
  const center = await bone();
  assert.ok(Math.hypot(center.x-mouth.x,center.y-mouth.y)<1,'bone at muzzle');
  await tick(91);
  assert.equal((await state()).pose,'happy');
  await tick(500);
  const recovered=await state();
  // Storybook Uno keeps the biscuit he caught until he has finished it.
  if (other === 'classic') assert.equal(recovered.treat,null);
  else {
    assert.ok(recovered.treat,'he is still chewing');
    await tick(3200);
    assert.equal((await state()).treat,null,'he finishes the biscuit');
    assert.equal((await state()).pose,'happy');
  }
  // The happy mouth is open. Compare the exact recovered smile after
  // a full catch to the same pose after a cancelled reward.
  assert.notEqual(recovered.jaw,contact.jaw);
  await change(theme);
  await tick(3200);
  const restored=await state();
  for (const part of ['jaw','tongue','paw','gaze']) assert.equal(restored[part],smile[part],part);
  await nextTreat(); await tick(100);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(endpoint => document.querySelector('.practice-companion .treat').getAttribute('transform').startsWith(endpoint),contactOrigin,{polling:20,timeout:1500});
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
  const flat = async () => await page.locator('html').getAttribute('data-theme') === 'classic';
  const expression = () => dog.evaluate(node => document.documentElement.dataset.theme==='classic' ? {
    jaw:[...node.querySelectorAll('g[id$="-jaw"],g[id$="-muzzle"],[id$="-open"]')].map(part=>part.outerHTML).join(),
    gaze:[...node.querySelectorAll('g[id$="-near-eye"],g[id$="-far-eye"]')].map(eye=>eye.outerHTML),
  } : node.dataset.buddy==='Ollie' ? {
    jaw:node.querySelector('[id$="-Muzzle-and-jaw-Mouth"]').getAttribute('d'),
    gaze:[...node.querySelectorAll('[id$="-pupil"]')].map(eye=>eye.getAttribute('d')),
  } : {
    jaw:[...node.querySelectorAll('[id$="-jaw"] path')].map(path=>path.getAttribute('d')).join(),
    gaze:[...node.querySelectorAll('[id$="-gaze-near"],[id$="-gaze-far"],[id*="-gaze-eye-"]')].map(eye=>eye.getAttribute('transform')),
  });
  const checkOllieMouth = async open => {
    const mouths=dog.locator('.buddy-face [id$="-Muzzle-and-jaw-Mouth"]');
    assert.equal(await mouths.count(),1);
    assert.equal((await mouths.getAttribute('d')).endsWith('Z'),open,theme+' jaw aperture');
  };
  const percyArm = () => dog.evaluate(node => {
    // Storybook Percy's foreleg hangs from his ribcage. tests/percy-story.test.mjs follows its joints.
    const drawn = node.querySelector('[id$="-far-back-place"], g[id$="-far-foreleg"]');
    return { attached:true, shoulder:[], toes:drawn.getBoundingClientRect().bottom };
  });
  for (const buddy of ['Percy','Trooper','Daisy','Ollie','Squirrels']) {
    // On the fifth switch this uninterrupted streak goes from 69 to 87.
    // NotesProgress spaces those two rewards 18 correct answers apart.
    await nextTreat(18); await tick(130);
    const point = await bone();
    await choose(buddy);
    const switched = await bone();
    assert.ok(Math.hypot(switched.x-point.x,switched.y-point.y)<1,buddy+' switch moved the treat');
    if (buddy === 'Squirrels') {
      // Contact is between the two raised paws, not at either mouth.
      await tick(245);
      await atPaws(dog);
      await tick(90);
      assert.equal(await dog.getAttribute('data-pose'),'happy');
      await tick(1200);
      assert.equal(await dog.locator('.treat').isVisible(),false);
      assert.equal(await dog.locator('svg').getAttribute('data-pair-act'),'delight');
      await choose('Uno');
      continue;
    }
    const tracking = await expression();
    assert.equal(tracking.gaze.length,2);
    await tick(230);
    await atMouth();
    const catching = await expression();
    if (buddy==='Ollie' && !await flat()) await checkOllieMouth(true);
    const raised = buddy==='Percy' && await percyArm();
    assert.notEqual(catching.jaw,tracking.jaw);
    for (const [index,eye] of catching.gaze.entries()) assert.notEqual(eye,tracking.gaze[index]);
    await tick(91);
    assert.equal(await dog.getAttribute('data-pose'),'happy');
    await tick(500);
    const recovered = await expression();
    if (buddy==='Ollie' && !await flat()) {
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
      assert.ok(raised.toes < lowered.toes,'Percy lowers his paw after the catch');
    }
    assert.notEqual(recovered.jaw,catching.jaw);
    assert.notDeepEqual(recovered.gaze,catching.gaze);
    // Storybook Trooper crunches his ice cube before it is gone, and Percy and Daisy their biscuits.
    if (buddy!=='Ollie' && !await flat()) await tick(3200);
    assert.equal(await dog.locator('.treat').isVisible(),false);
    await choose('Uno');
  }
  // The early look and nod milestones belong to both heads. Start a fresh first round.
  const pair = await browser.newPage({ viewport: { width: 1366, height: 650 }, reducedMotion: 'no-preference' });
  pair.on('pageerror', error => errors.push(error.message));
  await pair.addInitScript(({ data, theme }) => {
    localStorage.setItem('tunotes:data:v1', JSON.stringify(data));
    localStorage.setItem('tuno.buddy.v1', 'Squirrels');
    localStorage.setItem('tuno.theme.v1', theme);
  }, { data, theme });
  const pairStart = Date.now();
  await pair.clock.install({ time: pairStart });
  await pair.clock.pauseAt(pairStart + 1000);
  await pair.goto(new URL('/notes/', host.url).href);
  await pair.getByRole('button', { name: 'Start Practice', exact: true }).click();
  const heads = pair.locator('.practice-companion .notes-dog [data-part=head] > .notes-gesture');
  await pair.clock.runFor(700);
  for (let i = 1; i <= 5; i++) {
    await pair.keyboard.press('e');
    if (i === 2) assert.deepEqual(await heads.evaluateAll(nodes => nodes.map(n => n.style.rotate)), ['-8deg', '-8deg']);
    if (i === 5) assert.deepEqual(await heads.evaluateAll(nodes => nodes.map(n =>
      n.getAnimations().some(a => a.effect.getTiming().duration === 260))), [true, true]);
    await pair.clock.runFor(90);
  }

  await openIntro(pair, host.url, 'treble-spaces');
  const intro = pair.locator('.note-preview .notes-dog');
  await pair.clock.runFor(4 * 1500 - 100);
  // Make the launch sensitive to measuring in either head's space.
  assert.equal(await intro.locator('.notes-gesture').evaluateAll(nodes => {
    for (const n of nodes) { n.style.transition = 'none'; n.style.rotate = '-18deg'; }
    return nodes.length;
  }), 2);
  await pair.clock.runFor(100 + 730);
  await atPaws(intro, true);
  await pair.context().close();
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
