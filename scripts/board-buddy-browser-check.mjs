// A buddy for each Show & Tail widget: the face button, its row and what the board keeps. Run on a build:
//   node scripts/board-buddy-browser-check.mjs [scenario ...]
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { verifySurface } from './board-geometry.mjs';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', out = process.env.BOARD_CAPTURE || `dist/validation/board-buddy-${engine}`;
await mkdir(out, { recursive: true });
const community = JSON.parse(await readFile('dist/release.json', 'utf8')).edition === 'community';
const host = await hostBuild(), browser = await { chromium, firefox }[engine].launch();
const only = process.argv.slice(2);
// Which part of each widget draws its buddy.
const drawn = { metronome: '.pulse-dog', tuner: '.tuner-friend .pitch-dog' };
const names = { timer: 'Timer', metronome: 'Metronome', tuner: 'Tuner' };

async function scenario(id, options, run) {
  if (only.length && !only.includes(id)) return;
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', hasTouch: true, ...options });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  const ready = async () => { await page.locator('main:not([inert]) .dock').waitFor(); await page.evaluate(() => document.fonts.ready); };
  const h = {
    page, ready,
    widget: kind => page.locator(`[data-kind=${kind}]`),
    face: kind => page.locator(`[data-kind=${kind}] .choose-buddy`),
    row: kind => page.locator(`[data-kind=${kind}] .faces`),
    press: name => page.getByRole('button', { name, exact: true }).click(),
    async open(kind) { await h.widget(kind).hover({ position: { x: 90, y: 60 } }); await h.face(kind).click(); await h.row(kind).waitFor(); },
    async pick(kind, buddy) { await h.open(kind); await h.row(kind).locator(`[data-id=${buddy}]`).click(); },
    size: (kind, w, ht) => h.widget(kind).evaluate((node, [w, ht]) => { node.style.width = w + 'px'; node.style.height = ht + 'px'; return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); }, [w, ht]),
    shot: name => page.screenshot({ path: `${out}/${name}.png` }),
    saved: () => page.waitForTimeout(700),
  };
  try {
    await page.goto(new URL('/board/?theme=sunny', host.url).href);
    await ready();
    await run(h);
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (error) {
    await h.shot('failed-' + id);
    throw error;
  } finally { await context.close(); }
}

// Every choice stays inside its widget and is big enough to touch.
const fits = (h, kind) => h.widget(kind).evaluate(widget => {
  const frame = widget.getBoundingClientRect(), row = widget.querySelector('.faces'), issues = [];
  for (const node of [row, ...row.children]) {
    const r = node.getBoundingClientRect();
    if (r.left < frame.left || r.right > frame.right || r.top < frame.top || r.bottom > frame.bottom) issues.push(node.className + ' outside');
    if (node !== row && (r.width < 44 || r.height < 44)) issues.push(`${node.dataset.id} ${r.width}x${r.height}`);
    if (node.scrollWidth > node.clientWidth + 1) issues.push((node.dataset.id ?? 'row') + ' cut off');
  }
  const head = widget.querySelector('.widget-head');
  if (head.scrollWidth > head.clientWidth + 1) issues.push('controls ' + head.scrollWidth + '/' + head.clientWidth);
  const face = widget.querySelector('.choose-buddy').getBoundingClientRect();
  for (const other of head.querySelectorAll('button:not(.choose-buddy),select,input')) {
    const r = other.getBoundingClientRect();
    if (r.width && Math.min(r.right, face.right) - Math.max(r.left, face.left) > 1) issues.push('face over ' + other.ariaLabel);
  }
  if (face.width < 40 || face.height < 40) issues.push(`face ${face.width}x${face.height}`);
  return issues;
});

