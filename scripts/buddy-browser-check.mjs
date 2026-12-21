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
const ids = ['Uno','Percy','Trooper','Daisy','Ollie'];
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
  await page.goto(url('/notes/'));
  const toggle = page.locator('.theme-toggle');
  const group = page.locator('.buddy-picker');
  await toggle.click();
  assert.equal(await group.locator('[aria-pressed=true]').textContent(),'Uno');
  await group.locator('button').first().press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>localStorage.getItem('tuno.buddy.v1')),'Percy');
  await page.reload();
  const peer = await context.newPage();
  await peer.goto(url('/tempo/'));
  assert.equal(await peer.locator('.pulse-dog').getAttribute('data-buddy'),'Percy');
  await peer.getByRole('button',{name:'Start metronome',exact:true}).first().click();
  // The tail must overlap real coat geometry, even on the narrowest dog.
  // Sample in screen space so the artwork's nested transforms are included.
  for (const theme of ['sunny','classic']) {
    await peer.locator('.theme-toggle').click();
    await peer.locator('[data-choice='+theme+']').click();
    const shapes = new Set();
    for (const id of ids.slice(1)) {
      await pick(peer,id);
      const path = await peer.locator('.pulse-dog .buddy-tail').evaluate(async joint => {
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

    // Ollie's curled tip used to emerge beside the cheek as the tail flipped.
    // Check the whole outline in the 344-unit metronome view on both swings.
    assert.equal(await peer.locator('.pulse-dog').getAttribute('data-buddy'),'Ollie');
    const bodyButton = peer.locator('.pet-body');
    await bodyButton.press('Enter');
    await peer.locator('.pet-tempo[data-tail-motion=sides] .buddy-tail').evaluate(async joint => {
      const path = joint.querySelector('path');
      const length = path.getTotalLength();
      const outline = Array.from({length:100}, (_,i)=>path.getPointAtLength(length*i/100));
      const sides = new Set();
      let crossed = false;
      for (const start = performance.now(); performance.now()-start < 2500;) {
        await new Promise(requestAnimationFrame);
        const matrix = joint.ownerSVGElement.getScreenCTM().inverse().multiply(joint.getScreenCTM());
        const points = outline.map(point=>point.matrixTransform(matrix));
        if (points.some(p=>p.y<100)) throw Error('Ollie tail reaches head height');
        if (points.some(p=>p.x<60)) sides.add('left');
        if (points.some(p=>p.x>260)) sides.add('right');
        if (points.every(p=>p.x>120 && p.x<200)) crossed = true;
        if (crossed && sides.size===2) return;
      }
      throw Error('Expected a full horizontal wag with a tucked crossover');
    });
    await bodyButton.press('Enter'); // Green edges
    await bodyButton.press('Enter'); // Vertical wag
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
        assert.equal(await dog.locator('.buddy-face').count(),id==='Uno'?0:1);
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
  await page.locator('.result-uno:visible').first().evaluate(img=>img.decode());
  assert.match(await page.locator('.result-uno:visible').first().getAttribute('alt'),/Trooper/);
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
  }
  await pick(page,'Ollie');
  await prepareOfflineContext(context,host.url);
  await page.reload();
  await page.getByRole('button',{name:'Wake Ollie!'}).waitFor({state:'attached'});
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
