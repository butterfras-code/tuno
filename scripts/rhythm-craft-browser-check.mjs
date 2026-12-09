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
    const meterDigits = [...document.querySelectorAll('.rc-notation-svg .rc-staff-meter')].map(t =>
      Number(t.textContent),
    );
    const measureLen = meterDigits.length === 2 ? meterDigits[0] / meterDigits[1] : 1;
    const leftGutter = 64;
    const measureSpan = 420;
    const barGap = 16;
    const rawBlocks = [...bp.querySelectorAll('g[data-bp-kind]')].map(g => {
      const rect = g.querySelector('rect');
      const x = Number(g.getAttribute('data-bp-x') ?? rect?.getAttribute('x'));
      const w = Number(g.getAttribute('data-bp-w') ?? rect?.getAttribute('width'));
      const kind = g.getAttribute('data-bp-kind');
      const measure = Number(g.getAttribute('data-bp-measure'));
      const dotted = g.getAttribute('data-bp-dotted') === 'true';
      const dyn = g.getAttribute('data-bp-dynamic');
      const explicitDyn = g.getAttribute('data-bp-dynamic-change');
      const art = g.getAttribute('data-bp-articulation');
      return { x, w, kind, measure, dotted, dyn, explicitDyn, art };
    });

    return rawBlocks.map((curr, i) => {
      const prev = rawBlocks[i - 1];
      const next = rawBlocks[i + 1];
      const tiedToPrev = Boolean(
        prev &&
        curr.kind === 'note' &&
        prev.kind === 'note' &&
        Math.abs(prev.x + prev.w - curr.x) < 0.5,
      );
      const tieNext = Boolean(
        next &&
        curr.kind === 'note' &&
        next.kind === 'note' &&
        Math.abs(curr.x + curr.w - next.x) < 0.5,
      );
      const leftPad = tiedToPrev ? (prev.measure !== curr.measure ? -barGap / 2 : 0) : 2;
      const rightPad = tieNext ? (next.measure !== curr.measure ? -barGap / 2 : 0) : 2;
      const rawW = curr.w + leftPad + rightPad;
      const durationFrac = (rawW / measureSpan) * measureLen;
      const baseFrac = curr.dotted ? durationFrac * (2 / 3) : durationFrac;
      const type =
        baseFrac > 0.75
          ? 'whole'
          : baseFrac > 0.375
            ? 'half'
            : baseFrac > 0.1875
              ? 'quarter'
              : baseFrac > 0.09375
                ? 'eighth'
                : '16th';
      const mStart = leftGutter + curr.measure * (measureSpan + barGap);
      const relStart = Math.max(0, curr.x - leftPad - mStart) / measureSpan;
      return { ...curr, type, relStart, tieNext };
    });
  });
}

async function clickSlotAt(page, measure, relStart) {
  await page.evaluate(
    ({ measure: m, relStart: rs }) => {
      const meterDigits = [...document.querySelectorAll('.rc-notation-svg .rc-staff-meter')].map(t =>
        Number(t.textContent),
      );
      const measureLen = meterDigits.length === 2 ? meterDigits[0] / meterDigits[1] : 1;
      const slots = [
        ...document.querySelectorAll(`.rc-ws-measure[data-measure="${m}"] .rc-slot:not(.is-covered)`),
      ];
      const match = slots.find(s => {
        const num = Number(s.getAttribute('data-start-num'));
        const den = Number(s.getAttribute('data-start-den'));
        return Math.abs(num / den / measureLen - rs) < 0.005;
      });
      if (!match) throw new Error(`Missing slot for measure ${m} relStart=${rs}`);
      match.click();
    },
    { measure, relStart },
  );
}

