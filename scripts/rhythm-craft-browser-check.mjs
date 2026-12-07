import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports, viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine), `Unsupported browser: ${engine}`);
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const out = `dist/validation/rhythm-craft-${engine}`;
await mkdir(out, { recursive: true });

async function readPuzzleSolution(page) {
  return page.evaluate(() => {
    const bp = document.querySelector('.rc-blueprint-svg');
    const paper = bp.querySelector('.rc-bp-paper');
    const paperWidth = 932;
    const leftGutter = 64;
    const measureSpan = 420;
    const barGap = 16;
    const measureOfX = x => (x < leftGutter + measureSpan + barGap / 2 ? 0 : 1);
    const blocks = [...bp.querySelectorAll('g[data-bp-kind]')].map(g => {
      const rect = g.querySelector('rect');
      const x = Number(g.getAttribute('data-bp-x') ?? rect?.getAttribute('x'));
      const w = Number(g.getAttribute('data-bp-w') ?? rect?.getAttribute('width'));
      const kind = g.getAttribute('data-bp-kind');
      const measure = Number(g.getAttribute('data-bp-measure'));
      const dotted = g.getAttribute('data-bp-dotted') === 'true';
      const dyn = g.getAttribute('data-bp-dynamic');
      const explicitDyn = g.getAttribute('data-bp-dynamic-change');
      const art = g.getAttribute('data-bp-articulation');
      const mStart = leftGutter + measure * (measureSpan + barGap);
      return { x, w, kind, measure, dotted, dyn, explicitDyn, art, relStart: (x - mStart) / measureSpan, paperWidth };
    });
    void paper;
    return blocks;
  });
}

