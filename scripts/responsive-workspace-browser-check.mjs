import { pastDig } from './rhythm-browser-controls.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await hostBuild();
const browser = await ({ chromium, firefox })[engine].launch(engine === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : { firefoxUserPrefs: { 'media.autoplay.default': 0 } });
const output = `dist/validation/responsive-workspace-${engine}`;
const assessmentSource = await readFile(new URL('./rhythm-assessment-browser-scenarios.js', import.meta.url), 'utf8');
const report = { passed: false, engine, layouts: [], assessments: [], physicalDeviceChecks: 'not performed' };
await mkdir(output, { recursive: true });
try {
  for (const width of [320, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true });
    await pastDig(context);
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = new URL('/prototypes/rhythm-walk/', host.url).href;
    await page.goto(url); await page.evaluate(() => document.fonts.ready);
    await reviewScreenshot(page, { path: `${output}/${width}-default.png`, fullPage: true });
    await page.getByRole('button', { name: 'Perform', exact: true }).click();
    await page.locator('.tap-response').waitFor({ state: 'visible' });
    await reviewScreenshot(page, { path: `${output}/${width}-perform.png`, fullPage: true });
    await page.goto(`${url}?fixture=dense-sixteenths`);
    const layouts = await page.evaluate(async () => {
      const checks = [], q = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
      const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
      const settle = () => new Promise(r => setTimeout(r, 100));
      const checkEnd = label => {
        const scroll = q('.passage-scroll'), last = all('.passage-strip .notation').at(-1);
        const right = last.getBoundingClientRect().right - scroll.getBoundingClientRect().left + scroll.scrollLeft;
        check(scroll.scrollWidth - right >= 17, label + ': paper beyond the final barline');
      };
      const panel = name => all('.interaction-selector button').find(b => b.textContent === name).click();
      const choose = (selector, value) => { const input = q(selector); input.value = value; input.dispatchEvent(new Event('change', { bubbles: true })); };
      const rect = selector => q(selector).getBoundingClientRect();
      const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      check(!q('.shared-controls') && !all('#practice-view summary').some(el => el.textContent === 'Exercise settings'), 'Practice omits the extra Exercise settings disclosure');
      q('.rhythm-preset-trigger').click();
      q('#rhythm-preset-tab-2').click();
      check(q('.custom-exercise-dialog').open && q('.custom-exercise-dialog [data-level-details]') && q('.custom-exercise-dialog .testing-fixtures'), 'Customize retains level requirements and opt-in testing fixtures');
      q('[data-level-details]').open = true; await settle();
      check(visible(q('[data-level-details] p')) && q('.custom-exercise-dialog').scrollWidth <= q('.custom-exercise-dialog').clientWidth, 'Requirements remain readable without dialog overflow');
      q('.custom-exercise-dialog').close(); await settle();
      const header = rect('.app-header');
      check(all('.app-header > *').filter(visible).every(el => { const r = el.getBoundingClientRect(); return r.top >= header.top && r.bottom <= header.bottom; }), 'Header controls remain within the shared header');
      check(!q('[aria-label="Mode"]') && all('.interaction-selector button').filter(visible).length === 3, 'Response selector keeps 3 tabs (Counts, Perform, Feedback) at every width');
      check(all('.interaction-selector button').filter(visible).every(button => button.scrollWidth <= button.clientWidth), 'Response pill labels fit without overlap');
      const level = rect('.rhythm-preset-trigger'), next = rect('.setup-actions button');
      check(Math.abs(level.bottom - next.bottom) < 1 && level.right <= next.left, 'Choose rhythms and Next Exercise share one row');
      check(!q('.exercise-overview-row .feedback-snapshot') && !visible(q('.feedback-snapshot')), 'Feedback starts hidden in the input area');
      panel('Feedback');
      check(visible(q('.feedback-snapshot')) && !visible(q('.count-palette-host')) && !visible(q('.write-actions')), 'Feedback replaces the input surface');
      panel('Perform');
      await settle();
      checkEnd('Perform');
      const performBars = all('.passage-strip .plan-measure').map(el => el.getBoundingClientRect());
      check(performBars.length === 4 && performBars.every(bar => Math.abs(bar.top - performBars[0].top) < 1), 'Four performance measures stay on one row');
      check(rect('.tap-response').top + 44 <= innerHeight, 'Performance pad exposes a usable target below the score at the initial scroll position');
      const performScroll = q('.passage-scroll');
      check(q('.rhythm-overview').hidden === (performScroll.scrollWidth <= performScroll.clientWidth + 1), 'Performance overview appears when the score overflows');
      const ratings = all('.treat-ratings > li');
      check(ratings.length === 0, 'Unscored skills have no rating cards');
      check(q('.feedback-snapshot').dataset.scored === 'false', 'Feedback is quiet before scoring');
      const optionControls = q('.performance-setup');
      check(optionControls.querySelectorAll('input[type=checkbox]').length === 2, 'Metronome and written-count toggles live directly inside Perform');
      check(visible(optionControls.querySelector('[data-setting="how-to-play"]')), 'Tap / Tap + Hold segmented control is directly visible in Perform');
      check(all('.performance-setup button, .performance-setup .rhythm-toggle').every(el => visible(el) && el.scrollWidth <= el.clientWidth + 1), 'Perform control labels fit without clipping');
      check(document.documentElement.scrollWidth <= innerWidth, 'Perform panel causes no horizontal overflow');
      check(!q('.counting-rating') && q('.passage').classList.contains('counts-hidden'), 'Perform shows performance feedback and hides written counts by default');
      const showCounts = optionControls.querySelector('input[aria-label="Show written counts during performance"]');
      showCounts.checked=true; showCounts.dispatchEvent(new Event('change'));
      check(!q('.passage').classList.contains('counts-hidden') && all('.answer-area').every(area=>area.inert), 'Perform can show read-only written counts');
      showCounts.checked=false; showCounts.dispatchEvent(new Event('change'));
      panel('Counts');
      check(q('.counting-rating') && !q('[data-metric="rhythm"]') && !q('.passage').classList.contains('counts-hidden'), 'Counts restores editable counts and counting-only feedback');
      for (const fixture of ['dense-sixteenths', 'dotted-quarter', 'tie-across-bar', 'half-rest', 'triplet-mixed-3']) {
        choose('[data-preset]', fixture); await settle();
        checkEnd(fixture);
        const bars = all('.plan-measure').map(el => el.getBoundingClientRect());
        check(bars.every(r => Math.abs(r.top - bars[0].top) < 1), `${fixture}: continuous music`);
        const scroll = q('.passage-scroll');
        check(q('.rhythm-overview').hidden === (scroll.scrollWidth <= scroll.clientWidth + 1), `${fixture}: conditional minimap`);
        check(rect('.shared-interaction').top >= rect('.passage').bottom - 1, `${fixture}: dock clears notation and mode controls`);
        check(document.documentElement.scrollWidth <= innerWidth, `${fixture}: no page overflow`);
        const tokens = all('[data-count-id]');
        if (tokens.length) {
          tokens.at(-1).click(); await settle();
          const last = tokens.at(-1).getBoundingClientRect(), view = scroll.getBoundingClientRect();
          check(last.left >= view.left - 1 && last.right <= view.right + 1, `${fixture}: selection following retained`);
        }
      }
      choose('[data-preset]', 'half'); await settle();
      q('[data-count-id]').click(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true }));
      const answer = all('[data-count-id]').map(el => el.textContent).join('|'), identity = q('.passage').dataset.exerciseId;
      for (const name of ['Perform', 'Counts']) panel(name);
      check(answer === all('[data-count-id]').map(el => el.textContent).join('|') && q('.passage').dataset.exerciseId === identity, 'Modes retain written answers and exercise');
      q('.rhythm-preset-trigger').click();
      q('#rhythm-preset-tab-0').click();
      q('[data-preset-id="uno-2"] .rhythm-preset-select').click();
      all('#custom-exercise button').find(b => b.textContent === 'Use these rhythms').click();
      all('#custom-exercise button').find(b => b.textContent === 'Start practice').click();
      await settle();
      check(all('[data-count-id]').every(el => el.textContent === '·') && q('.passage').dataset.exerciseId !== identity && !q('.exercise-summary').textContent.includes('Pending settings'), 'Start practice generates the selected rhythm configuration and clears responses');
      q('[data-count-id]').click(); document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '4', bubbles: true, cancelable: true }));
      all('.write-actions button').find(b => b.textContent === 'Check').click();
      check(q('.dig-ending').open, 'Check shows its result in the dig'); q('.dig-ending').close(); await settle(); panel('Feedback');
      q('.treat-details').open = true; await settle();
      check(visible(q('.treat-details .counting-problem-link, .treat-details p')) && q('.feedback-snapshot').contains(document.activeElement) && rect('.feedback-snapshot').top >= rect('.passage').bottom, 'Feedback sits below the score');
      q('.treat-details').open = false;
      return { width: innerWidth, assertions: checks.length, checks };
    });
    report.layouts.push(layouts);
    if (width <= 760) {
      const response = page.getByRole('group', { name: 'Choose response' });
      await response.getByRole('button', { name: 'Perform', exact: true }).click();
      const howToPlay = page.getByRole('group', { name: 'How to play', exact: true });
      const tapBtn = howToPlay.getByRole('button', { name: 'Tap', exact: true });
      const holdBtn = howToPlay.getByRole('button', { name: 'Tap + Hold', exact: true });
      const metronome = page.getByRole('checkbox', { name: 'Metronome during exercise', exact: true });
      const writtenCounts = page.getByRole('checkbox', { name: 'Show written counts during performance', exact: true });
      await holdBtn.click(); await metronome.uncheck(); await writtenCounts.check();
      await page.setViewportSize({ width: 1024, height: 844 });
      assert.ok(await howToPlay.isVisible(), 'Desktop keeps configuration above performance pad');
      assert.equal(await holdBtn.getAttribute('aria-pressed'), 'true');
      assert.equal(await metronome.isChecked(), false);
      assert.equal(await writtenCounts.isChecked(), true);
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await holdBtn.getAttribute('aria-pressed'), 'true', 'Resizing preserves the selected play style');
      assert.equal(await metronome.isChecked(), false);
      assert.equal(await writtenCounts.isChecked(), true);
      await tapBtn.click(); await metronome.check(); await writtenCounts.uncheck();
      if (width === 390) {
        // Space starts the pad even when another Perform button/control holds focus.
        await page.getByRole('button', { name: 'Perform', exact: true }).focus();
        await page.keyboard.press('Space');
        await page.locator('.tap-response.active').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Performance pad', exact: true }).evaluate(n => n === document.activeElement), true, 'Space focuses the pad and starts performance from another focused button');
        await page.getByRole('button', { name: 'Stop', exact: true }).click();
        assert.equal(await page.locator('.tap-response.active').count(), 0, 'Stop cancels active performance');
        await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
        await page.getByRole('button', { name: 'Perform', exact: true }).click();
      }
      await response.getByRole('button', { name: 'Counts', exact: true }).click();
    }
    for (const height of [568, 420, 844]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(100);
      for (const y of [0, 120, 260]) {
        await page.evaluate(y => scrollTo(0, y), y); await page.waitForTimeout(60);
        assert.ok(await page.evaluate(() => {
          const q = s => document.querySelector(s), dock = q('.shared-interaction').getBoundingClientRect(), mode = q('.passage').getBoundingClientRect(), area = q('.practice-workspace').getBoundingClientRect();
          const noArtificialGap = q('.practice-workspace').classList.contains('dock-roomy') || dock.top - mode.bottom < 20;
          const beside = dock.left >= mode.right && dock.left - mode.right < 20 && Math.abs(dock.top - mode.top) <= 1;
          const below = noArtificialGap && dock.top >= mode.bottom - 1;
          return (below || beside) && dock.right <= area.right + 1 && dock.bottom <= area.bottom + 1 && document.documentElement.scrollWidth <= innerWidth;
        }), `${width}x${height}: dock stays inside workspace and never overlays preceding content`);
      }
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.exposeFunction('__assessmentSnapshot', async () => {
      assert.equal(await page.getByRole('button', {name:'Feedback',exact:true}).getAttribute('aria-pressed'), 'true', 'Completed performance opens Feedback');
      await page.locator('.treat-details').evaluate(el => { el.open = true; });
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(100);
      assert.equal(await page.locator('.treat-ratings > li:not(.counting-rating)').count(), 4);
      assert.ok(await page.locator('[data-metric="hold"]').getAttribute('data-bones'));
      await reviewScreenshot(page, { path: `${output}/${width}-expanded-feedback.png`, fullPage: true });
      await page.getByRole('button', {name:'Perform',exact:true}).click();
    });
    await page.evaluate(() => { window.__assessmentScenario = 'accepted'; });
    await page.addScriptTag({ content: assessmentSource });
    report.assessments.push(await page.evaluate(() => window.__assessmentCheck));
    // Additional Tap and silent-capture checks keep hold placeholders honest.
    if (width === 390) {
      await page.evaluate(() => { window.__assessmentSnapshot = undefined; });
      for (const scenario of ['keyboard', 'no-input', 'cancellation']) {
        await page.evaluate(s => { window.__assessmentScenario = s; }, scenario);
        await page.addScriptTag({ content: assessmentSource });
        report.assessments.push(await page.evaluate(() => window.__assessmentCheck));
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  report.passed = true;
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  await browser.close(); await host.close();
}