try {
  if (community) {
    await scenario('one-buddy', {}, async h => {
      for (const kind of ['timer', 'metronome']) {
        await h.press(names[kind]);
        assert(await h.face(kind).isHidden(), kind + ' has nothing to choose');
      }
    });
  } else {
    await scenario('choices', {}, async h => {
      for (const kind of Object.keys(names)) await h.press(names[kind]);
      // Until a teacher chooses, every widget uses the practice buddy.
      for (const kind of Object.keys(names)) assert.equal(await h.face(kind).getAttribute('data-id'), 'Uno');
      await h.pick('metronome', 'Percy');
      await h.pick('tuner', 'Daisy');
      await h.pick('timer', 'Trooper');
      const check = async () => {
        assert.equal(await h.page.locator(drawn.metronome).getAttribute('data-buddy'), 'Percy');
        assert.equal(await h.page.locator('[data-kind=metronome] .pulse-dog > svg').count(), 1);
        assert.equal(await h.page.locator(drawn.tuner).getAttribute('data-buddy'), 'Daisy');
        assert.equal(await h.face('timer').getAttribute('data-id'), 'Trooper');
        assert.match(await h.face('timer').getAttribute('aria-label'), /timer: Trooper/);
      };
      await check();
      await h.shot('choices');
      await h.saved(); await h.page.reload(); await h.ready();
      await check();
      // Time's up brings the timer's own buddy.
      for (const [unit, value] of [['Seconds', '1'], ['Minutes', '0']]) {
        await h.widget('timer').getByLabel(unit, { exact: true }).fill(value);
        await h.page.keyboard.press('Enter');
      }
      await h.widget('timer').getByRole('button', { name: 'Start', exact: true }).click();
      await h.page.locator('.alarm-alert').waitFor();
      assert.equal(await h.page.locator('.alarm-alert .uno').getAttribute('data-buddy'), 'Trooper');
      await h.shot('time-up');
      await h.press('Dismiss');
      // The practice buddy moves only the widgets that never chose.
      await h.page.evaluate(() => { localStorage.setItem('tuno.buddy.v1', 'Ollie'); });
      await h.page.reload(); await h.ready();
      await check();
      await h.pick('tuner', 'off');
      assert(await h.page.locator('.tuner-friend').isHidden());
    });
    await scenario('row', {}, async h => {
      await h.press('Metronome');
      await h.open('metronome');
      assert.equal(await h.page.evaluate(() => document.activeElement.dataset.id), 'Uno', 'the row opens on the current buddy');
      await h.page.mouse.move(5, 5);
      assert(await h.row('metronome').isVisible(), 'the row stays when the pointer leaves');
      await h.page.keyboard.press('Escape');
      assert(await h.row('metronome').isHidden());
      assert(await h.face('metronome').evaluate(node => node === document.activeElement));
      await h.open('metronome');
      await h.page.locator('.board-area').click({ position: { x: 1200, y: 420 } });
      assert(await h.row('metronome').isHidden(), 'a press elsewhere closes the row');
      // In an enlarged widget the first Escape closes the row and the next one restores the size.
      await h.widget('metronome').hover();
      await h.press('Enlarge');
      await h.open('metronome');
      await h.shot('enlarged');
      await h.page.keyboard.press('Escape');
      assert.equal(await h.page.locator('.board-area.expanded').count(), 1);
      await h.page.keyboard.press('Escape');
      assert.equal(await h.page.locator('.board-area.expanded').count(), 0);
      // A new buddy joins in without stopping the beat.
      await h.press('Start');
      await h.pick('metronome', 'Ollie');
      await h.press('Stop');
      // The row works on a locked board.
      await h.press('Lock layout');
      await h.pick('metronome', 'Daisy');
      assert.equal(await h.page.locator(drawn.metronome).getAttribute('data-buddy'), 'Daisy');
    });
    await scenario('sizes', { viewport: { width: 1920, height: 1080 } }, async h => {
      const smallest = { timer: [265, 218], metronome: [278, 216], tuner: [260, 212] }, problems = [];
      for (const kind of Object.keys(names)) {
        await h.press(names[kind]);
        for (const [w, ht] of [smallest[kind], [320, 260], [410, 300], [340, 600], [700, 260], [1100, 700]]) {
          await h.size(kind, w, ht);
          await h.open(kind);
          problems.push(...(await fits(h, kind)).map(issue => `${kind} ${w}x${ht}: ${issue}`));
          await h.widget(kind).screenshot({ path: `${out}/${kind}-${w}x${ht}.png` });
          await h.page.keyboard.press('Escape');
        }
        await h.press(names[kind]);
      }
      assert.deepEqual(problems, []);
    });
    for (const { id, viewport, hasTouch } of primaryViewports)
      await scenario('screen-' + id, { viewport, hasTouch }, async h => {
        const problems = [];
        for (const kind of Object.keys(names)) {
          await h.press(names[kind]);
          await h.open(kind);
          problems.push(...(await fits(h, kind)).map(issue => `${kind}: ${issue}`));
          await h.shot(`${id}-${kind}`);
          await h.page.keyboard.press('Escape');
        }
        assert.deepEqual(problems, []);
        await verifySurface(h.page, id);
      });
  }
} finally { await browser.close(); await host.close(); }