try {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(10000);

  // 1. Open Rhythm Craft from the Play Time Arcade menu
  await page.goto(new URL('/arcade/', host.url).href);
  const card = page.getByRole('link', { name: 'Play Rhythm Craft' });
  const cardArtSrc = await card.locator('img').getAttribute('src');
  await card.click();
  await page.waitForURL(url => url.pathname === '/rhythm/' && url.searchParams.get('game') === 'rhythm-craft');
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');
  const foremanArt = page.locator('.rc-foreman-art');
  assert.ok(await foremanArt.isVisible());
  assert.equal(await foremanArt.getAttribute('src'), cardArtSrc, 'Rhythm Craft reuses its Arcade card pixel art');

  // 2. Test Blueprint Key dialog open / viewport containment / Escape focus restore
  const keyBtn = page.getByRole('button', { name: 'Blueprint Key' });
  await keyBtn.click();
  const keyDialog = page.getByRole('dialog', { name: 'Blueprint Key' });
  await keyDialog.waitFor();
  assert.ok(await keyDialog.isVisible());
  await page.keyboard.press('Escape');
  await keyDialog.waitFor({ state: 'hidden' });
  assert.ok(await keyBtn.evaluate(n => document.activeElement === n), 'Escape restores focus to Blueprint Key button');

  // 3. Switch presets & element toggles cleanly
  const presetSelect = page.getByLabel('Rhythm preset');
  const meterSelect = page.getByLabel('Meter');
  await presetSelect.selectOption('uil-3');
  assert.equal(await presetSelect.inputValue(), 'uil-3');
  await presetSelect.selectOption('uno-4');
  await meterSelect.selectOption('6/8');
  assert.equal(await meterSelect.inputValue(), '6/8');
  await presetSelect.selectOption('uno-1');
  assert.equal(await meterSelect.inputValue(), 'auto');
  // Turn off Ties, Dots, Dynamics, Articulations, Rests on Uno1 for clean drag/tap/keyboard testing first
  for (const label of ['Rests', 'Dots', 'Ties', 'Dynamics', 'Articulations']) {
    const toggle = page.getByLabel(label);
    if (await toggle.isChecked()) await toggle.uncheck();
  }
  assert.equal(await page.locator('.rc-piece[data-piece-key^="rest:"]').count(), 0);
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:dot"]').count(), 0);
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:tie"]').count(), 0);

  // 4. Test tap/select-then-place, pointer drag-and-drop, keyboard placement/removal, and Reset
  const firstNotePiece = page.locator('.rc-piece').first();
  const firstPieceKey = await firstNotePiece.getAttribute('data-piece-key');
  const firstCountBefore = await firstNotePiece.locator('.rc-piece-count').textContent();

  // 4a. Pointer drag-and-drop from palette to first slot on Chromebook viewport
  await page.setViewportSize(primaryViewports[1].viewport);
  const slot0 = page.locator('.rc-ws-measure[data-measure="0"] .rc-slot').first();
  await firstNotePiece.scrollIntoViewIfNeeded();
  const pieceBox = await firstNotePiece.boundingBox();
  const slotBox = await slot0.boundingBox();
  await page.mouse.move(pieceBox.x + pieceBox.width / 2, pieceBox.y + pieceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2, { steps: 10 });
  await page.mouse.up();
  assert.equal(await page.locator('.rc-placed').count(), 1, 'Pointer drag-and-drop placed piece');
  assert.notEqual(await firstNotePiece.locator('.rc-piece-count').textContent(), firstCountBefore);

  // 4b. Submit incomplete puzzle -> shows guidance and does not award materials
  await page.getByRole('button', { name: 'Submit' }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Place all remaining pieces/);
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), '0');

  // 4c. Keyboard placement & removal via Delete
  const remainingPiece = page.locator('.rc-piece:not([disabled])').first();
  await remainingPiece.focus();
  await page.keyboard.press('Enter');
  const openSlot = page.locator('.rc-ws-measure[data-measure="1"] .rc-slot:not(.is-covered)').first();
  await openSlot.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.rc-placed').count(), 2, 'Keyboard Enter places piece');
  await page.locator('.rc-placed-body').first().focus();
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.rc-placed').count(), 1, 'Delete key returns placed piece to palette');

  // 4d. Reset returns remaining piece
  await page.getByRole('button', { name: 'Reset' }).click();
  assert.equal(await page.locator('.rc-placed').count(), 0);
  assert.equal(await page.locator(`.rc-piece[data-piece-key="${firstPieceKey}"] .rc-piece-count`).textContent(), firstCountBefore);

  // 5. Deterministic mismatch highlight check + full solve + material rewards on Uno1 with Dynamics & Articulations
  await page.setViewportSize(primaryViewports[1].viewport);
  await presetSelect.selectOption('uno-1');
  for (const [label, checked] of [
    ['Rests', false],
    ['Dots', false],
    ['Ties', false],
    ['Dynamics', true],
    ['Articulations', true],
  ]) {
    const toggle = page.getByLabel(label);
    if ((await toggle.isChecked()) !== checked) {
      if (checked) await toggle.check();
      else await toggle.uncheck();
    }
  }

  const bpBlocks = await readPuzzleSolution(page);
  for (const blk of bpBlocks) {
    const pieceKey = blk.w > 150 ? 'note:half' : 'note:quarter';
    const beatIndex = Math.round(blk.relStart * 4);
    const btn = page.locator(`.rc-piece[data-piece-key="${pieceKey}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await page.locator(`.rc-ws-measure[data-measure="${blk.measure}"] .rc-slot`).nth(beatIndex).click();
  }

  // Place articulations accurately
  for (const [idx, blk] of bpBlocks.entries()) {
    if (!blk.art) continue;
    const btn = page.locator(`.rc-piece[data-piece-key="art:${blk.art}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await page.locator('.rc-placed .rc-placed-body').nth(idx).click();
  }

  // Intentionally place dynamics on the wrong note indices to trigger mismatch highlights
  const dynEntries = bpBlocks
    .map((blk, idx) => ({ idx, dyn: blk.explicitDyn }))
    .filter(entry => entry.dyn !== null);
  assert.ok(dynEntries.length >= 2, 'Expected at least 2 dynamics on Uno1 puzzle');
  for (let i = 0; i < dynEntries.length; i++) {
    const entry = dynEntries[i];
    const wrongIdx = dynEntries[(i + 1) % dynEntries.length].idx;
    const btn = page.locator(`.rc-piece[data-piece-key="dyn:${entry.dyn}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await page.locator('.rc-placed .rc-placed-body').nth(wrongIdx).click();
  }

  await page.getByRole('button', { name: 'Submit' }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Not quite yet/);
  assert.ok((await page.locator('[data-mismatch="true"]').count()) >= 2, 'Mismatch highlights appear on Blueprint and Workspace');
  await page.screenshot({ path: `${out}/chromebook-mismatch.png` });

  // Return swapped dynamic chips and place them on their exact target notes
  while (await page.locator('.rc-chip-dyn').count()) {
    await page.locator('.rc-chip-dyn').first().click();
  }
  for (const entry of dynEntries) {
    const btn = page.locator(`.rc-piece[data-piece-key="dyn:${entry.dyn}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await page.locator('.rc-placed .rc-placed-body').nth(entry.idx).click();
  }

  await page.getByRole('button', { name: 'Submit' }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Blueprint matched/);
  await page.screenshot({ path: `${out}/chromebook-solved.png` });

  const expectedStruct = String(bpBlocks.length);
  const expectedDecor = String(bpBlocks.filter(b => b.art).length + dynEntries.length);
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);
  assert.equal(await page.locator('[data-material="decor"] .rc-material-count').textContent(), expectedDecor);

  // Re-submitting same solved puzzle must NOT double-increment material counters
  await page.locator('.rc-submit-btn').click();
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);
  assert.equal(await page.locator('[data-material="decor"] .rc-material-count').textContent(), expectedDecor);

  // Reloading preserves earned material counters
  await page.reload();
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);
  assert.equal(await page.locator('[data-material="decor"] .rc-material-count').textContent(), expectedDecor);

  // Re-enable all elements on Uno3 4/4 for full visual inspection across every viewport profile
  await presetSelect.selectOption('uno-3');
  await meterSelect.selectOption('4/4');
  for (const label of ['Rests', 'Dots', 'Ties', 'Dynamics', 'Articulations']) {
    const toggle = page.getByLabel(label);
    if (!(await toggle.isChecked())) await toggle.check();
  }
  await page.getByRole('button', { name: 'New Puzzle' }).click();

  // Verify Target Blueprint contains zero musical notation and shows vertical VOLUME axis
  const blueprintCheck = await page.evaluate(() => {
    const bp = document.querySelector('.rc-blueprint-svg');
    const forbidden = [
      '.rc-bp-meter',
      '.rc-bp-dyn-guide-label',
      '.rc-bp-dyn-pill',
      '.rc-bp-accent-chevron',
      '.rc-bp-articulation-mark',
      '.rc-bp-tie-arch',
      '.rc-bp-dot-seam',
      '.rc-bp-dot-pip',
      '.rc-bp-rest-label',
      '.rc-bp-accent-prow',
    ];
    const staccatoWidths = [...bp.querySelectorAll('g[data-bp-articulation="staccato"]')].map(g =>
      Number(g.getAttribute('data-bp-w')),
    );
    return {
      forbiddenCount: forbidden.reduce((sum, sel) => sum + bp.querySelectorAll(sel).length, 0),
      axisLabel: bp.querySelector('.rc-bp-axis-label')?.textContent ?? '',
      staccatoTooWide: staccatoWidths.some(w => w > 110),
    };
  });
  assert.equal(blueprintCheck.forbiddenCount, 0, 'Blueprint must contain zero notation/dot-cut/prow elements');
  assert.equal(blueprintCheck.axisLabel, 'VOLUME');
  assert.equal(blueprintCheck.staccatoTooWide, false, 'Staccato never exceeds a quarter note width');

  // Verify mobile settings disclosure on phone viewport before capturing viewport screenshots
  await page.setViewportSize(primaryViewports[2].viewport);
  const mobileToggle = page.locator('.rc-config-toggle');
  assert.ok(await mobileToggle.isVisible(), 'Phone viewport shows compact settings disclosure');
  assert.equal(await mobileToggle.getAttribute('aria-expanded'), 'false');
  await mobileToggle.click();
  assert.equal(await mobileToggle.getAttribute('aria-expanded'), 'true');
  assert.ok(await page.locator('.rc-config-body').isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone with open settings has no overflow');
  await mobileToggle.click();
  assert.equal(await mobileToggle.getAttribute('aria-expanded'), 'false');

  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    assert.ok(overflow, `${profile.id}: page must not have horizontal overflow`);
    if (primaryViewports.some(p => p.id === profile.id)) {
      await page.screenshot({ path: `${out}/${profile.id}.png` });
    }
  }

  // Offline reload works cleanly
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);

  assert.deepEqual(errors, []);
  console.log(`${engine}: Rhythm Craft passed all interactions, validation, rewards, offline reload, and ${viewportProfiles.length} viewport profiles.`);
} finally {
  await browser.close();
  await host.close();
}
