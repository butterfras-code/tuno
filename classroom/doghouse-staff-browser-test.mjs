import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {chromium} from '../scripts/test-browsers.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
const root=fileURLToPath(new URL('..',import.meta.url));
const {outputFiles}=await build({stdin:{contents:`
import {renderStaff,staffY} from './src/apps/tunotes/ui/staff.ts';
import {answerFeedback} from './src/apps/tunotes/ui/answer-feedback.ts';
import {normalizePreset} from './src/apps/tunotes/domain/presets.ts';
import {keySignature,spelling,staffPosition} from './src/apps/tunotes/domain/notation.ts';
window.makeChart=({clef,wide})=>{
  const range = wide ? (clef==='bass'?['C2','E4']:['A3','C6']) : ['C4','E4'];
  const preset=normalizePreset({id:'fixture',name:'Ledger reference',clef,range,content:'lines-and-spaces',
    key:keySignature(wide?'F#':'C'),exactRange:true,accidentals:wide?'both':'key-only'});
  const target=preset.pool.find(p=>p.accidental===-1) ?? preset.pool[0];
  const svg=renderStaff(target,clef,preset.key,preset.keyless,true,undefined,undefined,{reference:preset});
  document.querySelector('#chart').replaceChildren(svg);
  const feedback=answerFeedback();
  feedback.mount(svg);
  feedback.guide('Try '+spelling(target)+' again.');
  const labels=[...svg.querySelectorAll('.doghouse-pitch-label')];
  const bounds=selector=>[...svg.querySelectorAll(selector)].map(el=>el.getBoundingClientRect());
  const start=Math.max(...bounds(':scope > g:first-of-type,.key-accidental').map(b=>b.right));
  const end=Math.min(...bounds('.notehead,.note-accidental,.ledger').map(b=>b.left));
  const [toast]=bounds('.answer-feedback');
  const positions=preset.pool.map(p=>staffY(staffPosition(p,clef))+':'+spelling(p));
  return {
    expected:[...new Set(positions)].sort(),
    actual:labels.flatMap(t=>t.textContent.split('/').map(name=>t.getAttribute('y')+':'+name)).sort(),
    inside:labels.every(t=>{const b=t.getBoundingClientRect();return b.left>start && b.right<end}),
    clear:bounds('.doghouse-pitch-label,.notehead,.note-accidental,.key-accidental,:scope > g:first-of-type').every(b=>b.top>toast.bottom),
    grouped:labels.some(l=>l.textContent.includes('/')),
    ledger:!!svg.querySelector('.practice-labels line'),
    marked:!!svg.querySelector('.key-accidental') && !!svg.querySelector('.note-accidental')
  };
};`,resolveDir:root},bundle:true,write:false,format:'iife'});
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1366,height:650}});
try {
  await page.setContent('<section class="class-relay"><div class="doghouse"><div id="chart"></div></div></section>');
  const { fonts } = JSON.parse(await readFile(root+'/dist/release.json','utf8'));
  for (const file of [fonts.path,'notes/app.css']) await page.addStyleTag({content:await readFile(root+'/dist/hosted/'+file,'utf8')});
  await page.addScriptTag({content:outputFiles[0].text});
  await mkdir(root+'/dist/validation/doghouse',{recursive:true});
  for(const clef of ['treble','bass','alto','tenor','treble-8']) for (const wide of [false,true]) {
    const result=await page.evaluate(opts=>window.makeChart(opts),{clef,wide});
    assert.deepEqual(result.actual,result.expected,clef);
    assert(result.inside && result.clear, clef+' '+JSON.stringify(result));
    if(wide) {
      assert(result.grouped && result.ledger && result.marked,clef+' '+JSON.stringify(result));
      await page.screenshot({path:root+'/dist/validation/doghouse/reference-'+clef+'.png'});
    }
  }
  console.log('Five clefs, selected pitches, feedback clearance, grouped accidentals and ledgers passed.');
} finally {await browser.close();}
