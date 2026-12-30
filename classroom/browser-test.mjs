// Run against the local Wrangler service with a built Pages directory.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles } from '../scripts/viewport-profiles.mjs';
const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await chromium.launch();
const output = new URL('../dist/validation/classroom/', import.meta.url);
await mkdir(output, { recursive: true });
const errors = [];
async function page() {
  const context = await browser.newContext({hasTouch:true});
  await context.addInitScript(() => {
    // Inspect the actual role-specific frames and exercise server permissions.
    const Native = WebSocket;
    window.WebSocket = class extends Native {
      constructor(...args) {
        super(...args);
        window.roomSocket = this;
        this.addEventListener('message', (event) => {
          const data = JSON.parse(event.data);
          if (data.error) window.rejections = (window.rejections || 0) + 1;
          else window.roomView = data;
        });
      }
    };
  });
  const p = await context.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
}
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 });
const view = (p) => p.evaluate(() => window.roomView);
const reject = async (p, cmd) => {
  const before = await p.evaluate((cmd) => {
    roomSocket.send(JSON.stringify({ round: roomView.round, revision: roomView.revision, ...cmd }));
    return window.rejections || 0;
  }, cmd);
  await wait(p, (b) => window.rejections > b, before);
};
try {
  const host = await page();
  await host.goto(base);
  await btn(host,'More').click();
  await host.getByText('Free and ad-free. Solo practice stays on this device.', {exact:true}).waitFor();
  await btn(host,'Privacy').click();
  const privacy = host.getByRole('dialog',{name:'Your privacy'});
  await privacy.getByText(/until you tap Submit/).waitFor();
  await privacy.getByText(/eight hours after it was created/).waitFor();
  await btn(privacy,'Close').click();
  await host.goto(base + '/rhythm/');
  // Only eighths: a custom mix made in the dig, then buried down to one note.
  const dig = host.locator('#rhythm-dig'), out = '[data-key^="ingredient:"][aria-pressed=true]:not([data-key="ingredient:eighth"])';
  while (await dig.locator(out).count()) await dig.locator(out).first().click();
  await btn(host,'Start Practice').click();
  await btn(host, 'Class').click();
  await btn(host, 'Start class').click();
  await wait(host, () => window.roomView?.role === 'teacher');
  const code = new URL(host.url()).searchParams.get('room');
  const join = base + '/rhythm/?room=' + code;
  await host.getByText('Waiting for students').waitFor();
  await host.locator('.suite-menu > summary').click();
  assert(await btn(host,'Copy join link').isVisible());
  await host.locator('.suite-menu > summary').click();
  assert(await btn(host,'Close submissions').isHidden());
  await host.screenshot({path:new URL('waiting-teacher.png',output).pathname});
  const projector = await page();
  await projector.goto(
    await host
      .getByText('Open projector')
      .getAttribute('href')
      .then((h) => new URL(h, base).href),
  );
  const students = await Promise.all([page(), page(), page()]);
  await students[0].goto(base + '/rhythm/');
  const joining = students[0];
  const openJoin = btn(joining, 'Join class');
  await btn(joining, 'Class').tap();
  await openJoin.tap();
  const dialog = joining.getByRole('dialog', {name:'Join class'});
  const codeField = dialog.getByRole('textbox', {name:/Room code/});
  assert(await codeField.evaluate(input => input === document.activeElement));
  await codeField.fill('abc');
  await codeField.press('Enter');
  assert(await dialog.isVisible() && await codeField.evaluate(input => !input.validity.valid));
  await codeField.press('Escape');
  await wait(joining, () => document.activeElement?.matches('.shell-class'));
  await btn(joining, 'Class').press('Enter');
  await openJoin.press('Enter');
  for (const profile of viewportProfiles) {
    await joining.setViewportSize(profile.viewport);
    const bounds = await dialog.boundingBox();
    assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= profile.viewport.width && bounds.y + bounds.height <= profile.viewport.height);
    await dialog.screenshot({path:new URL(profile.id+'-join.png',output).pathname});
  }
  await dialog.getByRole('button', {name:'Cancel'}).tap();
  await btn(joining, 'Class').tap();
  await openJoin.tap();
  await codeField.fill(code.toLowerCase());
  await codeField.press('Enter');
  await Promise.all(students.slice(1).map((p) => p.goto(join)));
  for (const p of [...students, projector]) await wait(p, () => window.roomView?.round);
  const first = await view(host),
    names = [];
  for (const p of students) {
    const v = await view(p);
    names.push(v.name);
    assert.deepEqual(v.exercise, first.exercise);
    assert.equal(v.round, first.round);
    assert.deepEqual(
      Object.keys(v).sort(),
      ['classMode', 'role', 'now', 'exercise', 'round', 'open', 'deadline', 'name', 'accepted', 'revision'].sort(),
    );
    await reject(p, { action: 'close' });
  }
  assert.equal(new Set(names).size, 3);
  assert.deepEqual(
    Object.keys(await view(projector)).sort(),
    ['classMode', 'role', 'now', 'exercise', 'round', 'open', 'deadline', 'connected', 'projected'].sort(),
  );
  await wait(projector, () => roomView.connected === 3);
  await reject(projector, { action: 'next' });
  const [a, b, c] = students;
  async function enter(p, value) {
    await p.locator('.count-slot').first().click();
    await p.keyboard.press(value);
  }
  async function submit(p) {
    await p.getByRole('button', { name: /^(Submit|Send changes)$/ }).click();
    await p.getByText('Received by teacher', { exact: true }).waitFor();
  }
  const seat = host.getByRole('button',{name:names[0]+' · Ready'});
  const originalSeat = await seat.elementHandle();
  const notation = await host.locator('.measure .notation').first().elementHandle();
  const notationBox = await notation.boundingBox();
  notationBox.y += await host.evaluate(() => scrollY);
  assert(await btn(host,'Reveal expected counts').isHidden());
  assert(await a.locator('.count-slot').first().evaluate(b => b === document.activeElement));
  await a.keyboard.press('1');
  assert.equal(await a.locator('.count-slot').first().textContent(),'1');
  await enter(a, '2');
  await submit(a);
  assert(await originalSeat.evaluate(b => b.isConnected && b.textContent.endsWith('Incorrect')));
  const partial = (await view(a)).accepted;
  assert.equal(Object.values(partial.counts)[0], '2');
  assert(Object.values(partial.counts).includes(''));
  await b.setViewportSize({width:390,height:844});
  await btn(b,'Enter 1').tap();
  await submit(b);
  await btn(host, names[0] + ' · × Incorrect').click();
  await btn(host, 'Show on projector').click();
  await wait(projector, () => roomView.projected.kind === 'answer');
  await btn(host, names[1] + ' · × Incorrect').click();
  await wait(host, (n) => roomView.preview.name === n, names[1]);
  const reviewedBox = await notation.boundingBox();
  reviewedBox.y += await host.evaluate(() => scrollY);
  assert.deepEqual(reviewedBox,notationBox, 'Preview retains the notation position within the document');
  await host.getByText('Showing · '+names[0],{exact:true}).waitFor();
  await enter(a, '1');
  await a.locator('.count-slot').nth(3).click();
  await a.reload();
  await wait(a, () => document.querySelector('.count-slot')?.textContent === '1');
  assert.equal((await view(a)).name, names[0]);
  assert(await a.locator('.count-slot').nth(3).evaluate(b => b === document.activeElement));
  await submit(a);
  assert.deepEqual((await view(projector)).projected.answer, partial);
  assert.equal(await projector.locator('.count-slot').first().textContent(), '2');
  const beforeDraw = (await view(host)).preview.id;
  await btn(host, 'Pick random').click();
  await wait(host, (id) => roomView.preview.id !== id, beforeDraw);
  const picked = (await view(host)).preview.name;
  await btn(host, 'Pick random').click();
  await wait(host, (n) => roomView.preview.name !== n, picked);
  await host.getByText('2 of 3 submitted').waitFor();
  await reject(a, { action: 'submit', answer: { ...partial, counts: { ...partial.counts, unknown: '1' } } });
  await reject(a, {
    action: 'submit',
    answer: { ...partial, counts: { ...partial.counts, [Object.keys(partial.counts)[0]]: 'invalid' } },
  });
  const acceptedBeforeSettings = (await view(a)).accepted;
  const personalKey = 'tuno.rhythm-walk.preferences.v1';
  const personalBefore = await host.evaluate(key=>localStorage.getItem(key),personalKey);
  await btn(host,'Change exercise').click();
  await host.getByRole('button', { name: 'Counting style', exact: true }).click();
  await host.locator('[data-counting-style=te]').check();
  await btn(host, 'Save changes').click();
  await btn(host, 'Live class').click();
  await wait(host, () => window.roomView?.role === 'teacher');
  assert.deepEqual((await view(host)).exercise, first.exercise);
  await btn(c,'Enter +').click();
  assert.equal(await c.locator('.count-slot').first().textContent(),'+');
  assert.deepEqual((await view(a)).accepted, acceptedBeforeSettings);
  assert.equal(await host.evaluate(key=>localStorage.getItem(key),personalKey),personalBefore);
  await host.evaluate(() => roomSocket.send(JSON.stringify({action:'time',round:roomView.round,seconds:1})));
  for (const p of [a, host, projector]) await p.getByText('Time’s up', { exact: true }).waitFor();
  assert(await c.locator('.count-slot').nth(1).evaluate(b => b === document.activeElement));
  await btn(host,'+30 sec').click();
  await wait(host,() => roomView.deadline > Date.now()+25000);
  const timerMenu = host.locator('summary').filter({hasText:'Timer'});
  await timerMenu.click();
  await btn(host,'1 min').click();
  await wait(host,() => roomView.timerSeconds === 60 && roomView.deadline-roomView.now <= 60000);
  await btn(host,'+30 sec').click();
  await wait(host,() => roomView.deadline-roomView.now > 85000);
  await btn(host,'Eyes up').click();
  await wait(host,() => roomView.classMode.remainingMs > 80000);
  const remaining = (await view(host)).classMode.remainingMs;
  await btn(host,'Resume class').click();
  await wait(host,() => !!roomView.deadline);
  const resumed = await view(host);
  assert(Math.abs(resumed.deadline-resumed.now-remaining)<1000);
  await host.reload();
  await wait(host,() => window.roomView?.timerSeconds === 60);
  assert.equal((await view(host)).deadline,resumed.deadline);
  await btn(host, 'Close submissions').click();
  await wait(a, () => !roomView.open);
  await reject(a, { action: 'submit', answer: partial });
  await c.reload();
  await wait(c, () => window.roomView?.open === false);
  const late = await page();
  await late.goto(join);
  await wait(late, () => window.roomView?.open === false);
  await late.getByText('Submissions closed · No answer received').waitFor();
  assert(await btn(late, 'Submit').isHidden());
  const sameSeat = await a.context().newPage();
  await sameSeat.goto(join);
  await sameSeat.locator('.class-student-bar').filter({ hasText: names[0] }).waitFor();
  await sameSeat.close();
  await btn(host, 'Reveal expected counts').click();
  await wait(projector, () => roomView.projected.kind === 'expected');
  await btn(host, 'Return to rhythm').click();
  await wait(projector, () => roomView.projected.kind === 'rhythm');
  await host.reload();
  await wait(host, () => window.roomView?.roster.length === 4);
  await btn(host, 'Start next round').click();
  await btn(host.getByRole('dialog'), 'Start next round').click();
  for (const p of [host, ...students, projector])
    await wait(p, (id) => roomView.round !== id && roomView.open, first.round);
  assert.equal((await view(projector)).projected.kind, 'rhythm');
  assert.equal((await view(a)).exercise.preferences.counting.vocabulary, 'syllables');
  await host.getByText('0 of 4 submitted').waitFor();
  await host.locator('summary').filter({hasText:'Timer'}).click();
  const second = await view(host);
  assert(second.deadline-second.now > 58000 && second.deadline-second.now <= 60000);
  await btn(host,'Off').click();
  await wait(host,() => roomView.deadline === null && roomView.timerSeconds === 0);
  await btn(a,'Enter te').waitFor();
  await reject(a, { action: 'submit', round: first.round, answer: partial });
  await enter(c, '1');
  await submit(c);
  await enter(c, '2');
  await c.evaluate(() => { window.previousSocket = window.roomSocket; window.roomSocket.close(); });
  await wait(c, () => roomSocket !== window.previousSocket && roomSocket.readyState === WebSocket.OPEN);
  await c.getByText('Changes not sent', { exact: true }).waitFor();
  await submit(c);
  await reject(c, { action: 'submit', revision: 0, answer: (await view(c)).accepted });
  await btn(host,names[2] + ' · × Incorrect').click();
  await btn(host,'Show on projector').click();
  await wait(projector,() => roomView.projected.kind === 'answer');
  for (const profile of viewportProfiles) {
    for (const [role, p] of [
      ['teacher', host],
      ['student', c],
      ['projector', projector],
    ]) {
      await p.setViewportSize(profile.viewport);
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        role + ' ' + profile.id,
      );
      await p.screenshot({ path: new URL(profile.id + '-' + role + '.png', output).pathname, fullPage: true });
    }
  }
  await btn(host, 'Close submissions').click();
  await btn(host,'Reveal expected counts').click();
  await projector.locator('.count-slot').filter({hasText:/^te$/}).first().waitFor();
  await btn(host,'Start next round').click();
  await btn(host.getByRole('dialog'), 'Start next round').click();
  await wait(a,id => roomView.round !== id && roomView.open,second.round);
  assert.equal((await view(a)).deadline,null);
  await host.locator('summary').filter({hasText:'Room '+code}).click();
  await btn(host, 'End class').click();
  await host.getByRole('dialog', {name:'End this class?'}).getByRole('button',{name:'End class'}).click();
  for (const p of [...students, late]) {
    await p.getByText('Class has ended. Choose an activity to continue.', { exact: true }).waitFor();
    if (await p.locator('.shell-class').isVisible()) await btn(p,'Class').click();
    await btn(p,'Start class').waitFor();
  }
  await host.getByRole('heading', { name: 'Class has ended' }).waitFor();
  await projector.getByText('Room ended or expired.', { exact: true }).waitFor();
  const solo = await page();
  await solo.goto(base + '/rhythm/');
  await solo.waitForFunction(() => document.querySelector('#offline-status')?.textContent === 'Offline ready');
  await solo.context().setOffline(true);
  await solo.reload();
  await btn(solo, 'Start Practice').click();
  await btn(solo, 'Next Exercise').click();
  await enter(solo, '1');
  await btn(solo, 'Check').click();
  const ended = await page();
  await ended.goto(join);
  await ended.getByText('Room ended or expired.', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Classroom rounds, permissions, responsive layouts and offline practice passed.');
} finally {
  await browser.close();
}
