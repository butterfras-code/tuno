// Use --smoke for the short deployment check. Full layout evidence stays local.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
import { THEMES } from '../src/shared/theme/registry.ts';
import { captureRange } from '../src/apps/tunotes/sharing.ts';
import { presets } from '../src/apps/tunotes/domain/presets.ts';

const base = process.env.CLASSROOM_URL ?? 'http://127.0.0.1:8787';
const smoke = process.argv.includes('--smoke');
const output = process.env.HOT_DOG_EVIDENCE ?? 'dist/validation/class-hot-dog';
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const errors = [];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
async function page(instrument) {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 650 },
    ...(!smoke && instrument
      ? { recordVideo: { dir: output + '/video', size: { width: 1366, height: 650 } } }
      : {}),
  });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (err) => console.error(err.message) || errors.push(err.message));
  await p.addInitScript(
    (range) => {
      if (range) localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range));
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args);
          window.roomSocket = this;
          this.addEventListener('message', (event) => {
            const data = JSON.parse(event.data);
            if (data.role) window.view = data;
          });
        }
      };
    },
    instrument &&
      captureRange(
        presets.find((p) => p.id.includes(instrument)),
        false,
        false,
      ),
  );
  return p;
}

const [teacher, display, a] = await Promise.all([page(), page(), page('tuba')]);
const click = (p, label) => btn(p, label).click();
async function snap(p, file, width, height) {
  if (width) await p.setViewportSize({ width, height });
  await p.waitForTimeout(130);
  await p.screenshot({ path: output + '/' + file + '.png' });
}
async function answer(wrong = false) {
  const { note, self } = await a.evaluate(() => view.classMode.relay);
  const arrow = note.accidental === 1 ? 'ArrowUp' : 'ArrowDown';
  if (!wrong && note.accidental) await a.keyboard.down(arrow);
  await a.keyboard.press(wrong ? (note.letter === 'C' ? 'd' : 'c') : note.letter.toLowerCase());
  if (!wrong && note.accidental) await a.keyboard.up(arrow);
  await a.waitForFunction(
    (prompt) => view.classMode.relay.self.prompt !== prompt || !view.classMode.relay.note,
    self.prompt,
    { timeout: 2000 },
  );
}
const clients = [];
const band = process.argv.includes('--band');
const devices = process.argv.includes('--devices');
if (band) assert.match(base, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/);

