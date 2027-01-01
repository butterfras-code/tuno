import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { names as brand } from './built-brand.mjs';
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
  const arcadeCard = page.getByRole('link', { name: 'Play ' + brand.craft });
  const cardArtSrc = await arcadeCard.locator('img').getAttribute('src');
  await arcadeCard.click();
  await page.waitForURL(url => url.pathname === '/rhythm/' && url.searchParams.get('game') === 'rhythm-craft');
  assert.equal(await page.locator('h1').textContent(), brand.craft);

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

  // Cards may wrap. The gallery should fit without horizontal scrolling and both actions should be in view.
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
  assert.equal(chromebookFit.galleryOverflow, false, 'The Chromebook gallery fits without horizontal scrolling');
  assert.ok(chromebookFit.startBottom <= 768, `Start building fits above 768px fold (got ${chromebookFit.startBottom})`);
  assert.ok(chromebookFit.tutBottom <= 768, `Tutorial fits above 768px fold (got ${chromebookFit.tutBottom})`);

  // Verify Choose your rhythm level preview shows Uno1, Good first choice, 4/4, and notation symbols
  const levelPreview = page.locator('.rc-level-preview-card');
  assert.equal(await levelPreview.locator('.rc-level-name').textContent(), brand.character + '1');
  assert.equal(await levelPreview.locator('.rc-level-badge').textContent(), 'Good first choice');
  assert.equal(await levelPreview.locator('.rc-level-meter').textContent(), '4/4');
  assert.equal(await levelPreview.locator('.rc-level-change-cue').textContent(), 'Change level');
  assert.equal(await levelPreview.locator('.rhythm-preset-symbol svg').count(), 3);
  await reviewScreenshot(page, { path: `${out}/configurator-chromebook.png` });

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
  await page.locator('.rc-gallery-arrow').first().waitFor({ state: 'visible' });
  await reviewScreenshot(page, { path: `${out}/configurator-phone.png` });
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
  await reviewScreenshot(page, { path: `${out}/preset-dialog-chromebook.png` });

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
  assert.equal(await levelPreview.locator('.rc-level-name').textContent(), brand.character + '1');

  // 3. Pick Toy in configurator and enter Tutorial walkthrough
  await page.locator('.rc-build-card[data-path="toy"]').click();
  assert.equal(await page.locator('.rc-entry-summary').textContent(), `Ready: Chew Bone · ${brand.character}1 (4/4)`);
  await page.getByRole('button', { name: 'Tutorial', exact: true }).click();
  await page.locator('.rc-workspace-shell').waitFor();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'workspace');
  const foremanArt = page.locator('.rc-hud .rc-foreman-art');
  assert.ok(await foremanArt.isVisible());
  assert.ok(await foremanArt.locator('.rc-buddy-svg').isVisible());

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
  await reviewScreenshot(page, { path: `${out}/walkthrough-chromebook.png` });

  await page.setViewportSize(primaryViewports[2].viewport);
  const phoneBoxes = await page.evaluate(() => {
    const stageBox = document.querySelector('.rc-stage').getBoundingClientRect();
    const panelBox = document.querySelector('.rc-walkthrough-panel').getBoundingClientRect();
    return { panelBottom: panelBox.bottom, stageTop: stageBox.top, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  assert.equal(phoneBoxes.overflow, false);
  assert.ok(phoneBoxes.panelBottom <= phoneBoxes.stageTop + 2, 'Small viewport places walkthrough panel inline above puzzle');
  // The workbench panel must stay behind the text while the tutorial is open.
  for (const { id, viewport } of viewportProfiles) {
    await page.setViewportSize(viewport);
    const surface = await page.evaluate(() => {
      const main = document.querySelector('.rc-workspace-main');
      const howTo = document.querySelector('.rc-howto-btn');
      const box = main.getBoundingClientRect();
      const probe = document.createElement('i');
      probe.style.color = 'var(--color-teal)';
      main.append(probe);
      const teal = getComputedStyle(probe).color;
      probe.remove();
      return {
        width: box.width,
        height: box.height,
        background: getComputedStyle(main).backgroundColor,
        howToColor: getComputedStyle(howTo).color,
        howToBackground: getComputedStyle(howTo).backgroundColor,
        teal,
      };
    });
    assert.ok(surface.width > 0 && surface.height > 0, `${id}: tutorial keeps the workbench panel`);
    assert.notEqual(surface.background, 'rgba(0, 0, 0, 0)', `${id}: tutorial workbench has a background`);
    assert.equal(surface.howToColor, surface.teal, `${id}: pressed How to play label is readable`);
    assert.notEqual(surface.howToBackground, 'rgba(0, 0, 0, 0)', `${id}: pressed How to play has a fill`);
  }
  await page.setViewportSize(primaryViewports[2].viewport);
  await reviewScreenshot(page, { path: `${out}/walkthrough-phone.png` });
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

  // 4. Verify C2 two-column layout (Foreman HUD + Chew Bone project in left rail, stage on right)
  const goalBar = page.locator('.rc-goal-bar');
  const hudBox = await page.locator('.rc-hud').boundingBox();
  const goalBox = await goalBar.boundingBox();
  const stageBox = await page.locator('.rc-stage').boundingBox();
  assert.ok(hudBox && goalBox && stageBox, 'HUD, Construction Panel, and Stage have layout boxes');
  assert.ok(goalBox.y >= hudBox.y + hudBox.height - 4, `Construction panel sits below Foreman HUD (${goalBox.y} >= ${hudBox.y + hudBox.height})`);
  assert.ok(stageBox.x >= goalBox.x + goalBox.width - 2, `Musical stage sits right of left companion rail (${stageBox.x} >= ${goalBox.x + goalBox.width})`);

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
  // The success message precedes the async progress write and meter refresh.
  await reqStructure.locator('.rc-req-check').waitFor({ timeout: 5000 });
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
  await reviewScreenshot(page, { path: `${out}/upgrade-building-chromebook.png` });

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
  await reviewScreenshot(page, { path: `${out}/upgrade-reveal-chromebook.png` });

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
  await reviewScreenshot(page, { path: `${out}/upgrade-built-chromebook.png` });

  await page.getByRole('button', { name: 'Next puzzle', exact: true }).click();
  assert.ok((await page.locator('.rc-stage-meta').textContent()).endsWith(brand.character + '1'));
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
  await reviewScreenshot(boostPage, { path: `${out}/boost-chromebook.png` });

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
  assert.equal(await page.locator('.rc-level-preview-card .rc-level-name').textContent(), brand.character + '1');
  await reviewScreenshot(page, { path: `${out}/returning-chromebook.png` });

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
  await presetDialog.getByRole('button', { name: 'Use preset', exact: true }).click();
  assert.ok((await page.locator('.rc-stage-meta').textContent()).endsWith(brand.character + '1'), 'visiting Custom keeps the level');
  await page.getByRole('button', { name: 'Change level', exact: true }).click();
  await presetDialog.waitFor();
  await presetDialog.getByRole('tab', { name: 'Custom', exact: true }).click();
  await presetDialog.locator('[data-meter="3/4"]').check();
  await presetDialog.locator('[data-setting="ties"]').check();
  await presetDialog.locator('[data-craft-expression="dynamics"]').check();
  await presetDialog.getByRole('button', { name: 'Use preset', exact: true }).click();
  assert.ok((await page.locator('.rc-stage-meta').textContent()).endsWith(brand.character + '1 · customized'));

  await page.getByRole('button', { name: 'Change level', exact: true }).click();
  await presetDialog.waitFor();
  await presetDialog.getByRole('tab', { name: brand.character + '’s Choice', exact: true }).click();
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
  await reviewScreenshot(page, { path: `${out}/chromebook-solved.png` });

  const tiesBefore = await page.locator('.rc-notation-svg .rc-staff-tie').count();
  await page.locator('.rc-chip-tie').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore - 1);

  const dotsBefore = await page.locator('.rc-notation-svg .rc-staff-dot').count();
  await page.locator('.rc-chip-dot').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dot').count(), dotsBefore - 1);

  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  assert.match(await page.locator('.rc-foreman-speech').textContent(), /Not quite yet/);
  assert.ok((await page.locator('[data-mismatch="true"]').count()) >= 2);
  await reviewScreenshot(page, { path: `${out}/chromebook-mismatch.png` });

  // Undo & Redo buttons + keyboard shortcuts + Reset undoability
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dot').count(), dotsBefore);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore);
  await page.getByRole('button', { name: 'Submit', exact: true }).click();
  await page.getByText(/Blueprint matched!/).waitFor();

  await page.keyboard.press('Control+z');
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore - 1);
  await page.keyboard.press('Control+Shift+Z');
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore);

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  assert.equal(await page.locator('.rc-placed').count(), 0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.equal(await page.locator('.rc-placed').count(), uno3Blocks.length);
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-tie').count(), tiesBefore);

  // Interactive editing checks: click-replace keeping dynamic, drag-nudge, drag-swap, draggable dot/tie/dynamic, drag-off return
  await page.getByRole('button', { name: 'Reset', exact: true }).click();

  async function readEditingInventory() {
    return page.evaluate(() => {
      const meta = document.querySelector('.rc-stage-meta')?.textContent ?? '';
      const meter = meta.split('·')[0].trim();
      const pieces = Object.fromEntries(
        [...document.querySelectorAll('.rc-piece')].map(btn => [
          btn.getAttribute('data-piece-key'),
          Number((btn.querySelector('.rc-piece-count')?.textContent ?? '').replace(/\D+/g, '')),
        ]),
      );
      return { meter, pieces };
    });
  }

  let inv = await readEditingInventory();
  const isSuitableEditingPuzzle = info => {
    if (info.meter === '2/4') return false;
    const nonWholeKeys = ['note:eighth', 'note:quarter', 'note:half'].filter(k => (info.pieces[k] ?? 0) > 0);
    const shortCount = (info.pieces['note:eighth'] ?? 0) + (info.pieces['note:quarter'] ?? 0);
    const dotCount = info.pieces['mod:dot'] ?? 0;
    const tieCount = info.pieces['mod:tie'] ?? 0;
    const dynCount = Object.entries(info.pieces).filter(([k, c]) => k.startsWith('dyn:') && c > 0).length;
    return nonWholeKeys.length >= 2 && shortCount >= 3 && dotCount >= 1 && dotCount <= 2 && tieCount === 1 && dynCount >= 1;
  };
  for (let roll = 0; roll < 30 && !isSuitableEditingPuzzle(inv); roll++) {
    await page.getByRole('button', { name: 'Next puzzle', exact: true }).click();
    inv = await readEditingInventory();
  }
  assert.ok(isSuitableEditingPuzzle(inv), `Found suitable Uno3 puzzle for interactive editing checks (got ${JSON.stringify(inv)})`);

  async function dragBetween(from, to) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();
  }

  async function placeViaPaletteAtSlot(key, measure, slotIndex = 0) {
    const btn = page.locator(`.rc-piece[data-piece-key="${key}"]`);
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await page.locator(`.rc-ws-measure[data-measure="${measure}"] .rc-slot:not(.is-covered)`).nth(slotIndex).click();
  }

  const nonWholeAvailable = ['note:eighth', 'note:quarter', 'note:half'].filter(k => (inv.pieces[k] ?? 0) > 0);
  const noteA = nonWholeAvailable[0];
  const noteB = nonWholeAvailable[1];
  const dynKey = Object.entries(inv.pieces).find(([k, c]) => k.startsWith('dyn:') && c > 0)[0];

  // A. Click-replace preserves compatible dynamic & is undoable
  await placeViaPaletteAtSlot(noteA, 0, 0);
  await page.locator(`.rc-piece[data-piece-key="${dynKey}"]`).click();
  await page.locator('.rc-placed .rc-placed-body').first().click();
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dyn').count(), 1);

  await page.locator(`.rc-piece[data-piece-key="${noteB}"]`).click();
  await page.locator('.rc-placed .rc-placed-body').first().click();
  assert.equal(await page.locator('.rc-placed').count(), 1, 'Clicking placed note with another note selected replaces instead of removing');
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dyn').count(), 1, 'Compatible dynamic stays attached on replacement');
  const expectedTypeB = noteB.split(':')[1];
  assert.match(await page.locator('.rc-placed .rc-placed-body').first().getAttribute('aria-label'), new RegExp(expectedTypeB));

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  const expectedTypeA = noteA.split(':')[1];
  assert.match(await page.locator('.rc-placed .rc-placed-body').first().getAttribute('aria-label'), new RegExp(expectedTypeA));
  assert.equal(await page.locator('.rc-notation-svg .rc-staff-dyn').count(), 1);

  // B. Self-covered drag nudge (half or quarter note at Beat 1 -> Beat 2)
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  const nudgeKey = (inv.pieces['note:half'] ?? 0) > 0 ? 'note:half' : noteA;
  await placeViaPaletteAtSlot(nudgeKey, 0, 0);
  if ((await page.locator('.rc-cancel-select').isVisible())) await page.locator('.rc-cancel-select').click();
  await page.locator('.rc-workspace-track').scrollIntoViewIfNeeded();
  const m0Box = await page.locator('.rc-ws-measure[data-measure="0"]').boundingBox();
  const nudgeCardBox = await page.locator('.rc-placed').first().boundingBox();
  const beatStepPx = m0Box.width * (inv.meter === '3/4' ? 1 / 3 : 0.25);
  await dragBetween(
    { x: nudgeCardBox.x + nudgeCardBox.width / 2, y: nudgeCardBox.y + nudgeCardBox.height / 2 },
    { x: nudgeCardBox.x + nudgeCardBox.width / 2 + beatStepPx, y: nudgeCardBox.y + nudgeCardBox.height / 2 },
  );
  const nudgedLeft = await page.locator('.rc-placed').first().evaluate(el => parseFloat(el.style.left));
  assert.ok(nudgedLeft > 15, `Dragged note should nudge right past self-covered slots (left=${nudgedLeft}%)`);

  // C. Drag-swap two placed notes in Measure 1
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  const swapPool = ['note:eighth', 'note:quarter', 'note:half'].flatMap(k =>
    Array.from({ length: inv.pieces[k] ?? 0 }, () => k),
  );
  const swapA = swapPool[0];
  const swapB = swapPool[1];
  await placeViaPaletteAtSlot(swapA, 1, 0);
  await placeViaPaletteAtSlot(swapB, 1, 0);
  if ((await page.locator('.rc-cancel-select').isVisible())) await page.locator('.rc-cancel-select').click();
  await page.locator('.rc-workspace-track').scrollIntoViewIfNeeded();
  const placedM1 = page.locator('.rc-ws-measure[data-measure="1"] .rc-placed');
  const firstSwapId = await placedM1.nth(0).getAttribute('data-placed-event-id');
  const secondSwapId = await placedM1.nth(1).getAttribute('data-placed-event-id');
  const boxA = await placedM1.nth(0).boundingBox();
  const boxB = await placedM1.nth(1).boundingBox();
  await dragBetween(
    { x: boxA.x + boxA.width / 2, y: boxA.y + boxA.height / 2 },
    { x: boxB.x + boxB.width / 2, y: boxB.y + boxB.height / 2 },
  );
  const swappedSecondLeft = await page.locator(`.rc-placed[data-placed-event-id="${secondSwapId}"]`).evaluate(el => el.style.left);
  const swappedFirstLeft = await page.locator(`.rc-placed[data-placed-event-id="${firstSwapId}"]`).evaluate(el => parseFloat(el.style.left));
  assert.equal(swappedSecondLeft, '0%', 'Second piece moved into first slot on swap');
  assert.ok(swappedFirstLeft > 0, 'First piece moved rightward on swap');

  // D. Draggable dot (even when mod:dot count reaches 0), draggable tie (at 0 remaining), draggable dynamic & drag-off return
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  const shortNotes = ['note:eighth', 'note:quarter'].flatMap(k =>
    Array.from({ length: inv.pieces[k] ?? 0 }, () => k),
  ).slice(0, 3);

  // Place 3 contiguous short notes inside Measure 0 (guaranteed <= 3/4)
  for (const nk of shortNotes) {
    await placeViaPaletteAtSlot(nk, 0, 0);
  }
  if ((await page.locator('.rc-cancel-select').isVisible())) await page.locator('.rc-cancel-select').click();

  const orderedIds = await page.evaluate(() =>
    [...document.querySelectorAll('.rc-placed')]
      .map(el => ({
        id: el.getAttribute('data-placed-event-id'),
        m: Number(el.closest('.rc-ws-measure').getAttribute('data-measure')),
        left: parseFloat(el.style.left),
      }))
      .sort((a, b) => (a.m !== b.m ? a.m - b.m : a.left - b.left))
      .map(item => item.id),
  );
  assert.equal(orderedIds.length, 3);

  // Attach tie to n0->n1 (mod:tie becomes 0), leaving n1->n2 untied, then drag tie n0->n1 onto n1->n2
  await page.locator('.rc-piece[data-piece-key="mod:tie"]').click();
  await page.locator(`.rc-tie-zone[data-drop-tie="${orderedIds[0]}:${orderedIds[1]}"]`).click();
  if ((await page.locator('.rc-cancel-select').isVisible())) await page.locator('.rc-cancel-select').click();
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:tie"]').isDisabled(), true, 'Tie palette exhausted at 0');

  await page.locator('.rc-workspace-track').scrollIntoViewIfNeeded();
  const tieChip = page.locator(`.rc-chip-tie[data-from-id="${orderedIds[0]}"][data-to-id="${orderedIds[1]}"]`);
  const tieBox = await tieChip.boundingBox();
  const n1Box = await page.locator(`.rc-placed[data-placed-event-id="${orderedIds[1]}"]`).boundingBox();
  const n2Box = await page.locator(`.rc-placed[data-placed-event-id="${orderedIds[2]}"]`).boundingBox();
  await dragBetween(
    { x: tieBox.x + tieBox.width / 2, y: tieBox.y + tieBox.height / 2 },
    { x: (n1Box.x + n1Box.width / 2 + n2Box.x + n2Box.width / 2) / 2, y: n1Box.y + n1Box.height * 0.5 },
  );
  assert.equal(
    await page.locator(`.rc-chip-tie[data-from-id="${orderedIds[1]}"][data-to-id="${orderedIds[2]}"]`).count(),
    1,
    'Tie moved to n1->n2 while palette mod:tie was 0',
  );

  // Now reset and place shortNotes[0] at M0 (0), shortNotes[1] at M1 (0), plus shortNotes[2] at M0 if 2 dots exist
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await placeViaPaletteAtSlot(shortNotes[0], 0, 0);
  await placeViaPaletteAtSlot(shortNotes[1], 1, 0);
  if ((inv.pieces['mod:dot'] ?? 0) === 2) {
    await placeViaPaletteAtSlot(shortNotes[2], 0, 0);
  }
  const dotIds = await page.evaluate(() =>
    [...document.querySelectorAll('.rc-placed')]
      .map(el => ({
        id: el.getAttribute('data-placed-event-id'),
        m: Number(el.closest('.rc-ws-measure').getAttribute('data-measure')),
        left: parseFloat(el.style.left),
      }))
      .sort((a, b) => (a.m !== b.m ? a.m - b.m : a.left - b.left))
      .map(item => item.id),
  );
  const dotSourceId = dotIds[0];
  const dotTargetId = dotIds.at(-1); // Measure 1 slot 0 (undotted!)

  await page.locator('.rc-piece[data-piece-key="mod:dot"]').click();
  await page.locator(`.rc-placed[data-placed-event-id="${dotSourceId}"] .rc-placed-body`).click();
  if ((inv.pieces['mod:dot'] ?? 0) === 2) {
    await page.locator(`.rc-placed[data-placed-event-id="${dotIds[1]}"] .rc-placed-body`).click();
  }
  if ((await page.locator('.rc-cancel-select').isVisible())) await page.locator('.rc-cancel-select').click();
  assert.equal(await page.locator('.rc-piece[data-piece-key="mod:dot"]').isDisabled(), true, 'Dot palette exhausted at 0');

  await page.locator('.rc-workspace-track').scrollIntoViewIfNeeded();
  const dotChipBox = await page.locator(`.rc-placed[data-placed-event-id="${dotSourceId}"] .rc-chip-dot`).boundingBox();
  const dotTargetBox = await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"]`).boundingBox();
  await dragBetween(
    { x: dotChipBox.x + dotChipBox.width / 2, y: dotChipBox.y + dotChipBox.height / 2 },
    { x: dotTargetBox.x + dotTargetBox.width / 2, y: dotTargetBox.y + dotTargetBox.height / 2 },
  );
  assert.equal(await page.locator(`.rc-placed[data-placed-event-id="${dotSourceId}"] .rc-chip-dot`).count(), 0);
  assert.equal(await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"] .rc-chip-dot`).count(), 1, 'Dot moved while palette mod:dot was 0');

  // Attach dynamic to dotSourceId, drag it to dotTargetId, then drag it outside workspace to return it, then Undo
  await page.locator(`.rc-piece[data-piece-key="${dynKey}"]`).click();
  await page.locator(`.rc-placed[data-placed-event-id="${dotSourceId}"] .rc-placed-body`).click();
  if ((await page.locator('.rc-cancel-select').isVisible())) await page.locator('.rc-cancel-select').click();
  const dynBox = await page.locator(`.rc-placed[data-placed-event-id="${dotSourceId}"] .rc-chip-dyn`).boundingBox();
  const dynTargetBox = await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"]`).boundingBox();
  await dragBetween(
    { x: dynBox.x + dynBox.width / 2, y: dynBox.y + dynBox.height / 2 },
    { x: dynTargetBox.x + dynTargetBox.width / 2, y: dynTargetBox.y + dynTargetBox.height / 2 },
  );
  assert.equal(await page.locator(`.rc-placed[data-placed-event-id="${dotSourceId}"] .rc-chip-dyn`).count(), 0);
  assert.equal(await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"] .rc-chip-dyn`).count(), 1);

  const trackBox = await page.locator('.rc-workspace-track').boundingBox();
  const movedDynBox = await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"] .rc-chip-dyn`).boundingBox();
  await dragBetween(
    { x: movedDynBox.x + movedDynBox.width / 2, y: movedDynBox.y + movedDynBox.height / 2 },
    { x: trackBox.x + 24, y: trackBox.y + trackBox.height + 36 },
  );
  assert.equal(await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"] .rc-chip-dyn`).count(), 0, 'Dragging dynamic outside workspace returned it to palette');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.equal(await page.locator(`.rc-placed[data-placed-event-id="${dotTargetId}"] .rc-chip-dyn`).count(), 1, 'Undo restored drag-removed dynamic');

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.locator('.rc-board-scroll').scrollIntoViewIfNeeded();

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
    const footer = page.locator('.rc-workspace-footer');
    assert.deepEqual(await footer.getByRole('button').allTextContents(), ['Undo', 'Reset', 'Next puzzle', 'Perform', 'Submit']);
    if (primaryViewports.some(p => p.id === profile.id)) {
      await reviewScreenshot(page, { path: `${out}/${profile.id}.png` });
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
      assert.equal(check.galleryOverflow, false, `${profile.id}: the gallery fits without horizontal scrolling`);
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
    { path: 'house', names: ['Painted Doghouse', 'Deluxe Doghouse', 'Dog Cottage', 'Luxury Dog Villa', brand.character + ' Manor'] },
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
  await yard.locator('.rc-wallet-chip').first().waitFor();
  assert.deepEqual(await yard.locator('.rc-wallet-chip').allTextContents(), ['Structure 0', 'Detail 0', 'Connectors 0', 'Decor 0']);
  assert.ok((await yard.locator('.rc-build-card[data-path="house"]').textContent()).includes(brand.character + ' Manor'));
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

  // Construction buddy framing & accessory placement regression check (each buddy in Storybook & Classic)
  const buddyCtx = await browser.newContext({ viewport: { width: 1366, height: 650 } });
  const buddyPage = await buddyCtx.newPage();
  buddyPage.on('pageerror', e => errors.push(`buddy-check: ${e.message}`));
  await buddyPage.goto(page.url());
  for (const theme of ['yard', 'classic']) {
    for (const buddy of ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels']) {
      await buddyPage.evaluate(([t, b]) => {
        localStorage.setItem('tuno.theme.v1', t);
        localStorage.setItem('tuno.buddy.v1', b);
        localStorage.setItem('tuno:rhythm-craft:entry', JSON.stringify({ presetId: 'uno-1', buildGoal: 'house', walkthroughDismissed: true }));
      }, [theme, buddy]);
      await buddyPage.reload();
      await buddyPage.getByRole('button', { name: 'Start building', exact: true }).click();
      await buddyPage.locator('.rc-buddy-svg').waitFor();
      if (buddy === 'Squirrels') {
        // Each partner has a helmet. Steph carries the tool in a paw instead of a muzzle.
        const fits = await buddyPage.locator('.rc-buddy-svg').evaluate(svg => {
          const frame = svg.getBoundingClientRect();
          const inside = r => r.width > 0 && r.height > 0 && r.left >= frame.left - 2 && r.top >= frame.top - 2 &&
            r.right <= frame.right + 2 && r.bottom <= frame.bottom + 2;
          const hats = svg.querySelectorAll('.rcb-hat-mount > g');
          const helmets = ['steph', 'carl'].map((who, i) => {
            const actor = svg.querySelector(`[data-squirrel="${who}"]`);
            const head = actor.querySelector('[data-part=head]').getBoundingClientRect();
            const hat = hats[i].getBoundingClientRect();
            const eyes = [...actor.querySelectorAll('[data-part^=eye-]')].map(node => node.getBoundingClientRect());
            return inside(hat) && hat.left < head.right && hat.right > head.left && hat.width >= head.width * .3 &&
              eyes.length === 2 && eyes.every(eye => inside(eye) && hat.bottom < eye.top + eye.height / 2);
          });
          const arm = svg.querySelector('[data-squirrel=steph] [data-part=arm-far]').getBoundingClientRect();
          const tool = svg.querySelector('.rcb-tool').getBoundingClientRect();
          const grip = new DOMPoint().matrixTransform(svg.querySelector('.rcb-tool').getScreenCTM());
          return { helmets, tool: inside(tool) && grip.x >= arm.left - 2 && grip.x <= arm.right + 2 &&
            grip.y >= arm.top - 2 && grip.y <= arm.bottom + 2 };
        });
        assert.deepEqual(fits, { helmets: [true, true], tool: true }, `${theme}: both hats clear the eyes and Steph grips the tool`);
        continue;
      }
      const geom = await buddyPage.evaluate(() => {
        const svg = document.querySelector('.rc-buddy-svg');
        const head = svg?.querySelector('.rcb-head');
        const eyes = [...(svg?.querySelectorAll('.rcb-eyes') ?? [])];
        const hats = [...(svg?.querySelectorAll('.rcb-hat-mount') ?? [])];
        const tool = svg?.querySelector('.rcb-tool');
        if (!svg || !head || !eyes.length || !hats.length || !tool) return null;
        // Storybook Uno and Trooper tilt their heads, so the brim is level with one eye. Test the paint, not the boxes.
        const live = svg.closest('[data-live]');
        const brim = [...svg.querySelectorAll('.rcb-hardhat path')];
        const covered = live && [...svg.querySelectorAll('[id*="-gaze-"] > circle:first-child')].some(iris =>
          [[0, 0], [0, -16], [-16, 0], [16, 0]].some(([x, y]) => {
            const point = new DOMPoint(x, y).matrixTransform(iris.getScreenCTM());
            return brim.some(path => path.isPointInFill(point.matrixTransform(path.getScreenCTM().inverse())));
          }));
        const union = (els) => {
          const rs = els.map(e => e.getBoundingClientRect());
          const left = Math.min(...rs.map(r => r.left));
          const top = Math.min(...rs.map(r => r.top));
          const right = Math.max(...rs.map(r => r.right));
          const bottom = Math.max(...rs.map(r => r.bottom));
          return { left, top, right, bottom, width: right - left, height: bottom - top };
        };
        const sr = svg.getBoundingClientRect();
        const hr = head.getBoundingClientRect();
        const er = union(eyes);
        const hatr = union(hats);
        const tr = tool.getBoundingClientRect();
        return {
          svg: { left: sr.left, top: sr.top, right: sr.right, bottom: sr.bottom, width: sr.width, height: sr.height },
          head: { left: hr.left, top: hr.top, right: hr.right, bottom: hr.bottom, width: hr.width, height: hr.height },
          eyeSpread: eyes.length === 2 ? Math.abs(eyes[0].getBoundingClientRect().x - eyes[1].getBoundingClientRect().x) : null,
          eyes: er,
          live: Boolean(live), covered,
          hat: hatr,
          tool: { left: tr.left, top: tr.top, right: tr.right, bottom: tr.bottom, width: tr.width, height: tr.height },
        };
      });
      assert.ok(geom, `${theme}/${buddy}: buddy SVG has head, eyes, hat, and tool`);
      if (buddy === 'Ollie' && theme === 'classic') {
        assert.ok(geom.eyeSpread > geom.head.width * .15, 'Classic Ollie keeps both eyes apart while blinking');
      }
      const tol = 4;
      // 1. Eyes must be completely inside the SVG viewport (never cropped!)
      assert.ok(
        geom.eyes.left >= geom.svg.left - tol &&
        geom.eyes.right <= geom.svg.right + tol &&
        geom.eyes.top >= geom.svg.top - tol &&
        geom.eyes.bottom <= geom.svg.bottom + tol,
        `${theme}/${buddy}: eyes must not be cropped inside SVG frame`,
      );
      // 2. Hard hat must be inside SVG frame, properly proportioned to head, and positioned ABOVE eyes
      assert.ok(
        geom.hat.top >= geom.svg.top - tol &&
        geom.hat.left >= geom.svg.left - tol &&
        geom.hat.right <= geom.svg.right + tol,
        `${theme}/${buddy}: hard hat must fit inside SVG frame`,
      );
      assert.ok(
        geom.hat.width >= geom.head.width * 0.38,
        `${theme}/${buddy}: hard hat must not be undersized (${Math.round(geom.hat.width)} vs head ${Math.round(geom.head.width)})`,
      );
      const hatCy = (geom.hat.top + geom.hat.bottom) / 2;
      const eyesCy = (geom.eyes.top + geom.eyes.bottom) / 2;
      assert.ok(
        hatCy < geom.eyes.top + 4 && (geom.live ? !geom.covered : geom.hat.bottom < eyesCy),
        `${theme}/${buddy}: hard hat must sit above eyes, never obscuring them`,
      );
      // 3. Tool must be inside SVG frame and positioned in the mouth/muzzle band below eyes
      const toolCy = (geom.tool.top + geom.tool.bottom) / 2;
      assert.ok(
        geom.tool.left >= geom.svg.left - tol &&
        geom.tool.right <= geom.svg.right + tol &&
        geom.tool.bottom <= geom.svg.bottom + tol,
        `${theme}/${buddy}: held tool must fit inside SVG frame`,
      );
      assert.ok(
        toolCy > geom.eyes.bottom && toolCy < geom.head.bottom + 8,
        `${theme}/${buddy}: held tool must sit in mouth/muzzle band below eyes (toolCy=${Math.round(toolCy)}, eyesBottom=${Math.round(geom.eyes.bottom)}, headBottom=${Math.round(geom.head.bottom)})`,
      );
    }
  }
  await buddyCtx.close();

  // Offline reload preserves state cleanly
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator('h1').textContent(), brand.craft);
  await page.getByRole('button', { name: 'Start building', exact: true }).click();
  assert.equal(await page.locator('.rc-app').getAttribute('data-step'), 'workspace');
  assert.deepEqual(errors, []);
  console.log(`${engine}: Rhythm Craft single-screen configurator, reused preset dialog, goal boost, walkthrough, upgrade loop, legacy migration, offline reload, and ${viewportProfiles.length} viewport profiles passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
