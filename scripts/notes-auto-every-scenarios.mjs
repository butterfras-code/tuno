import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { viewportProfiles } from './viewport-profiles.mjs';
import { startPractice } from './notes-setup-helpers.mjs';

export async function checkAutoEvery(browser,host) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror',e => errors.push(e.message));
  const layouts = async screen => {
    for (const profile of viewportProfiles) {
      await page.setViewportSize(profile.viewport);
      if (screen === 'setup') await page.locator('.auto-selected').scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),profile.id + ' ' + screen);
      await reviewScreenshot(page, {path:`dist/validation/auto-every/${browser.browserType().name()}/${profile.id}-${screen}.png`});
    }
  };
  try {
    await page.addInitScript(() => {
      // M01: the first task can exceed the live scheduler's late-click guard.
      const observer = new MutationObserver(() => {
        if (!document.querySelector('.practice-view[data-screen=playing] .practice-play:not([hidden])')) return;
        observer.disconnect();
        const until = performance.now() + 170;
        while (performance.now() < until) { /* slow opening render */ }
      });
      observer.observe(document,{subtree:true,attributes:true,childList:true});
      window.practiceClicks = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function(time) {
        window.practiceClicks.push({frequency:this.frequency.value,time,scheduled:this.context.currentTime});
        return start.call(this,time);
      };
    });
    await page.goto(new URL('/notes/',host.url).href);
    await page.getByRole('button',{name:'Auto Every',exact:true}).click();
    assert.equal(await page.getByLabel('Show next note').isChecked(),true);
    assert.equal(await page.getByLabel('Metronome',{exact:true}).isChecked(),true);
    await page.getByLabel('Note duration').selectOption('2');
    await layouts('setup');
    await startPractice(page);
    const play = page.locator('.practice-play:visible');
    const current = play.locator('.staff').first();
    await play.locator('.upcoming-note').waitFor();
    assert.equal(await current.getAttribute('data-value'),'dotted-half');
    await page.waitForFunction(() => window.practiceClicks.length >= 5);
    const clicks = await page.evaluate(() => window.practiceClicks.slice(0,5));
    assert.deepEqual(clicks.map(c => c.frequency),[2880,2160,2160,2880,2160]);
    assert.ok(clicks[0].time > clicks[0].scheduled,'opening accent scheduled ahead');
    for (const [i,click] of clicks.entries())
      assert.ok(Math.abs(click.time - clicks[0].time - i * .75) < .001,'pulse ' + i + ' keeps tempo');
    await layouts('playing');
    await play.getByRole('button',{name:'Metronome on'}).click();
    await play.getByRole('button',{name:'Pause',exact:true}).click();
    await play.getByRole('button',{name:'Resume',exact:true}).click();
    assert.match(await play.locator('.practice-beats').textContent(),/Count in/);
    await play.locator('.upcoming-note').waitFor();
    const preview = (await play.locator('.upcoming-note').getAttribute('aria-label')).replace(/^Next note, /,'');
    const initial = await current.getAttribute('aria-label');
    const positions = ['first line','first space','second line','second space','third line','third space','fourth line','fourth space','fifth line'];
    const letter = 'efgabcdef'[positions.findIndex(value => initial.includes(value))];
    assert.ok(letter);
    await page.keyboard.press(letter === 'f' ? 'g' : 'f');
    assert.equal(await play.locator('.answer-feedback-announcement').textContent(),'Try again');
    await page.keyboard.press(letter);
    assert.match(await play.locator('.counts').textContent(),/1 correct/);
    assert.equal(await current.getAttribute('aria-label'),initial);
    const nextLetter = 'efgabcdef'[positions.findIndex(value => preview.includes(value))];
    // Answer as soon as the input reopens. Capture the staff and score in the same browser turn.
    const early = await play.locator(`.answer[data-letter="${nextLetter.toUpperCase()}"][data-accidental="0"]`).first().evaluate(button => new Promise(resolve => {
      function press() {
        if (button.getAttribute('aria-disabled') === 'true') return;
        observer.disconnect();
        button.click();
        resolve({label:document.querySelector('.practice-play .staff').getAttribute('aria-label'),counts:document.querySelector('.practice-play .counts').textContent});
      }
      const observer = new MutationObserver(press);
      observer.observe(button,{attributes:true,attributeFilter:['aria-disabled']}); press();
    }));
    assert.equal(early.label,initial);
    assert.match(early.counts,/1 correct/);
    await page.waitForFunction(() => document.querySelector('.practice-play .counts')?.textContent.includes('2 correct'));
    assert.equal(await current.getAttribute('aria-label'),preview);
    await play.getByRole('button',{name:'Finish',exact:true}).click();
    const results = page.locator('.practice-results:visible,.tug-outro:modal');
    await results.waitFor();
    await layouts('results');
    assert.deepEqual(errors,[]);
  } catch (error) {
    await captureFailure(browser, error);
    throw error;
  } finally { await page.close(); }
}
