import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { openRange, openCustom, setKey, setModifiers, useRange, rangeDialog, notesMode, startPractice } from './notes-setup-helpers.mjs';
import { vocalPresets } from '../src/apps/tunotes/domain/presets.ts';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium,firefox})[engine].launch();
const host = await hostBuild();
const output = 'dist/validation/solfege-' + engine;
await mkdir(output,{recursive:true});
try {
  for (const {id,viewport,hasTouch} of viewportProfiles) {
    const page = await browser.newPage({viewport,hasTouch,reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('/notes/',host.url).href);
    // An older explicit input preference has no Do-system setting.
    await page.evaluate(() => localStorage.setItem('tunotes:input-method','names'));
    await page.reload();
    await notesMode(page,'Practice');
    await openRange(page);
    const dialog = rangeDialog(page);
    const press = async locator => hasTouch ? locator.tap() : locator.click();
    await press(dialog.getByRole('button',{name:'Vocal',exact:true}));
    const voice = ({tablet:'Tenor',narrow:'Bass','fold8-inner':'Soprano'})[id] ?? 'Alto';
    await press(dialog.getByRole('button',{name:voice,exact:true}));
    for (const p of vocalPresets.filter(p => p.name.startsWith(voice))) {
      const card = dialog.locator('[data-preset-id="'+p.id+'"]');
      assert.equal(await card.locator('.key-accidental').count(),Math.abs(p.key.fifths));
      assert.equal(await card.locator('.notehead').count(),2);
      assert.deepEqual(await card.locator('.range-preset-note-label').allTextContents(),
        [pitchLabel(p.pool[0]),pitchLabel(p.pool.at(-1))]);
    }
    await page.screenshot({path:output+'/'+id+'-picker.png'});
    const key = id === 'classroom' ? 'bb' : hasTouch ? 'f' : 'g';
    const level = key === 'bb' ? 3 : 1;
    await press(dialog.locator('[data-preset-id="vocal-'+voice.toLowerCase()+'-uil-'+level+'-'+key+'"]'));
    const input = page.getByRole('button',{name:'Input method: Note Names',exact:true});
    await press(input);
    await press(page.locator('.input-config-popover:popover-open [data-input-tile=solfege]'));
    const options = page.locator('.input-config-popover:popover-open');
    assert.equal(await options.getByRole('button',{name:'Movable Do'}).getAttribute('aria-pressed'),'true');
    const fixed = ['chromebook','phone-small'].includes(id);
    if (fixed) await press(options.getByRole('button',{name:'Fixed Do'}));
    await press(options.getByRole('button',{name:'Close input options'}));
    await startPractice(page);
    const play = page.locator('.practice-play:visible');
    const staff = play.locator('.staff:visible').first();
    assert.equal(await staff.locator('.key-accidental').count(),key === 'bb' ? 2 : 1);
    const answers = play.locator('.answers .answer');
    const labels = ['Do','Re','Mi','Fa','Sol','La','Ti'];
    assert.deepEqual(await answers.allTextContents(),labels);
    assert.ok(await play.locator('.answer-scroll').evaluate(el => el.scrollWidth <= el.clientWidth+1), 'all seven syllables fit the answer row');
    await page.screenshot({path:output+'/'+id+'-practice.png'});
    const poolSize = ['phone','phone-small','chromebook','classroom','classroom-small'].includes(id)
      ? vocalPresets.find(p => p.id === 'vocal-'+voice.toLowerCase()+'-uil-'+level+'-'+key).pool.length : 1;
    // Two complete shuffled bags check both scoring and correction for every spelling.
    for (let attempt = 0; attempt < 2*poolSize; attempt++) {
      const correct = attempt >= poolSize;
      const transform = await staff.locator('.notehead').first().getAttribute('transform');
      const y = Number(/translate\(\S+ ([-\d.]+)\)/.exec(transform)[1]);
      const degree = ((140-y)/10 + (voice === 'Bass' ? 4 : 2) + 70) % 7; // bass bottom line G, treble E
      const target = (degree - (fixed ? 0 : key === 'g' ? 4 : key === 'bb' ? 6 : 3) + 7) % 7;
      const index = correct ? target : (target+1)%7;
      if (hasTouch) await answers.nth(index).tap();
      else await page.keyboard.press(String(index+1));
      if (!correct) assert.match(await play.locator('.answer-feedback-announcement').textContent(),new RegExp('That note is '+labels[target]));
    }
    assert.ok((await play.locator('#practice-counts').textContent()).includes(poolSize+' correct / '+2*poolSize+' attempts'));
    await press(play.getByRole('button',{name:'Finish',exact:true}));
    await page.reload();
    await notesMode(page,'Practice');
    await page.getByRole('button',{name:'Input method: Solfège, '+(fixed?'Fixed Do':'Movable Do')}).waitFor();
    assert.match(await page.locator('#preset-name').textContent(),new RegExp(voice+' — UIL '+level));
    if (id === 'classroom') {
      await openCustom(page); await setModifiers(page,[]); await useRange(page);
      const start = page.getByRole('button',{name:'Start Practice',exact:true});
      assert.ok(await start.isDisabled());
      await openCustom(page); await setKey(page,'D'); await setModifiers(page,['key']); await useRange(page);
      assert.ok(await start.isEnabled());
      await startPractice(page);
      assert.match(await play.locator('.answer-preview').textContent(),/D major/);
    }
    if (id === 'tablet') {
      await page.addInitScript(() => {
        window.tones = [];
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function(...args) {
          window.tones.push(this.frequency.value); return start.apply(this,args);
        };
      });
      await page.goto(new URL('/notes/?game=memory',host.url).href);
      await page.locator('.memory-pool summary').click();
      for (const choice of await page.locator('.memory-pool button').all()) {
        if (await choice.textContent() !== 'A3') await choice.click();
      }
      await page.getByRole('button',{name:'Start game',exact:true}).click();
      await page.waitForFunction(() => window.tones.some(hz => Math.abs(hz-220) < 0.1));
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Solfège scoring, corrections, reload and vocal picker passed across all viewport profiles.');
} finally { await browser.close(); await host.close(); }
