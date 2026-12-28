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
      if (width < 760) {
        assert.ok(at.y > height/2,where);
        const yard = tug.locator('.tug-yard'); await yard.scrollIntoViewIfNeeded(); const box = await yard.boundingBox();
        await page.mouse.move(box.x+10,box.y+5); await page.mouse.down();
        await page.waitForFunction(node => getComputedStyle(node).pointerEvents === 'none',await start.elementHandle());
        await page.mouse.up();
        await page.waitForFunction(node => getComputedStyle(node).pointerEvents !== 'none',await start.elementHandle());
      } else if (width > height) assert.ok(at.y < height/2,where);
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
  assert.deepEqual(errors, []);
  console.log(engine + ' Tug Start placement passed');
} finally { await browser.close(); await host.close(); }
