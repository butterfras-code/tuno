import { toFeedback } from './dig-ending.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild(), browser = await ({chromium,firefox})[engine].launch();
const output = `dist/validation/counting-corrections-${engine}`;
await mkdir(output,{recursive:true});
const report = { passed:false,engine,widths:[] };
try {
  for (const width of [320,390,1024,1440]) {
    const context = await browser.newContext({viewport:{width,height:900},hasTouch:true});
    const page = await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(new URL('/prototypes/rhythm-walk/?fixture=half-rest',host.url).href);
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator('.interaction-selector button:visible').evaluateAll(buttons=>buttons.every(button=>button.scrollWidth<=button.clientWidth)),true,'Response pill labels fit without overlap');
    const recommended = async label => {
      assert.deepEqual(await page.locator('.control--cta:not(.control--alternative):visible').allInnerTexts(), [label]);
      assert(await page.locator('.exercise-next').isEnabled());
    };
    const slots=page.locator('.count-slot'), totals=page.locator('.counting-totals');
    const shot=async name=>{await page.evaluate(()=>window.scrollTo(0,0));await reviewScreenshot(page, {path:`${output}/${width}-${name}.png`,fullPage:true});};
    assert.equal(await slots.first().evaluate(el=>el===document.activeElement),true,'Practice load selects the first count');
    assert(await slots.evaluateAll(([selected, other]) => {
      const active = getComputedStyle(selected), idle = getComputedStyle(other);
      return active.outlineStyle === 'solid' && active.backgroundColor === idle.backgroundColor &&
        active.color === idle.color && active.borderColor === idle.borderColor;
    }), 'Selection uses an outline without changing the count fill, text or border');
    const style = page.getByRole('button', {name:'Counting style', exact:true});
    await slots.nth(2).focus();
    await style.focus();
    await page.keyboard.press('Enter');
    assert(await page.locator('#settings-view-dialog').evaluate(d => d.open && d.contains(document.activeElement)));
    await page.keyboard.press('Escape');
    await page.locator('#settings-view-dialog').waitFor({state:'hidden'});
    assert(await style.evaluate(b => b === document.activeElement), 'Escape returns focus to Counting style');
    assert.equal(await slots.nth(2).getAttribute('aria-pressed'),'true','The active count survives dismissal');
    await slots.first().focus();
    assert.equal(await totals.textContent(),'Not yet checked');
    assert.equal(await page.locator('.treat-ratings > li').count(),1);
    await slots.last().focus();
    assert.equal(await page.locator('[data-unit-control=durationIndicated]').isVisible(), true);
    assert.equal(await page.locator('[data-unit-control=durationIndicated]').isEnabled(), true);
    await page.locator('[data-unit-control=durationIndicated]').tap();
    assert.equal(await page.locator('[data-unit-control=durationIndicated]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('c');
    assert.equal(await page.locator('[data-unit-control=durationIndicated]').getAttribute('aria-pressed'), 'false');
    await slots.first().focus();
    await page.locator('[data-unit-control=restMarked]').tap();
    assert.equal(await page.locator('[data-unit-control=restMarked]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-unit-control=restMarked]').tap();
    await slots.nth(0).focus(); await page.keyboard.press('1');
    await recommended('Check');
    await shot('incomplete');
    await slots.nth(1).focus(); await page.keyboard.press('4');
    await page.getByRole('button',{name:'Check',exact:true}).click(); await toFeedback(page);
    assert.equal(await page.locator('.feedback-snapshot').evaluate(el=>el===document.activeElement && !el.hidden),true,'Feedback holds the same result and takes focus');
    assert.equal(await totals.textContent(),'1 of 7 correct 14%');
    assert.equal(await slots.nth(1).getAttribute('data-tokens'),'incorrect');
    assert.equal(await slots.nth(2).getAttribute('data-tokens'),'missing');
    assert.equal(await slots.nth(0).getAttribute('data-rests'),'missing');
    assert.equal(await slots.nth(0).getAttribute('data-duration'),'missing');
    assert.equal(await slots.nth(0).getAttribute('data-tokens'),null);
    assert.equal(await page.locator('.passage-feedback').count(),0);
    assert.equal(await page.locator('.count-problem-marker').count(),0);
    assert.equal(await slots.nth(1).textContent(),'4');
    const answers = await slots.allTextContents();
    await recommended('Edit Counts');
    await page.getByRole('button',{name:'Edit Counts',exact:true}).click();
    assert.deepEqual(await slots.allTextContents(),answers);
    assert(await slots.first().evaluate(n=>n===document.activeElement),'first unit needs Rest and Connect');
    await slots.nth(1).focus();
    const focused = await slots.nth(1).evaluate(el => ({
      focus: getComputedStyle(el).outlineStyle,
      focusColor: getComputedStyle(el).outlineColor,
      error: getComputedStyle(el,'::before').borderStyle,
      errorColor: getComputedStyle(el,'::before').borderColor,
    }));
    assert.equal(focused.focus,'solid'); assert.equal(focused.error,'dashed');
    assert.notEqual(focused.focusColor,focused.errorColor);
    const explanation = await page.locator('.count-correction-context').textContent();
    for (const aspect of ['count','rest','connect']) assert(explanation.toLowerCase().includes(aspect));
    assert.equal(await page.locator('[data-unit-control]').count(), 2);
    assert.equal(await page.locator('[data-unit-control=restMarked]').isVisible(), true);
    assert.equal(await page.locator('[data-unit-control=durationIndicated]').isVisible(), true);
    await shot('incorrect');
    await slots.nth(1).focus(); await page.keyboard.press('2');
    await recommended('Check Again');
    assert.equal(await slots.nth(1).getAttribute('data-tokens'),'edited');
    assert.equal(await totals.textContent(),'1 of 7 correct 14%');
    assert.match(await page.locator('.counting-confirmation').textContent(),/awaiting/);
    await slots.nth(1).click();
    // The count was changed since Check, so nothing may call it right yet.
    assert.match(await page.locator('.count-correction-context').textContent(),/missing something/);
    assert.doesNotMatch(await page.locator('.count-correction-context').textContent(),/right/);
    assert.equal(await slots.nth(1).evaluate(el=>getComputedStyle(el).borderStyle),'dotted');
    assert.equal(await slots.nth(1).textContent(),'2');
    await shot('awaiting-check');
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    await page.getByRole('button',{name:'Check Again',exact:true}).click(); await toFeedback(page);
    assert.equal(await totals.textContent(),'2 of 7 correct 29%');
    assert.equal(await slots.nth(1).getAttribute('data-tokens'),null);
    await page.locator('.treat-details > summary').click();
    await page.locator('.counting-problem-link').last().click();
    const target = await page.evaluate(()=>{const s=document.querySelector('.passage-scroll').getBoundingClientRect(),a=document.activeElement.getBoundingClientRect();return {inside:a.left>=s.left-1&&a.right<=s.right+1,active:document.activeElement.matches('.count-slot')};});
    assert.deepEqual(target,{inside:true,active:true});
    for (const [i,key] of ['1','2','3','4','&'].entries()) {await slots.nth(i).focus();await page.keyboard.press(key);}
    assert(await slots.first().evaluate(b => b === document.activeElement), 'The last count goes on to the spot that still needs marks');
    await page.keyboard.press('r'); await page.keyboard.press('c');
    await recommended('Check Again');
    assert.equal(await totals.textContent(),'2 of 7 correct 29%');
    const checkedExercise = await page.locator('.passage').getAttribute('data-exercise-id');
    await page.keyboard.press('Enter'); await toFeedback(page);
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'),checkedExercise,'checking with Enter does not activate Next prematurely');
    assert.equal(await page.locator('.feedback-snapshot').evaluate(el=>el===document.activeElement && !el.hidden),true,'Feedback holds the completed result and takes focus');
    assert.equal(await totals.textContent(),'7 of 7 correct 100%');
    assert.equal(await page.locator('.counting-rating').getAttribute('data-bones'),'5');
    assert.equal(await page.locator('.count-problem-marker').count(),0);
    assert.equal(await page.getByRole('button',{name:'Next Exercise',exact:true}).isVisible(),true);
    assert.equal(await page.locator('.count-slot[data-correction], .count-slot[data-awaiting-check]').count(),0);
    // A nearly perfect checked answer earns four, and edits keep that confirmed rating.
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    await slots.last().focus(); await page.keyboard.press('Backspace');
    assert.equal(await page.locator('.counting-rating').getAttribute('data-bones'),'5');
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    await page.getByRole('button',{name:'Check Again',exact:true}).click(); await toFeedback(page);
    assert.equal(await totals.textContent(),'6 of 7 correct 86%');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'),checkedExercise,'Enter keeps incorrect work in review');
    await recommended('Edit Counts');
    await page.getByRole('button',{name:'Edit Counts'}).click();
    assert(await slots.last().evaluate(n=>n===document.activeElement));
    await page.getByRole('button',{name:'Feedback',exact:true}).evaluate(tab => tab.click());
    assert.equal(await page.locator('.counting-rating').getAttribute('data-bones'),'4');
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    await slots.last().focus(); await page.keyboard.press('&');
    assert.equal(await page.locator('.counting-rating').getAttribute('data-bones'),'4');
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    await page.getByRole('button',{name:'Check Again',exact:true}).click(); await toFeedback(page);
    assert.equal(await totals.textContent(),'7 of 7 correct 100%');
    assert.equal(await page.locator('.counting-rating').getAttribute('data-bones'),'5');
    assert.equal(await page.locator('.feedback-action').textContent(),'Next exercise');
    await recommended('Next exercise');
    await shot('corrected');
    const identity=await page.locator('.passage').getAttribute('data-exercise-id');
    for (const panel of ['Perform','Counts']) await page.getByRole('button',{name:panel,exact:true}).click();
    assert.equal(await totals.textContent(),'7 of 7 correct 100%');
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'),identity);
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter'); await toFeedback(page);
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'),identity,'Holding Enter stops at feedback');
    assert.equal(await totals.textContent(),'7 of 7 correct 100%');
    await page.keyboard.press('Enter');
    assert(await slots.first().evaluate(b => b === document.activeElement && b.getAttribute('aria-pressed') === 'true'),
      'A fresh Enter after perfect feedback starts at the first count');
    assert.equal(await totals.textContent(),'Not yet checked');
    assert.notEqual(await page.locator('.passage').getAttribute('data-exercise-id'),identity);
    await page.locator('[data-counting-preference="restAppearance"][value="slashes"]').evaluate(el => { el.checked=true; el.dispatchEvent(new Event('change',{bubbles:true})); });
    await page.locator('[data-save-counting]').evaluate(el => el.click());
    await page.locator('[data-preset]').evaluate(el => { el.value='half-rest'; el.dispatchEvent(new Event('change',{bubbles:true})); });
    await slots.first().focus(); await page.keyboard.press('r');
    await page.getByRole('button',{name:'Check',exact:true}).click(); await toFeedback(page);
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    assert.equal(await slots.first().evaluate(el => el.classList.contains('rest-slashed') && getComputedStyle(el,'::after').transform !== 'none' && getComputedStyle(el,'::before').borderStyle === 'dashed'),true,'Rest slashes and correction border coexist');
    for (const fixture of ['tie-across-bar','dense-sixteenths','dotted-quarter','triplet-mixed-3']) {
      await page.locator('[data-preset]').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));},fixture);
      await slots.first().focus(); await page.keyboard.press('4');
      await page.getByRole('button',{name:'Check',exact:true}).click(); await toFeedback(page);
      await page.locator('.treat-details > summary').click();
      await page.locator('.counting-problem-link').last().click();
      await page.waitForTimeout(100);
      assert.equal(await page.evaluate(()=>{const s=document.querySelector('.passage-scroll').getBoundingClientRect(),a=document.activeElement.getBoundingClientRect();return a.left>=s.left-1&&a.right<=s.right+1;}),true,fixture);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,fixture);
      if(fixture==='tie-across-bar') {
        const cross=await slots.evaluateAll(nodes=>{const group=nodes.filter(n=>n.dataset.duration==='missing');return group.map(n=>({id:n.dataset.unitId,measure:n.closest('[data-measure]').dataset.measure}));});
        assert(cross.some(a=>cross.some(b=>a.id===b.id&&a.measure!==b.measure)),'Tied duration markers span bars');
      }
    }
    await page.locator('[data-preset]').evaluate(el=>{el.value='half-rest';el.dispatchEvent(new Event('change',{bubbles:true}));});
    await slots.first().focus(); await page.keyboard.press('4');
    await slots.last().focus();
    await page.locator('[data-unit-control=durationIndicated]').tap();
    await page.keyboard.press('r');
    await page.getByRole('button',{name:'Check',exact:true}).click(); await toFeedback(page);
    await page.getByRole('button',{name:'Counts',exact:true}).evaluate(tab => tab.click());
    assert.equal(await slots.last().getAttribute('data-duration'),'incorrect');
    assert.equal(await slots.last().getAttribute('data-rests'),'incorrect');
    await shot('short-note-markings');
    await slots.last().focus(); await page.keyboard.press('c'); await page.keyboard.press('r');
    assert.equal(await slots.last().getAttribute('data-duration'),'edited');
    await page.getByRole('button',{name:'Check Again',exact:true}).click(); await toFeedback(page);
    assert.equal(await slots.last().getAttribute('data-duration'),null);
    if (width >= 1024) {
      await page.goto(new URL('/rhythm/?fixture=half-rest',host.url).href);
      const controls = page.locator('.plan-token-palette button, .plan-unit-controls button, .write-actions button');
      assert(await controls.evaluateAll(nodes => nodes.length > 0 && nodes.every(node => {
        const box = node.getBoundingClientRect();
        return box.width >= 56 && box.height >= 52 && box.bottom <= innerHeight;
      })), 'Desktop count, edit and check targets fit');
      for (const symbol of ['1','2','3','4','+']) {
        await page.getByRole('button',{name:'Enter '+symbol,exact:true}).click();
      }
      assert.equal(await page.evaluate(() => scrollY),0);
      assert(await page.getByRole('button',{name:'Check',exact:true}).evaluate(b => b === document.activeElement));
      await page.keyboard.press('ArrowLeft');
      assert(await slots.last().evaluate(b => b === document.activeElement));
    }
    // Complete a connected rest by touch, leaving the first position blank.
    await page.goto(new URL('/rhythm/?fixture=all-rests',host.url).href);
    await slots.nth(1).tap();
    const token = page.getByRole('button',{name:'Enter 1',exact:true});
    await token.tap();
    await page.locator('[data-unit-control=restMarked]').tap();
    await page.locator('[data-unit-control=durationIndicated]').tap();
    await token.tap(); await token.tap();
    assert(await slots.first().evaluate(b => b === document.activeElement));
    await token.focus();
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    const check = page.getByRole('button',{name:'Check',exact:true});
    assert(await check.evaluate(b => b === document.activeElement));
    assert.equal(await totals.textContent(),'Not yet checked');
    // Check cancellation without actually navigating away from the exercise.
    for (const modifier of ['altKey','metaKey','ctrlKey','shiftKey']) {
      const untouched = await check.evaluate((button, modifier) => {
        const event = new KeyboardEvent('keydown', {key:'ArrowLeft', bubbles:true, cancelable:true, [modifier]:true});
        return button.dispatchEvent(event) && document.activeElement === button;
      }, modifier);
      assert(untouched, modifier + ' + ArrowLeft stays available to the browser');
    }
    await page.keyboard.press('ArrowLeft');
    assert(await slots.first().evaluate(b => b === document.activeElement));
    await slots.last().tap();
    for (const control of ['restMarked','durationIndicated']) {
      assert.equal(await page.locator('[data-unit-control='+control+']').getAttribute('aria-pressed'),'true');
    }
    await token.tap();
    assert(await check.evaluate(b => b === document.activeElement));
    await page.keyboard.press('Enter'); await toFeedback(page);
    assert(await page.locator('.feedback-snapshot').isVisible());
    assert.deepEqual(errors,[]); report.widths.push(width);await context.close();
  }
  report.passed=true;
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await browser.close();await host.close();}
console.log(JSON.stringify(report));
