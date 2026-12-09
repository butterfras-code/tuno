// Run against the Pages build served by the local classroom Worker (`npm --prefix classroom run dev`).
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { primaryViewports, viewportProfiles } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const out = new URL('../dist/validation/rhythm-craft-classroom/', import.meta.url);
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const errors = [];
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const state = p => p.evaluate(() => window.roomView);
const frames = p => p.evaluate(() => JSON.parse(sessionStorage.getItem('frames') ?? '[]'));

async function createParticipant({ soloConfig, soloMaterials } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: true });
  await context.addInitScript(({ soloConfig, soloMaterials }) => {
    if (soloConfig && !localStorage.getItem('tuno:rhythm-craft:config')) {
      localStorage.setItem('tuno:rhythm-craft:config', JSON.stringify(soloConfig));
    }
    if (soloMaterials && !localStorage.getItem('tuno:rhythm-craft:materials')) {
      localStorage.setItem('tuno:rhythm-craft:materials', JSON.stringify(soloMaterials));
    }
    window.audioStarted = 0;
    const NativeOsc = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.audioStarted += 1;
      return NativeOsc.apply(this, args);
    };
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.roomSocket = this;
        this.addEventListener('message', e => {
          const msg = JSON.parse(e.data);
          if (msg.role) window.roomView = msg;
          if (msg.error) window.rejected = msg.error;
        });
      }
      send(data) {
        if (sessionStorage.getItem('dropSend') === '1') {
          sessionStorage.removeItem('dropSend');
          this.close();
          return;
        }
        const parsed = JSON.parse(data);
        const log = JSON.parse(sessionStorage.getItem('frames') ?? '[]');
        log.push(parsed);
        sessionStorage.setItem('frames', JSON.stringify(log));
        super.send(data);
      }
    };
  }, { soloConfig, soloMaterials });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => {
    errors.push(e.message);
    console.error('Page error:', e.message);
  });
  return { context, page };
}

async function readBlueprintBlocks(page) {
  return page.evaluate(() => {
    const bp = document.querySelector('.rc-blueprint-svg');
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
      const explicitDyn = g.getAttribute('data-bp-dynamic-change');
      const art = g.getAttribute('data-bp-articulation');
      return { x, w, kind, measure, dotted, explicitDyn, art };
    });
    return rawBlocks.map((curr, i) => {
      const prev = rawBlocks[i - 1];
      const next = rawBlocks[i + 1];
      const tiedToPrev = Boolean(prev && curr.kind === 'note' && prev.kind === 'note' && Math.abs((prev.x + prev.w) - curr.x) < 0.5);
      const tieNext = Boolean(next && curr.kind === 'note' && next.kind === 'note' && Math.abs((curr.x + curr.w) - next.x) < 0.5);
      const leftPad = tiedToPrev ? (prev.measure !== curr.measure ? -barGap / 2 : 0) : 2;
      const rightPad = tieNext ? (next.measure !== curr.measure ? -barGap / 2 : 0) : 2;
      const rawW = curr.w + leftPad + rightPad;
      const baseW = curr.dotted ? rawW * (2 / 3) : rawW;
      const type = baseW > 360 ? 'whole' : baseW > 170 ? 'half' : baseW > 75 ? 'quarter' : baseW > 36 ? 'eighth' : '16th';
      const mStart = leftGutter + curr.measure * (measureSpan + barGap);
      const relStart = Math.max(0, (curr.x - leftPad) - mStart) / measureSpan;
      return { ...curr, type, relStart, tieNext };
    });
  });
}

