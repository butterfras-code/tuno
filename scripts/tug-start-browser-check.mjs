// Start stays on the first screen at every size, and on phones steps aside while the student holds the rope.
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { notesMode } from './notes-setup-helpers.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await tugHost();
const errors = [];
try {
  const page = await browser.newPage({ ...primaryViewports[0], serviceWorkers: 'block', reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(9000);
  await page.goto(host.origin + '/notes/');
  const tug = page.locator('.tug-inline:visible'), field = name => tug.getByLabel(name, { exact: true });
  await tug.locator('.tug-handle').waitFor();
  for (const profile of [...viewportProfiles, {id:'200% Chromebook',viewport:{width:683,height:325}}]) {
    await page.setViewportSize(profile.viewport);
    for (const mode of ['Practice','Challenge','Multi Player']) {
      await notesMode(page,mode);
      await tug.locator('.tug-handle').waitFor();
      const {width,height} = profile.viewport, start = page.locator(mode === 'Multi Player' ? '.multiplayer-start' : '.start-split:visible');
      await page.evaluate(() => scrollTo(0,0));
      const at = await start.boundingBox(), where = profile.id+' '+mode+' '+JSON.stringify(at);
      // Top right on a computer or tablet, by the thumb on a phone. Always on the first screen.
      assert.ok(at.y >= 0 && at.y+at.height <= height && at.x+at.width/2 > width/2 && at.height >= 44,where);
      if (width < 760 && height > 500) {
        assert.ok(at.y > height/2,where);
        const yard = tug.locator('.tug-yard'); await yard.scrollIntoViewIfNeeded(); const box = await yard.boundingBox();
        await page.mouse.move(box.x+60,box.y+5); await page.mouse.down(); // Beside the buddy button, on the empty scene.
        await page.waitForFunction(node => getComputedStyle(node).pointerEvents === 'none',await start.elementHandle());
        await page.mouse.up();
        await page.waitForFunction(node => getComputedStyle(node).pointerEvents !== 'none',await start.elementHandle());
      } else if (width > height && !(mode === 'Multi Player' && width < 760)) assert.ok(at.y < height/2,where);
      if (mode === 'Practice' && ['chromebook','phone'].includes(profile.id)) {
        await page.evaluate(() => scrollTo(0,0));
        const box = await page.getByRole('group',{name:'Practice Mode',exact:true}).boundingBox();
        assert.ok(box.y >= 0 && box.y+box.height <= height,profile.id+' pace controls '+JSON.stringify(box));
        const rope = await tug.locator('.tug-yard').boundingBox(); assert.ok(box.y >= rope.y+rope.height-1,'Practice Mode is below the rope');
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),profile.id+' '+mode);
      if (mode === 'Practice' && width < 760) {
        // A longer name must not move the rope, and typing a size must not keep Start away.
        const top = async pitch => { await field('Starting pitch').selectOption(pitch); return tug.locator('.tug-yard').evaluate(node => node.getBoundingClientRect().top + scrollY); };
        await field('Range size').fill('8'); await field('Range size').press('Enter');
        await page.waitForFunction(node => getComputedStyle(node).opacity === '1',await start.elementHandle());
        assert.equal(await top('C4'),await top('Bb3'),where+' the rope stays put');
      }
    }
  }
  // At 200% zoom and on a phone held sideways, Start never sits on a setting. Fields on neighboring lines never share a tap.
  for (const [width,height,phone] of [[512,384],[683,325],[844,390,true],[740,360,true],[667,375,true],[640,360,true],[568,320,true],[390,844,true],[320,568,true]]) {
    const context = await browser.newContext({ viewport:{width,height}, serviceWorkers:'block', ...(phone && engine === 'chromium' && {hasTouch:true,isMobile:true}) });
    const small = await context.newPage(); small.on('pageerror', error => errors.push(error.message)); small.setDefaultTimeout(9000);
    await small.goto(host.origin + '/notes/');
    for (const mode of ['Practice','Challenge','Multi Player']) {
      await notesMode(small,mode); await small.locator('.tug-inline:visible .tug-handle').waitFor();
      await small.evaluate(() => scrollTo(0,0));
      const found = await small.evaluate(players => {
        const shown = selector => [...document.querySelectorAll(selector)].filter(node => node.checkVisibility() && node.getClientRects().length);
        const start = shown('.multiplayer-start, .tug-layout .start-split')[0], at = start.getBoundingClientRect();
        // The row a sideways phone gives Start ends the screen: nothing beside the button can be seen or touched.
        const row = document.elementFromPoint(at.left-20,at.top+at.height/2)?.classList.contains('tug-layout') && innerHeight <= 500 && matchMedia('(pointer: coarse)').matches;
        // So the whole sentence is always clear of that row, and the notes under it are clear or wholly behind it, never cut.
        // Multi Player lists its players first, so its sentence starts lower. The keyboard walk below covers it.
        const edge = row ? innerHeight-parseFloat(getComputedStyle(document.querySelector('.tug-layout'),'::after').height) : innerHeight;
        const covered = shown('.tug-inline .control, .tug-layout .mode-pill-selector button').filter(node => {
          const b = node.getBoundingClientRect(), line = selector => [...document.querySelectorAll(selector)].some(row => row.contains(node));
          if (start.contains(node)) return false;
          if (row) return !players && (line('.tug-sentence') ? b.bottom > edge+1 : line('.tug-top') && b.top < edge-6 && b.bottom > edge+6);
          return (innerHeight <= 500 || line('.tug-sentence')) && b.bottom <= innerHeight && b.left < at.right && b.right > at.left && b.top < at.bottom-1 && b.bottom > at.top+1;
        }).map(node => node.ariaLabel || node.textContent);
        const fields = shown('.tug-inline :is(.tug-who, .tug-phrase) .control');
        const shared = fields.filter(node => { const a = node.getBoundingClientRect(); return fields.some(other => { const b = other.getBoundingClientRect();
          return other !== node && a.left < b.right-1 && b.left < a.right-1 && a.top < b.bottom-1 && b.top < a.bottom-1; }); }).map(node => node.ariaLabel);
        // Coming from another mode, the staff still fills its panel and the buddy button stays in the rope scene.
        const staff = shown('.tug-inline .tug-score')[0], drawn = staff.querySelector('svg').viewBox.baseVal;
        const small = drawn.width > Math.max(760,staff.clientWidth*drawn.height/staff.clientHeight*1.2);
        const stray = shown('.tug-inline .change-buddy').some(node => !node.closest('.tug-yard') || node.offsetWidth < 44);
        return { row, covered, shared, small, stray, inside:at.top >= 0 && at.bottom <= innerHeight, wide:document.documentElement.scrollWidth > innerWidth+1 };
      },mode === 'Multi Player');
      assert.deepEqual(found,{row:!!phone && height <= 500 && engine === 'chromium',covered:[],shared:[],small:false,stray:false,inside:true,wide:false},width+'x'+height+' '+mode);
      // By keyboard, every setting stops clear of Start, forward and back.
      const settings = await small.locator('.tug-inline:visible .control:visible').count();
      await small.locator('.tug-presets:visible').focus();
      for (const [key,steps] of [['Tab',settings+4],['Shift+Tab',settings+4]]) for (let i = 0; i < steps; i++) {
        await small.keyboard.press(key);
        const hidden = await small.evaluate(() => {
          const node = document.activeElement, start = [...document.querySelectorAll('.multiplayer-start, .tug-layout .start-split')].find(n => n.getClientRects().length);
          if (!node.closest('.tug-inline') || getComputedStyle(start.closest('.activity-setup-toolbar') ?? start).opacity === '0' || !document.querySelector('.tug-layout').contains(node)) return;
          const b = node.getBoundingClientRect(), at = start.getBoundingClientRect(), after = getComputedStyle(document.querySelector('.tug-layout'),'::after'), strip = after.position === 'sticky';
          if (b.bottom > (strip ? innerHeight-parseFloat(after.height) : at.top)+1 && b.top < at.bottom && (strip || b.right > at.left && b.left < at.right)) return (node.ariaLabel || node.textContent)+' '+Math.round(b.top)+'-'+Math.round(b.bottom)+' behind '+Math.round(at.top);
        });
        assert.equal(hidden,undefined,width+'x'+height+' '+mode+' '+key);
      }
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(engine + ' Tug Start placement passed');
} finally { await browser.close(); await host.close(); }
