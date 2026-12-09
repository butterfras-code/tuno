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
      return { x, w, kind, measure, dotted, dyn, explicitDyn, art, relStart: Math.max(0, x - mStart) / measureSpan, paperWidth };
    });
    for (let i = 0; i < blocks.length; i++) {
      const curr = blocks[i];
      const next = blocks[i + 1];
      curr.tieNext = Boolean(
        next &&
        curr.kind === 'note' &&
        next.kind === 'note' &&
        Math.abs(curr.x + curr.w - next.x) < 0.5,
      );
    }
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

  // Playback is explicit, exclusive, stoppable, and unavailable for an empty response.
  const playBlueprint = page.getByRole('button', { name: 'Play blueprint', exact: true });
  const playResponse = page.getByRole('button', { name: 'Play response', exact: true });
  assert.ok(await playResponse.isDisabled());
  const tones = page.getByLabel('Playback tone');
  assert.deepEqual(await tones.locator('option').allTextContents(), ['Sine', 'Triangle', 'Rich', 'Sweet', 'Clear']);
  await playBlueprint.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Stop blueprint', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await playBlueprint.waitFor();

  const tempo = page.getByLabel('Tempo (BPM)');
  const beforeAudioSettings = await page.locator('.rc-blueprint-svg').innerHTML();
  await tones.selectOption('sweet');
  await tempo.fill('200');
  await tempo.dispatchEvent('change');
  assert.equal(await page.locator('.rc-blueprint-svg').innerHTML(), beforeAudioSettings, 'Audio settings retain the puzzle');
  await playBlueprint.click();
  await page.getByRole('button', { name: 'Stop blueprint', exact: true }).waitFor();
  await playBlueprint.waitFor();
  await playBlueprint.click();
  await tempo.fill('80');
  await tempo.dispatchEvent('change');
  await playBlueprint.waitFor();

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

  await playResponse.click();
  await page.getByRole('button', { name: 'Stop response', exact: true }).waitFor();
  await playBlueprint.click();
  await page.getByRole('button', { name: 'Stop blueprint', exact: true }).waitFor();
  assert.equal(await playResponse.getAttribute('aria-pressed'), 'false');
  await page.getByRole('button', { name: 'Stop blueprint', exact: true }).click();

  // 4b. Submit incomplete puzzle and keep any earned credit after reset
  await page.getByRole('button', { name: 'Submit' }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Not quite yet/);
  const structureCount = page.locator('[data-material="structure"] .rc-material-count');
  const firstBlock = (await readPuzzleSolution(page))[0];
  const priorCredit = firstPieceKey === (firstBlock.w > 150 ? 'note:half' : 'note:quarter') ? 1 : 0;
  await structureCount.filter({ hasText: new RegExp(`^${priorCredit}$`) }).waitFor();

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

  // 4d. Reset returns remaining piece and stops response audio
  await playResponse.click();
  await page.getByRole('button', { name: 'Reset' }).click();
  assert.equal(await page.locator('.rc-placed').count(), 0);
  assert.ok(await playResponse.isDisabled());
  assert.equal(await playResponse.getAttribute('aria-pressed'), 'false');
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

  // Help stays available after the last copy is placed and preserves the active piece.
  const exhaustedCard = page.locator('.rc-piece-card:has(.rc-piece:disabled)').first();
  const helpButton = exhaustedCard.locator('.rc-piece-help');
  const definition = exhaustedCard.locator('.rc-piece-definition');
  const available = page.locator('.rc-piece:enabled').first();
  await available.click();
  await helpButton.focus();
  await page.keyboard.press('Enter');
  await definition.waitFor({ state: 'visible' });
  assert.ok((await definition.locator('p').textContent()).length > 10);
  await page.keyboard.press('Escape');
  await definition.waitFor({ state: 'hidden' });
  assert.equal(await available.getAttribute('aria-pressed'), 'true');
  await helpButton.tap();
  await definition.waitFor({ state: 'visible' });
  await helpButton.tap();
  await definition.waitFor({ state: 'hidden' });
  await helpButton.click();
  await page.locator('.rc-band-title').first().click();
  await definition.waitFor({ state: 'hidden' });
  assert.equal(await available.getAttribute('aria-pressed'), 'true');

  const beforeBuild = String(priorCredit + bpBlocks.length);
  const blueprintValues = page.locator('.rc-blueprint-material strong');
  assert.deepEqual(await blueprintValues.allTextContents(), [
    String(bpBlocks.length), '0', '0', String(bpBlocks.filter(b => b.art).length + bpBlocks.filter(b => b.explicitDyn).length),
  ]);
  await page.getByRole('button', { name: 'Submit' }).click();
  await structureCount.filter({ hasText: new RegExp(`^${beforeBuild}$`) }).waitFor();
  assert.equal(await page.locator('[data-material="decor"] .rc-material-count').textContent(), '0');
  await page.getByRole('button', { name: 'Submit' }).click();
  assert.equal(await structureCount.textContent(), beforeBuild);

  // Partial-credit earnings can buy a house before the blueprint is solved.
  await page.getByRole('button', { name: 'Build the shelter' }).click();
  await page.getByText('Starter Shelter · Tier 1 of 5', { exact: true }).waitFor();
  const expectedStruct = String(Number(beforeBuild) - 4);
  assert.equal(await structureCount.textContent(), expectedStruct);
  assert.equal(await page.locator('.rc-house-hints').textContent(), 'Turn on Rests to earn Detail.');
  assert.equal(await page.getByRole('button', { name: 'Build the cozy doghouse' }).isDisabled(), true);
  await page.getByRole('button', { name: 'Submit' }).click();
  assert.equal(await structureCount.textContent(), expectedStruct);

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
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${out}/chromebook-mismatch.png` });

  // Verify legacy card/badge elements are gone and engraved staff notation is rendered
  const uno1StaffCheck = await page.evaluate(() => {
    const ws = document.querySelector('.rc-workspace-track');
    return {
      legacyBars: ws.querySelectorAll('.rc-placed-bar').length,
      legacyTiePills: ws.querySelectorAll('.rc-tie-pill').length,
      legacyPlacedGlyphs: ws.querySelectorAll('.rc-placed-glyph').length,
      dotBadgeText: [...ws.querySelectorAll('.rc-chip-dot')].some(el => el.textContent?.includes('•+½')),
      staffLines: ws.querySelectorAll('.rc-notation-svg .rc-staff-line').length,
      noteheads: ws.querySelectorAll('.rc-notation-svg .rc-staff-notehead').length,
      dynMarks: ws.querySelectorAll('.rc-notation-svg .rc-staff-dyn').length,
      artMarks: ws.querySelectorAll('.rc-notation-svg .rc-staff-art').length,
    };
  });
  assert.equal(uno1StaffCheck.legacyBars, 0, 'No green bottom bars in staff workspace');
  assert.equal(uno1StaffCheck.legacyTiePills, 0, 'No Tie × pills in staff workspace');
  assert.equal(uno1StaffCheck.legacyPlacedGlyphs, 0, 'No boxed placed glyph SVGs');
  assert.equal(uno1StaffCheck.dotBadgeText, false, 'No •+½ text badge');
  assert.equal(uno1StaffCheck.staffLines, 1, 'Single continuous rhythm staff line rendered');
  assert.equal(uno1StaffCheck.noteheads, bpBlocks.length, 'Staff renders every placed notehead');
  assert.ok(uno1StaffCheck.dynMarks >= 2, 'Engraved dynamics appear on staff');
  assert.ok(uno1StaffCheck.artMarks >= 1, 'Engraved articulations appear on staff');

  // Return swapped dynamic markings and place them on their exact target notes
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
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${out}/chromebook-solved.png` });

  const expectedDecor = String(bpBlocks.filter(b => b.art).length + dynEntries.length);
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);
  await page.locator('[data-material="decor"] .rc-material-count').filter({ hasText: new RegExp(`^${expectedDecor}$`) }).waitFor();

  // Re-submitting same solved puzzle must NOT double-increment material counters
  await page.locator('.rc-submit-btn').click();
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);
  assert.equal(await page.locator('[data-material="decor"] .rc-material-count').textContent(), expectedDecor);

  // Reloading preserves earned material counters
  await page.reload();
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);
  assert.equal(await page.locator('[data-material="decor"] .rc-material-count').textContent(), expectedDecor);

  // Re-enable all elements on Uno3 4/4 and test full engraving (dots, ties, articulations, dynamics, rests)
  await presetSelect.selectOption('uno-3');
  await meterSelect.selectOption('4/4');
  for (const label of ['Rests', 'Dots', 'Ties', 'Dynamics', 'Articulations']) {
    const toggle = page.getByLabel(label);
    if (!(await toggle.isChecked())) await toggle.check();
  }

  let hasAllElements = false;
  for (let roll = 0; roll < 10; roll++) {
    await page.getByRole('button', { name: 'New Puzzle' }).click();
    const counts = await Promise.all([
      page.locator('.rc-piece[data-piece-key="mod:dot"]').count(),
      page.locator('.rc-piece[data-piece-key="mod:tie"]').count(),
      page.locator('.rc-piece[data-piece-key^="art:"]').count(),
      page.locator('.rc-piece[data-piece-key^="dyn:"]').count(),
    ]);
    if (counts.every(c => c > 0)) {
      hasAllElements = true;
      break;
    }
  }
  assert.ok(hasAllElements, 'Uno3 puzzle generated with dot, tie, articulation, and dynamic pieces');

  const uno3Blocks = await readPuzzleSolution(page);
  const tieCount = uno3Blocks.filter(block => block.tieNext).length;
  assert.equal(await page.locator('.rc-blueprint-svg .rc-bp-tie-fastener').count(), tieCount);
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:tie"] .rc-piece-count').textContent(), `×${tieCount}`);
  for (const blk of uno3Blocks) {
    const baseW = blk.dotted ? (blk.w + 4) * (2 / 3) : blk.w + 4;
    const type = baseW > 360 ? 'whole' : baseW > 170 ? 'half' : baseW > 75 ? 'quarter' : 'eighth';
    const pieceKey = `${blk.kind}:${type}`;
    const btn = page.locator(`.rc-piece[data-piece-key="${pieceKey}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await page.evaluate(({ measure, relStart }) => {
      const slots = [...document.querySelectorAll(`.rc-ws-measure[data-measure="${measure}"] .rc-slot`)];
      const match = slots.find(s => {
        const num = Number(s.getAttribute('data-start-num'));
        const den = Number(s.getAttribute('data-start-den'));
        return Math.abs(num / den - relStart) < 0.005;
      });
      if (!match) throw new Error(`Missing slot for measure ${measure} relStart=${relStart}`);
      match.click();
    }, { measure: blk.measure, relStart: blk.relStart });
  }

  for (const [idx, blk] of uno3Blocks.entries()) {
    if (blk.dotted) {
      const dotBtn = page.locator('.rc-piece[data-piece-key="mod:dot"]');
      if ((await dotBtn.getAttribute('aria-pressed')) !== 'true') await dotBtn.click();
      await page.locator('.rc-placed .rc-placed-body').nth(idx).click();
    }
    if (blk.art) {
      const artBtn = page.locator(`.rc-piece[data-piece-key="art:${blk.art}"]`);
      if ((await artBtn.getAttribute('aria-pressed')) !== 'true') await artBtn.click();
      await page.locator('.rc-placed .rc-placed-body').nth(idx).click();
    }
    if (blk.explicitDyn) {
      const dynBtn = page.locator(`.rc-piece[data-piece-key="dyn:${blk.explicitDyn}"]`);
      if ((await dynBtn.getAttribute('aria-pressed')) !== 'true') await dynBtn.click();
      await page.locator('.rc-placed .rc-placed-body').nth(idx).click();
    }
  }

  const tieStartIndices = uno3Blocks
    .map((blk, idx) => (blk.tieNext ? idx : -1))
    .filter(idx => idx >= 0);
  if (tieStartIndices.length > 0) {
    for (const idx of tieStartIndices) {
      const tieBtn = page.locator('.rc-piece[data-piece-key="mod:tie"]');
      await tieBtn.scrollIntoViewIfNeeded();
      const ids = await page.evaluate(i => {
        const placed = [...document.querySelectorAll('.rc-placed')];
        return {
          fromId: placed[i]?.getAttribute('data-placed-event-id'),
          toId: placed[i + 1]?.getAttribute('data-placed-event-id'),
        };
      }, idx);
      const zone = page.locator(`.rc-tie-zone[data-drop-tie="${ids.fromId}:${ids.toId}"]`);
      const source = await tieBtn.boundingBox();
      const firstNote = await page.locator(`[data-drop-event="${ids.fromId}"]`).boundingBox();
      await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
      await page.mouse.down();
      await page.mouse.move(source.x + source.width / 2, source.y - 8);
      const target = await zone.boundingBox();
      const x = (target.x + firstNote.x + firstNote.width) / 2;
      const y = target.y + target.height / 2;
      await page.mouse.move(x, y, { steps: 10 });
      assert.deepEqual(await page.locator('.rc-placed.is-drop-hover').evaluateAll(
        notes => notes.map(note => note.dataset.placedEventId),
      ), [ids.fromId, ids.toId], 'Dragging over the first note highlights both endpoints');
      await page.mouse.up();
      assert.equal(await zone.count(), 0, 'Dropping on the first note ties the previewed pair');
      assert.equal(await page.locator('.rc-placed.is-drop-hover').count(), 0);
    }
  } else {
    while ((await page.locator('.rc-piece[data-piece-key="mod:tie"]:not([disabled])').count()) > 0 && (await page.locator('.rc-tie-zone').count()) > 0) {
      const tieBtn = page.locator('.rc-piece[data-piece-key="mod:tie"]');
      if ((await tieBtn.getAttribute('aria-pressed')) !== 'true') await tieBtn.click();
      await page.locator('.rc-tie-zone').first().click();
    }
  }

  // Ensure no piece remains selected before checking engraved marks & screenshots
  if ((await page.locator('.rc-cancel-select').count()) > 0 && await page.locator('.rc-cancel-select').isVisible()) {
    await page.locator('.rc-cancel-select').click();
  }

  const engravedCheck = await page.evaluate(() => {
    const svg = document.querySelector('.rc-notation-svg');
    const ws = document.querySelector('.rc-workspace-track');
    return {
      dots: svg.querySelectorAll('.rc-staff-dot').length,
      ties: svg.querySelectorAll('.rc-staff-tie').length,
      arts: svg.querySelectorAll('.rc-staff-art').length,
      dyns: svg.querySelectorAll('.rc-staff-dyn').length,
      legacyBars: ws.querySelectorAll('.rc-placed-bar').length,
      legacyTiePills: ws.querySelectorAll('.rc-tie-pill').length,
      dotTextBadges: [...ws.querySelectorAll('.rc-chip-dot')].some(el => el.textContent?.includes('•+½')),
    };
  });
  assert.ok(engravedCheck.dots >= 1, 'Engraved augmentation dot renders beside notehead');
  assert.ok(engravedCheck.ties >= 1, 'Engraved tapered tie curve renders on staff');
  assert.ok(engravedCheck.arts >= 1, 'Engraved articulation renders below notehead');
  assert.ok(engravedCheck.dyns >= 1, 'Engraved dynamic renders below staff');
  assert.equal(engravedCheck.legacyBars, 0);
  assert.equal(engravedCheck.legacyTiePills, 0);
  assert.equal(engravedCheck.dotTextBadges, false);

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${out}/chromebook-engraving.png` });

  // Clicking engraved tie and dot hit targets individually returns them to palette
  const tieCountBefore = Number((await page.locator('.rc-piece[data-piece-key="mod:tie"] .rc-piece-count').textContent()).slice(1));
  const tiesBefore = await page.locator('.rc-notation-svg .rc-staff-tie').count();
  await page.locator('.rc-chip-tie').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore - 1, 'Clicking engraved tie removes it');
  assert.equal(
    await page.locator('.rc-piece[data-piece-key="mod:tie"] .rc-piece-count').textContent(),
    `×${tieCountBefore + 1}`,
  );

  const dotCountBefore = Number((await page.locator('.rc-piece[data-piece-key="mod:dot"] .rc-piece-count').textContent()).slice(1));
  const dotsBefore = await page.locator('.rc-notation-svg .rc-staff-dot').count();
  await page.locator('.rc-chip-dot').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dot').count(), dotsBefore - 1, 'Clicking engraved dot removes it');
  assert.equal(
    await page.locator('.rc-piece[data-piece-key="mod:dot"] .rc-piece-count').textContent(),
    `×${dotCountBefore + 1}`,
  );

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
    const footer = page.locator('.rc-workspace-section .rc-workspace-footer');
    assert.deepEqual(await footer.getByRole('button').allTextContents(), ['New Puzzle', 'Reset', 'Submit']);
    const controlsFit = await footer.evaluate(row => {
      const scroller = row.closest('.rc-board-scroll');
      const bounds = scroller.getBoundingClientRect();
      const track = row.previousElementSibling.getBoundingClientRect();
      scroller.scrollLeft = scroller.scrollWidth;
      const fits = [...row.querySelectorAll('button')].every(button => {
        const box = button.getBoundingClientRect();
        return box.left >= bounds.left && box.right <= bounds.right + 1 && box.top >= track.bottom;
      });
      scroller.scrollLeft = 0;
      return fits;
    });
    await playBlueprint.click();
    await page.getByRole('button', { name: 'Stop blueprint', exact: true }).click();
    assert.ok(controlsFit, `${profile.id}: workspace actions stay visible under the staff at Measure 2`);
    if (primaryViewports.some(p => p.id === profile.id)) {
      await page.screenshot({ path: `${out}/${profile.id}.png` });
      await page.locator('.rc-workshop').screenshot({ path: `${out}/workshop-${profile.id}.png` });
    }
  }

  // Existing wallets can spend each recipe in sequence and retain the finished house.
  const builder = await browser.newContext();
  const yard = await builder.newPage();
  await yard.goto(page.url());
  await yard.evaluate(() => localStorage.setItem('tuno:rhythm-craft:materials', JSON.stringify({
    structure: 55, detail: 7, connectors: 13, decor: 12,
  })));
  await yard.reload();
  for (const [i, name] of ['Starter Shelter', 'Cozy Doghouse', 'Porch House', 'Painted Cottage', 'Clubhouse'].entries()) {
    await yard.locator('.rc-workshop button').click();
    await yard.getByText(`${name} · Tier ${i + 1} of 5`, { exact: true }).waitFor();
  }
  await yard.reload();
  await yard.getByText('Clubhouse · Tier 5 of 5', { exact: true }).waitFor();
  assert.deepEqual(await yard.locator('.rc-material-count').allTextContents(), ['0', '0', '0', '0']);
  assert.ok(await yard.locator('.rc-workshop button').isHidden());
  await builder.close();

  // Offline reload works cleanly
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), expectedStruct);

  assert.equal(await page.locator('.rc-house-caption').textContent(), 'Starter Shelter · Tier 1 of 5');
  assert.deepEqual(errors, []);
  console.log(`${engine}: Rhythm Craft passed all interactions, validation, rewards, offline reload, and ${viewportProfiles.length} viewport profiles.`);
} finally {
  await browser.close();
  await host.close();
}
