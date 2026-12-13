// Run against local Wrangler. Exercise the display before any activity mounts.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine = process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium;
const output = 'dist/validation/projector-lobby-' + engine.name();
await mkdir(output, {recursive:true});
const browser = await engine.launch();
try {
  const teacher = await browser.newPage();
  await teacher.goto(base);
  await teacher.getByRole('button', {name:'Start class', exact:true}).click();
  const display = await teacher.getByRole('link', {name:/Open projector/}).getAttribute('href');
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(new URL(display, base).href);
  const lobby = page.locator('.projector-lobby');
  const toggle = lobby.getByRole('button', {name:/Appearance/});
  const code = await lobby.locator('.class-code').innerText();
  const link = await lobby.getByRole('link').getAttribute('href');
  assert.equal(new URL(link).searchParams.get('room'), code);
  const qr = lobby.locator('.class-qr');
  await qr.evaluate(img => img.decode());
  const source = await qr.getAttribute('src');
  for (const theme of ['sunny','wonderland','classic','under']) {
    await toggle.press('Enter');
    if (theme === 'under') {
      await page.getByRole('dialog', {name:'Appearance'}).waitFor();
      await page.screenshot({path:`${output}/picker.png`});
    }
    await page.locator(`[data-choice="${theme}"]`).press('Enter');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
    assert.equal(await lobby.locator('.class-code').innerText(), code);
    assert.equal(await qr.getAttribute('src'), source);
    assert.equal(await lobby.getByRole('link').getAttribute('href'), link);
    assert(await toggle.evaluate(button => button === document.activeElement));
    for (const {id,viewport} of viewportProfiles) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path:`${output}/${theme}-${id}.png`});
      // Even the widest valid code must fit without touching the QR or stitching.
      assert(await lobby.locator('.class-code').evaluate(label => {
        const value = label.textContent;
        label.textContent = 'WWWWWW';
        const rect = label.getBoundingClientRect();
        const board = label.parentElement.getBoundingClientRect();
        const qr = label.parentElement.querySelector('.class-qr').getBoundingClientRect();
        label.textContent = value;
        return rect.left >= board.left + 10 && rect.right <= board.right - 10 &&
          (rect.right <= qr.left || rect.bottom <= qr.top);
      }), theme+' '+id+' code clearance');
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1 &&
        document.documentElement.scrollHeight <= innerHeight+1), theme+' '+id+' overflow');
    }
  }
  await page.reload();
  await toggle.waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'under');
  assert.equal(await lobby.locator('.class-code').innerText(), code);
  console.log('Projector lobby theme switching, persistence and 48 layouts passed.');
} finally {
  await browser.close();
}