async function solveFromBlueprint(page) {
  const blocks = await readBlueprintBlocks(page);
  for (const blk of blocks) {
    const pieceBtn = page.locator(`.rc-piece[data-piece-key="${blk.kind}:${blk.type}"]`);
    if ((await pieceBtn.getAttribute('aria-pressed')) !== 'true') await pieceBtn.click();
    await page.evaluate(({ measure, relStart }) => {
      const slots = [...document.querySelectorAll(`.rc-ws-measure[data-measure="${measure}"] .rc-slot:not(.is-covered)`)];
      const match = slots.find(s => {
        const num = Number(s.getAttribute('data-start-num'));
        const den = Number(s.getAttribute('data-start-den'));
        return Math.abs(num / den - relStart) < 0.005;
      });
      if (!match) throw new Error(`Missing slot for measure ${measure} relStart=${relStart}`);
      match.click();
    }, { measure: blk.measure, relStart: blk.relStart });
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

async function reviewProfiles(page, screen) {
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(overflow, false, `${screen} ${profile.id}: unexpected horizontal overflow`);
    if (primaryViewports.some(p => p.id === profile.id)) {
      await page.screenshot({ path: new URL(`${screen}-${profile.id}.png`, out).pathname });
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
}

const soloConfig = {
  presetId: 'uno-1',
  meter: 'auto',
  elements: { notes: true, rests: false, dots: false, ties: false, dynamics: false, articulations: false },
};
const initialMaterials = { structure: 4, detail: 1, connectors: 0, decor: 0 };

const teacherCtx = await createParticipant();
const projectorCtx = await createParticipant();
const studentACtx = await createParticipant({ soloConfig, soloMaterials: initialMaterials });
const studentBCtx = await createParticipant();
const lateCtx = await createParticipant();

const teacher = teacherCtx.page;
const projector = projectorCtx.page;
const studentA = studentACtx.page;
const studentB = studentBCtx.page;
const lateC = lateCtx.page;

try {
  // Setup room and connect teacher, projector, student A, student B
  await teacher.goto(base);
  await btn(teacher, 'Start class').click();
  const joinUrl = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const displayUrl = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await Promise.all([
    projector.goto(new URL(displayUrl, base).href),
    studentA.goto(joinUrl),
    studentB.goto(joinUrl),
  ]);
  await teacher.getByText('2 joined', { exact: true }).waitFor();

  // Teacher navigates to Rhythm Craft and configures a 4/4 Uno3 puzzle with all elements
  await teacher.goto(base + '/rhythm/?game=rhythm-craft');
  assert.equal(await teacher.locator('.rc-materials').isVisible(), false, 'Teacher hides student materials wallet');
  assert.equal(await teacher.locator('.rc-blueprint-value').isVisible(), false);
  assert.equal(await teacher.locator('.rc-workshop').isVisible(), false);

  await teacher.getByLabel('Rhythm preset').selectOption('uno-3');
  await teacher.getByLabel('Meter').selectOption('4/4');
  await teacher.getByLabel('Playback tone').selectOption('sweet');
  await teacher.getByLabel('Tempo (BPM)').fill('96');
  await teacher.getByLabel('Tempo (BPM)').dispatchEvent('change');
  for (const label of ['Rests', 'Dots', 'Ties', 'Dynamics', 'Articulations']) {
    const toggle = teacher.getByLabel(label);
    if (!(await toggle.isChecked())) await toggle.check();
  }

  // Scenario 1: Start Round with Class -> all receive identical canonical puzzle
  await btn(teacher, 'Start round with class').click();
  await btn(teacher, 'Start round').click();

  await teacher.locator('.class-craft-blueprint .rc-blueprint-svg').waitFor();
  await teacher.getByText('0 of 2 submitted', { exact: true }).waitFor();

  for (const p of [projector, studentA, studentB]) {
    await p.waitForURL(url => url.searchParams.get('game') === 'rhythm-craft' && url.searchParams.has('launch'));
    await p.locator('.rc-blueprint-svg').waitFor();
  }

  // Verify exact identical puzzle on teacher, projector, studentA, and studentB
  const teacherPuzzle = (await state(teacher)).classMode.rhythmCraft.puzzle;
  const studentAPuzzle = (await state(studentA)).classMode.rhythmCraft.puzzle;
  const studentBPuzzle = (await state(studentB)).classMode.rhythmCraft.puzzle;
  const projectorPuzzle = (await state(projector)).classMode.rhythmCraft.puzzle;
  assert.deepEqual(studentAPuzzle, teacherPuzzle);
  assert.deepEqual(studentBPuzzle, teacherPuzzle);
  assert.deepEqual(projectorPuzzle, teacherPuzzle);
  assert.equal(await studentA.locator('.rc-blueprint-svg').innerHTML(), await studentB.locator('.rc-blueprint-svg').innerHTML());
  assert.equal(await projector.locator('.rc-blueprint-svg').innerHTML(), await studentA.locator('.rc-blueprint-svg').innerHTML());

  // Projector hides workspace/settings and exposes no roster
  assert.equal((await state(projector)).roster, undefined);
  assert.equal(await projector.locator('.rc-workspace-section').isVisible(), false);
  assert.equal(await projector.locator('.rc-config').isVisible(), false);
  assert.equal(await projector.locator('.rc-materials').isVisible(), false);

  // Student round locks puzzle-changing controls while keeping playback controls enabled
  assert.equal(await studentA.getByRole('button', { name: 'New Puzzle' }).count(), 0);
  assert.equal(await studentA.getByLabel('Rhythm preset').isDisabled(), true);
  assert.equal(await studentA.getByLabel('Meter').isDisabled(), true);
  assert.equal(await studentA.getByLabel('Rests').isDisabled(), true);
  assert.equal(await studentA.getByLabel('Playback tone').isEnabled(), true);
  assert.equal(await studentA.getByLabel('Tempo (BPM)').isEnabled(), true);

  // Scenario 4: Audio playback works for blueprint & response, Teacher Play blueprint works, and Eyes up stops audio
  const aAudioBefore = await studentA.evaluate(() => window.audioStarted);
  await btn(studentA, 'Play blueprint').click();
  await btn(studentA, 'Stop blueprint').waitFor();
  assert.ok((await studentA.evaluate(() => window.audioStarted)) > aAudioBefore);
  await btn(studentA, 'Stop blueprint').click();
  await btn(studentA, 'Play blueprint').waitFor();

  await btn(teacher, 'Play blueprint').click();
  await btn(teacher, 'Stop blueprint').waitFor();
  await btn(teacher, 'Stop blueprint').click();
  await btn(teacher, 'Play blueprint').waitFor();

  await btn(studentA, 'Play blueprint').click();
  await btn(studentA, 'Stop blueprint').waitFor();
  await btn(teacher, 'Eyes up').click();
  await studentA.getByRole('dialog', { name: 'Eyes up!' }).waitFor();
  await studentA.getByText('Look at your teacher', { exact: true }).waitFor();
  await btn(teacher, 'Resume class').click();
  await studentA.locator('.eyes-up').waitFor({ state: 'hidden' });
  await btn(studentA, 'Play blueprint').waitFor();

  // Review responsive layouts on active synchronized round screens
  await reviewProfiles(teacher, 'teacher-live');
  await reviewProfiles(studentA, 'student-round');
  await reviewProfiles(projector, 'projector-round');

  // Scenario 2 & 5: Student A solves 100%, submits, earns materials, builds Doghouse Tier 1
  const roundId = (await state(studentA)).round;
  const blocks = await solveFromBlueprint(studentA);
  // Test response playback on Student A
  const respAudioBefore = await studentA.evaluate(() => window.audioStarted);
  await btn(studentA, 'Play response').click();
  await btn(studentA, 'Stop response').waitFor();
  assert.ok((await studentA.evaluate(() => window.audioStarted)) > respAudioBefore);
  await btn(studentA, 'Stop response').click();

  await btn(studentA, 'Submit').click();
  await studentA.getByText(/Blueprint matched!/).waitFor();
  await studentA.locator('.rc-class-receipt').filter({ hasText: /Score submitted · 100%/ }).waitFor();

  // Materials wallet increased & 4-path pixel-art workshop progression works
  const aStructureAfter = Number(await studentA.locator('[data-material="structure"] .rc-material-count').textContent());
  assert.ok(aStructureAfter > initialMaterials.structure, 'Student A earned Structure materials');
  assert.equal(await studentA.locator('.rc-workshop').getAttribute('data-view'), 'overview');
  assert.equal(await studentA.locator('.rc-path-card').count(), 4);
  assert.deepEqual(
    await studentA.locator('.rc-path-card .rc-path-name').allTextContents(),
    ['Basic Doghouse', 'Stick', 'Plastic Bowls', 'Blanket'],
  );
  assert.deepEqual(
    await studentA.locator('.rc-path-card .rc-path-level').allTextContents(),
    ['Level 0', 'Level 0', 'Level 0', 'Level 0'],
  );
  await studentA.locator('.rc-path-card[data-path="house"]').click();
  await studentA.locator('.rc-upgrade-btn').click();
  await studentA.getByText('Painted Doghouse · Level 1 of 5', { exact: true }).waitFor();
  await studentA.locator('.rc-workshop-back').click();
  assert.equal(await studentA.locator('.rc-path-card[data-path="house"] .rc-path-level').textContent(), 'Level 1');
  assert.equal(await studentA.locator('.rc-path-card[data-path="house"] .rc-path-name').textContent(), 'Painted Doghouse');
  for (const pathId of ['toy', 'food', 'bed']) {
    assert.equal(await studentA.locator(`.rc-path-card[data-path="${pathId}"] .rc-path-level`).textContent(), 'Level 0');
  }

  // Re-submitting unchanged solved workspace does not double-credit or send duplicate attempts
  await btn(studentA, 'Solved ✓').click();
  assert.equal(
    Number(await studentA.locator('[data-material="structure"] .rc-material-count').textContent()),
    aStructureAfter - 4,
  );

  // Student B submits a partial/incomplete answer first
  const firstPieceBtn = studentB.locator(`.rc-piece[data-piece-key="${blocks[0].kind}:${blocks[0].type}"]`);
  await firstPieceBtn.click();
  await studentB.evaluate(({ measure, relStart }) => {
    const slots = [...document.querySelectorAll(`.rc-ws-measure[data-measure="${measure}"] .rc-slot:not(.is-covered)`)];
    const match = slots.find(s => Math.abs(Number(s.dataset.startNum) / Number(s.dataset.startDen) - relStart) < 0.005);
    match.click();
  }, { measure: blocks[0].measure, relStart: blocks[0].relStart });
  await btn(studentB, 'Submit').click();
  await studentB.getByText(/Not quite yet/).waitFor();
  await studentB.locator('.rc-class-receipt').filter({ hasText: /Score submitted · \d+%/ }).waitFor();

  const aName = (await state(studentA)).name;
  const bName = (await state(studentB)).name;
  await teacher.getByText('2 of 2 submitted · 1 solved', { exact: true }).waitFor();
  await teacher.locator('.class-round-results li').filter({ hasText: new RegExp(`^${aName} · ✓ Solved · 100%`) }).waitFor();
  await teacher.locator('.class-round-results li').filter({ hasText: new RegExp(`^${bName} · Submitted · `) }).waitFor();

  // Verify lightweight reporting: no full notation workspace transmitted in WS frames
  for (const p of [studentA, studentB]) {
    const craftFrames = (await frames(p)).filter(f => f.action === 'craftResult' && f.round === roundId);
    assert.ok(craftFrames.length >= 1);
    for (const f of craftFrames) {
      assert.deepEqual(Object.keys(f.result).sort(), ['activeMs', 'attempts', 'correct', 'solved', 'total']);
      assert.equal(JSON.stringify(f).includes('events'), false);
    }
  }

  // Scenario 6: Reload Student A preserves workspace, upgraded path levels, and does not double-credit on re-submit
  await studentA.reload();
  await studentA.locator('.rc-blueprint-svg').waitFor();
  assert.equal(await studentA.locator('.rc-placed').count(), blocks.length);
  assert.equal(await studentA.locator('.rc-path-card[data-path="house"] .rc-path-level').textContent(), 'Level 1');
  assert.equal(await studentA.locator('.rc-path-card[data-path="toy"] .rc-path-level').textContent(), 'Level 0');
  await btn(studentA, 'Solved ✓').click();
  assert.equal(
    Number(await studentA.locator('[data-material="structure"] .rc-material-count').textContent()),
    aStructureAfter - 4,
  );

  // Student B completes puzzle, triggers a simulated disconnect on submit, reconnects and auto-flushes
  await btn(studentB, 'Reset').click();
  await solveFromBlueprint(studentB);
  await studentB.evaluate(() => sessionStorage.setItem('dropSend', '1'));
  await btn(studentB, 'Submit').click();
  await studentB.locator('.rc-class-receipt').filter({ hasText: /Reconnecting|Submitting|Score submitted · 100%/ }).waitFor();
  await teacher.getByText('2 of 2 submitted · 2 solved', { exact: true }).waitFor();
  await teacher.locator('.class-round-results li').filter({ hasText: new RegExp(`^${bName} · ✓ Solved · 100%.*Try 2`) }).waitFor();

  // Late student joins active round and receives exact same puzzle
  await lateC.goto(joinUrl);
  await lateC.waitForURL(url => url.searchParams.get('game') === 'rhythm-craft' && url.searchParams.get('launch') === roundId);
  await lateC.locator('.rc-blueprint-svg').waitFor();
  assert.equal(await lateC.locator('.rc-blueprint-svg').innerHTML(), await studentA.locator('.rc-blueprint-svg').innerHTML());
  await teacher.getByText('2 of 3 submitted · 2 solved', { exact: true }).waitFor();

  // Teacher ends round -> everyone returns to lobby cleanly
  await btn(teacher, 'End round').click();
  for (const p of [studentA, studentB, lateC]) {
    await p.waitForURL(url => url.pathname === '/class/');
  }
  await projector.waitForURL(url => url.pathname === '/class/');

  // Scenario 3: Send to class -> shared config, independent puzzles, solo localStorage preserved
  await btn(teacher, 'Prepare next').click();
  await teacher.getByLabel('Rhythm preset').selectOption('uno-2');
  await teacher.getByLabel('Meter').selectOption({ value: '4/4' });
  await teacher.getByLabel('Tempo (BPM)').fill('112');
  await teacher.getByLabel('Tempo (BPM)').dispatchEvent('change');
  const tiesToggle = teacher.getByLabel('Ties');
  if (await tiesToggle.isChecked()) await tiesToggle.uncheck();

  await btn(teacher, 'Send to class').click();
  for (const p of [studentA, studentB]) {
    await p.waitForURL(url => url.searchParams.get('game') === 'rhythm-craft' && url.searchParams.has('launch'));
    assert.equal(await p.getByLabel('Rhythm preset').inputValue(), 'uno-2');
    assert.equal(await p.getByLabel('Meter').inputValue(), '4/4');
    assert.equal(await p.getByLabel('Tempo (BPM)').inputValue(), '112');
    assert.equal(await p.getByLabel('Ties').isChecked(), false);
    assert.equal(await p.getByRole('button', { name: 'New Puzzle' }).isVisible(), true);
  }
  // Independent puzzles: studentA generates a new puzzle without changing studentB's puzzle
  const bHtmlBefore = await studentB.locator('.rc-blueprint-svg').innerHTML();
  const aHtmlBefore = await studentA.locator('.rc-blueprint-svg').innerHTML();
  let aChanged = false;
  for (let i = 0; i < 6; i++) {
    await btn(studentA, 'New Puzzle').click();
    if ((await studentA.locator('.rc-blueprint-svg').innerHTML()) !== aHtmlBefore) {
      aChanged = true;
      break;
    }
  }
  assert.ok(aChanged, 'Student A generated an independent new puzzle');
  assert.equal(await studentB.locator('.rc-blueprint-svg').innerHTML(), bHtmlBefore);
  // Solo localStorage config preserved
  assert.deepEqual(await studentA.evaluate(() => JSON.parse(localStorage.getItem('tuno:rhythm-craft:config'))), soloConfig);

  // Scenario 7a: End room during Send to class preserves student's active puzzle
  const sendBlocks = await readBlueprintBlocks(studentA);
  await studentA.locator(`.rc-piece[data-piece-key="${sendBlocks[0].kind}:${sendBlocks[0].type}"]`).click();
  await studentA.evaluate(({ measure, relStart }) => {
    const slots = [...document.querySelectorAll(`.rc-ws-measure[data-measure="${measure}"] .rc-slot:not(.is-covered)`)];
    const match = slots.find(s => Math.abs(Number(s.dataset.startNum) / Number(s.dataset.startDen) - relStart) < 0.005);
    match.click();
  }, { measure: sendBlocks[0].measure, relStart: sendBlocks[0].relStart });
  const aPlacedSend = await studentA.locator('.rc-placed').count();
  assert.equal(aPlacedSend, 1);

  await teacher.locator('.suite-menu summary').click();
  await btn(teacher, 'End room').click();
  await teacher.getByRole('dialog', { name: 'End this class?' }).getByRole('button', { name: 'End room' }).click();

  await studentA.getByText('Class has ended. You can finish your current activity.', { exact: true }).waitFor();
  assert.equal(await studentA.locator('.rc-placed').count(), 1);
  assert.equal(await studentA.locator('.class-student-bar').count(), 0);
  await studentA.getByRole('link', { name: '← Play Time' }).waitFor();

  // Scenario 7b: End room during Start round with class ALSO preserves student's active puzzle locally
  await teacher.goto(base);
  await btn(teacher, 'Start class').click();
  const join2 = await teacher.locator('.suite-menu-body a').getAttribute('href');
  await studentB.goto(join2);
  await teacher.getByText('1 joined', { exact: true }).waitFor();
  await teacher.goto(base + '/rhythm/?game=rhythm-craft');
  await btn(teacher, 'Start round with class').click();
  await btn(teacher, 'Start round').click();

  await studentB.waitForURL(url => url.searchParams.get('game') === 'rhythm-craft' && url.searchParams.has('launch'));
  await studentB.locator('.rc-blueprint-svg').waitFor();
  const round2Blocks = await readBlueprintBlocks(studentB);
  const round2Html = await studentB.locator('.rc-blueprint-svg').innerHTML();
  await studentB.locator(`.rc-piece[data-piece-key="${round2Blocks[0].kind}:${round2Blocks[0].type}"]`).click();
  await studentB.evaluate(({ measure, relStart }) => {
    const slots = [...document.querySelectorAll(`.rc-ws-measure[data-measure="${measure}"] .rc-slot:not(.is-covered)`)];
    const match = slots.find(s => Math.abs(Number(s.dataset.startNum) / Number(s.dataset.startDen) - relStart) < 0.005);
    match.click();
  }, { measure: round2Blocks[0].measure, relStart: round2Blocks[0].relStart });

  await teacher.locator('.suite-menu summary').click();
  await btn(teacher, 'End room').click();
  await teacher.getByRole('dialog', { name: 'End this class?' }).getByRole('button', { name: 'End room' }).click();

  await studentB.getByText('Class has ended. You can finish your current activity.', { exact: true }).waitFor();
  assert.equal(await studentB.locator('.rc-blueprint-svg').innerHTML(), round2Html);
  assert.equal(await studentB.locator('.rc-placed').count(), 1);
  assert.equal(await studentB.getByRole('button', { name: 'New Puzzle' }).isVisible(), true);
  assert.equal(await studentB.getByLabel('Rhythm preset').isEnabled(), true);
  // Student B can still finish and submit locally after room ends
  await btn(studentB, 'Reset').click();
  await solveFromBlueprint(studentB);
  await btn(studentB, 'Submit').click();
  await studentB.getByText(/Blueprint matched!/).waitFor();

  assert.deepEqual(errors, []);
  console.log('Rhythm Craft Classroom Mode browser rehearsal passed all 8 scenarios and 12 viewport profiles.');
} finally {
  await Promise.all([
    teacherCtx.context.close(),
    projectorCtx.context.close(),
    studentACtx.context.close(),
    studentBCtx.context.close(),
    lateCtx.context.close(),
  ]);
  await browser.close();
}
