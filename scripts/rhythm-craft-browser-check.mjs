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

  // 1. Fresh entry opens from Play Time Arcade on the single-screen configurator
  await page.goto(new URL('/arcade/', host.url).href);
  const arcadeCard = page.getByRole('link', { name: 'Play Rhythm Craft' });
  const cardArtSrc = await arcadeCard.locator('img').getAttribute('src');
  await arcadeCard.click();
  await page.waitForURL(url => url.pathname === '/rhythm/' && url.searchParams.get('game') === 'rhythm-craft');
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');

  await page.setViewportSize(primaryViewports[1].viewport);
  await page.locator('.rc-configurator').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'setup');
  assert.equal(await page.locator('.rc-entry-steps').count(), 0, 'Single-screen setup removes multi-step wizard');
  assert.equal(await page.getByLabel('Meter', { exact: true }).count(), 0, 'Standalone meter picker removed');
  assert.equal(await page.locator('.rc-configurator input[type="checkbox"]').count(), 0, 'Inline element toggles removed');
  assert.equal(await page.locator('input[type="checkbox"]:visible').count(), 0, 'No visible checkboxes on configurator');

  const welcomeArt = page.locator('.rc-entry-welcome .rc-foreman-art');
  assert.ok(await welcomeArt.isVisible());
  assert.equal(await welcomeArt.getAttribute('src'), cardArtSrc, 'Configurator reuses Arcade card pixel art');

  // Verify 4-path build gallery shows current item pixel art alongside aspirational next upgrade name & cost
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
    assert.equal(await buildCard.locator('.rc-path-level').textContent(), 'Lv 0 → 1');
    assert.equal(await buildCard.locator('.rc-build-stage-box').getAttribute('data-level'), '0');
    assert.equal(await buildCard.locator('.rc-build-item-name').textContent(), spec.current);
    assert.equal(await buildCard.locator('.rc-build-next-label').textContent(), 'Next · Lv 1');
    assert.equal(await buildCard.locator('.rc-build-next-name').textContent(), spec.next);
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
    assert.equal(artStats.length, 1, 'Only current item artwork is shown before upgrade reveal');
    assert.equal(artStats[0].viewBox, '0 0 48 36');
    assert.equal(artStats[0].rendering, 'crispEdges');
    assert.equal(artStats[0].width, 96);
    assert.equal(artStats[0].height, 72);
  }

  // On Chromebook (1366x768) gallery fits 4-across with no gallery overflow and Start building is above the fold
  await page.evaluate(() => document.fonts.ready);
  const chromebookFit = await page.evaluate(() => {
    const gallery = document.querySelector('.rc-build-gallery');
    const startBtn = document.querySelector('.rc-start-btn');
    const tutBtn = document.querySelector('.rc-tutorial-btn');
    return {
      galleryOverflow: gallery.scrollWidth > gallery.clientWidth + 2,
      startBottom: startBtn.getBoundingClientRect().bottom,
      tutBottom: tutBtn.getBoundingClientRect().bottom,
      docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });
  assert.equal(chromebookFit.docOverflow, false);
  assert.equal(chromebookFit.galleryOverflow, false, 'All 4 build cards fit without scrolling on Chromebook');
  assert.ok(chromebookFit.startBottom <= 768, `Start building fits above 768px fold (got ${chromebookFit.startBottom})`);
  assert.ok(chromebookFit.tutBottom <= 768, `Tutorial fits above 768px fold (got ${chromebookFit.tutBottom})`);

  // Verify Choose your rhythm level preview shows Uno1, Good first choice, 4/4, and notation symbols
  const levelPreview = page.locator('.rc-level-preview-card');
  assert.equal(await levelPreview.locator('.rc-level-name').textContent(), 'Uno1');
  assert.equal(await levelPreview.locator('.rc-level-badge').textContent(), 'Good first choice');
  assert.equal(await levelPreview.locator('.rc-level-meter').textContent(), '4/4');
  assert.equal(await levelPreview.locator('.rc-level-change-cue').textContent(), 'Change level');
  assert.equal(await levelPreview.locator('.rhythm-preset-symbol svg').count(), 3);
  await page.screenshot({ path: `${out}/configurator-chromebook.png` });

  // On phone (390x844), gallery becomes horizontally scrollable with arrow controls and zero document overflow
  await page.setViewportSize(primaryViewports[2].viewport);
  const phoneGalleryCheck = await page.evaluate(() => {
    const gallery = document.querySelector('.rc-build-gallery');
    return {
      docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      galleryScrolls: gallery.scrollWidth > gallery.clientWidth + 2,
    };
  });
  assert.equal(phoneGalleryCheck.docOverflow, false);
  assert.equal(phoneGalleryCheck.galleryScrolls, true, 'Phone switches build gallery to horizontal scrolling');
  assert.equal(await page.locator('.rc-gallery-arrow').first().isVisible(), true);
  await page.screenshot({ path: `${out}/configurator-phone.png` });
  await page.setViewportSize(primaryViewports[1].viewport);

  // 2. Reused Uno234 Choose rhythms dialog from configurator
  await levelPreview.click();
  const presetDialog = page.locator('#rc-preset-dialog');
  await presetDialog.waitFor();
  assert.equal(await presetDialog.locator('.rhythm-preset-card').count(), 5, 'Uno’s Choice has Uno1–Uno5');
  assert.equal(
    await presetDialog.locator('[data-preset-id="uno-1"] .rc-level-badge').textContent(),
    'Good first choice',
  );
  assert.equal(
    await presetDialog.locator('[data-preset-id="uno-4"] [title="Triplet eighth notes"]').count(),
    0,
    'Uno4 omits triplet-eighth in Rhythm Craft',
  );
  assert.equal(
    await presetDialog.locator('[data-preset-id="uno-5"] [title="Dotted quarter rests"]').count(),
    0,
    'Uno5 omits dotted-quarter-rest in Rhythm Craft',
  );
  await page.screenshot({ path: `${out}/preset-dialog-chromebook.png` });

  // Switch to UIL Sight Reading tab and verify Percussion scope works
  await presetDialog.getByRole('tab', { name: 'UIL Sight Reading', exact: true }).click();
  assert.equal(await presetDialog.locator('.rhythm-preset-card').count(), 4);
  const generalSymbols = await presetDialog.locator('[data-preset-id="uil-1"] .rhythm-preset-symbol').count();
  await presetDialog.getByLabel('UIL instrument scope', { exact: true }).selectOption('percussion');
  assert.ok(
    (await presetDialog.locator('[data-preset-id="uil-1"] .rhythm-preset-symbol').count()) > generalSymbols,
    'Percussion scope reveals additional UIL I figures',
  );

  // Switch to Custom tab and verify Rhythm Craft hides Measures + excluded ingredients and adds Expression
  await presetDialog.getByRole('tab', { name: 'Custom', exact: true }).click();
  assert.equal(await presetDialog.locator('[data-setting="exercise-length"]').count(), 0, 'No Measures selector');
  assert.equal(await presetDialog.locator('[data-ingredient="triplet-eighth"]').count(), 0);
  assert.equal(await presetDialog.locator('[data-ingredient="dotted-quarter-rest"]').count(), 0);
  assert.equal(await presetDialog.locator('[data-craft-expression="dynamics"]').count(), 1);
  assert.equal(await presetDialog.locator('[data-craft-expression="articulations"]').count(), 1);

  // Cancel discards draft edits and keeps Uno1 active
  await presetDialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await presetDialog.waitFor({ state: 'hidden' });
  assert.equal(await levelPreview.locator('.rc-level-name').textContent(), 'Uno1');

  // 3. Pick Toy in configurator and enter Tutorial walkthrough
  await page.locator('.rc-build-card[data-path="toy"]').click();
  assert.match(await page.locator('.rc-entry-summary').textContent(), /^Ready: Chew Bone · Uno1 \(4\/4\)$/);
  await page.getByRole('button', { name: 'Tutorial', exact: true }).click();
  await page.locator('.rc-workspace-shell').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'workspace');
  const foremanArt = page.locator('.rc-hud .rc-foreman-art');
  assert.ok(await foremanArt.isVisible());
  assert.equal(await foremanArt.getAttribute('src'), cardArtSrc);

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
  assert.equal(await page.locator('.rc-demo-ghost').count(), 1);
  assert.equal(await page.locator('.rc-placed').count(), 0);
  assert.ok(await playResponse.isDisabled());

  const wideBoxes = await page.evaluate(() => {
    const main = document.querySelector('.rc-workspace-main').getBoundingClientRect();
    const panel = document.querySelector('.rc-walkthrough-panel').getBoundingClientRect();
    return { mainRight: main.right, panelLeft: panel.left };
  });
  assert.ok(wideBoxes.panelLeft >= wideBoxes.mainRight - 2, 'Wide viewport places walkthrough panel beside puzzle');
  await page.screenshot({ path: `${out}/walkthrough-chromebook.png` });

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

  // Verify "Skip" in an isolated fresh context dismisses & stays off when returning via Start building
  const skipCtx = await browser.newContext();
  const skipPage = await skipCtx.newPage();
  await skipPage.goto(page.url());
  await skipPage.locator('.rc-build-card[data-path="toy"]').click();
  await skipPage.getByRole('button', { name: 'Tutorial', exact: true }).click();
  await skipPage.locator('.rc-walkthrough-panel').waitFor();
  await skipPage.getByRole('button', { name: 'Skip', exact: true }).click();
  await skipPage.locator('.rc-walkthrough-panel').waitFor({ state: 'hidden' });
  await skipPage.reload();
  await skipPage.getByRole('button', { name: 'Start building', exact: true }).click();
  await skipPage.locator('.rc-workspace-shell').waitFor();
  assert.equal(await skipPage.locator('.rc-walkthrough-panel').isVisible(), false);
  await skipCtx.close();

  // Dismiss via "Start puzzle" on main page
  await page.getByRole('button', { name: 'Start puzzle', exact: true }).click();
  await walkthrough.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('.rc-demo-ghost').count(), 0);
  assert.ok(await playBlueprint.evaluate(el => document.activeElement === el));

  // Verify "How to play" sits beside "Blueprint Key"
  const toolOrder = await page.locator('.rc-stage-tools button:visible').allTextContents();
  assert.ok(toolOrder.includes('How to play') && toolOrder.includes('Blueprint Key'));
  assert.ok(toolOrder.indexOf('How to play') < toolOrder.indexOf('Blueprint Key'));

  // 4. Verify side-by-side HUD + Chew Bone goal bar + required-only graphical meters + unboosted Uno1 rules
  const goalBar = page.locator('.rc-goal-bar');
  const hudBox = await page.locator('.rc-hud').boundingBox();
  const goalBox = await goalBar.boundingBox();
  assert.ok(hudBox && goalBox, 'Both HUD and Construction Panel have layout boxes');
  assert.ok(goalBox.x >= hudBox.x + hudBox.width - 1, `Construction panel sits right of Foreman HUD (${goalBox.x} >= ${hudBox.x + hudBox.width})`);
  assert.ok(Math.abs(goalBox.y - hudBox.y) < 40, `HUD and Construction panel align in top band (${hudBox.y} vs ${goalBox.y})`);

  assert.equal(await goalBar.locator('.rc-goal-sprite').getAttribute('data-level'), '0');
  assert.equal(await goalBar.locator('.rc-goal-sprite-name').textContent(), 'Stick');
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Chew Bone');
  assert.equal(await page.locator('.rc-hud .rc-material-pill').count(), 4);
  assert.equal(await goalBar.locator('.rc-req-meter').count(), 1, 'Chew Bone needs only Structure');
  assert.equal(await goalBar.locator('.rc-req-meter').first().getAttribute('data-material'), 'structure');
  assert.equal(await goalBar.locator('.rc-req-meter[data-material="structure"] .rc-req-count').textContent(), '0/4');
  assert.equal(await goalBar.locator('.rc-goal-boost').isVisible(), false, 'Level 0->1 needs Structure only (no boost)');
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:dot"]').count(), 0);
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:tie"]').count(), 0);
  assert.equal(await page.locator('.rc-piece[data-piece-key^="dyn:"]').count(), 0);
  assert.equal(await page.locator('.rc-piece[data-piece-key^="art:"]').count(), 0);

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
  assert.equal(await page.locator('.rc-blueprint-svg').innerHTML(), beforeAudioSettings);
  await tempo.fill('80');
  await tempo.dispatchEvent('change');

  const keyBtn = page.getByRole('button', { name: 'Blueprint Key' });
  await keyBtn.click();
  const keyDialog = page.getByRole('dialog', { name: 'Blueprint Key' });
  await keyDialog.waitFor();
  await page.keyboard.press('Escape');
  await keyDialog.waitFor({ state: 'hidden' });
  assert.ok(await keyBtn.evaluate(n => document.activeElement === n));

  // Drag placement, How to play replay, keyboard placement/Delete, Reset
  const firstPiece = page.locator('.rc-piece').first();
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

  await page.getByRole('button', { name: 'How to play', exact: true }).click();
  await walkthrough.waitFor({ state: 'visible' });
  assert.equal(await page.locator('.rc-placed').count(), 1);
  await page.getByRole('button', { name: 'Start puzzle', exact: true }).click();
  await walkthrough.waitFor({ state: 'hidden' });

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
  const reqStructure = goalBar.locator('.rc-req-meter[data-material="structure"]');
  assert.equal(await reqStructure.locator('.rc-req-count').textContent(), `${noteCount}/4`);
  assert.equal(await reqStructure.locator('.rc-req-delta').textContent(), `+${noteCount}`);
  assert.equal(await reqStructure.getAttribute('data-met'), 'true');
  assert.equal(await reqStructure.locator('.rc-req-check').textContent(), '✓');

  await page.locator('.rc-submit-btn').click();
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), String(noteCount));

  const buildChewBone = page.getByRole('button', { name: 'Build Chew Bone', exact: true });
  await buildChewBone.waitFor();
  await buildChewBone.click();

  const upgradeDialog = page.locator('#rc-upgrade-dialog');
  await upgradeDialog.waitFor();
  assert.equal(await upgradeDialog.getAttribute('data-phase'), 'building');
  assert.equal(await upgradeDialog.locator('.rc-crew-stage svg').getAttribute('viewBox'), '0 0 64 36');
  // Background HUD & Construction Panel must still show Stick Lv 0 until Phase 2 reveal fires
  assert.equal(await goalBar.locator('.rc-goal-sprite').getAttribute('data-level'), '0');
  assert.equal(await goalBar.locator('.rc-goal-sprite-name').textContent(), 'Stick');
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Chew Bone');
  await page.screenshot({ path: `${out}/upgrade-building-chromebook.png` });

  // Wait for silent automatic transition from building crew to item reveal
  await page.locator('#rc-upgrade-dialog[data-phase="revealed"]').waitFor({ timeout: 5000 });
  assert.equal(await upgradeDialog.locator('.rc-upgrade-title').textContent(), 'Chew Bone!');
  assert.equal(await upgradeDialog.locator('.rc-crew-celebrate svg').getAttribute('viewBox'), '0 0 64 16');
  const revealArtStats = await upgradeDialog.locator('.rc-upgrade-art svg').evaluate(svg => {
    const r = svg.getBoundingClientRect();
    return { viewBox: svg.getAttribute('viewBox'), width: Math.round(r.width), height: Math.round(r.height) };
  });
  assert.deepEqual(revealArtStats, { viewBox: '0 0 48 36', width: 192, height: 144 });
  assert.match(await upgradeDialog.locator('.rc-upgrade-next').textContent(), /Tennis Ball/);
  assert.equal(await goalBar.locator('.rc-goal-sprite').getAttribute('data-level'), '1');
  assert.equal(await goalBar.locator('.rc-goal-sprite-name').textContent(), 'Chew Bone');
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Tennis Ball');
  await page.screenshot({ path: `${out}/upgrade-reveal-chromebook.png` });

  await upgradeDialog.getByRole('button', { name: 'Keep building', exact: true }).click();
  await upgradeDialog.waitFor({ state: 'hidden' });

  await goalBar.locator('.rc-goal-built-note').filter({ hasText: 'Chew Bone built — Level 1 of 5!' }).waitFor();
  assert.equal(await goalBar.getAttribute('data-just-built'), 'true');
  assert.equal(await page.locator('[data-material="structure"] .rc-material-count').textContent(), String(noteCount - 4));
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Tennis Ball');
  assert.deepEqual(
    await goalBar.locator('.rc-req-meter').evaluateAll(els => els.map(e => e.getAttribute('data-material'))),
    ['structure', 'detail'],
  );
  await page.screenshot({ path: `${out}/upgrade-built-chromebook.png` });

  await page.getByRole('button', { name: 'Next puzzle', exact: true }).click();
  assert.match(await page.locator('.rc-stage-meta').textContent(), /Uno1$/);
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Tennis Ball');
  assert.equal(await page.locator('.rc-placed').count(), 0);

  // 5. Exceeding preset for upgrade materials (Toy Lv 2 -> Squirrel Plushie on Uno1)
  const boostCtx = await browser.newContext({ viewport: primaryViewports[1].viewport });
  const boostPage = await boostCtx.newPage();
  await boostPage.goto(page.url());
  await boostPage.evaluate(() => {
    localStorage.setItem(
      'tuno:rhythm-craft:materials',
      JSON.stringify({ structure: 0, detail: 0, connectors: 0, decor: 0, tier: 0, levels: { house: 0, toy: 2, food: 0, bed: 0 } }),
    );
  });
  await boostPage.reload();
  const toyCardLv2 = boostPage.locator('.rc-build-card[data-path="toy"]');
  assert.equal(await toyCardLv2.locator('.rc-build-progress-pill').textContent(), 'In progress · Lv 2 → 3');
  await toyCardLv2.click();
  assert.match(
    await boostPage.locator('.rc-boost-note').textContent(),
    /For Squirrel Plushie, puzzles also add dots & ties and dynamics & articulations so you can earn Connectors & Decor/,
  );
  await boostPage.screenshot({ path: `${out}/boost-chromebook.png` });

  await boostPage.getByRole('button', { name: 'Start building', exact: true }).click();
  await boostPage.locator('.rc-workspace-shell').waitFor();
  assert.match(
    await boostPage.locator('.rc-goal-boost').textContent(),
    /For Squirrel Plushie, puzzles also add dots & ties and dynamics & articulations/,
  );
  let sawBoostPieces = false;
  for (let roll = 0; roll < 8; roll++) {
    const connCount = await boostPage.locator('.rc-piece[data-piece-key="mod:dot"], .rc-piece[data-piece-key="mod:tie"]').count();
    const decorCount = await boostPage.locator('.rc-piece[data-piece-key^="dyn:"], .rc-piece[data-piece-key^="art:"]').count();
    if (connCount > 0 && decorCount > 0) {
      sawBoostPieces = true;
      break;
    }
    await boostPage.getByRole('button', { name: 'Next puzzle', exact: true }).click();
  }
  assert.ok(sawBoostPieces, 'Boosted Uno1 generates Connectors and Decor pieces needed for Squirrel Plushie');

  // If player already owns required Connectors & Decor, Uno1 stays unboosted
  await boostPage.evaluate(() => {
    localStorage.setItem(
      'tuno:rhythm-craft:materials',
      JSON.stringify({ structure: 0, detail: 0, connectors: 2, decor: 2, tier: 0, levels: { house: 0, toy: 2, food: 0, bed: 0 } }),
    );
  });
  await boostPage.reload();
  await boostPage.locator('.rc-build-card[data-path="toy"]').click();
  assert.equal(await boostPage.locator('.rc-boost-note').count(), 0);
  await boostPage.getByRole('button', { name: 'Start building', exact: true }).click();
  assert.equal(await boostPage.locator('.rc-piece[data-piece-key="mod:dot"]').count(), 0);
  assert.equal(await boostPage.locator('.rc-piece[data-piece-key^="art:"]').count(), 0);
  await boostCtx.close();

  // 6. Returning solo entry: Welcome back at top, pre-selected Toy In Progress, Start building resumes directly
  await page.reload();
  const welcomeCard = page.locator('.rc-entry-welcome');
  await welcomeCard.waitFor();
  assert.equal(await welcomeCard.locator('.rc-welcome-title').textContent(), 'Welcome back');
  const welcomeBox = await welcomeCard.boundingBox();
  assert.ok(
    welcomeBox && welcomeBox.y >= 0 && welcomeBox.y < 240,
    `Expected Welcome back banner near top of viewport, got y=${welcomeBox?.y}`,
  );
  const toyReturnCard = page.locator('.rc-build-card[data-path="toy"]');
  assert.equal(await toyReturnCard.getAttribute('data-selected'), 'true');
  assert.equal(await toyReturnCard.locator('.rc-build-progress-pill').textContent(), 'In progress · Lv 1 → 2');
  assert.equal(await toyReturnCard.locator('.rc-build-stage-box').getAttribute('data-level'), '1');
  assert.equal(await toyReturnCard.locator('.rc-build-item-name').textContent(), 'Chew Bone');
  assert.equal(await toyReturnCard.locator('.rc-build-next-name').textContent(), 'Tennis Ball');
  assert.equal(await toyReturnCard.locator('.rc-path-progress').isVisible(), true);
  assert.equal(await page.locator('.rc-level-preview-card .rc-level-name').textContent(), 'Uno1');
  await page.screenshot({ path: `${out}/returning-chromebook.png` });

  // Clicking Start building continues right into workspace without forcing tutorial
  await page.getByRole('button', { name: 'Start building', exact: true }).click();
  await page.locator('.rc-workspace-shell').waitFor();
  assert.equal(await page.locator('.rc-walkthrough-panel').isVisible(), false);
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Tennis Ball');

  // Change build from workspace -> configurator -> switch to House -> Start building
  await page.getByRole('button', { name: 'Change build', exact: true }).click();
  await page.locator('.rc-configurator').waitFor();
  await page.locator('.rc-build-card[data-path="house"]').click();
  await page.getByRole('button', { name: 'Start building', exact: true }).click();
  assert.equal(await goalBar.locator('.rc-goal-title').textContent(), 'Painted Doghouse');

  // 7. Change level directly from workspace via reused Uno234 dialog -> Custom test -> Uno3 full solve
  await page.getByRole('button', { name: 'Change level', exact: true }).click();
  await presetDialog.waitFor();
  await presetDialog.getByRole('tab', { name: 'Custom', exact: true }).click();
  await presetDialog.locator('[data-meter="3/4"]').check();
  await presetDialog.locator('[data-setting="ties"]').check();
  await presetDialog.locator('[data-craft-expression="dynamics"]').check();
  await presetDialog.getByRole('button', { name: 'Use preset', exact: true }).click();
  assert.match(await page.locator('.rc-stage-meta').textContent(), /Uno1 · customized$/);

  await page.getByRole('button', { name: 'Change level', exact: true }).click();
  await presetDialog.waitFor();
  await presetDialog.getByRole('tab', { name: 'Uno’s Choice', exact: true }).click();
  await presetDialog.locator('[data-preset-id="uno-3"] .rhythm-preset-select').click();
  await presetDialog.getByRole('button', { name: 'Use preset', exact: true }).click();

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

  const tiesBefore = await page.locator('.rc-notation-svg .rc-staff-tie').count();
  await page.locator('.rc-chip-tie').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore - 1);

  const dotsBefore = await page.locator('.rc-notation-svg .rc-staff-dot').count();
  await page.locator('.rc-chip-dot').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dot').count(), dotsBefore - 1);

  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Not quite yet/);
  assert.ok((await page.locator('[data-mismatch="true"]').count()) >= 2);
  await page.screenshot({ path: `${out}/chromebook-mismatch.png` });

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

  // 8. Responsive check across all 12 viewportProfiles on Workspace & Configurator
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

  await page.getByRole('button', { name: 'Change build', exact: true }).click();
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    const check = await page.evaluate(() => ({
      docOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
      galleryOverflow: document.querySelector('.rc-build-gallery').scrollWidth > document.querySelector('.rc-build-gallery').clientWidth + 2,
    }));
    assert.equal(check.docOverflow, true, `${profile.id}: configurator overflow`);
    if (profile.viewport.width >= 1120) {
      assert.equal(check.galleryOverflow, false, `${profile.id}: wide viewport shows all 4 cards across`);
    } else {
      assert.equal(check.galleryOverflow, true, `${profile.id}: smaller viewport enables horizontal gallery scroll`);
    }
  }
  await page.setViewportSize(primaryViewports[1].viewport);
  await page.getByRole('button', { name: 'Start building', exact: true }).click();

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
  await yard.getByRole('button', { name: 'Start building', exact: true }).click();

  const pathUpgrades = [
    { path: 'house', names: ['Painted Doghouse', 'Deluxe Doghouse', 'Dog Cottage', 'Luxury Dog Villa', 'Uno Manor'] },
    { path: 'toy', names: ['Chew Bone', 'Tennis Ball', 'Squirrel Plushie', 'Treat Puzzle Toy', 'Automatic Ball Launcher'] },
    { path: 'food', names: ['Matching Bowls', 'Raised Feeder', 'Automatic Feeder', 'Deluxe Feeding Station', 'Doggy Diner'] },
    { path: 'bed', names: ['Cushion', 'Bolstered Dog Bed', 'Orthopedic Bed', 'Luxury Four-Poster Bed', 'Royal Throne'] },
  ];
  for (const spec of pathUpgrades) {
    await yard.getByRole('button', { name: 'Change build', exact: true }).click();
    await yard.locator(`.rc-build-card[data-path="${spec.path}"]`).click();
    await yard.getByRole('button', { name: 'Start building', exact: true }).click();
    for (const [idx, name] of spec.names.entries()) {
      const nextLevel = idx + 1;
      await yard.getByRole('button', { name: `Build ${name}`, exact: true }).click();
      await yard.locator('#rc-upgrade-dialog').waitFor();
      await yard.getByRole('button', { name: 'Reveal now', exact: true }).click();
      await yard.locator('#rc-upgrade-dialog[data-phase="revealed"]').waitFor();
      await yard.getByRole('button', { name: 'Keep building', exact: true }).click();
      await yard.locator('#rc-upgrade-dialog').waitFor({ state: 'hidden' });
      await yard.locator('.rc-goal-built-note').filter({ hasText: `${name} built — Level ${nextLevel} of 5!` }).waitFor();
    }
    assert.equal(await yard.locator('.rc-build-upgrade-btn').isVisible(), false);
  }
  await yard.reload();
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
  const houseCard = legacyPage.locator('.rc-build-card[data-path="house"]');
  assert.equal(await houseCard.locator('.rc-build-ready-pill').textContent(), 'Ready to build!');
  assert.equal(await houseCard.locator('.rc-build-stage-box').getAttribute('data-level'), '2');
  assert.equal(await houseCard.locator('.rc-build-stage-label').textContent(), 'Lv 2');
  assert.equal(await houseCard.locator('.rc-build-item-name').textContent(), 'Deluxe Doghouse');
  assert.equal(await houseCard.locator('.rc-build-next-label').textContent(), 'Next · Lv 3');
  assert.equal(await houseCard.locator('.rc-build-next-name').textContent(), 'Dog Cottage');
  await houseCard.click();
  await legacyPage.getByRole('button', { name: 'Start building', exact: true }).click();
  // Verify reduced-motion jumps straight to revealed phase and Switch build returns to configurator
  await legacyPage.emulateMedia({ reducedMotion: 'reduce' });
  await legacyPage.getByRole('button', { name: 'Build Dog Cottage', exact: true }).click();
  await legacyPage.locator('#rc-upgrade-dialog[data-phase="revealed"]').waitFor();
  await legacyPage.getByRole('button', { name: 'Switch build', exact: true }).click();
  await legacyPage.locator('.rc-configurator').waitFor();
  await legacyCtx.close();

  // Offline reload preserves state cleanly
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator('h1').textContent(), 'Rhythm Craft');
  await page.getByRole('button', { name: 'Start building', exact: true }).click();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'workspace');
  assert.deepEqual(errors, []);
  console.log(`${engine}: Rhythm Craft single-screen configurator, reused preset dialog, goal boost, walkthrough, upgrade loop, legacy migration, offline reload, and ${viewportProfiles.length} viewport profiles passed.`);
} finally {
  await browser.close();
  await host.close();
}