async function solveCurrentPuzzle(page) {
  const blocks = await readPuzzleSolution(page);
  for (const blk of blocks) {
    const pieceBtn = page.locator(`.rc-piece[data-piece-key="${blk.kind}:${blk.type}"]`);
    if ((await pieceBtn.getAttribute('aria-pressed')) !== 'true') await pieceBtn.click();
    await clickSlotAt(page, blk.measure, blk.relStart);
  }
  for (const [idx, blk] of blocks.entries()) {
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
  for (let idx = 0; idx < blocks.length; idx++) {
    if (!blocks[idx].tieNext) continue;
    const ids = await page.evaluate(i => {
      const placed = [...document.querySelectorAll('.rc-placed')];
      return {
        fromId: placed[i]?.getAttribute('data-placed-event-id'),
        toId: placed[i + 1]?.getAttribute('data-placed-event-id'),
      };
    }, idx);
    const tieBtn = page.locator('.rc-piece[data-piece-key="mod:tie"]');
    if ((await tieBtn.getAttribute('aria-pressed')) !== 'true') await tieBtn.click();
    await page.locator(`.rc-tie-zone[data-drop-tie="${ids.fromId}:${ids.toId}"]`).click();
  }
  return blocks;
}

try {
  const context = await browser.newContext({ hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(10000);

  // 1. Fresh entry opens from Play Time Arcade on Step 1: Choose your rhythm level
  await page.goto(new URL('/arcade/', host.url).href);
  const arcadeCard = page.getByRole('link', { name: 'Play Rhythm Craft' });
  const cardArtSrc = await arcadeCard.locator('img').getAttribute('src');
  await arcadeCard.click();
  await page.waitForURL(url => url.pathname === '/rhythm/' && url.searchParams.get('game') === 'rhythm-craft');
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');

  await page.setViewportSize(primaryViewports[1].viewport);
  await page.locator('.rc-level-picker').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'level');
  assert.equal(await page.locator('.rc-continue-card').count(), 0, 'Fresh save shows no Continue building card');
  assert.equal(await page.getByLabel('Meter', { exact: true }).count(), 0, 'Meter picker removed from UI');
  assert.equal(await page.locator('input[type="checkbox"]').count(), 0, 'Element toggles removed from UI');
  for (const label of ['Rests', 'Dots', 'Ties', 'Dynamics', 'Articulations']) {
    assert.equal(await page.getByLabel(label, { exact: true }).count(), 0, `${label} toggle removed from UI`);
  }

  // Verify Uno1–Uno4 cards, Uno1 "Good first choice", notation symbols, and "UIL practice" group
  assert.equal(await page.locator('.rc-level-card[data-group="uno"]').count(), 4);
  const uno1Card = page.locator('.rc-level-card[data-preset="uno-1"]');
  assert.equal(await uno1Card.locator('.rc-level-badge').textContent(), 'Good first choice');
  for (const presetId of ['uno-1', 'uno-2', 'uno-3', 'uno-4']) {
    const presetCard = page.locator(`.rc-level-card[data-preset="${presetId}"]`);
    assert.ok((await presetCard.locator('.rc-level-symbol-chip svg').count()) >= 3, `${presetId} renders notation symbols`);
    assert.ok((await presetCard.locator('.rc-level-desc').textContent()).length > 10);
  }
  const uilSection = page.locator('.rc-uil-group');
  assert.equal(await uilSection.locator('.rc-uil-title').textContent(), 'UIL practice');
  assert.equal(await uilSection.locator('.rc-level-card').count(), 4);

  await page.screenshot({ path: `${out}/level-picker-chromebook.png` });
  await page.setViewportSize(primaryViewports[2].viewport);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
  await page.screenshot({ path: `${out}/level-picker-phone.png` });
  await page.setViewportSize(primaryViewports[1].viewport);

  // 2. Step 1 -> Step 2: Pick an upgrade for Uno (side-by-side crisp pixel art & costs)
  await uno1Card.click();
  await page.locator('.rc-build-picker').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'build');
  const expectedBuilds = [
    { path: 'house', label: 'House', current: 'Basic Doghouse', next: 'Painted Doghouse' },
    { path: 'toy', label: 'Toy', current: 'Stick', next: 'Chew Bone' },
    { path: 'food', label: 'Food & Dining', current: 'Plastic Bowls', next: 'Matching Bowls' },
    { path: 'bed', label: 'Bed & Comfort', current: 'Blanket', next: 'Cushion' },
  ];
  for (const spec of expectedBuilds) {
    const buildCard = page.locator(`.rc-build-card[data-path="${spec.path}"]`);
    assert.ok(await buildCard.isVisible());
    assert.equal(await buildCard.locator('.rc-path-category').textContent(), spec.label);
    const names = await buildCard.locator('.rc-build-item-name').allTextContents();
    assert.deepEqual(names, [spec.current, spec.next]);
    assert.equal(await buildCard.locator('.rc-build-warning').count(), 0, 'Fresh Level 0->1 has no preset restriction warning');
    assert.match(await buildCard.locator('.rc-build-cost').textContent(), /Structure 0\/4/);

    const artStats = await buildCard.locator('svg.rc-pixel-art').evaluateAll(svgs =>
      svgs.map(svg => {
        const r = svg.getBoundingClientRect();
        return {
          viewBox: svg.getAttribute('viewBox'),
          rendering: svg.getAttribute('shape-rendering'),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      }),
    );
    assert.equal(artStats.length, 2);
    for (const s of artStats) {
      assert.equal(s.viewBox, '0 0 48 36');
      assert.equal(s.rendering, 'crispEdges');
      assert.equal(s.width, 96);
      assert.equal(s.height, 72);
    }
  }
  await page.screenshot({ path: `${out}/build-picker-chromebook.png` });

  // Back button lets student change rhythm level before committing
  await page.getByRole('button', { name: '← Change rhythm level' }).click();
  await page.locator('.rc-level-picker').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'level');
  await uno1Card.click();
  await page.locator('.rc-build-picker').waitFor();

  // Select Toy (Stick -> Chew Bone) to enter real workspace + Walkthrough
  await page.locator('.rc-build-card[data-path="toy"]').click();
  await page.locator('.rc-workspace-shell').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'workspace');
  const foremanArt = page.locator('.rc-hud .rc-foreman-art');
  assert.ok(await foremanArt.isVisible());
  assert.equal(await foremanArt.getAttribute('src'), cardArtSrc, 'Rhythm Craft reuses its Arcade card pixel art');

  // 3. Walkthrough checks: side-by-side on wide screens, inline on smaller screens, non-destructive demo
  const walkthrough = page.locator('.rc-walkthrough-panel');
  await walkthrough.waitFor();
  assert.deepEqual(
    await walkthrough.locator('.rc-walkthrough-steps li').allTextContents(),
    [
      'Listen to the blueprint.',
      'Place pieces to match it.',
      'Submit to earn materials.',
    ],
  );
  const playBlueprint = page.getByRole('button', { name: 'Play blueprint', exact: true });
  const playResponse = page.getByRole('button', { name: 'Play response', exact: true });
  assert.ok(await playBlueprint.evaluate(el => el.classList.contains('is-walkthrough-highlight')));
  assert.equal(await page.locator('.rc-demo-ghost').count(), 1, 'Walkthrough shows 1-piece demonstration');
  assert.equal(await page.locator('.rc-placed').count(), 0, 'Demo stays out of student answer');
  assert.ok(await playResponse.isDisabled(), 'Empty student answer keeps response play disabled');

  // Wide layout (Chromebook 1366x650): Foreman Uno sits BESIDE the puzzle
  const wideBoxes = await page.evaluate(() => {
    const main = document.querySelector('.rc-workspace-main').getBoundingClientRect();
    const panel = document.querySelector('.rc-walkthrough-panel').getBoundingClientRect();
    return { mainRight: main.right, panelLeft: panel.left, panelTop: panel.top, mainTop: main.top };
  });
  assert.ok(wideBoxes.panelLeft >= wideBoxes.mainRight - 2, 'Wide viewport places walkthrough panel beside puzzle');
  await page.screenshot({ path: `${out}/walkthrough-chromebook.png` });

  // Smaller screen (Phone 390x844): Foreman Uno sits INLINE above the stage
  await page.setViewportSize(primaryViewports[2].viewport);
  const phoneBoxes = await page.evaluate(() => {
    const stageBox = document.querySelector('.rc-stage').getBoundingClientRect();
    const panelBox = document.querySelector('.rc-walkthrough-panel').getBoundingClientRect();
    return { panelBottom: panelBox.bottom, stageTop: stageBox.top, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  assert.equal(phoneBoxes.overflow, false);
  assert.ok(phoneBoxes.panelBottom <= phoneBoxes.stageTop + 2, 'Small viewport places walkthrough panel inline above puzzle');
  await page.screenshot({ path: `${out}/walkthrough-phone.png` });
  await page.setViewportSize(primaryViewports[1].viewport);

  // Verify "Skip" in an isolated fresh context dismisses & persists dismissal across reload
  const skipCtx = await browser.newContext();
  const skipPage = await skipCtx.newPage();
  await skipPage.goto(page.url());
  await skipPage.locator('.rc-level-card[data-preset="uno-1"]').click();
  await skipPage.locator('.rc-build-card[data-path="toy"]').click();
  await skipPage.locator('.rc-walkthrough-panel').waitFor();
  await skipPage.getByRole('button', { name: 'Skip', exact: true }).click();
  await skipPage.locator('.rc-walkthrough-panel').waitFor({ state: 'hidden' });
  assert.equal(await skipPage.locator('.rc-demo-ghost').count(), 0);
  assert.equal(await skipPage.locator('.rc-placed').count(), 0);
  await skipPage.reload();
  await skipPage.getByRole('button', { name: 'Continue building', exact: true }).click();
  assert.equal(await skipPage.locator('.rc-walkthrough-panel').isVisible(), false, 'Skipped walkthrough remains dismissed on return');
  await skipCtx.close();

  // Dismiss via "Start puzzle" on main page
  await page.getByRole('button', { name: 'Start puzzle', exact: true }).click();
  await walkthrough.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.rc-demo-ghost').count(), 0);
  assert.equal(await page.locator('.rc-placed').count(), 0);
  assert.ok(await playBlueprint.evaluate(el => document.activeElement === el), 'Start puzzle focuses Play blueprint');

  // Verify "How to play" sits beside "Blueprint Key"
  const toolOrder = await page.locator('.rc-stage-tools button:visible').allTextContents();
  assert.ok(toolOrder.includes('How to play') && toolOrder.includes('Blueprint Key'));
  assert.ok(toolOrder.indexOf('How to play') < toolOrder.indexOf('Blueprint Key'));

  // 4. Verify active build goal bar + Uno1 preset restrictions in puzzle + audio + Blueprint Key
  const goalBar = page.locator('.rc-goal-bar');
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Chew Bone · 0/4 Structure');
  assert.equal(await goalBar.locator('svg.rc-pixel-art').getAttribute('viewBox'), '0 0 48 36');
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:dot"]').count(), 0, 'Uno1 has no dots');
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:tie"]').count(), 0, 'Uno1 has no ties');
  assert.equal(await page.locator('.rc-piece[data-piece-key^="dyn:"]').count(), 0, 'Uno1 has no dynamics');
  assert.equal(await page.locator('.rc-piece[data-piece-key^="art:"]').count(), 0, 'Uno1 has no articulations');

  // Playback & listening controls near playback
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
  assert.equal(await page.locator('.rc-blueprint-svg').innerHTML(), beforeAudioSettings, 'Listening controls retain puzzle');
  await tempo.fill('80');
  await tempo.dispatchEvent('change');

  // Blueprint Key dialog open / Escape focus restore
  const keyBtn = page.getByRole('button', { name: 'Blueprint Key' });
  await keyBtn.click();
  const keyDialog = page.getByRole('dialog', { name: 'Blueprint Key' });
  await keyDialog.waitFor();
  assert.ok(await keyDialog.isVisible());
  await page.keyboard.press('Escape');
  await keyDialog.waitFor({ state: 'hidden' });
  assert.ok(await keyBtn.evaluate(n => document.activeElement === n), 'Escape restores focus to Blueprint Key');

  // Pointer drag-and-drop, partial submit, keyboard placement/Delete, How to play replay, Reset
  const firstPiece = page.locator('.rc-piece').first();
  const firstKey = await firstPiece.getAttribute('data-piece-key');
  const firstCountBefore = await firstPiece.locator('.rc-piece-count').textContent();
  const slot0 = page.locator('.rc-ws-measure[data-measure="0"] .rc-slot').first();
  await firstPiece.scrollIntoViewIfNeeded();
  const pieceBox = await firstPiece.boundingBox();
  const slotBox = await slot0.boundingBox();
  await page.mouse.move(pieceBox.x + pieceBox.width / 2, pieceBox.y + pieceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2, { steps: 10 });
  await page.mouse.up();
  assert.equal(await page.locator('.rc-placed').count(), 1);
  assert.notEqual(await firstPiece.locator('.rc-piece-count').textContent(), firstCountBefore);

  // How to play replay mid-puzzle keeps placed pieces intact
  await page.getByRole('button', { name: 'How to play', exact: true }).click();
  await walkthrough.waitFor({ state: 'visible' });
  assert.equal(await page.locator('.rc-placed').count(), 1);
  await page.getByRole('button', { name: 'Start puzzle', exact: true }).click();
  await walkthrough.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.rc-placed').count(), 1);

  // Keyboard placement & Delete removal
  const remainingPiece = page.locator('.rc-piece:not([disabled])').first();
  await remainingPiece.focus();
  await page.keyboard.press('Enter');
  const openSlot = page.locator('.rc-ws-measure[data-measure="1"] .rc-slot:not(.is-covered)').first();
  await openSlot.focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.rc-placed').count(), 2);
  await page.locator('.rc-placed-body').first().focus();
  await page.keyboard.press('Delete');
  assert.equal(await page.locator('.rc-placed').count(), 1);

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  assert.equal(await page.locator('.rc-placed').count(), 0);

  // Full solve of Uno1 puzzle -> earn Structure -> Build Chew Bone immediately
  const uno1Blocks = await solveCurrentPuzzle(page);
  await playResponse.click();
  await page.getByRole('button', { name: 'Stop response', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Stop response', exact: true }).click();
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByText(/Blueprint matched!/).waitFor();

  const noteCount = uno1Blocks.filter(b => b.kind === 'note').length;
  assert.match(await goalBar.locator('.rc-goal-earned').textContent(), new RegExp(`Earned: \\+${noteCount} Structure`));
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), `Chew Bone · ${noteCount}/4 Structure`);

  // Re-submitting unchanged solved puzzle does NOT double-credit
  await page.locator('.rc-submit-btn').click();
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), String(noteCount));

  // Build Chew Bone action surfaces and upgrades immediately
  const buildChewBone = page.getByRole('button', { name: 'Build Chew Bone', exact: true });
  await buildChewBone.waitFor();
  await buildChewBone.click();
  await goalBar.locator('.rc-goal-built-note').filter({ hasText: 'Chew Bone built — Level 1 of 5!' }).waitFor();
  assert.equal(await goalBar.getAttribute('data-just-built'), 'true');
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), String(noteCount - 4));
  assert.match(await goalBar.locator('.rc-goal-title').textContent(), /^Tennis Ball · /);
  await page.screenshot({ path: `${out}/upgrade-built-chromebook.png` });

  // Next puzzle keeps same Uno1 preset & Toy build goal
  await page.getByRole('button', { name: 'Next puzzle', exact: true }).click();
  assert.match(await page.locator('.rc-stage-meta').textContent(), /Uno1$/);
  assert.match(await goalBar.locator('.rc-goal-title').textContent(), /^Tennis Ball · /);
  assert.equal(await page.locator('.rc-placed').count(), 0);

  // 5. Preset restrictions on Build cards (accounting for already-owned materials)
  const restrictCtx = await browser.newContext({ viewport: primaryViewports[1].viewport });
  const restrictPage = await restrictCtx.newPage();
  await restrictPage.goto(page.url());
  await restrictPage.evaluate(() => {
    localStorage.setItem(
      'tuno:rhythm-craft:materials',
      JSON.stringify({ structure: 0, detail: 0, connectors: 0, decor: 0, tier: 0, levels: { house: 0, toy: 2, food: 0, bed: 0 } }),
    );
  });
  await restrictPage.reload();
  await restrictPage.locator('.rc-level-card[data-preset="uno-1"]').click();
  const toyRestricted1 = restrictPage.locator('.rc-build-card[data-path="toy"]');
  assert.match(await toyRestricted1.locator('.rc-build-warning').textContent(), /Needs Connectors & Decor — Uno1/);

  await restrictPage.getByRole('button', { name: '← Change rhythm level' }).click();
  await restrictPage.locator('.rc-level-card[data-preset="uno-2"]').click();
  assert.match(await toyRestricted1.locator('.rc-build-warning').textContent(), /Needs Connectors — Uno2/);

  await restrictPage.getByRole('button', { name: '← Change rhythm level' }).click();
  await restrictPage.locator('.rc-level-card[data-preset="uno-3"]').click();
  assert.equal(await toyRestricted1.locator('.rc-build-warning').count(), 0, 'Uno3 supplies Connectors & Decor');

  // If player already owns Connectors & Decor, Uno1 clears the warning
  await restrictPage.evaluate(() => {
    localStorage.setItem(
      'tuno:rhythm-craft:materials',
      JSON.stringify({ structure: 0, detail: 0, connectors: 2, decor: 2, tier: 0, levels: { house: 0, toy: 2, food: 0, bed: 0 } }),
    );
  });
  await restrictPage.reload();
  await restrictPage.locator('.rc-level-card[data-preset="uno-1"]').click();
  assert.equal(await restrictPage.locator('.rc-build-card[data-path="toy"] .rc-build-warning').count(), 0);
  await restrictCtx.close();

  // 6. Returning solo entry check (Continue building, Change build, Change rhythm level)
  await page.reload();
  const continueCard = page.locator('.rc-continue-card');
  await continueCard.waitFor();
  assert.match(await continueCard.locator('.rc-continue-title').textContent(), /^Toy: Tennis Ball/);
  assert.match(await continueCard.locator('.rc-continue-meta').textContent(), /Uno1/);
  const continueBox = await continueCard.boundingBox();
  assert.ok(
    continueBox && continueBox.y >= 0 && continueBox.y < 240,
    `Expected Continue building card near top of viewport, got y=${continueBox?.y}`,
  );
  await page.screenshot({ path: `${out}/returning-chromebook.png` });

  await continueCard.getByRole('button', { name: 'Change build', exact: true }).click();
  await page.locator('.rc-build-picker').waitFor();
  await page.locator('.rc-build-card[data-path="house"]').click();
  assert.match(await goalBar.locator('.rc-goal-title').textContent(), /^Painted Doghouse/);

  await page.reload();
  await page.getByRole('button', { name: 'Continue building', exact: true }).click();
  await page.locator('.rc-workspace-shell').waitFor();
  assert.equal(await page.locator('.rc-walkthrough-panel').isVisible(), false);
  assert.match(await goalBar.locator('.rc-goal-title').textContent(), /^Painted Doghouse/);

  // 7. Full Uno3 puzzle (dots, ties, dynamics, articulations) + engraved staff checks
  await page.getByRole('button', { name: 'Change level', exact: true }).click();
  await page.locator('.rc-level-card[data-preset="uno-3"]').click();
  await page.locator('.rc-build-card[data-path="house"]').click();

  let hasAllElements = false;
  for (let roll = 0; roll < 14; roll++) {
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
    await page.getByRole('button', { name: 'Next puzzle', exact: true }).click();
  }
  assert.ok(hasAllElements, 'Uno3 puzzle generated with dot, tie, articulation, and dynamic pieces');

  const uno3Blocks = await solveCurrentPuzzle(page);
  if ((await page.locator('.rc-cancel-select').count()) > 0 && (await page.locator('.rc-cancel-select').isVisible())) {
    await page.locator('.rc-cancel-select').click();
  }

  const engravedCheck = await page.evaluate(() => {
    const svg = document.querySelector('.rc-notation-svg');
    return {
      dots: svg.querySelectorAll('.rc-staff-dot').length,
      ties: svg.querySelectorAll('.rc-staff-tie').length,
      arts: svg.querySelectorAll('.rc-staff-art').length,
      dyns: svg.querySelectorAll('.rc-staff-dyn').length,
      noteheads: svg.querySelectorAll('.rc-staff-notehead').length,
    };
  });
  assert.ok(engravedCheck.dots >= 1);
  assert.ok(engravedCheck.ties >= 1);
  assert.ok(engravedCheck.arts >= 1);
  assert.ok(engravedCheck.dyns >= 1);
  assert.equal(engravedCheck.noteheads, uno3Blocks.filter(b => b.kind === 'note').length);

  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByText(/Blueprint matched!/).waitFor();
  await page.screenshot({ path: `${out}/chromebook-solved.png` });

  // Clicking engraved tie & dot hit targets individually returns them to palette
  const tiesBefore = await page.locator('.rc-notation-svg .rc-staff-tie').count();
  await page.locator('.rc-chip-tie').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore - 1);

  const dotsBefore = await page.locator('.rc-notation-svg .rc-staff-dot').count();
  await page.locator('.rc-chip-dot').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dot').count(), dotsBefore - 1);

  // Trigger mismatch highlights cleanly after editing
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Not quite yet/);
  assert.ok((await page.locator('[data-mismatch="true"]').count()) >= 2);
  await page.screenshot({ path: `${out}/chromebook-mismatch.png` });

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
    return {
      forbiddenCount: forbidden.reduce((sum, sel) => sum + bp.querySelectorAll(sel).length, 0),
      axisLabel: bp.querySelector('.rc-bp-axis-label')?.textContent ?? '',
    };
  });
  assert.equal(blueprintCheck.forbiddenCount, 0);
  assert.equal(blueprintCheck.axisLabel, 'VOLUME');

  // 8. Responsive check across all 12 viewportProfiles on Level, Build, Walkthrough, and Workspace
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    assert.ok(overflow, `${profile.id}: workspace must not have horizontal overflow`);
    const footer = page.locator('.rc-workspace-section .rc-workspace-footer');
    assert.deepEqual(await footer.getByRole('button').allTextContents(), ['Next puzzle', 'Reset', 'Submit']);
    if (primaryViewports.some(p => p.id === profile.id)) {
      await page.screenshot({ path: `${out}/${profile.id}.png` });
    }
  }

  // Check overflow across all 12 viewportProfiles on Level Picker & Build Picker
  await page.getByRole('button', { name: 'Change level', exact: true }).click();
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true,
      `${profile.id}: level picker overflow`,
    );
  }
  await page.locator('.rc-level-card[data-preset="uno-3"]').click();
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      true,
      `${profile.id}: build picker overflow`,
    );
  }
  await page.locator('.rc-build-card[data-path="house"]').click();

  // 9. Multi-path upgrades across all 4 paths & legacy save migration
  const builder = await browser.newContext({ viewport: primaryViewports[1].viewport });
  const yard = await builder.newPage();
  await yard.goto(page.url());
  await yard.evaluate(() => {
    localStorage.setItem(
      'tuno:rhythm-craft:materials',
      JSON.stringify({ structure: 215, detail: 28, connectors: 50, decor: 52 }),
    );
    localStorage.setItem('tuno:rhythm-craft:entry', JSON.stringify({ presetId: 'uno-3', buildGoal: 'house', walkthroughDismissed: true }));
  });
  await yard.reload();
  await yard.getByRole('button', { name: 'Continue building', exact: true }).click();

  const pathUpgrades = [
    { path: 'house', names: ['Painted Doghouse', 'Deluxe Doghouse', 'Dog Cottage', 'Luxury Dog Villa', 'Uno Manor'] },
    { path: 'toy', names: ['Chew Bone', 'Tennis Ball', 'Squirrel Plushie', 'Treat Puzzle Toy', 'Automatic Ball Launcher'] },
    { path: 'food', names: ['Matching Bowls', 'Raised Feeder', 'Automatic Feeder', 'Deluxe Feeding Station', 'Doggy Diner'] },
    { path: 'bed', names: ['Cushion', 'Bolstered Dog Bed', 'Orthopedic Bed', 'Luxury Four-Poster Bed', 'Royal Throne'] },
  ];
  for (const spec of pathUpgrades) {
    await yard.getByRole('button', { name: 'Change build', exact: true }).click();
    await yard.locator(`.rc-build-card[data-path="${spec.path}"]`).click();
    for (const [idx, name] of spec.names.entries()) {
      const nextLevel = idx + 1;
      await yard.getByRole('button', { name: `Build ${name}`, exact: true }).click();
      await yard.locator('.rc-goal-built-note').filter({ hasText: `${name} built — Level ${nextLevel} of 5!` }).waitFor();
    }
    assert.equal(await yard.locator('.rc-build-upgrade-btn').isVisible(), false);
  }
  await yard.reload();
  await yard.getByRole('button', { name: 'Change build', exact: true }).click();
  assert.deepEqual(await yard.locator('.rc-wallet-chip').allTextContents(), ['Structure 0', 'Detail 0', 'Connectors 0', 'Decor 0']);
  assert.match(await yard.locator('.rc-build-card[data-path="house"]').textContent(), /Uno Manor/);
  assert.match(await yard.locator('.rc-build-card[data-path="toy"]').textContent(), /Automatic Ball Launcher/);
  assert.match(await yard.locator('.rc-build-card[data-path="food"]').textContent(), /Doggy Diner/);
  assert.match(await yard.locator('.rc-build-card[data-path="bed"]').textContent(), /Royal Throne/);
  await builder.close();

  // Legacy house-only save migration check
  const legacyCtx = await browser.newContext();
  const legacyPage = await legacyCtx.newPage();
  await legacyPage.goto(page.url());
  await legacyPage.evaluate(() =>
    localStorage.setItem(
      'tuno:rhythm-craft:materials',
      JSON.stringify({ structure: 18, detail: 2, connectors: 4, decor: 1, tier: 2 }),
    ),
  );
  await legacyPage.reload();
  await legacyPage.locator('.rc-level-card[data-preset="uno-3"]').click();
  const houseCard = legacyPage.locator('.rc-build-card[data-path="house"]');
  assert.deepEqual(await houseCard.locator('.rc-build-item-name').allTextContents(), ['Deluxe Doghouse', 'Dog Cottage']);
  assert.equal(await houseCard.locator('.rc-path-level').textContent(), 'Level 2/5');
  await houseCard.click();
  await legacyPage.getByRole('button', { name: 'Start puzzle', exact: true }).click();
  await legacyPage.getByRole('button', { name: 'Build Dog Cottage', exact: true }).click();
  await legacyPage.locator('.rc-goal-built-note').filter({ hasText: 'Dog Cottage built — Level 3 of 5!' }).waitFor();
  await legacyCtx.close();

  // Offline reload preserves state cleanly
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');
  await page.getByRole('button', { name: 'Continue building', exact: true }).click();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'workspace');
  assert.deepEqual(errors, []);
  console.log(`${engine}: Rhythm Craft entry flow, walkthrough, upgrade loop, restrictions, legacy migration, offline reload, and ${viewportProfiles.length} viewport profiles passed.`);
} finally {
  await browser.close();
  await host.close();
}
