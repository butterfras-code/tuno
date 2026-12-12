import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {readFile, mkdir} from 'node:fs/promises';
import {chromium, firefox} from '../scripts/test-browsers.mjs';
import {viewportProfiles, primaryViewports} from '../scripts/viewport-profiles.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const engine = process.env.TUNO_BROWSER ?? 'chromium';
const {outputFiles} = await build({stdin:{resolveDir:root, contents:`
  import {doghousePractice} from './src/apps/tunotes/ui/doghouse.ts';
  import {defaultPreset} from './src/apps/tunotes/domain/presets.ts';
  window.mountPractice = () => {
    window.practice?.dispose();
    const practice = window.practice = doghousePractice(defaultPreset,'names',false,'layout-test',() => {});
    practice.update({championship:false,pending:[],phase:'playing'},'Student',true);
    document.querySelector('.class-relay').replaceChildren(practice.node);
  };
`}, bundle:true, write:false, format:'iife', loader:{'.svg':'dataurl','.css':'empty'}});
const browser = await ({chromium, firefox})[engine].launch();
const output = root + '/dist/validation/doghouse-layout-' + engine;
try {
  await mkdir(output,{recursive:true});
  const page = await browser.newPage();
  await page.setContent('<main id="home" class="notes-home"><section class="card class-note-round class-relay" data-role="student"></section></main>');
  await page.addStyleTag({content:await readFile(root+'/dist/hosted/notes/app.css','utf8')});
  await page.addScriptTag({content:outputFiles[0].text});
  await page.evaluate(() => window.mountPractice());
  const profiles = [...viewportProfiles,{id:'reported-tall',viewport:{width:1466,height:1590}}];
  for (const profile of profiles) {
    await page.setViewportSize(profile.viewport);
    const geometry = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
      const hints = document.querySelector('.doghouse .answer-key-hints');
      const labelRight = Math.max(...[...document.querySelectorAll('.doghouse-pitch-label')].map(n => n.getBoundingClientRect().right));
      return {gap:box('.doghouse-chart .notehead').left - labelRight, hintsVisible:getComputedStyle(hints).display !== 'none', hints:box('.doghouse .answer-key-hints'),
        answers:box('.doghouse .answers'), overflow:document.documentElement.scrollWidth > innerWidth+1,
        keycaps:[...hints.children].map(el=>el.getBoundingClientRect().toJSON()),
        rows:['sharp','natural','flat'].map(kind=>box('.doghouse .answer-'+kind))};
    });
    assert(Number.isFinite(geometry.gap) && geometry.gap > 12, profile.id+' labels to the left with space before target');
    assert.equal(geometry.overflow,false,profile.id+' horizontal overflow');
    if (geometry.hintsVisible) {
      assert(geometry.hints.right <= geometry.answers.left,profile.id+' indicators occupy their own column');
      for (let i=0;i<3;i++) {
        const keycap = geometry.keycaps[i], row = geometry.rows[i];
        assert(Math.abs(keycap.y+keycap.height/2-row.y-row.height/2)<2,profile.id+' indicator aligns with answer row '+i);
      }
    } else {
      assert.equal(geometry.hints.height,0,profile.id+' hidden hints reserve no height');
    }
    if (primaryViewports.includes(profile) || profile.id.startsWith('chromebook'))
      assert(geometry.answers.bottom<=profile.viewport.height,profile.id+' controls fit');
    await page.screenshot({path:output+'/'+profile.id+'.png'});
  }
  console.log('Doghouse indicators passed across '+profiles.length+' profiles in '+engine);
} finally { await browser.close(); }
