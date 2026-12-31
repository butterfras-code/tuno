import { pastDig } from './rhythm-browser-controls.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { openRange, startPractice } from './notes-setup-helpers.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const out = 'dist/validation/music-' + engine;
await mkdir(out, {recursive:true});
const host = await hostBuild();
const browser = await ({chromium,firefox})[engine].launch();
function luminance(rgb) {
  const [r,g,b] = rgb.match(/\d+/g).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  return .2126*r+.7152*g+.0722*b;
}
try {
  for (const theme of ['sunny','under','wonderland','classic']) {
    const page = await browser.newPage({viewport:primaryViewports.find(p=>p.id==='chromebook').viewport,reducedMotion:'reduce'});
    await pastDig(page);
    page.setDefaultTimeout(6000);
    // Keep the same prompt across the review images.
    await page.addInitScript(()=>{let seed=174; Math.random=()=>((seed=seed*16807%2147483647)/2147483647);});
    async function open(route) {
      const url = new URL(route,host.url);
      url.searchParams.set('theme',theme);
      await page.goto(url.href);
      await page.evaluate(()=>document.fonts.ready);
    }
    async function check(label,selector) {
      const root = page.locator(selector).first();
      await root.waitFor();
      const colors = await root.evaluate(svg=>{
        // The first surface behind the music that is not see-through.
        let paper = svg;
        while (paper.parentElement && getComputedStyle(paper).backgroundColor === 'rgba(0, 0, 0, 0)') paper = paper.parentElement;
        const line = svg.querySelector('line:not([class])');
        const note = svg.querySelector('.notehead, [data-hollow], [data-rest]');
        return [getComputedStyle(paper).backgroundColor,getComputedStyle(svg).color,getComputedStyle(line).stroke,
          getComputedStyle(note).getPropertyValue(note.dataset.hollow==='true'?'stroke':'fill')];
      });
      const [paper,...marks] = colors.map(luminance);
      assert.ok(paper>.68 && marks.every((ink,i)=>(paper+.05)/(ink+.05)>=(i===1?3:7)),theme+' '+label+' '+colors);
      await reviewScreenshot(page, {path:out+'/'+theme+'-'+label+'.png'});
    }
    await open('/notes/');
    await check('range','.endpoint-staff:visible,.tug-inline:visible .tug-score svg.staff');
    const button = name => page.getByRole('button',{name,exact:true});
    await openRange(page);
    const band = button('Band instruments');
    await page.mouse.move(0,0);
    const idle = await band.evaluate(el=>getComputedStyle(el).backgroundColor);
    async function checkHighlight(state) {
      const [background,label,icon] = await band.evaluate(el=>[
        getComputedStyle(el).backgroundColor,
        getComputedStyle(el.querySelector('strong')).color,
        getComputedStyle(el.querySelector('.range-picker-instrument-icon')).backgroundColor,
      ]);
      assert.notEqual(background,idle,theme+' '+state+' highlight');
      for (const ink of [label,icon]) {
        const [light,dark] = [background,ink].map(luminance).sort((a,b)=>b-a);
        assert.ok((light+.05)/(dark+.05)>=4.5,theme+' '+state+' Band contrast');
      }
    }
    await band.hover();
    await checkHighlight('hover');
    await reviewScreenshot(page, {path:out+'/'+theme+'-range-hover.png'});
    await page.mouse.move(0,0);
    await band.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert.ok(await band.evaluate(el=>el.matches(':focus-visible')));
    await checkHighlight('keyboard');
    await button('Custom').click();
    // The clickable overlay sits above the printed clef on each endpoint.
    for (const end of ['Lowest','Highest']) {
      const clef = button(end+' note clef: Treble. Change clef');
      await clef.hover();
      assert.ok(await clef.evaluate(el=>{
        const style = getComputedStyle(el);
        return style.backgroundColor==='rgba(0, 0, 0, 0)' && style.backgroundImage==='none';
      }),theme+' '+end+' clef must remain visible through the hit area');
      await clef.click();
      assert.ok(await button(end+' note clef: Bass. Change clef').isVisible());
    }
    await reviewScreenshot(page, {path:out+'/'+theme+'-custom-clefs.png'});
    await page.keyboard.press('Escape');
    await startPractice(page);
    await check('practice','.practice-play .staff:visible');
    if (theme==='wonderland'||theme==='classic') {
      const key=page.locator('.answer-sharp.answer-unavailable:visible').first();
      const [ink,fill]=await key.evaluate(button=>[
        getComputedStyle(button).color,getComputedStyle(button.querySelector('.answer-bone path')).fill
      ]);
      assert.equal(await key.evaluate(button=>getComputedStyle(button).opacity),'1');
      assert.ok((luminance(fill)+.05)/(luminance(ink)+.05)>=4.5,'unavailable accidental');
    }
    // A wrong answer advances immediately. Inspect the correction against
    // the paper and notes that are actually behind it at each frame.
    const note = page.locator('.practice-play .staff .notehead');
    const y = Number(/translate\([^ ]+ ([^)]+)/.exec(await note.getAttribute('transform'))[1]);
    const name = 'EFGABCDEF'[(140-y)/10];
    await page.keyboard.press(name === 'A' ? 'b' : 'a');
    const correction = page.locator('.practice-play .answer-feedback[data-correct=false]');
    assert.equal(await correction.textContent(), 'That was '+name+'.');
    const frames = await correction.evaluate(text => {
      const staff = text.closest('svg'), animation = text.getAnimations()[0];
      animation.pause();
      return [60,350,850].map(ms => {
        animation.currentTime = ms;
        const style = getComputedStyle(text), box = text.getBoundingClientRect();
        const clear = [...staff.children].filter(n => !n.classList.contains('answer-feedback-layer')).every(n => {
          const mark = n.getBoundingClientRect();
          return box.bottom+2 <= mark.top || box.top-2 >= mark.bottom || box.right+2 <= mark.left || box.left-2 >= mark.right;
        });
        return {clear, opacity:style.opacity, ink:style.fill, paper:getComputedStyle(staff).backgroundColor};
      });
    });
    for (const frame of frames) {
      assert.ok(frame.clear, theme+' correction clears all printed marks');
      assert.equal(frame.opacity,'1');
      assert.ok((luminance(frame.paper)+.05)/(luminance(frame.ink)+.05)>=4.5, theme+' correction contrast');
    }
    await open('/rhythm/');
    await check('counts','.passage .notation:visible');
    if (theme==='wonderland'||theme==='classic') {
      const [edge,paper]=await page.locator('.count-slot[aria-pressed=false]').first().evaluate(slot=>[
        getComputedStyle(slot).borderColor,getComputedStyle(slot.closest('.passage')).backgroundColor
      ]);
      assert.ok((luminance(paper)+.05)/(luminance(edge)+.05)>=3,'count target edge');
    }
    await page.getByRole('button',{name:'Check',exact:true}).click();
    await check('feedback','.passage .notation:visible');
    await open('/notes/?game=yard-guard');
    await page.getByRole('button',{name:'Start game'}).click();
    await page.locator('.queue-note--active').waitFor();
    await check('yard','.staff-queue:visible');
    await page.close();
    console.log(engine,theme,'paper, staff and notation passed');
  }
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
