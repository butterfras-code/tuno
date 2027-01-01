import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild, prepareOfflineContext } from './test-host.mjs';
import { choosePreset, startPractice, readyForAnswer } from './notes-setup-helpers.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium,firefox})[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/buddies-'+engine;
await mkdir(out,{recursive:true});
const url = path => new URL(path,host.url).href;
const ids = ['Uno','Percy','Trooper','Daisy','Squirrels','Ollie'];
const errors = [];
const pick = async (page,id,control='.theme-toggle') => {
  await page.locator(control).first().click();
  await page.locator('.buddy-picker [data-buddy='+id+']').click();
};
try {
  const context = await browser.newContext({ viewport:{width:1366,height:650} });
  context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  // Compare pixels, since SVG ids can change between mounts of the same pose.
  const homeArt = async () => {
    // The tutorials keep their squirrel.
    const art = page.locator('.shell-bar .display-art, .story img, .resource-card img:not(.tutorial-art)');
    await art.nth(10).waitFor({state:'attached'});
    return art.evaluateAll(async images =>
      Promise.all(images.map(async image => {
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 48;
        canvas.getContext('2d').drawImage(image, 0, 0, 48, 48);
        const pixels = canvas.getContext('2d').getImageData(0, 0, 48, 48).data;
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))).join('-');
      })));
  };
  await page.goto(url('/'));
  for (const theme of ['sunny', 'classic']) {
    await page.locator('.theme-toggle').click();
    await page.locator('[data-choice='+theme+']').click();
    const uno = await homeArt();
    assert.equal(uno.length, 11);
    for (const id of ids.slice(1)) {
      await pick(page, id);
      const chosen = await homeArt();
      assert.equal(chosen.length, uno.length);
      chosen.forEach((image, i) => assert(image !== uno[i], theme+' '+id+' home image '+i+' still shows Uno'));
    }
    await pick(page, 'Uno');
    assert.deepEqual(await homeArt(), uno);
  }
  await pick(page, 'Squirrels');
  const saved = await homeArt();
  await page.reload();
  assert.deepEqual(await homeArt(), saved);
  await page.locator('.story[href="/notes/"]').click();
  await page.locator('.shell-home').click();
  assert.deepEqual(await homeArt(), saved);
  for (const {id, viewport} of viewportProfiles) {
    await page.setViewportSize(viewport);
    await reviewScreenshot(page, {path:out+'/home-'+id+'.png', fullPage:true});
  }
  await page.setViewportSize({width:1366,height:650});
  await pick(page, 'Uno');
  await page.locator('.theme-toggle').click();
  await page.locator('.appearance-picker input[type=checkbox]').check();
  await page.keyboard.press('Escape');
  await page.goto(url('/notes/'));
  const toggle = page.locator('.theme-toggle');
  const group = page.locator('.buddy-picker');
  await toggle.click();
  assert.deepEqual(await group.locator('button').allTextContents(), ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels']);
  assert.equal(await group.locator('[aria-pressed=true]').textContent(),'Uno');
  await group.locator('button').first().press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tuno.buddy.v1')),'Percy');
  await page.reload();
  const peer = await context.newPage();
  await peer.goto(url('/tempo/'));
  assert.equal(await peer.locator('.pulse-dog').getAttribute('data-buddy'),'Percy');
  await peer.getByRole('button',{name:'Start metronome',exact:true}).first().click();
  // Tails rest until the first beat sounds, which can take a moment. The side changes when it ends.
  await peer.locator('.pet-tempo[data-beat=right]').waitFor();
  // The tail must overlap real coat geometry, even on the narrowest dog.
  // Sample in screen space so the artwork's nested transforms are included.
  for (const theme of ['sunny','classic']) {
    await peer.locator('.theme-toggle').click();
    await peer.locator('[data-choice='+theme+']').click();
    const catMotion = async joint=>{
      const root=joint.ownerSVGElement;
      const tip=joint.querySelector('[id$="-Tip"]');
      const contacts=[...root.querySelectorAll('[id$="-Paw"],[id$="-haunch"]')];
      if(contacts.length!==4)throw Error('Missing grounded contacts');
      const planted=()=>contacts.map(n=>JSON.stringify(n.getBBox())+n.getAttribute('transform')).join();
      const ref=planted(),coords=[];
      for(const start=performance.now();performance.now()-start<1200;){
        await new Promise(requestAnimationFrame);
        const b=tip.getBBox();
        if(b.y<250 || b.y+b.height>475 || b.x+b.width>460)throw Error('Tail escaped seated region');
        if(ref!==planted())throw Error('Feet or pelvis shifted on beat');
        coords.push([b.x,b.y]);
      }
      const ranges=[0,1].map(i=>Math.max(...coords.map(p=>p[i]))-Math.min(...coords.map(p=>p[i])));
      if(Math.max(...ranges)<10)throw Error('No visible Ollie beat '+ranges);
      return tip.getAttribute('d');
    };
    const shapes = new Set();
    for (const id of ids.slice(1)) {
      await pick(peer,id);
      if (id === 'Squirrels') {
        const pair = peer.locator('.pulse-dog > svg');
        const scene = theme === 'classic' ? 'squirrels/classic-beat' : 'squirrels/beat';
        assert.equal(await pair.getAttribute('data-drawing'), scene);
        // The pair share one pulse. Both actors must actually move on the playing surface.
        const motion = await pair.evaluate(async svg => {
          const actors = ['steph','carl'].map(name => svg.querySelector(`[data-squirrel="${name}"]`));
          const frames = actors.map(() => new Set());
          const headTap = svg.closest('.pet-tempo').querySelector('.pet-head');
          for (let start = performance.now(); performance.now() - start < 1050;) {
            await new Promise(requestAnimationFrame);
            const tap = headTap.getBoundingClientRect();
            actors.forEach((actor, i) => {
              frames[i].add(actor.querySelector('[data-part=tail] path').getAttribute('d'));
              const head = actor.querySelector('[data-part=head]').getBoundingClientRect();
              const x = head.left + head.width / 2, y = head.top + head.height / 2;
              if (x < tap.left || x > tap.right || y < tap.top || y > tap.bottom)
                throw Error(actor.dataset.squirrel + ' moved out of the tap target');
            });
          }
          return frames.map(set => set.size);
        });
        assert.ok(motion.every(n => n > 2), 'both performers follow the beat: ' + motion);
        shapes.add(scene);
        continue;
      }
      if (theme==='classic') {
        // One live drawing each. Only the tail keeps the beat, from the same place on the body.
        shapes.add(await peer.locator('.pulse-dog > svg').evaluate(async svg => {
          const part = name => svg.querySelector('g[id$="-'+name+'"]');
          const tail = part('tail'), body = part('torso'), feet = ['near-hind-leg','near-foreleg'].map(part);
          const planted = () => feet.map(foot => Math.round(foot.getBoundingClientRect().bottom)).join();
          const reference = planted(), boxes = [];
          for (const start = performance.now(); performance.now()-start < 850;) {
            await new Promise(requestAnimationFrame);
            if (planted()!==reference) throw Error('Moved off the seat');
            const t = tail.getBoundingClientRect(), b = body.getBoundingClientRect();
            if (t.left > b.right+2) throw Error('Tail came away from the body');
            boxes.push([t.top,t.right]);
          }
          const range = Math.max(...[0,1].map(i => Math.max(...boxes.map(b=>b[i]))-Math.min(...boxes.map(b=>b[i]))));
          if (range < svg.getBoundingClientRect().height*.08) throw Error('No visible beat excursion '+range);
          return svg.dataset.drawing;
        }));
        continue;
      }
      if (['Trooper','Daisy'].includes(id)) {
        // Storybook Trooper and Daisy are live drawings. The tail swings while the seat stays put.
        shapes.add(await peer.locator('.pulse-dog > svg').evaluate(async svg => {
          const part = (...names) => names.map(name => svg.querySelector('g[id$="-'+name+'"]')).find(Boolean);
          const tail = part('beat-tail','tail'), tips = [];
          const planted = () => { const b = part('haunch-near','hind-near').getBoundingClientRect(); return b.bottom; };
          const reference = planted();
          // Her muzzle hangs over the front of her chest. A page rule once pushed her whole head back off her neck.
          const jaw = part('jaw')?.getBoundingClientRect(), chest = part('torso','body').getBoundingClientRect();
          if (svg.dataset.drawing === 'daisy/beat' && (jaw.x+jaw.width/2-chest.x)/chest.width > .3) throw Error('Head came off the neck');
          for (const start = performance.now(); performance.now()-start < 850;) {
            await new Promise(requestAnimationFrame);
            if (Math.abs(planted()-reference)>1) throw Error('Moved off the seat');
            const t = tail.getBoundingClientRect(), b = part('torso','body').getBoundingClientRect();
            if (t.left > b.right) throw Error('Tail came away from the body');
            tips.push(t.top);
          }
          if (Math.max(...tips)-Math.min(...tips) < svg.getBoundingClientRect().height*.1) throw Error('No visible beat excursion');
          return svg.dataset.drawing;
        }));
        continue;
      }
      const path = await peer.locator('.pulse-dog .buddy-tail').evaluate(id==='Ollie'?catMotion:async joint => {
        const outline = joint.querySelector('path');
        const body = joint.ownerSVGElement.querySelector('[id$="-near-haunch"] > path') ?? joint.ownerSVGElement.querySelector('[id$="-haunches"] > path, [id$="-chest-and-back"] > path');
        const articulated = joint.hasAttribute('data-pivot');
        const contacts = articulated ? ['near-haunch','far-haunch','paw-left','paw-right','contact']
          .map(key=>joint.ownerSVGElement.querySelector('[id$="-expectant-'+key+'"]')) : [];
        const planted = () => JSON.stringify(contacts.map(node=>node.getBoundingClientRect()));
        const reference = planted();
        const root = articulated ? new DOMPoint(367,697) : new DOMPoint(16,0);
        if (!outline.isPointInFill(root)) throw Error('Tail has no solid base');
        const bounds = outline.getBBox();
        const tip = new DOMPoint(bounds.x + bounds.width,0);
        const tips = [];
        for (const start = performance.now(); performance.now()-start < 850;) {
          await new Promise(requestAnimationFrame);
          if (articulated && planted()!==reference) throw Error('Percy shifted during the wag');
          const matrix = joint.getScreenCTM();
          const point = root.matrixTransform(matrix).matrixTransform(body.getScreenCTM().inverse());
          if (!body.isPointInFill(point)) throw Error('Tail root outside '+body.parentElement.id);
          // Percy's outline bends in place. Sample its rounded cap after the 32 links.
          const end = articulated ? outline.getPointAtLength(295) : tip;
          tips.push(end.matrixTransform(matrix).y);
        }
        if (Math.max(...tips)-Math.min(...tips)<joint.ownerSVGElement.getBoundingClientRect().height*.12)
          throw Error('No visible beat excursion');
        return outline.getAttribute('d');
      });
      shapes.add(path);
    }
    assert.equal(shapes.size,ids.length-1,'Each buddy has its own tail silhouette');

    if (theme==='classic') continue;
    // Ollie tucks his tail aside and alternates his paws.
    const bodyButton = peer.locator('.pet-body');
    await bodyButton.press('Enter');
    await peer.locator('.pet-tempo[data-tail-motion=sides] .buddy-tail').evaluate(async tail => {
      const paws = [...tail.ownerSVGElement.querySelectorAll('[id$="-Paw"]')];
      const heights = [];
      for (const start = performance.now(); performance.now() - start < 1600;) {
        await new Promise(requestAnimationFrame);
        heights.push(paws[0].getBoundingClientRect().bottom - paws[1].getBoundingClientRect().bottom);
      }
      if (Math.min(...heights) >= 0 || Math.max(...heights) <= 0) throw Error('Ollie did not alternate paws');
    });
    await bodyButton.press('Enter'); // Green edges
    await bodyButton.press('Enter'); // Vertical wag
    // Stopping must leave the same seated rig in place for tap tempo.
    const idleCat = peer.locator('.pulse-dog > svg[data-ollie='+(theme==='classic'?'Classic':'Storybook')+']');
    const playingCat = await idleCat.elementHandle();
    await peer.getByRole('button',{name:'Stop metronome',exact:true}).first().click();
    await peer.locator('.pulse-dog:not(.uno-playing) > svg[data-ollie]').waitFor();
    assert(await playingCat.evaluate(svg=>svg.isConnected && !!svg.querySelector('.buddy-tail')));
    await peer.getByRole('button',{name:'Start metronome',exact:true}).first().click();
    await peer.locator('.pulse-dog.uno-playing > svg[data-ollie]').waitFor();
  }
  await pick(peer,'Percy');
  await peer.locator('.theme-toggle').click();
  await peer.locator('[data-choice=sunny]').click();
  // Tune and UnoMet coexist. Paint and clip references must stay local to
  // each instance, including the eyes of the hidden practice companion.
  await peer.evaluate(()=>{
    const roots = document.querySelectorAll('.buddy-beat,.pitch-dog > svg');
    if(roots.length!==2)throw Error('Expected both Percy drawings');
    const ids = new Set();
    for(const svg of roots){
      for(const node of svg.querySelectorAll('[id]')){
        if(ids.has(node.id))throw Error('Duplicate SVG id '+node.id);
        ids.add(node.id);
      }
      for(const [,id] of svg.outerHTML.matchAll(/url\(#([^)]+)\)/g)){
        if(!svg.getElementById(id))throw Error('Missing local reference '+id);
      }
    }
  });
  await choosePreset(page,'treble-lines-and-spaces');
  await startPractice(page);
  const dog = page.locator('.practice-companion .notes-dog');
  const shortcut = '.practice-companion .change-buddy';
  const head = page.locator('.practice-play .notehead').first();
  const score = page.locator('#practice-counts');
  for(let i=0;i<10;i++){
    await readyForAnswer(page);
    const y = Number((await head.getAttribute('transform')).match(/translate\(\S+ (\d+)/)[1]);
    await page.keyboard.press('EFGABCDEF'[(140-y)/10]);
    await page.waitForFunction(n=>document.querySelector('#practice-counts').textContent.startsWith(n+' correct'),i+1);
    if(i!==3)continue;
    await readyForAnswer(page);
    const state = async()=>[await head.getAttribute('transform'),await score.textContent()];
    const before = await state();
    const original = await dog.elementHandle();
    for(const theme of ['sunny','under','wonderland','classic']){
      await page.locator(shortcut).click();
      await page.locator('[data-choice='+theme+']').click();
      for(const id of ids){
        await pick(page,id,shortcut);
        assert.equal(await dog.getAttribute('data-buddy'),id);
        assert.equal(await dog.locator('.buddy-face').count(),id==='Ollie'&&theme!=='classic'?1:0);
        assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
        assert.deepEqual(await state(),before);
        assert(await original.evaluate(node=>node.isConnected));
      }
    }
    await peer.locator('.pulse-dog[data-buddy=Ollie]').waitFor();
    await pick(peer,'Trooper');
    await peer.getByRole('button',{name:'Stop metronome',exact:true}).first().click();
    await dog.and(page.locator('[data-buddy=Trooper]')).waitFor();
  }
  await dog.and(page.locator('[data-pose=catch]')).waitFor();
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  // Percy always pulls the rope. The underlying reward still follows the chosen buddy.
  const rope = page.locator('.tug-outro[open]');
  if (await rope.isVisible()) await rope.locator('svg[aria-label="Percy pulling the rope"]').waitFor();
  const reward = page.locator(await rope.isVisible() ? '.practice-results .result-uno' : '.result-uno:visible').first();
  await reward.evaluate(img=>img.decode());
  assert.match(await reward.getAttribute('alt'),/Trooper/);
  await page.goto(url('/tone/'));
  assert.equal(await page.locator('.tone-friend').getAttribute('data-buddy'),'Trooper');
  await page.goto(url('/rhythm/'));
  await page.locator('.rhythm-drummer[data-buddy=Trooper]').first().waitFor({state:'attached'});
  await page.goto(url('/tune/'));
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const {id,viewport} of [...viewportProfiles,{id:'desktop',viewport:{width:1440,height:900}}]){
    await page.setViewportSize(viewport);
    await toggle.click();
    const picker=page.locator('.appearance-picker');
    // The pictures load when the panel first opens.
    await page.waitForFunction(()=>[...document.querySelectorAll('.appearance-picker[open] img')].every(img=>img.getAttribute('src')));
    await group.locator('img').evaluateAll(items=>Promise.all(items.map(img=>img.decode())));
    assert(await picker.evaluate(d=>d.scrollWidth<=d.clientWidth+1),id);
    await reviewScreenshot(page, {path:out+'/'+id+'.png'});
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({width:390,height:844});
  for (const id of ids) {
    await pick(page,id);
    assert.equal(await page.locator('.pitch-dog').getAttribute('data-buddy'),id);
    await page.getByRole('button',{name:'Wake '+id+'!'}).waitFor();
    if (id === 'Squirrels') {
      assert.equal(await page.evaluate(() => localStorage.getItem('tuno.buddy.v1')), id);
      await page.reload();
      await page.getByRole('button',{name:'Wake Squirrels!'}).waitFor();
      assert.equal(await page.locator('.pitch-dog[data-buddy=Squirrels] [data-squirrel]').count(), 2);
      for (const width of [320, 360, 400, 390]) {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForFunction(() => {
          const labels = [...document.querySelectorAll('.tuner-back text')].filter(n => n.textContent.startsWith('50 '));
          const tails = [...document.querySelectorAll('.pitch-dog [data-part=tail]')];
          return labels.length === 2 && tails.length === 2 && labels.every(label => {
            const a = label.getBoundingClientRect();
            return tails.every(tail => {
              const b = tail.getBoundingClientRect();
              return a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left;
            });
          });
        });
        const clipped = await page.locator('.tuner-options button').evaluateAll(nodes =>
          nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.textContent));
        assert.deepEqual(clipped, [], `${width}: full tuner labels`);
      }
    }
  }
  await pick(page,'Ollie');
  // Exercise the visible sleeper, not the seated SVG hidden behind it.
  const nap = page.locator('.pitch-dog[data-buddy=Ollie][data-pose=sleep] > img');
  const checkNap = async family => {
    if (family==='Classic') {
      // One live drawing, asleep or awake.
      const cat = page.locator('.pitch-dog[data-buddy=Ollie][data-pose=sleep] > svg[data-drawing="ollie/classic"]');
      await cat.waitFor();
      return;
    }
    await nap.waitFor();
    await nap.evaluate(async (img,family)=>{
      await img.decode();
      const source = decodeURIComponent(img.src.slice(img.src.indexOf(',')+1));
      const svg = new DOMParser().parseFromString(source,'image/svg+xml');
      if(svg.documentElement.dataset.ollie!==family || !svg.querySelector('#Chin-rest [id$="-Head-Skull-Face"]'))
        throw Error('Wrong Ollie sleeping portrait for '+family);
      const pupils = svg.querySelectorAll('[id$="-pupil"]');
      if(pupils.length!==2 || [...pupils].some(p=>p.getAttribute('opacity')!=='0'))
        throw Error('Ollie should have both eyes closed');
      for(const [,id] of svg.documentElement.outerHTML.matchAll(/url\(#([^)]+)\)/g))
        if(!svg.getElementById(id))throw Error('Missing sleep paint '+id);
    },family);
  };
  // A fresh silent stream on each wake keeps the tuner listening without
  // depending on microphone permissions or triggering a reward.
  await page.evaluate(()=>{
    const audio = new AudioContext();
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{
      configurable:true, value:async()=>{await audio.resume();return audio.createMediaStreamDestination().stream}
    });
  });
  for(const theme of ['sunny','classic']){
    await toggle.click();
    await page.locator('[data-choice='+theme+']').click();
    const family = theme==='classic'?'Classic':'Storybook';
    await checkNap(family);
    await reviewScreenshot(page,{path:out+'/ollie-sleep-'+theme+'.png'});
    await page.getByRole('button',{name:'Wake Ollie!'}).click();
    await page.locator(theme==='classic'?'.pitch-dog[data-pose=rest] svg[data-drawing="ollie/classic"]':'.pitch-dog[data-pose=rest] .buddy-face [id$="-Storybook-Head"]').waitFor();
    await page.getByRole('button',{name:'Stop listening',exact:true}).first().click();
    await checkNap(family);
  }
  await prepareOfflineContext(context,host.url);
  await page.reload();
  await page.getByRole('button',{name:'Wake Ollie!'}).waitFor({state:'attached'});
  await checkNap('Classic');
  await pick(page,'Daisy');
  assert.equal(await page.locator('.pitch-dog').getAttribute('data-buddy'),'Daisy');
  await context.setOffline(false);
  await page.evaluate(()=>localStorage.setItem('tuno.buddy.v1','obsolete'));
  await page.reload();
  assert.equal(await page.locator('.pitch-dog').getAttribute('data-buddy'),'Uno');
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}}));
  await page.reload();
  await pick(page,'Percy');
  assert.equal(await page.locator('.pitch-dog').getAttribute('data-buddy'),'Percy');
  assert.deepEqual(errors,[]);
  console.log(engine,'buddy choices, active practice, reward, tabs, offline and storage fallback passed');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
