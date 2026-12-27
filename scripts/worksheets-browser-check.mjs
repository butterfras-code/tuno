import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { community } from './built-brand.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const output = 'dist/validation/worksheets-' + engine;
await mkdir(output,{recursive:true});
const host = await hostBuild();
const browser = await ({chromium,firefox})[engine].launch();
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.addInitScript(()=>{
    let seed=177;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  });
  const generator = new URL('/resources/worksheets/',host.url).href;
  const valid = async () => {
    assert.deepEqual(errors,[]);
    assert.equal(await page.innerText('#error'),'');
    assert.equal(await page.locator('#exercises').count(),1);
    if (!community) assert.match(await page.textContent('#page'),/Music is more fun with a friend like Uno!\s*Practice with him at tuno.cc/);
  };
  const route = async (suffix, tab) => {
    await page.waitForURL(url=>url.href===generator+suffix);
    await page.locator(`[data-page="${tab}"][aria-pressed="true"]`).waitFor();
    assert.equal(await page.locator('[data-page]:visible').count(),3);
    assert.equal(await page.locator('#options > section:visible').getAttribute('id'),tab);
    assert.equal(await page.isVisible('#answerLabel'),tab!=='paper');
    await valid();
  };
  for (const [suffix,tab] of [
    ['?type=notes','notes'], ['?type=rhythm','rhythm'], ['?type=staff','paper'],
    ['','notes'], ['?type=','notes'], ['?type=unknown','notes'],
  ]) {
    await page.goto(generator+suffix);
    await route(suffix,tab);
    await page.reload();
    await route(suffix,tab);
  }
  const base = '?theme=sunny';
  await page.goto(generator+base+'#preview');
  await route(base+'#preview','notes');
  const steps = [['rhythm','rhythm'],['staff','paper'],['notes','notes']];
  const initialLength = await page.evaluate(()=>history.length);
  for (const [name,tab] of steps) {
    await page.click('[data-page='+tab+']');
    await route(base+'&type='+name+'#preview',tab);
    await page.click('[data-page='+tab+']');
  }
  assert.equal(await page.evaluate(()=>history.length),initialLength+3);
  await page.goBack();
  await route(base+'&type=staff#preview','paper');
  await page.goBack();
  await route(base+'&type=rhythm#preview','rhythm');
  await page.goBack();
  await route(base+'#preview','notes');
  await page.goForward();
  await route(base+'&type=rhythm#preview','rhythm');
  await page.reload();
  await route(base+'&type=rhythm#preview','rhythm');
  await page.goto(generator);
  assert.ok(!(await page.innerText('header')).includes('{{suite}}'));
  console.log(engine+': worksheet deep links, refresh, fallback and history passed');
  const content = ()=>page.innerHTML('#exercises');
  for (const type of ['notes','rhythm','paper']) {
    await page.click('[data-page='+type+']');
    if (type==='paper') await page.selectOption('#paperPreset',{index:3});
    await valid();
    const original = await content();
    for (const profile of viewportProfiles) {
      await page.setViewportSize(profile.viewport);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),profile.id);
      assert.ok(await page.locator('[data-page=notes]').evaluate(button => {
        const word = document.createRange();
        word.setStart(button.firstChild, 'Note '.length);
        word.setEndAfter(button.firstChild);
        return word.getClientRects().length === 1;
      }), profile.id + ' keeps Identification on one line');
      const small = await page.isVisible('#configure');
      if (small) {
        assert.ok(await page.isHidden('#options'));
        if (profile.viewport.height>=550) {
          assert.ok(await page.locator('#page').evaluate(el=>el.getBoundingClientRect().top<innerHeight),profile.id);
        }
      }
      await reviewScreenshot(page, {path:output+'/'+type+'-'+profile.id+'.png',fullPage:true});
      if (type!=='paper') {
        if (small) await page.click('#configure');
        await page.click('#'+type+' button');
        const modal = page.locator('dialog[open]');
        await modal.waitFor();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.ok(await modal.evaluate(d=>{
          const bounds=d.getBoundingClientRect();
          return bounds.left>=-1 && bounds.right<=innerWidth+1 && bounds.bottom<=innerHeight+1 && bounds.top>=-1;
        }),type+' modal '+profile.id);
        await reviewScreenshot(page, {path:output+'/'+type+'-picker-'+profile.id+'.png'});
        await page.keyboard.press('Escape');
        if (small) await page.click('#configure');
      }
    }
    await page.setViewportSize({width:1200,height:900});
    for (const [index,direction] of ['A','B','C'].entries()) {
      await page.selectOption('#design',{index});
      assert.equal(await content(),original);
      await page.evaluate(()=>document.fonts.ready);
      const sample=output+'/'+direction+'-'+type;
      if (engine==='chromium') await page.pdf({path:sample+'.pdf',preferCSSPageSize:true});
      if (direction==='B') {
        const download = page.waitForEvent('download');
        await page.click('#pdf');
        await (await download).saveAs(sample+'-download.pdf');
      }
      if (type!=='paper') {
        await page.check('#answer');
        await valid();
        assert.notEqual(await content(),original);
        if (engine==='chromium') await page.pdf({path:sample+'-key.pdf',preferCSSPageSize:true});
        await page.uncheck('#answer');
        assert.equal(await content(),original);
      } else assert.ok(await page.isHidden('#answer'));
    }
    if (type!=='paper') {
      await page.check('#answer');
      const key = await content();
      const download = page.waitForEvent('download');
      await page.click('#both');
      await (await download).saveAs(output+'/'+type+'-pair.pdf');
      assert.equal(await content(),key);
      await page.uncheck('#answer');
      assert.equal(await content(),original);
    } else assert.ok(await page.isHidden('#both'));
    if (type==='notes') {
      const questions = page.locator('#exercises .question');
      const sequence = () => questions.evaluateAll(items=>items.map(item=>item.dataset.pitch));
      const order = await sequence();
      assert.equal(order.length,30);
      for (const count of [10,15,20,25,30]) {
        await page.selectOption('#questions',String(count));
        for (const style of ['continuous','individual']) {
          await page.selectOption('#presentation',style);
          await valid();
          assert.deepEqual(await sequence(),order.slice(0,count));
          assert.equal(await page.locator('#exercises .notehead').count(),count);
          assert.deepEqual(await questions.locator(':scope > text').allTextContents(),Array.from({length:count},(_,i)=>(i+1)+'.'));
          if (style==='continuous') assert.equal(await page.locator('.staff-start').count(),Math.min(count/5,5));
        }
      }
      await page.selectOption('#design',{index:1});
      await page.selectOption('#presentation','continuous');
      await page.selectOption('#format','fixed');
      await page.check('#answer');
      assert.deepEqual(await page.locator('.solution').allTextContents(),order.map(p=>['Do','Re','Mi','Fa','Sol','La','Ti']['CDEFGAB'.indexOf(p[0])]));
      await page.selectOption('#format','letters');
      // P02/P10: the teacher can start with an existing sheet and cue the same question.
      const keep = page.locator('#keep-order');
      assert.ok(await keep.isDisabled());
      assert.ok(!await keep.isChecked());
      const chooseString = async (name,id) => {
        await page.click('#notes button');
        await page.locator('.range-picker-home').getByText('Orchestra').click();
        await page.locator('dialog[open]').getByText(name,{exact:true}).click();
        await page.click('[data-preset-id="'+id+'"]');
        await valid();
      };
      const letters = () => page.locator('.solution').allTextContents();
      await page.selectOption('#questions','10');
      await page.uncheck('#date');
      await chooseString('Cello','cello-starter');
      const independent = await letters();
      await chooseString('Viola','viola-starter');
      assert.notDeepEqual(await letters(),independent);
      await chooseString('Cello','cello-starter');
      const shared = await letters();
      assert.deepEqual(new Set(shared),new Set(['D','E','F♯','G','A']));
      await keep.check();
      for (const [name,id,octave,clef] of [
        ['Cello','cello',3,'bass'], ['Viola','viola',4,'alto'],
        ['Violin','violin',4,'treble'], ['Double bass','double-bass',3,'bass'],
      ]) {
        if (id!=='cello') await chooseString(name,id+'-starter');
        const expected = shared.map(note=>note+octave);
        assert.deepEqual(await sequence(),expected);
        assert.deepEqual(await letters(),shared);
        assert.ok(await page.isChecked('#name') && !await page.isChecked('#date'));
        assert.equal(await page.locator('.staff-start').count(),2);
        assert.equal(await page.locator('.staff-start .key-accidental').count(),4);
        const glyph = page.locator('.staff-start > g:first-child').first();
        assert.equal(await glyph.locator('circle').count(),clef==='bass'?2:0);
        assert.equal(await glyph.locator('path').count(),clef==='alto'?2:1);
        const sample = output+'/ensemble-'+id;
        if (engine==='chromium') {
          await page.pdf({path:sample+'-key.pdf',preferCSSPageSize:true});
          const download = page.waitForEvent('download');
          await page.click('#both');
          await (await download).saveAs(sample+'-pair.pdf');
        }
        await page.uncheck('#answer');
        assert.deepEqual(await sequence(),expected);
        assert.deepEqual(await letters(),[]);
        if (engine==='chromium') await page.pdf({path:sample+'.pdf',preferCSSPageSize:true});
        await page.check('#answer');
      }
      const unchanged = await content();
      await chooseString('Viola','viola-starter-g');
      assert.equal(await content(),unchanged);
      assert.match(await page.innerText('#order-hint'),/Kept Double bass/);
      await page.click('#shuffle');
      assert.notDeepEqual(await letters(),shared);
      const shuffled = await letters();
      await page.selectOption('#questions','30');
      const extended = await letters();
      assert.deepEqual(extended.slice(0,10),shuffled);
      await chooseString('Viola','viola-starter');
      assert.deepEqual(await letters(),extended);
      await keep.uncheck();
      await chooseString('Viola','viola-starter-g');
      assert.deepEqual(new Set(await letters()),new Set(['G','A','B','C','D']));
      await page.check('#date');
      await page.click('#notes button');
      await page.locator('.range-picker-home').getByText('Band').click();
      await page.locator('dialog[open]').getByText(/Clarinet/).first().click();
      await page.click('[data-preset-id="clarinet-bb-one-octave"]');
      assert.match(await page.inputValue('#heading'),/Clarinet/);
      await page.selectOption('#format','movable');
      assert.deepEqual(await page.locator('.solution').allTextContents(),(await sequence()).map(p=>['Do','Re','Mi','Fa','Sol','La','Ti']['FGABCDE'.indexOf(p[0])]));
      const title = 'Beginning Clarinet • First Octave Review for the Spring Concert';
      await page.fill('#heading',title);
      assert.equal((await page.locator('#sheet-title text').allTextContents()).join(' '),title+' · Answer key');
      await page.selectOption('#format','letters');
      await page.click('#notes button');
      await page.locator('.range-picker-home').getByText('Clef').click();
      await page.locator('.range-picker-clefs').getByText('Bass').click();
      await page.click('[data-preset-id="bass-lines"]');
      await page.check('#answer');
      assert.equal(await page.inputValue('#heading'),title);
      assert.deepEqual(new Set(await page.locator('.solution').allTextContents()),new Set(['G','B','D','F','A']));
      await page.click('#notes button');
      await page.locator('.range-picker-home').getByText('Custom').click();
      await page.getByRole('button',{name:'Accept',exact:true}).click();
      await valid();
    } else if (type==='rhythm') {
      const open = () => page.click('#rhythm button');
      const use = () => page.getByRole('button',{name:'Use these rhythms'}).click();
      const apply = async () => {
        await page.click('[data-save-counting]');
        await valid();
      };
      const toggle = value => page.locator('#custom-exercise input[value="'+value+'"]').evaluate(input=>input.click());
      await open();
      await page.click('[data-preset-id="uno-1"] .rhythm-preset-select');
      await page.keyboard.press('Escape');
      assert.equal(await content(),original);
      await open();
      await use();
      await toggle("te");
      await apply();
      assert.equal(await content(),original);
      await page.check('#answer');
      for (const id of ['uno-1','uno-2','uno-3','uno-4','uno-5','uil-1','uil-2','uil-3','uil-4','uno-2']) {
        await open();
        await page.click('#rhythm-preset-tab-'+(id.startsWith('uil')?1:0));
        await page.click('[data-preset-id="'+id+'"] .rhythm-preset-select');
        await use();
        await apply();
      }
      const detail = await page.textContent('#rhythm-detail');
      assert.ok(detail.startsWith('Uno2 · '),detail);
      await open();
      await page.click('#rhythm-preset-tab-2');
      await use();
      await apply();
      assert.equal(await page.textContent('#rhythm-detail'),detail,'visiting Custom keeps the level');
      await open();
      await page.click('#rhythm-preset-tab-2');
      for (const id of ['whole','half','quarter','quarter-rest','half-rest']) await toggle(id);
      for (const [index,offbeat] of ['+','&','te'].entries()) {
        if (index) await open();
        await use();
        await toggle(offbeat);
        await apply();
        const tokens = await page.locator('#exercises > text[text-anchor="middle"]').allTextContents();
        assert.deepEqual(tokens,Array(12).fill(['1',offbeat,'2',offbeat,'3',offbeat,'4',offbeat]).flat());
      }
      await open();
      await page.click('#rhythm-preset-tab-2');
      await toggle('6/8');
      await toggle('4/4');
      await toggle('4');
      await use();
      await apply();
      const tokens = await page.locator('#exercises > text[text-anchor="middle"]').allTextContents();
      assert.deepEqual(tokens,Array(12).fill(['1','2','3','4','5','6']).flat());
    } else {
      for (let index=0;index<5;index++) {
        await page.selectOption('#paperPreset',{index});
        await valid();
      }
      for (const clef of ['treble','bass','alto','tenor','grand','percussion','none']) {
        await page.selectOption('#paperPreset',{index:3});
        await page.selectOption('#clef',clef);
        await page.selectOption('#time','6/8');
        await page.selectOption('#bars','4');
        if (await page.isVisible('#key')) await page.selectOption('#key','Eb');
        await valid();
      }
      await page.selectOption('#paperPreset',{index:3});
      await page.selectOption('#time','4/4');
      await page.selectOption('#key','G');
      await page.selectOption('#bars','4');
      assert.equal(await page.locator('#exercises .key-accidental').count(),10);
      assert.equal(await page.locator('#exercises text').count(),4);
      await page.fill('#heading','');
      await page.uncheck('#date');
      await page.uncheck('#name');
      await valid();
      if (engine==='chromium') await page.pdf({path:output+'/piano-bars.pdf',preferCSSPageSize:true});
      await page.fill('#systems','20');
      assert.ok(await page.isDisabled('#print'));
    }
  }
  console.log('Worksheets passed:',output);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
