import { startRound, openRange, openCustom, setKey, setModifiers, useRange, rangeDialog, notesMode, startPractice, configureMultiplayerNotes } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { vocalPresets } from '../src/apps/tunotes/domain/presets.ts';
import { pitchLabel } from '../src/apps/tunotes/domain/notation.ts';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium,firefox})[engine].launch();
const host = await hostBuild();
const output = 'dist/validation/solfege-' + engine;
await mkdir(output,{recursive:true});
async function trebleDegree(notehead) {
  const transform = await notehead.getAttribute('transform');
  const y = Number(/translate\(\S+ ([-\d.]+)\)/.exec(transform)[1]);
  return (30 + Math.round((140 - y) / 10)) % 7;
}

async function scoreAcrossActivities() {
  const page = await browser.newPage({viewport:{width:1366,height:650},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  await page.clock.install();
  for (const game of ['memory','yard-guard','hot-dog']) {
    await page.goto(new URL('/notes/?game='+game,host.url).href);
    await page.getByRole('button',{name:/^Input method:/}).click();
    const input = page.getByRole('dialog',{name:'Answer with'});
    await input.getByRole('button',{name:'Solfège',exact:true}).click();
    const fixed = input.getByRole('button',{name:'Fixed Do'});
    assert.equal(await fixed.getAttribute('aria-pressed'),'true','unkeyed '+game+' defaults to Fixed Do');
    assert.ok(await input.getByRole('button',{name:'Movable Do'}).isDisabled());
    await input.getByRole('button',{name:'Close input options'}).click();
    await page.getByRole('button',{name:game === 'hot-dog' ? 'Start Relay' : 'Start game', exact:true}).click();
    if (game === 'memory') {
      const degree = await trebleDegree(page.locator('.memory-staff .notehead'));
      await page.clock.runFor(1550);
      await page.keyboard.press(String(degree+1));
      assert.equal(await page.locator('.memory-view').getAttribute('data-phase'),'complete');
    } else if (game === 'yard-guard') {
      const pitch = await page.locator('.yard-play .queue-note--active').getAttribute('data-pitch');
      await page.keyboard.press(String(1+'CDEFGAB'.indexOf(pitch[0])));
      assert.doesNotMatch(await page.locator('.yard-hud-treats').textContent(),/^0 Treats/);
    } else {
      const degree = await trebleDegree(page.locator('.relay-play .notehead'));
      await page.keyboard.press(String(degree+1));
      await page.locator('.relay-play').getByText('Pass!',{exact:true}).waitFor();
    }
  }
  await page.goto(new URL('/notes/',host.url).href);
  await notesMode(page,'Challenge');
  await page.getByRole('button',{name:'Input method: Solfège, Fixed Do'}).waitFor();
  await page.getByRole('button',{name:'Start Challenge',exact:true}).click();
  await page.getByRole('button',{name:'Ready',exact:true}).click();
  await page.clock.runFor(3050);
  const challengeDegree = await trebleDegree(page.locator('.staff-panel .notehead:visible'));
  await page.keyboard.press(String(challengeDegree+1));
  assert.match(await page.locator('#practice-counts').textContent(),/1 correct \/ 1 attempts/);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.getByRole('button',{name:'Finish',exact:true}).click();
  await notesMode(page,'Multi Player');
  await page.getByRole('button',{name:'Add player',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();
  await configureMultiplayerNotes(page);
  await page.getByRole('combobox',{name:'Answer with',exact:true}).selectOption('solfege');
  await page.getByRole('group',{name:'Solfège system'}).getByRole('button',{name:'Fixed Do'}).click();
  await startRound(page,'Side by Side');
  await page.getByRole('button',{name:'Ready',exact:true}).click();
  await page.clock.fastForward(3000);
  await page.clock.runFor(50);
  const panels = page.locator('.multiplayer-panel');
  for (const [i,keys] of ['QWERTYU','ZXCVBNM'].entries()) {
    const panel = panels.nth(i);
    const degree = await trebleDegree(panel.locator('.staff-panel .notehead'));
    await page.keyboard.press(keys[degree]);
    assert.match(await panel.locator('.muted').first().textContent(),/1 correct.*1 attempts/);
  }
  await page.close();
}

const chromaticTheme = id => ({phone:'under','fold8-cover':'wonderland',chromebook:'classic'}[id] ?? 'sunny');

async function chromaticPractice(group) {
  const {id,viewport,hasTouch} = group[0];
  const page = await browser.newPage({viewport,hasTouch,reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const press = locator => hasTouch ? locator.tap() : locator.click();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const resize = async size => {
    await page.setViewportSize(size);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  };
  await page.goto(new URL('/notes/?theme='+chromaticTheme(id),host.url).href);
  await notesMode(page,'Practice');
  await openRange(page);
  const dialog = rangeDialog(page);
  for (const name of ['Vocal','Soprano']) await press(dialog.getByRole('button',{name,exact:true}));
  const card = dialog.locator('[data-preset-id="vocal-soprano-chromatic-c"]');
  if (savesPictures()) {
    for (const profile of group) {
      await resize(profile.viewport);
      await card.scrollIntoViewIfNeeded();
      await reviewScreenshot(page,{path:output+'/'+profile.id+'-pools.png'});
    }
    await resize(viewport);
  }
  await press(card);
  await press(page.getByRole('button',{name:/^Input method:/}));
  const popover = page.locator('.input-config-popover:popover-open');
  await press(popover.locator('[data-input-tile=solfege]'));
  await press(popover.getByRole('button',{name:'Movable Do'}));
  await press(popover.getByRole('button',{name:'Close input options'}));
  await startPractice(page);
  const play = page.locator('.practice-play:visible');
  const board = play.locator('.answers .answer');
  await board.first().waitFor();
  const rows = [['Di','Ri','','Fi','Si','Li',''],['Do','Re','Mi','Fa','Sol','La','Ti'],['','Ra','Me','','Se','Le','Te']];
  let correct = 0;
  for (const profile of group) {
    const {id,viewport} = profile;
    if (profile !== group[0]) await resize(viewport);
    assert.deepEqual(await board.allTextContents(),rows.flat().filter(Boolean));
    await reviewScreenshot(page,{path:output+'/'+id+'-chromatic.png'});
    const system = await play.locator('.solfege-systems').boundingBox();
    const pause = await play.getByRole('button',{name:'Pause',exact:true}).boundingBox();
    assert.ok(system.y >= pause.y+pause.height-1 || system.x >= pause.x+pause.width,id+' system clear of pause');
    const boxes = await board.evaluateAll(keys => keys.map(b => {
      const {x,y,width,height} = b.getBoundingClientRect();
      return {name:b.getAttribute('aria-label'),x,y,width,height,disabled:b.disabled};
    }));
    for (const b of boxes) {
      const row = rows.find(r => r.includes(b.name));
      const center = boxes.find(k => k.name === rows[1][row.indexOf(b.name)]);
      assert.ok(!b.disabled && Math.abs(b.x+b.width/2-center.x-center.width/2)<1 && b.x>=0 && b.x+b.width<=viewport.width+1 &&
        b.y>=0 && b.y+b.height<=viewport.height+1, id+' '+JSON.stringify(b));
    }
    const staff = play.locator('.staff:visible').first();
    const seen = new Set();
    const count = ['chromebook','phone'].includes(id) ? 25 : 3;
    for (let i=0;i<count;i++) {
      const degree = await trebleDegree(staff.locator('.notehead').first());
      const description = await staff.getAttribute('aria-label');
      const row = description.includes('sharp before') ? 0 : description.includes('flat before') ? 2 : 1;
      const name = rows[row][degree];
      seen.add(name);
      if (hasTouch) await play.getByRole('button',{name,exact:true}).tap();
      else {
        const arrow = row === 0 ? 'ArrowUp' : row === 2 ? 'ArrowDown' : '';
        if (arrow) await page.keyboard.down(arrow);
        await page.keyboard.press(String(degree+1));
        if (arrow) await page.keyboard.up(arrow);
      }
      assert.ok((await play.locator('#practice-counts').textContent()).includes((correct+1)+' correct / '+(correct+1)+' attempts'),id+' '+description+' '+name);
      correct++;
    }
    if (count===25) {
      assert.equal(seen.size,17);
      // A wrong answer should name the printed function, even with an enharmonic alternative.
      const degree = await trebleDegree(staff.locator('.notehead').first());
      const description = await staff.getAttribute('aria-label');
      const row = description.includes('sharp before') ? 0 : description.includes('flat before') ? 2 : 1;
      const expected = rows[row][degree];
      await press(play.getByRole('button',{name:expected === 'Fi' ? 'Se' : 'Fi',exact:true}));
      assert.match(await play.locator('.answer-feedback-announcement').textContent(),new RegExp('That was '+expected));
    }
  }
  assert.deepEqual(errors,[]);
  await page.close();
}

try {
  // Each input type and theme needs its own setup. Continue answering after
  // resizing the sunny keyboard. The two full 17-syllable runs each have
  // their own theme and finish with the deliberately wrong answer.
  const groups = Map.groupBy(viewportProfiles, p => chromaticTheme(p.id) + (p.hasTouch ? '-touch' : '-keys'));
  for (const group of groups.values()) await chromaticPractice(group);
  await scoreAcrossActivities();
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
    await reviewScreenshot(page, {path:output+'/'+id+'-categories.png'});
    await press(dialog.getByRole('button',{name:'Vocal',exact:true}));
    await reviewScreenshot(page, {path:output+'/'+id+'-voices.png'});
    const voice = ({tablet:'Tenor',narrow:'Bass','fold8-inner':'Soprano'})[id] ?? 'Alto';
    await press(dialog.getByRole('button',{name:voice,exact:true}));
    for (const p of vocalPresets.filter(p => p.name.startsWith(voice))) {
      const card = dialog.locator('[data-preset-id="'+p.id+'"]');
      assert.equal(await card.locator('.key-accidental').count(),Math.abs(p.key.fifths));
      assert.equal(await card.locator('.notehead').count(),2);
      assert.deepEqual(await card.locator('.range-preset-note-label').allTextContents(),
        [pitchLabel(p.pool[0]),pitchLabel(p.pool.at(-1))]);
    }
    await reviewScreenshot(page, {path:output+'/'+id+'-picker.png'});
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
    await reviewScreenshot(page, {path:output+'/'+id+'-practice.png'});
    const poolSize = ['phone','phone-small','chromebook','classroom','classroom-small'].includes(id)
      ? vocalPresets.find(p => p.id === 'vocal-'+voice.toLowerCase()+'-uil-'+level+'-'+key).pool.length : 1;
    // Two complete shuffled bags check both scoring and correction for every spelling.
    for (let attempt = 0; attempt < 2*poolSize; attempt++) {
      const correct = attempt >= poolSize;
      const transform = await staff.locator('.notehead').first().getAttribute('transform');
      const y = Number(/translate\(\S+ ([-\d.]+)\)/.exec(transform)[1]);
      const degree = ((140-y)/10 + (voice === 'Bass' ? 4 : 2) + 70) % 7; // bass bottom line G, treble E
      const target = (degree - (fixed ? 0 : key === 'g' ? 4 : key === 'bb' ? 6 : 3) + 7) % 7;
      const enabled = await answers.evaluateAll(buttons => buttons.map(button => !button.disabled));
      const index = correct ? target : enabled.findIndex((active,i) => active && i !== target);
      assert.ok(index >= 0 && enabled[target], 'the staff note has an available answer');
      if (hasTouch) await answers.nth(index).tap();
      else await page.keyboard.press(String(index+1));
      if (!correct) assert.match(await play.locator('.answer-feedback-announcement').textContent(),new RegExp('That was '+labels[target]));
    }
    assert.ok((await play.locator('#practice-counts').textContent()).includes(poolSize+' correct / '+2*poolSize+' attempts'));
    await press(play.getByRole('button',{name:'Finish',exact:true}));
    await page.reload();
    await notesMode(page,'Practice');
    await page.getByRole('button',{name:'Input method: Solfège, '+(fixed?'Fixed Do':'Movable Do')}).waitFor();
    assert.match(await page.locator('#preset-name').textContent(),new RegExp(voice+' — UIL '+level));
    if (id === 'classroom') {
      await openCustom(page); await setModifiers(page,[]);
      const start = page.getByRole('button',{name:/^(Start Practice|Continue)$/});
      if (await page.locator('.tug-inline').count()) {
        await rangeDialog(page).getByRole('button',{name:'Accept',exact:true}).click();
        assert.ok(await start.isDisabled());
        assert.equal(await page.locator('.tug-method').getByLabel('Answer method', { exact: true }).inputValue(),'movable-do');
        assert.match(await page.locator('.tug-message:visible').innerText(),/Movable do needs a key/);
      } else {
        await useRange(page);
        assert.ok(await start.isEnabled());
      }
      await page.getByRole('button',{name:'Input method: Solfège, Fixed Do'}).waitFor();
      await openCustom(page); await setKey(page,'D'); await setModifiers(page,['key']); await useRange(page);
      assert.ok(await start.isEnabled());
      await page.getByRole('button',{name:'Input method: Solfège, Movable Do'}).waitFor();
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
  console.log('Solfège scoring passed in Challenge, Uno Says, Yard Guard, Hot Dog and both multiplayer lanes. Practice scoring, corrections, reload and vocal picker passed across all viewport profiles.');
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
