import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
assert(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
const engine = process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium;

const size = Number(process.env.TUNO_STUDENTS ?? 7);
assert(Number.isInteger(size) && size >= 2 && size <= 64);
const browser = await engine.launch();
const button = (p, name) => p.getByRole('button', { name, exact: true });
const state = p => p.evaluate(() => window.view);
const first = p => p.locator('.count-slot').first();
const errors = [];
async function participant() {
  const context = await browser.newContext({ viewport: primaryViewports[1].viewport, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    window.statuses = [];
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.socket = this;
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (window.holdNext && data.open && data.round !== view.round) {
            event.stopImmediatePropagation();
            window.release = () => {
              window.holdNext = false;
              this.dispatchEvent(new MessageEvent('message', { data: event.data }));
            };
          } else if (data.role) window.view = data;
          if (data.error) window.rejected = true;
        });
      }
      send(frame) {
        const cmd = JSON.parse(frame);
        if (cmd.action === 'studentStatus') {
          const slot = document.querySelector('.count-slot');
          window.statuses.push({ round: cmd.round, status: cmd.status,
            usable: !!slot && !slot.disabled && !document.querySelector('.eyes-up[open]') });
        }
        super.send(frame);
      }
    };
  });
  context.on('weberror', error => errors.push(error.error().message));
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  return page;
}
const messages = p => p.evaluate(() => statuses.filter(m => m.round === view.round));
try {
  const teacher = await participant(), projector = await participant();
  await teacher.goto(base + '/rhythm/');
  await teacher.locator('.shell-class').click();
  await button(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const display = await teacher.getByRole('link', { name: /Open projector/ }).getAttribute('href');
  await projector.goto(new URL(display, base).href);
  const students = [];
  for (let i = 0; i < size; i += 7) {
    students.push(...await Promise.all(Array.from({ length: Math.min(size - i, 7) }, async () => {
      const p = await participant();
      await p.goto(join);
      await first(p).waitFor();
      return p;
    })));
  }
  const [a, b] = students;
  const ready = async label => {
    await teacher.waitForFunction(n => view.roster.length === n &&
      view.roster.every(s => s.connected && s.readiness === 'ready' && !s.submitted), size);
    await button(teacher, 'Ready · ' + size).waitFor();
    const { round, preview } = await state(teacher);
    assert(!preview);
    await projector.waitForFunction(id => window.view?.round === id, round);
    assert.equal((await state(projector)).projected.kind, 'rhythm');
    await Promise.all(students.map(async p => {
      assert.deepEqual(await messages(p), [{ round, status: 'ready', usable: true }]);
      assert(await first(p).isEnabled());
      assert(await button(p, 'Submit').isEnabled());
    }));
    console.log(label, size + '/' + size, 'Ready before input, one announcement per editor');
    return round;
  };
  const advance = async (action, confirm = true) => {
    const old = (await state(teacher)).round;
    await button(teacher, action).click();
    if (confirm) await teacher.locator('dialog.class-confirm[open] [data-confirm]').click();
    await teacher.waitForFunction(id => view.round !== id && view.open, old);
  };
  const initial = await ready('Initial');
  await button(teacher, 'Close submissions').click();
  // Leave one socket online with the new score still in transit.
  const name = (await state(a)).name;
  await a.evaluate(() => window.holdNext = true);
  await advance('Start next round', false);
  await a.waitForFunction(() => !!window.release);
  await a.evaluate(round => socket.send(JSON.stringify({ action: 'studentStatus', status: 'ready', round })), initial);
  await a.waitForFunction(() => window.rejected);
  const delayed = (await state(teacher)).roster.find(s => s.name === name);
  assert(delayed.connected);
  assert.equal(delayed.readiness, 'loading');
  await a.evaluate(() => release());
  await ready('No responses');

  await first(a).focus();
  await a.keyboard.press('1');
  const working = () => teacher.waitForFunction(name => view.roster.every(s =>
    s.readiness === (s.name === name ? 'working' : 'ready')), name);
  await working();
  await b.evaluate(() => socket.close());
  await b.waitForFunction(() => statuses.filter(m => m.round === view.round).length === 2);
  assert.deepEqual((await messages(b)).map(m => m.status), ['ready', 'ready']);
  await working();
  await a.reload();
  await first(a).waitFor();
  assert.equal(await first(a).innerText(), '1');
  assert.deepEqual((await messages(a)).map(m => m.status), ['working']);
  const tab = await a.context().newPage();
  await tab.goto(join);
  await first(tab).waitFor();
  assert.equal((await state(tab)).name, name);
  assert.equal((await messages(tab))[0].status, 'ready');
  await working();
  await tab.close();
  await a.evaluate(() => socket.close());
  await a.waitForFunction(() => statuses.filter(m => m.round === view.round).length === 2);
  assert.deepEqual((await messages(a)).map(m => m.status), ['working', 'working']);
  await working();
  await b.reload();
  await first(b).waitFor();
  assert.deepEqual((await messages(b)).map(m => m.status), ['ready']);
  await working();
  console.log('One Working, stale Ready rejected, draft restored, shared tab, reconnect and fresh reload passed');

  await button(a, 'Submit').click();
  await a.getByText('Received by teacher', { exact: true }).waitFor();
  await teacher.getByText('1 of ' + size + ' submitted', { exact: true }).waitFor();
  await teacher.locator('.teacher-seat').filter({ hasText: name }).click();
  await teacher.waitForFunction(() => !!view.preview);
  const answer = (await state(a)).accepted;
  assert.deepEqual((await state(teacher)).preview.answer, answer);
  assert.equal((await state(projector)).projected.kind, 'rhythm');
  await button(teacher, 'Show on projector').click();
  await projector.waitForFunction(() => view.projected.kind === 'answer');
  assert.deepEqual((await state(projector)).projected.answer, answer);
  assert.equal((await state(projector)).roster, undefined);
  assert(!(await projector.locator('body').innerText()).includes(name));
  await a.reload();
  await a.getByText('Received by teacher', { exact: true }).waitFor();
  await button(teacher, 'Close submissions').click();
  await b.waitForFunction(() => !view.open);
  await b.reload();
  await b.getByText(/closed · No answer received/).waitFor();
  assert.deepEqual(await messages(b), []);
  await advance('Start next round');
  const current = await ready('After receipt and closure');

  await teacher.locator('summary').filter({ hasText: 'Timer' }).click();
  await button(teacher, '30 sec').click();
  await a.waitForFunction(() => !!view.deadline);
  await button(teacher, 'Generate preview').click();
  await button(teacher, 'Start with class').waitFor();
  assert.equal((await state(a)).round, current);
  await ready('Private preview, timer update');
  await advance('Start with class');
  await ready('Generated timed round');
  assert((await state(a)).deadline);
  await button(teacher, 'Generate preview').click();
  await button(teacher, 'Eyes up').click();
  await a.locator('.eyes-up[open]').waitFor();
  // The student can hear about it before the teacher's own page does.
  await teacher.locator('button[aria-label="Close submissions"]:disabled').waitFor();
  await advance('Start with class');
  const paused = await state(teacher);
  assert(paused.classMode.paused);
  assert.equal(paused.classMode.remainingMs, 30000);
  assert.equal(paused.deadline, null);
  await Promise.all([...students, projector].map(async p => {
    await p.waitForFunction(id => view.round === id, paused.round);
    assert(await p.locator('.eyes-up[open]').isVisible());
    assert.deepEqual(await messages(p), []);
  }));
  await b.reload();
  await b.locator('.eyes-up[open]').waitFor();
  assert.deepEqual(await messages(b), []);
  await button(teacher, 'Resume class').click();
  await ready('Resume after paused advance and refresh');
  assert((await state(a)).deadline);
  await teacher.locator('.suite-menu > summary').click();
  await button(teacher, 'End class').click();
  await teacher.locator('dialog.class-confirm[open] [data-confirm]').click();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
