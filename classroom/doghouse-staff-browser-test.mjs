import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {chromium} from '../scripts/test-browsers.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
const root=fileURLToPath(new URL('..',import.meta.url));
const {outputFiles}=await build({stdin:{contents:`import {renderDoghouseStaff} from './src/apps/tunotes/ui/staff.ts';import {normalizePreset} from './src/apps/tunotes/domain/presets.ts';import {keySignature} from './src/apps/tunotes/domain/notation.ts';window.makeChart=(clef)=>{const preset=normalizePreset({id:'fixture',name:'Ledger reference',clef,range:clef==='bass'?['C2','E4']:['A3','C6'],content:'lines-and-spaces',key:keySignature('F'),exactRange:true,accidentals:'both'});return renderDoghouseStaff(preset.pool[0],clef,preset,true);};`,resolveDir:root},bundle:true,write:false,format:'iife'});
const browser=await chromium.launch();const page=await browser.newPage({viewport:{width:1366,height:650}});
try {
await page.setContent('<section class="class-relay"><div class="doghouse"><h2>Doghouse · Ledger and accidental reference</h2><div id="chart"></div></div></section>');
await page.addStyleTag({content:await readFile(root+'/dist/hosted/notes/app.css','utf8')});
await page.addScriptTag({content:outputFiles[0].text});
await mkdir(root+'/dist/validation/doghouse',{recursive:true});
for(const clef of ['treble','bass','alto','tenor','treble-8']) {
const result=await page.evaluate(clef=>{const svg=window.makeChart(clef);document.querySelector('#chart').replaceChildren(svg);return {labels:[...svg.querySelectorAll('.doghouse-pitch-label')].map(t=>t.textContent),groups:svg.lastElementChild.tagName,ledgerCount:svg.querySelectorAll('line').length};},clef);
assert(result.labels.some(l=>l.includes('/')));assert(result.ledgerCount>5);assert.equal(result.groups,'g');
assert(await page.locator('.doghouse-chart').evaluate(svg => {
  const left = svg.querySelector(':scope > line').getBoundingClientRect().left;
  return [...svg.querySelectorAll('.doghouse-pitch-label')].every(label => {
    const box = label.getBoundingClientRect();
    return box.left >= svg.getBoundingClientRect().left && box.right < left;
  });
}), clef + ' reference labels fit to the left of the staff');
await page.screenshot({path:root+'/dist/validation/doghouse/reference-'+clef+'.png'});
}
console.log('Five clefs, accidental grouping and ledger reference layers passed.');
} finally {await browser.close();}
