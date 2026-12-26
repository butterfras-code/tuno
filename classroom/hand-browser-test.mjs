// Official build and local Wrangler. A student rests a hand on a phone, and every independent activity the teacher sends
// plays with exactly those pads, below the class bar, through Eyes up as well.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { hand, spots } from '../scripts/hand-stage-helpers.mjs';
import { warmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787', engine = process.env.TUNO_BROWSER || 'chromium', output = 'dist/validation/class-hand';
await mkdir(output, { recursive: true });
const browser = await ({ chromium, firefox })[engine].launch(), errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const seat = async (width, height, hasTouch) => { const page = await (await browser.newContext({ viewport: { width, height }, hasTouch, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(12000); page.on('pageerror', error => errors.push(error.message)); return page; };
const activities = {
  'yard-guard': { path: '/notes/?game=yard-guard', playing: '.yard-play .fingering-valve:enabled', over: ['.yard-scene', '.yard-queue-staff', '.yard-hud-stats', '.yard-hud-actions button'] },
  memory: { path: '/notes/?game=memory', playing: '.memory-view[data-phase="response"] .fingering-valve:enabled', over: ['.memory-stage', '.memory-clock', '.memory-heading'] },
  challenge: { path: '/notes/', mode: 'Challenge', playing: '.challenge-scene[data-phase="playing"]', over: ['.challenge-notation .staff', '.challenge-hud'] },
  practice: { path: '/notes/', mode: 'Practice', playing: '.practice-play .fingering-valve:enabled', over: ['.practice-play .staff-panel'] },
};
const sizes = [[412, 760, 'right'], [360, 640, 'bottom'], [800, 360, 'left']];
try {
  const teacher = await seat(1366, 768, false); await teacher.goto(base); await btn(teacher, 'Start class').click(); const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const students = await Promise.all(sizes.map(async ([width, height, where]) => {
    const page = await seat(width, height, true); await page.addInitScript(range => { for (const [key, value] of Object.entries({ 'tunotes:class-personal-range': JSON.stringify(range), 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': 'trumpet-bb' })) if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, captureRange(presets.find(p => p.id === 'trumpet-bb-starter'), false, false));
    await page.goto(join); const h = await hand(page, warmUpLesson('trumpet-bb'), true, engine, output);
    return { page, h, where, size: [width, height], pads: selector => page.locator(selector).evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, b.width]; })) };
  }));
  let first = true;
  for (const [id, { path, mode, playing, over }] of Object.entries(activities)) {
    await teacher.goto(base + path); if (mode) await btn(teacher, mode).click();
    await btn(teacher, 'Independent practice').click(); await btn(teacher, 'Send to class').click(); await btn(teacher, 'Send activity').click();
    await Promise.all(students.map(async s => {
      const { page, h, size } = s, name = `${id}-${size.join('x')}-${s.where}`;
      await page.waitForURL(url => url.searchParams.has('launch') && (url.searchParams.get('game') ?? '') === (mode ? '' : id)); if (mode) await page.getByRole('heading', { name: `tuNotes ${mode}`, exact: true }).waitFor();
      // The class page keeps its own input choice, so choose fingerings as a student would.
      const method = page.getByRole('button', { name: /^Input method:/ }).filter({ visible: true }).first(); await method.waitFor();
      if (!/Trumpet/.test(await method.getAttribute('aria-label'))) {
        await method.click(); const input = page.getByRole('dialog', { name: 'Answer with' }); await input.locator('[data-input-tile="instrument"]').click(); await input.locator('[data-instrument="trumpet-bb"]').click(); await btn(input, 'Close input options').click();
      }
      await btn(page, 'Begin').or(btn(page, 'Start game')).first().click();
      if (first) {
        await page.locator('.hand-first').waitFor(); await h.phase('rest'); await h.hand(spots('trumpet-bb', size, s.where)); s.shown = await s.pads('.hand-valve'); await h.shot(`${name}-1-hand`); await h.tap('Play');
      }
      if (id === 'practice') { await page.locator('.practice-play:visible, .preview-start:visible').first().waitFor(); if (await page.locator('.preview-start').isVisible()) await page.locator('.preview-start').click(); }
      if (id === 'challenge') await btn(page, 'Ready').click();
      await page.locator(playing).first().waitFor(); await page.waitForTimeout(200);
      assert.equal(await page.locator('.hand-first').count(), 0, `${name}: the hand step comes once`);
      s.check = async when => {
        const now = await s.pads('.fingering-panel:not([hidden]) .fingering-valve');
        assert.ok(now.length === 3 && now.every(([x, y, w], i) => Math.hypot(x - s.shown[i][0], y - s.shown[i][1]) <= 2 && Math.abs(w - s.shown[i][2]) <= 2), `${name} ${when}: ${JSON.stringify({ shown: s.shown, now })}`);
        assert.deepEqual(await page.evaluate(over => {
          const box = node => node.getBoundingClientRect(), pads = [...document.querySelectorAll('.fingering-panel:not([hidden]) .fingering-valve')].map(box), out = [];
          for (const selector of ['.class-student-bar', ...over, '.fingering-actions button']) for (const node of document.querySelectorAll(selector)) { if (!node.checkVisibility({ visibilityProperty: true })) continue; const b = box(node);
            if (b.bottom > innerHeight + 1 || b.right > innerWidth + 1) out.push(`${selector} leaves the screen`);
            if (pads.some(a => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)) out.push(`a pad covers ${selector}`); }
          if (document.scrollingElement.scrollHeight > innerHeight + 1) out.push('the page scrolls');
          return out;
        }, over), [], `${name} ${when}`);
      };
      await s.check('in play');
    }));
    first = false;
    // Uno Says ends its reply clock by itself, so only the others wait through Eyes up here.
    if (id !== 'memory') {
      await btn(teacher, 'Eyes up').click(); await Promise.all(students.map(({ page }) => page.getByRole('heading', { name: 'Eyes up!' }).waitFor()));
      await btn(teacher, 'Resume class').click(); await Promise.all(students.map(async s => { await s.page.locator('.eyes-up').waitFor({ state: 'hidden' }); await s.page.waitForTimeout(200); await s.check('after Eyes up'); }));
    }
    console.log(`${engine}: ${id} plays with the rested hand on three phones.`);
  }
  assert.deepEqual(errors, []);
} catch (error) { for (const [i, context] of browser.contexts().entries()) for (const page of context.pages()) await page.screenshot({ path: `${output}/FAILED-${i}.png` }).catch(() => {}); throw error; } finally { await browser.close(); }