try {
  await teacher.goto(base);
  await click(teacher, 'Start class');
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const projection = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await Promise.all([display.goto(new URL(projection, base).href), a.goto(join)]);
  for (const instrument of ['trumpet', 'flute']) {
    const p = await page();
    clients.push(p);
    await p.addInitScript(
      (range) => localStorage.setItem('tunotes:class-personal-range', JSON.stringify(range)),
      captureRange(
        presets.find((p) => p.id.includes(instrument)),
        false,
        false,
      ),
    );
    await p.goto(join);
  }
  if (band) {
    const { fixture, localPort } = await import('./team-rehearsal.mjs');
    const f = fixture(join.match(/[A-Z2-9]{6}/)[0], localPort(base));
    for (let i = 0; i < 47; i++) await f.connect('student', undefined, i);
  }
  await teacher.goto(base + '/notes/?game=hot-dog');
  await snap(teacher, 'setup');

  const launch = async () => {
    await teacher.getByLabel('Note range on student devices').selectOption('personal');
    await click(teacher, 'Open class relay');
    await click(teacher, 'Start round');
    await btn(a, 'I’m ready').waitFor();
    await snap(a, 'student-ready');
    await Promise.all([a, ...clients].map((p) => click(p, 'I’m ready')));
    await btn(teacher, 'Start relay').waitFor();
    await snap(teacher, 'teacher-setup');
    await click(teacher, 'Start relay');
  };
  if (devices) await a.emulateMedia({ reducedMotion: 'reduce' });
  await launch();
  const active = a.locator('[data-mode="turn"]');
  if (band) {
    await display.locator('.ts-team').nth(5).waitFor();
    await snap(display, 'projector', 1920, 1080);
    await snap(teacher, 'teacher-50', 1366, 650);
    await snap(a, 'student-band', 1366, 650);
    await display.reload();
    await display.locator('.ts-team').nth(5).waitFor();
    await snap(display, 'wall-reconnected', 1280, 720);
    for (const p of [a, ...clients]) {
      if (await btn(p, 'Practice').isVisible()) {
        await click(p, 'Practice');
        await snap(p, 'private');
        break;
      }
    }
    await click(teacher, 'Eyes up');
    await display.locator('dialog.eyes-up[open]').waitFor();
    await teacher.evaluate(() => roomSocket.send(JSON.stringify({ action: 'resume', round: view.round })));
    await display.locator('dialog.eyes-up[open]').waitFor({ state: 'hidden' });
    await snap(display, 'projector-resumed', 1920, 1080);
    await a.waitForTimeout(5000);
    assert.deepEqual(errors, []);
    console.log('50 seats, projector reload, pause and resume passed');
  } else {
    if (devices) {
      for (const [w, h] of [
        [1366, 650],
        [390, 844],
        [400, 650],
        [844, 390],
        [667, 320],
        [768, 1024],
        [1024, 768],
        [1920, 1080],
        [2560, 1440],
      ]) {
        await a.setViewportSize({ width: w, height: h });
        await active.waitFor();
        await snap(a, 'turn-' + w + 'x' + h);
        assert.ok(
          await a.locator('.answers .answer:visible').evaluateAll(
            (all) =>
              all.length >= 7 &&
              all.every((b) => {
                const r = b.getBoundingClientRect();
                return (
                  r.left >= 0 &&
                  r.right <= innerWidth + 1 &&
                  r.top >= 0 &&
                  r.bottom <= innerHeight + 1 &&
                  r.height >= 23
                );
              }),
          ),
          'Answer geometry at ' + w + 'x' + h,
        );
        await answer();
        await active.waitFor({ state: 'hidden' });
      }
      console.log('Nine competitive viewports reached all answer rows');
      await a.setViewportSize({ width: 1366, height: 650 });
      const devtools = await a.context().newCDPSession(a);
      await devtools.send('Page.setWebLifecycleState', { state: 'frozen' });
      await teacher.waitForTimeout(8300);
      await devtools.send('Page.setWebLifecycleState', { state: 'active' });
      await a.locator('[data-mode=dog]').waitFor();
      assert.equal(await a.evaluate(() => view.classMode.relay.self.points), 9);
      console.log('Sleeping browser restored its one missed turn without an automatic answer');
    } else {
      await active.waitFor();
      await snap(a, 'active');
      await answer(true);
      await a.locator('[data-mode=dog]').waitFor();
    }
    await snap(a, 'doghouse');
    await snap(display, 'projector-small', 1920, 1080);
    const mute = btn(display, 'Mute projector click');
    if (!(await mute.isVisible())) await display.locator('.ts-wall button').click();
    await mute.waitFor();
    await mute.click();
    await click(display, 'Enable projector click');
    await mute.waitFor();

    await snap(teacher, 'teacher');
    await answer(true);
    await snap(a, 'correction');
    if (!smoke && !devices) {
      const sizes = [
        ...viewportProfiles.map((p) => [p.viewport.width, p.viewport.height]),
        [2560, 1440],
        [1366, 650],
        [390, 844],
        [400, 650],
        [844, 390],
        [667, 320],
        [768, 1024],
        [1024, 768],
        [1920, 1080],
      ];
      for (const [w, h] of sizes) {
        await snap(a, 'recovery-' + w + 'x' + h, w, h);
        const bounds = await a.locator('.answers .answer:visible').evaluateAll((buttons) =>
          buttons.every((b) => {
            const r = b.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.height >= 23;
          }),
        );
        assert.ok(bounds, 'Unreachable at ' + w + 'x' + h);
        console.log(
          w,
          h,
          await a
            .locator('.note-entry')
            .evaluate((el) => [
              el.getBoundingClientRect().bottom,
              document.documentElement.scrollWidth,
              document.documentElement.scrollHeight,
            ]),
        );
      }
      for (const { id } of THEMES) {
        await a.evaluate(
          (id) => dispatchEvent(new StorageEvent('storage', { key: 'tuno.theme.v1', newValue: id })),
          id,
        );
        await snap(a, 'theme-' + id, 1366, 650);
      }
      // A student who last used valves, with a hand position saved, still gets the note names of the turn.
      await a.evaluate(() => {
        localStorage.setItem('tunotes:grip:landscape', JSON.stringify({ position: 'right' }));
        localStorage.setItem('tunotes:input-method', 'instrument');
        localStorage.setItem('tunotes:input-instrument', 'tuba-3');
      });
      await a.reload();
      await a.locator('[data-mode=dog]').waitFor();
      for (const [w, h] of [
        [844, 390],
        [667, 320],
        [1024, 768],
        [768, 1024],
      ]) {
        await snap(a, 'valves-last-' + w + 'x' + h, w, h);
        assert.equal(await a.locator('.fingering-valve:visible').count(), 0);
        assert.ok(
          await a.locator('.answers .answer:visible').evaluateAll(
            (buttons) =>
              buttons.length === 17 &&
              buttons.every((b) => {
                const r = b.getBoundingClientRect();
                return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1;
              }),
          ),
          'Note names after valves ' + w + 'x' + h,
        );
      }
      await a.evaluate(() => localStorage.setItem('tunotes:input-method', 'names'));
      await a.reload();
      await a.locator('[data-mode=dog]').waitFor();
    }
    await a.setViewportSize({ width: 1366, height: 650 });
    for (let i = 0; i < 4; i++) await answer();
    await snap(a, 'four');
    await a.waitForFunction(() => {
      let r = view.classMode.relay;
      return Date.now() - r.opens < 400 && Date.now() >= r.opens;
    });
    await answer();
    await btn(a, 'Continue').waitFor({ timeout: 1800 });
    await a.waitForTimeout(520);
    await snap(a, devices ? 'reduced-reward' : 'reward');
    assert.ok(await btn(a, 'Continue').evaluate((el) => el === document.activeElement));
    if (devices) {
      await a.keyboard.press('Escape');
      await a.locator('dialog.celebration').waitFor({ state: 'hidden' });
      await a.locator('.ts-yard h1:focus').waitFor();
      await a.reload();
      await a.locator('.ts-yard').waitFor();
      assert.equal(await a.locator('.celebration').count(), 0);
    }
    await active.waitFor();
    await answer();
    await snap(a, 'correct');
    assert.equal(await a.evaluate(() => view.classMode.relay.self.returns), 1);
    assert.equal(await a.evaluate(() => view.classMode.relay.self.points), devices ? 10 : 1);
    assert.deepEqual(errors, []);
    console.log('Production recovery and return passed');
    if (!smoke && !devices) {
      await teacher.evaluate(() =>
        roomSocket.send(
          JSON.stringify({
            action: 'launch',
            round: view.round,
            activity: 'hot-dog',
            collective: true,
            rangePolicy: 'personal',
            settings: view.classMode.arcade,
          }),
        ),
      );
      await Promise.all([a, ...clients].map((p) => click(p, 'I’m ready')));
      await teacher.getByLabel('Doghouse returns').selectOption('0');
      await click(teacher, 'Start relay');
      await active.waitFor();
      await answer(true);
      await a.getByRole('heading', { name: 'Sidelines' }).waitFor();
      await snap(a, 'sidelines');
      await click(a, 'Go team!');
      await a.waitForFunction(() => view.classMode.relay.phase === 'over');
      await snap(a, 'results');
      await snap(display, 'wall-results');
      await click(teacher, 'Rematch');
      await btn(a, 'I’m ready').waitFor();
      console.log('Zero-return Sidelines, ties and rematch passed');
    }
  }
} catch (err) {
  for (const [p, id] of [
    [a, 'a'],
    [teacher, 't'],
    [display, 'w'],
  ]) {
    await snap(p, 'err-' + id);
    console.log(id, (await p.locator('body').innerText()).slice(0, 360));
  }
  throw err;
} finally {
  await teacher
    .evaluate(() => {
      if (window.view && window.roomSocket?.readyState === 1)
        roomSocket.send(JSON.stringify({ action: 'end', round: view.round }));
    })
    .catch(() => {});
  await teacher.waitForTimeout(180);
  await a.context().close();
  await browser.close();
}
