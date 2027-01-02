import { tooSmallToPair } from '../src/apps/tunotes/engine/multiplayer.ts';
import { startRound, startPractice, configureMultiplayerNotes, openIntro } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { viewportModes } from './verification-browser.mjs';

const section = process.argv[2];
assert.ok(!section || section === 'display' || viewportModes.includes(section), 'Unknown notes viewport section');
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium,firefox})[engine].launch();
const host = await hostBuild();
await mkdir('dist/validation',{recursive:true});
const button = (page,name) => page.getByRole('button',{name,exact:true});
async function check(page,label) {
  await page.clock.runFor(100);
  // Fullscreen window resizing is asynchronous, especially in Firefox. Wait
  // for the fitter's next layout before inspecting individual controls.
  await page.waitForFunction(() => {
    const stage=document.querySelector('.play-stage'), viewport=document.querySelector('.play-viewport');
    if (!stage || !viewport) return false;
    const s=stage.getBoundingClientRect(), v=viewport.getBoundingClientRect();
    return Math.abs(s.width-v.width)<1 && Math.abs(s.bottom-v.bottom)<1;
  },undefined,{timeout:3000});
  const geometry = await page.evaluate(() => {
    const visible = node => node.getClientRects().length && !node.closest('[hidden]');
    const stage = document.querySelector('.play-stage');
    const targets = [...document.querySelector('.play-viewport').querySelectorAll('.answer, .staff-panel, button')].filter(visible);
    const failures = [];
    for (const scene of stage.querySelectorAll('.challenge-scene:is([data-phase=ready],[data-phase=paused])')) {
      const dog = scene.querySelector('.challenge-dog .uno');
      if (!dog || !visible(dog)) continue;
      const buddy = dog.getBoundingClientRect();
      const cue = scene.querySelector('.challenge-cue').getBoundingClientRect();
      const rules = scene.querySelector('.challenge-interlude .muted').getBoundingClientRect();
      if (buddy.top < cue.bottom - 1 || buddy.bottom > rules.top + 1) failures.push('Challenge buddy overlaps instructions');
    }
    for (const cue of stage.querySelectorAll('.multiplayer-round--turns .multiplayer-panel:not([data-phase=ready]) .multiplayer-intro:not([hidden])')) {
      const dog = cue.nextElementSibling.getBoundingClientRect();
      if ((cue.getBoundingClientRect().bottom > dog.top && cue.getBoundingClientRect().left < dog.right - 1) || dog.bottom > innerHeight + 1) failures.push('Turn instructions overlap Uno or Uno is clipped');
    }
    for (const target of targets) {
      const r = target.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1) failures.push(`${target.className}: outside viewport`);
      for (let parent = target.parentElement; parent; parent = parent.parentElement) {
        const css = getComputedStyle(parent), p = parent.getBoundingClientRect();
        if (/(auto|scroll|hidden|clip)/.test(css.overflowY) && (r.top < p.top-1 || r.bottom > p.bottom+1)) failures.push(`${target.className}: clipped vertically by ${parent.className}`);
        if (/(auto|scroll|hidden|clip)/.test(css.overflowX) && (r.left < p.left-1 || r.right > p.right+1)) failures.push(`${target.className}: clipped horizontally by ${parent.className}`);
      }
    }
    const panels = [...stage.querySelectorAll('.multiplayer-panel,.practice-play')].filter(visible);
    return {failures,answers: targets.filter(n=>n.matches('.answer')).length,
      scroll: panels.map(n=>({height:n.clientHeight,content:n.scrollHeight})),
      page: [document.documentElement.scrollWidth,document.documentElement.scrollHeight],viewport:[innerWidth,innerHeight]};
  });
  assert.deepEqual(geometry.failures,[],`${label}: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.page[0]<=geometry.viewport[0]+1 && geometry.page[1]<=geometry.viewport[1]+1,`${label}: page scrolls`);
  for (const panel of geometry.scroll) assert.ok(panel.content<=panel.height+1,`${label}: play content overflows ${JSON.stringify(panel)}`);
  return geometry;
}
try {
  // 2560×1440 is the CSS viewport of a fullscreen 4K display at 150% zoom.
  const sizes = new Map([...viewportProfiles.map(({ viewport }) => [viewport.width, viewport.height]),
    [3840,2160],[2560,1440],[1920,1080],[1184,1104],[1366,768],[1024,768],[960,600],[390,844],[844,390]]
    .map(size => [size.join('x'), size]));
  // Start a new game at each primary size and at the two phone extremes.
  // Keep playing the same round through the other sizes, so every layout
  // must still accept an answer on each panel and support pause and resume.
  const groups = new Map(['1920x1080','1366x650','390x844','400x650','320x568','844x390']
    .map(key => [key, [sizes.get(key)]]));
  for (const [key, size] of sizes) {
    if (groups.has(key)) continue;
    const [w,h] = size;
    const start = w >= 1920 ? '1920x1080' : w > h ? '1366x650' : w >= 400 ? '400x650' : '390x844';
    groups.get(start).push(size);
  }
  for (const group of groups.values()) {
    const [width,height] = group[0];
    for (const mode of viewportModes) {
      if (section && section !== mode) continue;
      const page = await browser.newPage({viewport:{width,height},hasTouch:engine==='chromium'});
      const errors=[]; page.on('pageerror',error=>errors.push(error.message));
      await page.clock.install(); await page.goto(new URL('/notes/',host.url).href);
      await page.evaluate(()=>document.fonts.ready);
      if (mode === 'Practice') {
        await startPractice(page);
      } else if (mode === 'Challenge') {
        await button(page,'Challenge').click();await button(page,'Start Challenge').click();
      } else {
        await button(page,'Multi Player').click();
        await button(page,'Add player').click();await button(page.getByRole('dialog'),'Save').click();
        await configureMultiplayerNotes(page);
        assert.equal(await button(page,'Start round').isDisabled(),false);
        // A phone cannot start Side by Side, but a round that started on a larger screen must still fit there.
        const tooSmall = mode === 'Side by Side' && tooSmallToPair(width,height);
        if (tooSmall) {
          if (!await page.locator('.multiplayer-setup .tug-inline:visible').isVisible()) await button(page,'Start round').click();
          const choice = page.getByRole('group',{name:'Play Style',exact:true}).getByRole('button',{name:mode,exact:true});
          assert.equal(await choice.isDisabled(),true,`${width}×${height}: Side by Side needs a larger screen`);
          if (await button(page,'Cancel').isVisible()) await button(page,'Cancel').click();
          await page.setViewportSize({width:1366,height:768});
          await page.waitForFunction(() => innerWidth === 1366);
        }
        await startRound(page,mode);
        await page.locator('.multiplayer-round').waitFor();
        if (tooSmall) {
          await page.setViewportSize({width,height});
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        }
      }
      const labelAt = ([w,h]) => `${engine} ${w}×${h} ${mode}`;
      const resize = async ([width,height]) => {
        await page.setViewportSize({width,height});
        // Let the resize observer schedule its fit before advancing the page clock.
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      };
      if (mode !== 'Practice') {
        await check(page, labelAt(group[0]) + ' ready');
        for (const size of group.slice(1)) {
          await resize(size);
          await check(page, labelAt(size) + ' ready');
        }
        if (group.length > 1) await resize(group[0]);
      }
      if (mode==='Pass and Play') {
        const lane = page.locator('.multiplayer-panel');
        await page.clock.fastForward(65000);
        assert.equal(await lane.getAttribute('data-phase'),'ready');
        assert.equal(await lane.locator('.staff:visible, .multiplayer-cue:visible, .multiplayer-status:visible').count(),0);
        assert.equal(await lane.getByRole('button',{name:'I’m ready!'}).count(),1);
      }
      if (mode !== 'Practice') {
        await button(page, mode==='Pass and Play'?'I’m ready!':'Ready').click();
        // Inspect the playing layout once the countdown deadline has passed.
        await page.clock.fastForward(3000);
        await page.clock.runFor(100);
      }
      const lanes = page.locator('.multiplayer-panel');
      for (const [index, size] of group.entries()) {
        const [width,height] = size, label = labelAt(size);
        if (index) {
          await page.clock.fastForward(1500); // Finish the preceding answer's feedback.
          await resize(size);
        }
        assert.ok((await check(page,`${label} playing`)).answers>0,`${label}: answers displayed`);
        const conflicts = await page.evaluate(() => {
          const seen = new Set();
          const errors = [];
          for (const svg of document.querySelectorAll('.notes-dog > svg')) {
            const ids = new Set();
            for (const {id} of svg.querySelectorAll('[id]')) {
              if (seen.has(id)) errors.push('duplicate ' + id);
              seen.add(id);
              ids.add(id);
            }
            for (const part of svg.querySelectorAll('[fill],[stroke]')) {
              for (const attr of ['fill','stroke']) {
                const ref = part.getAttribute(attr)?.match(/^url\(#(.+)\)$/)?.[1];
                if (ref && !ids.has(ref)) errors.push('missing ' + ref);
              }
            }
          }
          return errors;
        });
        assert.deepEqual(conflicts, [], label + ': local character paint servers');
        if(width===1920 || width===390) await reviewScreenshot(page, {path:`dist/validation/viewport-${engine}-${width}-${mode.replaceAll(' ','-')}.png`});
        // Pointer targeting must still work through any fitting transform/rotation.
        if (mode !== 'Practice' && mode !== 'Challenge') {
          assert.equal(await lanes.count(), mode === 'Pass and Play' ? 1 : 2, label);
          for (const lane of await lanes.all()) {
            await lane.locator('.answer-natural').first().click();
            assert.match(await lane.locator('.muted').first().textContent(), new RegExp(`\\b${index+1} attempts`), label);
          }
        } else if (mode === 'Practice' && width === 844 && height === 390) {
          // A 100% score can wrap in Firefox. Exercise it on every run, regardless of the prompt.
          const transform = await page.locator('.practice-play .staff .notehead').first().getAttribute('transform');
          const y = Number(/translate\([^ ]+ ([^)]+)\)/.exec(transform)[1]);
          const letter = 'EFGABCDEF'[(140 - y) / 10]; // E4 through F5 on the default treble staff
          await page.locator('.answer-natural:visible').filter({hasText:new RegExp('^'+letter+'$')}).first().click();
          assert.match(await page.locator('#practice-counts').textContent(), /1 correct \/ 1 attempts · Accuracy 100%/);
        } else {await page.locator('.answer-natural:visible').first().click();}
        await check(page,`${label} feedback`);
        if (mode === 'Practice' && width === 844 && height === 390) {
          // Below 760px the phone companion rule must not pull the buddy over the input tabs.
          await page.setViewportSize({width:740,height:360});
          await check(page,'740×360 Practice feedback');
          const buddy = await page.locator('.practice-companion .change-buddy').boundingBox();
          const input = await page.locator('.practice-play .note-entry').boundingBox();
          assert.ok(buddy.x + buddy.width <= input.x,'Buddy stays in the staff column');
          await page.setViewportSize({width,height});
          await check(page,`${label} restored`);
        }
        await button(page,'Pause').click();await check(page,`${label} paused`);
        await button(page,'Resume').click();await check(page,`${label} resumed`);
        if (width===1920 && await button(page,'Enter fullscreen').isVisible()) {
          const home=await button(page,'Enter fullscreen').boundingBox();
          await button(page,'Enter fullscreen').click();
          await page.waitForFunction(()=>Boolean(document.fullscreenElement));
          await check(page,`${label} fullscreen`);
          // Firefox clears fullscreenElement before it sends fullscreenchange, which is when the page
          // pauses an active round. It then lays the controls out again for the restored window.
          await page.evaluate(()=>{window.leftFullscreen=new Promise(done=>document.addEventListener('fullscreenchange',()=>{
            if(!document.fullscreenElement) done();
          }));});
          await button(page,'Exit fullscreen').click();
          await page.evaluate(()=>window.leftFullscreen);
          const enter=await button(page,'Enter fullscreen').elementHandle();
          await page.waitForFunction(([node,x])=>Math.abs(node.getBoundingClientRect().x-x)<1,[enter,home.x]);
          if (await button(page,'Resume').isVisible()) await button(page,'Resume').click();
          await check(page,`${label} exited fullscreen`);
        }
        console.log(`${label}: fits`);
      }
      // Same destination at every size. Cover shrinking from a large display,
      // growing from a narrow phone and turning a landscape phone.
      if (mode==='Side by Side' && ['1920x1080','320x568','844x390'].includes(`${width}x${height}`)) {
        if (group.length > 1) await resize(group[0]);
        const label = labelAt(group[0]);
        await page.setViewportSize({width:760,height:600});await page.clock.runFor(100);
        assert.equal(await button(page,'Pause').isVisible(),true,'Resize must not pause or disable Side by Side');
        assert.equal(await page.locator('.multiplayer-fit-warning').isVisible(),true);
        const switchButton=await button(page,'Switch to Pass and Play').boundingBox();
        assert.ok(switchButton.height>=44,'Pass and Play warning remains a usable touch target');
        await check(page,`${label} resized`);
        await button(page,'Switch to Pass and Play').click();
        await page.waitForFunction(() => document.querySelectorAll('.multiplayer-panel').length === 1);
        assert.equal(await lanes.count(),1);await check(page,`${label} switched to turns`);
      }
      assert.deepEqual(errors,[]);await page.close();
    }
  }
  if (!section || section === 'display') await checkDisplay();
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await browser.close();await host.close();}

async function checkDisplay() {
  const page=await browser.newPage({viewport:{width:1920,height:1080}});
  await page.clock.install();await page.goto(new URL('/notes/',host.url).href);
  await button(page,'Options').click();await page.getByLabel('Classroom display',{exact:true}).check();
  await page.reload();await button(page,'Options').click();
  assert.equal(await page.getByLabel('Classroom display',{exact:true}).isChecked(),true,'Classroom setting persists on this display');
  await button(page,'Practice').click();await startPractice(page);
  await check(page,'Classroom display');
  const large=await page.locator('.answer-natural:visible').first().boundingBox();
  await button(page,'Options').click();await page.getByLabel('Classroom display',{exact:true}).uncheck();await button(page,'Practice').click();
  await check(page,'Automatic display size');
  const automatic=await page.locator('.answer-natural:visible').first().boundingBox();
  assert.ok(large.height>automatic.height*1.1,'Classroom preference enlarges controls');
  await page.close();
  // Introduction controls and staff also fit, including reduced-motion navigation.
  for (const [width,height] of [[390,844],[844,390],[3840,2160]]) {
    const intro=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    await intro.clock.install();await openIntro(intro,host.url);await intro.clock.runFor(100);
    assert.equal(await intro.locator('#home').evaluate(node=>node.classList.contains('is-playing')),false,`${width}: intro retains the regular layout`);
    assert.equal(await intro.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${width}: intro has no horizontal overflow`);
    const panel=await intro.locator('#notes-practice').boundingBox();
    const staff=await intro.locator('.preview-staff').boundingBox();
    assert.ok(staff.height>0 && staff.y>=panel.y && staff.y+staff.height<=panel.y+panel.height+1,`${width}: intro staff fits the panel`);
    await intro.close();
  }
}
