import { toFeedback } from './dig-ending.mjs';
import { captureFailure, reviewScreenshot, savesPictures } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { hostBuild } from './test-host.mjs';
const engine = process.env.TUNO_BROWSER || 'chromium';
const host = process.env.COUNT_WRITING_URL ? null : await hostBuild();
const url = process.env.COUNT_WRITING_URL || new URL('/prototypes/rhythm-walk/', host.url).href;
const browser = await ({ chromium, firefox })[engine].launch();
const output = `dist/validation/counting-plan-${engine}`;
const source = await readFile(new URL('./counting-plan-browser-scenarios.js', import.meta.url), 'utf8');
const workspaceSource = await readFile(new URL('./writing-workspace-browser-scenarios.js', import.meta.url), 'utf8');
const linkSource = await readFile(new URL('./counting-link-browser-scenarios.js', import.meta.url), 'utf8');
const report = { engine, url, passed: false, checks: [], physicalDeviceChecks: 'not performed' };
try {
  await mkdir(output, { recursive: true });
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const widths = [320, 390, 768, 1024, 1280, 1366, 1440, 1536, 1920, 2560];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${url}?fixture=half`);
    await page.evaluate(() => document.fonts.ready);
    await page.addScriptTag({ content: source });
    // Repeat entry, grading and counting rules on a phone and a laptop.
    // All widths still exercise real keyboard and pointer input, cross-bar
    // ties, parentheses, duration lines, dense notation and navigation.
    const checkRules = width === 390 || width === 1366;
    report.checks.push(await page.evaluate(checkRules => countingPlanScenarios(window, { checkRules }), checkRules));
    await page.locator('[data-count-id]').first().focus();
    await page.keyboard.press('1'); await page.keyboard.press('c');
    assert.equal(await page.locator('[data-count-id]').first().textContent(), '1');
    assert.equal(await page.locator('.sustained').count(), 1);
    await page.addScriptTag({ content: workspaceSource });
    report.checks.push(await page.evaluate(() => writingWorkspaceScenarios()));
    await page.locator('[data-preset]').evaluate(el => { el.value = 'dense-sixteenths'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(100);
    const overview = await page.locator('.rhythm-overview').boundingBox();
    await page.mouse.click(overview.x + overview.width * .95, overview.y + overview.height / 2);
    const afterTap = await page.locator('.passage-scroll').evaluate(el => el.scrollLeft);
    assert.ok(afterTap > 0, 'Overview tap navigates the passage');
    const window = await page.locator('.rhythm-overview-window').boundingBox();
    await page.mouse.move(window.x + window.width / 2, window.y + window.height / 2);
    await page.mouse.down();
    await page.mouse.move(window.x + window.width / 2 - 30, window.y + window.height / 2, { steps: 5 });
    await page.mouse.up();
    assert.ok(await page.locator('.passage-scroll').evaluate(el => el.scrollLeft) < afterTap, 'Dragging the overview window navigates continuously');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('[data-count-id]').last().focus();
    await page.keyboard.press('ArrowLeft');
    assert.ok(await page.locator('[data-count-id]').nth(62).evaluate(el => {
      const viewport = el.closest('.passage-scroll').getBoundingClientRect(), r = el.getBoundingClientRect();
      return r.left >= viewport.left && r.right <= viewport.right;
    }), 'Reduced-motion keyboard navigation keeps the selected count visible');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('[data-count-id]').first().click();
    await page.evaluate(() => scrollTo(0, 0));
    await reviewScreenshot(page, { path: `${output}/${width}.png`, fullPage: true });
  }
  // Exercise link semantics once. Resize the open fallback to keep every responsive assertion.
  await page.exposeFunction('checkFallbackWidths', async () => {
    const field = page.frameLocator('#link-test').locator('#settings-view-dialog .activity-share-url');
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await field.isVisible(), `Fallback field is visible at ${width}px`);
      const fits = await field.evaluate(el => {
        const view = el.ownerDocument.defaultView;
        const box = el.getBoundingClientRect();
        return el.ownerDocument.documentElement.scrollWidth <= view.innerWidth + 1
          && box.width > 0 && box.left >= -1 && box.right <= view.innerWidth + 1;
      });
      assert.ok(fits, `Fallback field and page fit at ${width}px`);
    }
  });
  await page.addScriptTag({ content: linkSource });
  report.checks.push(await page.evaluate(async () => {
    const load = async search => {
      document.querySelector('#link-test')?.remove();
      const frame = document.createElement('iframe'); frame.id = 'link-test';
      frame.style = 'position:fixed;inset:0;width:100%;height:100%;border:0;background:white;z-index:999999';
      frame.src = '/prototypes/rhythm-walk/' + search;
      const ready = new Promise(resolve => { frame.onload = resolve; });
      document.body.append(frame); await ready; await frame.contentDocument.fonts.ready;
      return frame.contentWindow;
    };
    return countingLinkScenarios(load, localStorage, window.checkFallbackWidths);
  }));
  await page.evaluate(() => document.querySelector('#link-test').remove());
  // Save, cancel, reload and keyboard handling are the same settings flow.
  // Perform it on a phone and a Chromebook. Measure each open state at all sizes.
  for (const profile of viewportProfiles.filter(p => ['phone', 'chromebook'].includes(p.id))) {
    const eachSize = async inspect => {
      for (const size of viewportProfiles) {
        if (size.hasTouch !== profile.hasTouch) continue;
        await page.setViewportSize(size.viewport);
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        await inspect(size);
      }
      await page.setViewportSize(profile.viewport);
    };
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => localStorage.removeItem('tuno.rhythm-walk.preferences.v1'));
    await page.goto(`${url}?fixture=half`);
    await page.evaluate(() => document.fonts.ready);
    const counts = page.locator('[data-count-id]');
    const identity = await page.locator('.passage').getAttribute('data-exercise-id');
    await counts.nth(0).focus(); await page.keyboard.press('1');
    await counts.nth(1).focus(); await page.keyboard.press('2');
    await page.keyboard.press('c');
    await page.getByRole('button', { name: 'Check', exact: true }).click(); await toFeedback(page);
    const grading = await page.locator('.counting-totals').textContent();
    await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    const saved = page.locator('[data-save-counting]');
    const reopen = async () => {
      await page.waitForURL(url => url.hash !== '#settings');
      assert(await page.locator('.counting-style-trigger').evaluate(b => b === document.activeElement));
      await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    };
    const saveAndReopen = async () => { await saved.click(); await reopen(); };
    assert.equal(await page.locator('#page-title').evaluate(el=>el.classList.contains('sr-only')),true,'Settings has no visible page heading');
    assert.equal(await page.locator('#settings-view .settings-intro, #settings-view .setting-heading, #settings-view .counting-help, #settings-view .counting-share').count(),0);
    await page.getByRole('button',{name:'Share settings',exact:true}).waitFor({state:'visible'});
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Help',exact:true}).click();
    assert.match(await page.locator('#help-view').innerText(),/some boxes may need to be filled in again/);
    assert.match(await page.locator('#help-view').innerText(),/arrow keys to move between boxes/);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    await page.locator('#settings-view').waitFor({state:'visible'});
    assert.deepEqual(await page.locator('.counting-settings-group').evaluateAll(groups => groups.map(group => [...group.children].filter(child => child.tagName === 'LEGEND' || child.tagName === 'FIELDSET').map(child => child.tagName === 'LEGEND' ? child.textContent : child.querySelector('legend').textContent))), [['Counting', 'Syllables', 'Rests'], ['Subdivision', 'Long Notes', 'Connecting line', 'Dotted Notes']]);
    assert.equal(await page.locator('.counting-save').getByRole('button', {name:'Cancel',exact:true}).count(), 1);
    assert.equal(await page.getByRole('link', {name:'Back to Uno234',exact:true}).count(), 0);
    await eachSize(async profile => {
      assert.equal(await page.locator('.settings-live, .counting-preview-scroll, .counting-settings-group, .counting-save').evaluateAll(nodes => nodes.every(node => ['Top','Right','Bottom','Left'].every(side => getComputedStyle(node)[`border${side}Width`] === '0px'))), true, 'Preview, setting groups and action row have no borders');
      assert.equal(await page.locator('.counting-save').evaluate(row => row.getBoundingClientRect().top >= document.querySelector('.settings-live-controls').getBoundingClientRect().bottom), true, 'Save actions sit below selectors without covering them');
      assert.equal(await saved.isDisabled(), true);
      assert.equal(await page.locator('#settings-view select').count(), 0, 'Counting choices use notation radios');
      assert.equal(await page.locator('.counting-preview-scroll').evaluate(region => region.scrollWidth <= region.clientWidth + 1 && [...region.querySelectorAll('svg')].every(svg => { const r = svg.getBoundingClientRect(), box = region.getBoundingClientRect(); return r.width > 0 && r.left >= box.left - 1 && r.right <= box.right + 1; })), true, 'Worked measures scale to fit without scrolling');
      assert.equal(await page.locator('.counting-preview-scroll').getAttribute('tabindex'), null, 'The fitted preview needs no scroll keyboard stop');
      if (profile.id === 'phone') assert.equal(await page.locator('#settings-view-dialog').evaluate(d => d.scrollHeight <= d.clientHeight), true, 'The standard phone fits the complete Settings page without vertical scrolling');
      if (['classroom','chromebook','phone','fold8-cover','phone-small'].includes(profile.id)) assert.equal(await page.locator('.counting-save').evaluate(row => row.getBoundingClientRect().bottom <= innerHeight), true, 'All settings and actions fit the primary and short mobile screens');
      assert.equal(await page.locator('.counting-preview-notation').evaluateAll(examples => examples.length >= 1 && examples.length <= 2 && examples.every(svg => { const box = svg.viewBox.baseVal; return svg.querySelector('[data-example-count]') && [...svg.querySelectorAll('text')].every(text => { const r = text.getBBox(); return r.x >= box.x && r.x + r.width <= box.x + box.width && r.y >= box.y && r.y + r.height <= box.y + box.height; }); })), true, 'Compact preview keeps larger shared glyphs and count labels within each measure');
      // Check that the choices and Save can actually be reached at this size.
      await page.locator('[data-connection-style="above"]').check();
      await saved.click({ trial: true });
      await page.locator('[data-connection-style="beside"]').check();
      assert.equal(await saved.isDisabled(), true, profile.id);
    });
    const previewMusic = () => page.locator('.counting-preview g[data-event]').evaluateAll(nodes => nodes.map(n => n.outerHTML));
    const music = await previewMusic();
    await page.locator('[data-connection-style="above"]').check();
    assert.equal(await saved.isEnabled(), true);
    assert.deepEqual(await previewMusic(), music, 'The preview passage stays fixed');
    assert.equal(await page.locator('.answer-area').first().getAttribute('data-placement'), 'beside', 'Choices stay draft until Save');
    await page.getByRole('button', { name: 'Close Counting style', exact: true }).click();
    await page.locator('#practice-view').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    assert.equal(await page.locator('[data-connection-style="beside"]').isChecked(), true, 'Dismissal discards pending changes');
    await page.locator('[data-connection-style="above"]').check();
    await saveAndReopen();
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'), identity);
    assert.equal(await page.locator('.answer-area').first().getAttribute('data-placement'), 'above');
    assert.equal(await counts.nth(0).textContent(), '1');
    assert.equal(await counts.nth(1).textContent(), '2');
    assert.equal(await page.locator('.counting-totals').textContent(), grading, 'Appearance-only Save keeps confirmed feedback');
    if (profile.id === 'chromebook') {
      await page.locator('[data-connection-style="above"]').focus();
      await page.keyboard.press('ArrowRight');
      await saved.focus(); await page.keyboard.press('Enter'); await reopen();
      assert.equal(await page.locator('.answer-area').first().getAttribute('data-placement'), 'below', 'Radio choices and Save work entirely by keyboard');
    }
    await page.locator('[data-subdivision-style="none"]').check();
    assert.equal(await counts.count(), 5, 'Unsaved rule changes keep active inputs');
    await saveAndReopen();
    assert.equal(await counts.count(), 4);
    assert.equal(await counts.first().textContent(), '1');
    assert.equal(await page.locator('.counting-totals').textContent(), 'Not yet checked');
    await page.locator('[data-subdivision-style="above"]').check(); await saveAndReopen();
    assert.equal(await counts.nth(1).textContent(), '·', 'Newly required counts are blank');
    await page.locator('[data-connection-style="none"]').check();
    assert.equal(await page.locator('[data-connection-style="none"]').isChecked(), true);
    await page.locator('[data-connection-style="above"]').check();
    await page.locator('[data-preset]').evaluate(el => { el.value='four-sixteenths'; el.dispatchEvent(new Event('change', {bubbles:true})); });
    await page.getByRole('button', { name: 'Close Counting style', exact: true }).click();
    await page.locator('#practice-view').waitFor({ state: 'visible' });
    await counts.nth(0).focus(); await page.keyboard.press('1');
    await counts.nth(1).focus(); await page.keyboard.press('e');
    await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    const countStyle = page.locator('.counting-style-field');
    assert.deepEqual(await countStyle.locator('input').evaluateAll(inputs => inputs.map(input => input.getAttribute('aria-label'))), ['1 &', '1 +', '1 te']);
    assert.equal(await countStyle.locator('svg').evaluateAll(examples => examples.length === 3 && examples.every(svg => svg.querySelectorAll('ellipse').length === 2 && svg.querySelectorAll('line').length === 3)), true, 'Each counting option shows exactly two beamed eighth notes without staff or barlines');
    if (profile.id === 'chromebook') {
      await page.locator('[data-counting-style="+"]').check(); if (await saved.isEnabled()) await saveAndReopen();
      await page.getByRole('button', { name: 'Close Counting style', exact: true }).click();
      await page.locator('#practice-view').waitFor({ state: 'visible' });
      await page.getByRole('button', { name: 'Counts', exact: true }).click();
      assert.deepEqual((await page.locator('.plan-token-palette button').allTextContents()).slice(4), ['e', '+', 'a'], '1 + retains e and a for sixteenth entry');
      await page.getByRole('button', { name: 'Counting style', exact: true }).click();
      await page.locator('[data-counting-style="&"]').check(); if (await saved.isEnabled()) await saveAndReopen();
      await page.getByRole('button', { name: 'Close Counting style', exact: true }).click();
      await page.locator('#practice-view').waitFor({ state: 'visible' });
      await page.getByRole('button', { name: 'Counts', exact: true }).click();
      assert.deepEqual((await page.locator('.plan-token-palette button').allTextContents()).slice(4), ['e', '&', 'a'], '1 & retains e and a for sixteenth entry');
      await page.getByRole('button', { name: 'Counting style', exact: true }).click();
    }
    await page.locator('[data-counting-style="te"]').check();
    await saveAndReopen();
    assert.equal(await counts.nth(0).textContent(), '1');
    assert.equal(await counts.nth(1).textContent(), '·', 'Changed vocabulary clears incompatible tokens');
    assert.deepEqual(await previewMusic(), music, 'Exercise and counting changes never regenerate the preview');
    await eachSize(async profile => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await reviewScreenshot(page, { path: `${output}/settings-${profile.id}.png`, fullPage: true });
    });
    if (savesPictures()) await eachSize(async profile => {
      await page.locator('.position-pill-options').first().scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: `${output}/settings-choices-${profile.id}.png` });
      await countStyle.scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: `${output}/settings-counting-style-${profile.id}.png` });
    });
    assert.equal(await page.locator('[data-counting-preference="offbeat"]').count(), 0, 'One counting selector replaces separate vocabulary and offbeat controls');
    await page.locator('[data-counting-style="&"]').check();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).counting.vocabulary), 'syllables', 'Unsaved choices never overwrite saved defaults');
    await page.reload();
    assert.equal(await page.locator('[data-counting-style="te"]').isChecked(), true, 'Reload restores the last saved choices');
    await page.goto(`${url}?fixture=half-rest#settings`);
    const restGroup = page.locator('.rest-style-field');
    assert.equal(await page.locator('[data-counting-preference="includeRests"]').count(), 0, 'Blank replaces the separate Include rests toggle');
    assert.equal(await restGroup.locator('svg').count(), 0, 'Rest choices use compact fixed count symbols');
    assert.deepEqual(await restGroup.locator('.rest-style-symbol').allTextContents(), ['(1)', '1', 'Blank']);
    assert.equal(await page.evaluate(() => {
      const matches = (a,b,properties) => properties.every(key => getComputedStyle(document.querySelector(a))[key] === getComputedStyle(document.querySelector(b))[key]);
      return matches('.rest-style-options', '.interaction-selector', ['backgroundColor','borderRadius','gap','padding']) && matches('.rest-style-options .pill-option:has(input:checked)', '.interaction-selector .control[aria-pressed="true"]', ['backgroundColor','borderRadius','color','boxShadow','minHeight']);
    }), true, 'Rests shares the input-mode selector track and selected-pill styling');
    const restIdentity = await page.locator('.passage').getAttribute('data-exercise-id');
    const withRests = await counts.count();
    await page.locator('[data-rest-style="blank"]').check();
    assert.equal(await counts.count(), withRests, 'Blank stays draft until Save');
    await saveAndReopen();
    assert.equal(await counts.count(), withRests - 2, 'Blank omits the half-rest counts');
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'), restIdentity);
    await page.locator('[data-rest-style="slashes"]').check(); await saveAndReopen();
    assert.equal(await counts.count(), withRests, 'Slashes restores rest count inputs');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).counting.restAppearance), 'slashes');
    await page.locator('[data-rest-style="parentheses"]').check(); await saveAndReopen();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).counting.includeRests), true);
    if (profile.id === 'chromebook') {
      await page.locator('[data-rest-style="parentheses"]').focus(); await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('[data-rest-style="slashes"]').isChecked(), true, 'Rest segments support native radio keyboard navigation');
    }
    if (savesPictures()) await eachSize(async profile => {
      await restGroup.scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: `${output}/settings-rests-${profile.id}.png` });
    });
    await page.goto(`${url}?fixture=dotted-quarter#settings`);
    const dottedGroup = page.locator('.dotted-subdivision-field');
    assert.equal(await dottedGroup.locator('input[type="checkbox"]').count(), 0);
    assert.deepEqual(await dottedGroup.locator('svg').evaluateAll(examples => examples.map(svg => [...svg.querySelectorAll('text')].map(text => text.textContent).join(' '))), ['1 te 2', '1']);
    assert.equal(await dottedGroup.locator('svg').evaluateAll(examples => examples.length === 2 && examples.every(svg => svg.querySelectorAll('ellipse').length === 1 && svg.querySelectorAll('circle').length === 1 && svg.querySelectorAll('line').length === 1)), true, 'Both subdivision options show one dotted quarter without a staff');
    await page.locator('[data-counting-preference="dotted"][value="false"]').check(); if (await saved.isEnabled()) await saveAndReopen();
    const unsubdivided = await counts.count();
    const dottedIdentity = await page.locator('.passage').getAttribute('data-exercise-id');
    await page.locator('[data-counting-preference="dotted"][value="true"]').check();
    assert.equal(await counts.count(), unsubdivided, 'Subdivision remains draft until Save');
    await saveAndReopen();
    assert.equal(await counts.count(), unsubdivided + 2, 'Subdivide exposes the two internal dotted-quarter counts');
    assert.equal(await page.locator('.passage').getAttribute('data-exercise-id'), dottedIdentity);
    await page.locator('[data-counting-preference="dotted"][value="false"]').check(); await saveAndReopen();
    assert.equal(await counts.count(), unsubdivided);
    if (savesPictures()) await eachSize(async profile => {
      await dottedGroup.scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: `${output}/settings-dotted-${profile.id}.png` });
    });
    for (const [kind, expectedFields] of [['subdivision', {none:{longNotes:false},above:{longNotes:true,internalAppearance:'raised'},below:{longNotes:true,internalAppearance:'lowered'},beside:{longNotes:true,internalAppearance:'unchanged'}}],['connection',{none:{showDurationLine:false},above:{showDurationLine:true,linePlacement:'above'},below:{showDurationLine:true,linePlacement:'below'},beside:{showDurationLine:true,linePlacement:'beside'}}]]) {
      const labels=await page.locator(`.${kind}-position-options .position-choice-content > span`).allTextContents();
      assert.deepEqual(labels,['None','Above','Below','Beside']);
      for(const [position,fields] of Object.entries(expectedFields)) {
        await page.locator(`[data-${kind}-style="${position}"]`).check();
        if(await saved.isEnabled()) await saveAndReopen();
        const preferences=await page.evaluate(()=>JSON.parse(localStorage.getItem('tuno.rhythm-walk.preferences.v1')).counting);
        for(const [key,value] of Object.entries(fields)) assert.equal(preferences[key],value,`${kind} ${position}: ${key}`);
      }
    }
    if (savesPictures()) await eachSize(async profile => {
      await page.locator('.subdivision-position-field').scrollIntoViewIfNeeded();
      await reviewScreenshot(page, {path:`${output}/settings-long-notes-${profile.id}.png`});
    });
    await page.getByRole('button',{name:'Share settings',exact:true}).click();
    const settingsDialog=page.getByRole('dialog',{name:'Share settings',exact:true});
    await page.waitForFunction(()=>document.querySelector('#settings-view-dialog .activity-share-url')?.value);
    const settingsUrl=new URL(await settingsDialog.locator('textarea').inputValue());
    assert.equal(settingsUrl.searchParams.get('counting'), '1');
    assert.equal(settingsUrl.searchParams.has('activity'),false);
    await eachSize(async profile => {
      assert.equal(await settingsDialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Settings sharing dialog fits');
      await reviewScreenshot(page, {path:`${output}/settings-sharing-${profile.id}.png`});
    });
    await settingsDialog.getByRole('button',{name:'Close',exact:true}).click();
    report.checks.push({profile: profile.id, savedCounting: true});
  }
  await page.evaluate(() => localStorage.setItem('tuno.rhythm-walk.preferences.v1', JSON.stringify({ version:1, countingSystem:'syllables', offbeat:'+', presentation:{linePlacement:'above',sustainAppearance:'lowered'}, bpm:123, metronome:false })));
  await page.reload();
  assert.match(await page.locator('.exercise-notices').textContent(), /Counting updated/);
  assert.equal(await page.locator('[data-counting-style]:checked').inputValue(), 'te');
  await page.locator('[data-count-id]').first().focus(); await page.keyboard.press('1');
  await page.reload();
  assert.doesNotMatch(await page.locator('.exercise-notices').textContent(), /Counting updated/);
  assert.ok((await page.locator('[data-count-id]').allTextContents()).every(t => t === '·'));
  assert.deepEqual(errors, []); report.passed = true;
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
  await browser.close(); await host?.close();
}
