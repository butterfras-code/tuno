import { tugOnScreen, practiceResult, startPractice, readyForAnswer, openCustom, setToggle, choosePreset, openIntro } from './notes-setup-helpers.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { mkdir } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
await mkdir('dist/validation', { recursive: true });
try {
  for (const [width,height] of [[360,800],[390,844],[768,1024],[1024,768],[1366,768],[844,390]]) {
    const page = await browser.newPage({ viewport: {width,height}, hasTouch: true, reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('/notes/',host.url).href);
    await page.evaluate(() => document.fonts.ready);
    const check = async (state) => {
      const compactResults = state === 'results' && (width <= 760 || width <= 900 && height <= 500);
      const expectFooter = !['playing','paused'].includes(state) && !compactResults;
      await page.locator('.suite-footer').waitFor({ state: expectFooter ? 'visible' : 'hidden', timeout: 5000 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await reviewScreenshot(page, {path:`dist/validation/practice-${engine}-${width}-${state}.png`,fullPage:true});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,`${width} ${state}: horizontal page overflow`);
      assert.equal(await page.locator('.suite-footer').isVisible(), expectFooter, `${width} ${state}: footer visibility`);
      // Setup and introduction scroll naturally to the shared suite information;
      // live practice and compact results fit without page scrolling.
      if (height >= 768 && ['playing','paused'].includes(state)) assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight),true,`${width} ${state}: page should fit`);
    };
    await check('setup');
    const inline = await tugOnScreen(page);
    if (inline) { await openIntro(page,page.url()); await page.getByRole('button',{name:'Back to setup',exact:true}).click(); }
    const setupChoose = await page.locator('#activity-notes-tab').boundingBox();
    const setupStart = await page.locator('.activity-setup-toolbar:visible .start-split').boundingBox();
    await page.getByRole('button',{name:'Start Practice',exact:true}).click();
    await page.waitForSelector('.note-preview');
    const introBack = await page.getByRole('button',{name:'Back to setup',exact:true}).boundingBox();
    const introStart = await page.getByRole('button',{name:'Start Practice',exact:true}).boundingBox();
    for (const coordinate of ['x','y','width','height']) {
      assert.ok(Math.abs(introBack[coordinate] - setupChoose[coordinate]) < 1,`${width}: intro Back to setup replaces Choose Notes ${coordinate} ${JSON.stringify({introBack,setupChoose})}`);
      assert.ok(Math.abs(introStart[coordinate] - setupStart[coordinate]) < 1,`${width}: intro Start Practice keeps setup ${coordinate}`);
    }
    const reviewButtons = await page.locator('.preview-actions button:visible').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    assert.equal(reviewButtons.length,3);
    for (const bounds of reviewButtons) {
      assert.ok(Math.abs(bounds.y - reviewButtons[0].y) < 1 && bounds.height >= 44 && bounds.y >= introStart.y + introStart.height - 1,`${width}: review controls share a touch-safe row below toolbar`);
    }
    assert.equal(await page.locator('#home').evaluate(node => node.classList.contains('is-playing')),false,`${width}: intro keeps the regular page layout`);
    const introBounds = await page.locator('.note-preview').boundingBox();
    assert.equal(await page.locator('.preview-caption').isVisible(),true,`${width}: intro guidance caption is visible`);
    const activityBounds = await page.locator('#notes-practice').boundingBox();
    assert.ok(introBounds.x >= activityBounds.x && introBounds.y >= activityBounds.y
      && introBounds.x + introBounds.width <= activityBounds.x + activityBounds.width + 1
      && introBounds.y + introBounds.height <= activityBounds.y + activityBounds.height + 1,`${width}: intro fits the activity panel`);
    await check('intro');
    await startPractice(page);
    await check('playing');
    const staff = await page.locator('.staff-panel').boundingBox();
    if (width < 700) {
      const notation = await page.locator('.staff-panel > .staff').boundingBox();
      const companion = await page.locator('.practice-companion').boundingBox();
      assert.ok(companion.y + companion.height <= staff.y + 1 || companion.x >= staff.x + staff.width - 1,`${width}: Uno stands over or beside the paper`);
      assert.ok(companion.height >= 100 && Math.abs(notation.width - staff.width) < 3,`${width}: Uno and the staff share the room`);
      const [audio, marks] = await Promise.all([page.locator('.staff-audio').boundingBox(), page.locator('.staff-panel > .staff *').evaluateAll(nodes => Math.max(...nodes.map(node => node.getBoundingClientRect().bottom)))]);
      assert.ok(audio.y >= marks - 1 && audio.y + audio.height <= staff.y + staff.height + 1,`${width}: sound sits in the foot of the paper, clear of the notes`);
      assert.ok(Math.abs(notation.y + notation.height - staff.y - staff.height) < 1,`${width}: notation sits at the bottom of the staff area`);
    }
    const finish = await page.getByRole('button',{name:'Finish',exact:true}).boundingBox();
    if (height >= 768) {
      const panel = await page.locator('#notes-practice').boundingBox();
      assert.ok(staff.y >= 0 && finish.y + finish.height <= Math.min(height,panel.y+panel.height),`${width}: staff and session controls fit`);
    }
    const targets = await page.locator('.answer:visible').evaluateAll(nodes => nodes.map(node => { const b=node.getBoundingClientRect();return {width:b.width,height:b.height,left:b.left,right:b.right}; }));
    for (const target of targets) {
      assert.ok(target.width >= 43.9 && target.height >= 44,`${width}: touch target ${JSON.stringify(target)}`);
      assert.ok(target.left >= 0 && target.right <= width,`${width}: answer clipped`);
    }
    await page.getByRole('button',{name:'A',exact:true}).first().tap();
    assert.match(await page.locator('#practice-counts').textContent(),/1 attempts/);
    await page.getByRole('button',{name:'Pause',exact:true}).click();
    await check('paused');
    await page.getByRole('button',{name:'Resume',exact:true}).click();
    await page.getByRole('button',{name:'Finish',exact:true}).click();
    await check('results');
    await practiceResult(page, 'Edit setup').click();
    assert.equal(await page.getByRole('button',{name:'Change notes',exact:true}).evaluate(node => node === document.activeElement),true);
    // All spellings must remain reachable in the phone's letter-column layout,
    // including tonic spellings which repeat at octave endpoints.
    if (width === 360) {
      for (const id of ['flute-starter','trombone-starter']) {
        await choosePreset(page,id);
        await startPractice(page);
        const all = await page.locator('.answer').allTextContents();
        const visible = await page.locator('.answer:visible').allTextContents();
        assert.deepEqual([...new Set(visible)].sort(),[...new Set(all)].sort());
        assert.equal(new Set(visible).size,visible.length);
        await page.getByRole('button',{name:'Finish',exact:true}).click();
        await practiceResult(page, 'Edit setup').click();
      }
      const rangeSummary = await page.locator('#preset-summary').textContent();
      await openCustom(page);
      assert.equal(await page.locator('#preset-summary').textContent(),rangeSummary);
      assert.equal(await page.getByRole('slider',{name:'Lowest note',exact:true}).isVisible(),true);
      await page.getByRole('button',{name:'Save Preset',exact:true}).click();
      await page.getByLabel('Preset name',{exact:true}).fill('Phone range');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    }
    assert.deepEqual(errors,[]); await page.close();
  }
  console.log(`${engine}: Practice setup, introduction, touch play, pause, results and custom editing fit target devices.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
