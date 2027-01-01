// Keep the original teacher tab. Exercise browser history and the actual suite
// controls separately, with the same student and projector throughout.
import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await (process.env.TUNO_BROWSER === 'firefox' ? firefox : chromium).launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function client() {
  const context = await browser.newContext();
  context.setDefaultTimeout(10000);
  await context.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.socket = this;
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (data.role) window.view = data;
        });
      }
    };
  });
  return context.newPage();
}

try {
  const teacher = await client(), student = await client(), projector = await client();
  const setup = () => teacher.locator('.teacher-area-navigation a[href="/rhythm/"]').click();
  const home = () => teacher.locator('.suite-toolbar a[href="/"]').click();
  const live = () => button(teacher, 'Live class').click();
  const confirm = () => teacher.locator('dialog.class-confirm[open] [data-confirm]').click();
  await teacher.goto(base);
  await button(teacher, 'Start class').click();
  const views = teacher.getByRole('group', { name: 'Your view' });
  assert.equal(await button(views, 'Live class').getAttribute('aria-pressed'), 'true');
  assert(await button(teacher, 'End class').isVisible());
  await button(views, 'Change exercise').click();
  assert.equal(await button(views, 'Change exercise').getAttribute('aria-pressed'), 'true');
  await live();
  const join = await teacher.locator('.suite-menu-body a[href*="/join/"]').getAttribute('href');
  await Promise.all([student.goto(join), projector.goto(join + '&display')]);
  await student.locator('.class-lobby').waitFor();
  await projector.locator('.projector-lobby').waitFor();
  await teacher.waitForFunction(() => view.roster[0]?.connected);
  const seat = await teacher.evaluate(() => view.roster[0].id);
  async function checkRoom(round, mode, open) {
    assert.equal(await teacher.locator('.suite-menu-body a[href*="/join/"]').getAttribute('href'), join);
    for (const [page, role] of [[teacher,'teacher'], [student,'student'], [projector,'projector']]) {
      assert.deepEqual(await page.evaluate(() =>
        [socket.readyState, view.role, view.round, view.classMode.mode, view.open]),
        [1, role, round, mode, open]);
    }
    assert.deepEqual(await teacher.evaluate(() => view.roster.map(s => [s.id, s.connected])), [[seat, true]]);
  }
  const lobby = await teacher.evaluate(() => view.round);
  await setup();
  await button(teacher, 'Choose rhythms').click();
  await teacher.getByRole('tab', {name:'Custom', exact:true}).click();
  await button(teacher, 'Use these rhythms').click();
  await button(teacher, 'Back').click();
  await button(teacher, 'Cancel').click();
  await checkRoom(lobby, 'lobby', false);
  await teacher.goBack();
  await checkRoom(lobby, 'lobby', false);
  await setup();
  await home();
  await checkRoom(lobby, 'lobby', false);
  await setup();
  await button(teacher, 'Start with class').click();
  await confirm();
  await button(student, 'Submit').waitFor();
  await projector.waitForURL(url => url.pathname === '/rhythm/');
  await projector.waitForFunction(() => window.view?.open);
  await button(teacher, 'Close submissions').waitFor();
  const round = await teacher.evaluate(() => view.round);
  for (const open of [true, false]) {
    if (!open) {
      await button(student, 'Submit').click();
      await student.waitForFunction(() => view.accepted);
      await teacher.locator('.teacher-seat').click();
      await button(teacher, 'Show on projector').click();
      await projector.waitForFunction(() => view.projected.kind === 'answer');
      await button(teacher, 'Close submissions').click();
      for (const page of [teacher, student, projector]) await page.waitForFunction(() => !view.open);
    }
    const work = await student.evaluate(() => view.accepted);
    const projection = await projector.evaluate(() => view.projected);
    for (const back of [() => teacher.goBack(), home, () => button(teacher, 'Change exercise').click()]) {
      await back();
      await live();
      await button(teacher, open ? 'Close submissions' : 'Start next round').waitFor();
      await checkRoom(round, 'rhythm', open);
      assert.deepEqual(await student.evaluate(() => view.accepted), work);
      assert.deepEqual(await projector.evaluate(() => view.projected), projection);
    }
  }
  await teacher.reload();
  await checkRoom(round, 'rhythm', false);
  await button(teacher, 'End class').click();
  await confirm();
  await student.waitForFunction(() => !sessionStorage.getItem('tuno.class.seat'));
  await projector.waitForFunction(() => !sessionStorage.getItem('tuno.class.seat'));
  await teacher.waitForFunction(() => !sessionStorage.getItem('tuno.class.seat'));
  await teacher.getByRole('heading', { name: 'Class has ended' }).waitFor();
  console.log('Setup Back, browser Back, home, Change exercise, Live class, results, reload and explicit room end passed.');
} finally {
  await browser.close();
}
