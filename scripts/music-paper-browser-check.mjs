import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { startPractice } from './notes-setup-helpers.mjs';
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
        const paper = svg.closest('.passage') || svg;
        const line = svg.querySelector('line:not([class])');
        const note = svg.querySelector('.notehead, [data-hollow], [data-rest]');
        return [getComputedStyle(paper).backgroundColor,getComputedStyle(svg).color,getComputedStyle(line).stroke,
          getComputedStyle(note).getPropertyValue(note.dataset.hollow==='true'?'stroke':'fill')];
      });
      const [paper,...marks] = colors.map(luminance);
      assert.ok(paper>.68 && marks.every((ink,i)=>(paper+.05)/(ink+.05)>=(i===1?3:7)),theme+' '+label+' '+colors);
      await page.screenshot({path:out+'/'+theme+'-'+label+'.png'});
    }
    await open('/notes/');
    await check('range','.endpoint-staff:visible');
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
} finally { await browser.close(); await host.close(); }
