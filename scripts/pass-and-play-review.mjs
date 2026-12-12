// Reproduce handoffs and rotate the same active turn without restarting the clock.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { configureMultiplayerNotes } from './notes-setup-helpers.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const out = 'dist/validation/pass-and-play-'+engine;
await mkdir(out,{recursive:true});
const browser = await ({chromium,firefox})[engine].launch();
const sizes = [...viewportProfiles.map(p=>p.viewport),{width:667,height:375},{width:740,height:360}];
try {
  for (const theme of ['under','sunny','wonderland']) {
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:engine==='chromium', reducedMotion:'reduce'});
    const button = name=>page.getByRole('button',{name,exact:true});
    const panel = page.locator('.multiplayer-panel');
    const ready = button('I’m ready!');
    await page.clock.install();
    await page.goto(new URL('/notes/?theme='+theme,host.url).href);
    await button('Multi Player').click();
    await button('Add player').click();
    await page.getByRole('dialog').getByRole('textbox').fill('Jordan');
    await page.getByRole('dialog').getByRole('button',{name:'Save'}).click();
    await configureMultiplayerNotes(page);
    if (theme==='wonderland') await page.getByRole('combobox',{name:'Answer with',exact:true}).selectOption('solfege');
    await button('Start round').click();
    await button('Pass and Play').click();
    await button('Continue to round').click();
    await page.evaluate(()=>document.fonts.ready);
    async function review(state) {
      for (const size of sizes) {
        await page.setViewportSize(size);
        await page.clock.runFor(150);
        const {width,height} = size;
        const label = theme+'-'+width+'x'+height+'-'+state;
        const problems = await panel.evaluate(node=>{
          const visible = selector=>[...node.querySelectorAll(selector)].filter(n=>n.getClientRects().length);
          const issues = [];
          const playing = node.dataset.phase==='playing';
          const parts = visible('h3,.uno,.multiplayer-intro,.multiplayer-note,.answer,.keyboard-help,button.control--primary');
          for(const part of parts) {
            const box=part.getBoundingClientRect();
            if(box.left< -1 || box.right>innerWidth+1 || box.top< -1 || box.bottom>innerHeight+1) issues.push(part.className+' clipped');
          }
          if (playing) {
            const staff = node.querySelector('.staff').getBoundingClientRect();
            const keys = node.querySelector('.answers').getBoundingClientRect();
            if (innerWidth > innerHeight && innerHeight<=400 && (staff.right>keys.left || staff.height<100)) issues.push('small or overlapping staff');
          } else {
            const dog=node.querySelector('.uno').getBoundingClientRect();
            const cue=node.querySelector('.multiplayer-intro').getBoundingClientRect();
            if(dog.bottom>cue.top+1 && dog.right>cue.left+1) issues.push('dog overlaps cue');
            if(visible('.multiplayer-status,.multiplayer-cue,.staff,.answers').length) issues.push('early prompt or duplicate ready cue');
          }
          return issues;
        });
        assert.deepEqual(problems,[],label);
        if ([390,400,844,1366,667].includes(width)) await page.screenshot({path:out+'/'+label+'.png'});
      }
    }
    await ready.waitFor();
    await page.clock.fastForward(65000);
    await review('ready');
    assert.equal(await panel.getAttribute('data-phase'),'ready');
    await ready.click();
    await page.clock.fastForward(3100);
    await review('playing');
    const key = panel.locator('.answer-natural:visible').first();
    const before = await key.boundingBox();
    await key.click();
    await page.clock.runFor(1100);
    assert.deepEqual(await key.boundingBox(),before,'stable response targets');
    await page.clock.fastForward(61000);
    await ready.waitFor();
    assert.equal(await panel.locator('h3').textContent(),'Pass to Jordan');
    await review('handoff');
    await ready.focus();
    await page.keyboard.press('Enter');
    await page.clock.fastForward(3100);
    assert.equal(await panel.getAttribute('data-phase'),'playing');
    await page.close();
    console.log(engine,theme,'ready, playing and handoff passed');
  }
} finally { await browser.close(); await host.close(); }
