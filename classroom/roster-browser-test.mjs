// Local Wrangler, independent synthetic seats and a second tab sharing one seat.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { viewportProfiles, primaryViewports } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = 'dist/validation/class-roster';
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function client() {
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 } });
  context.setDefaultTimeout(10000);
  await context.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        window.socket = this;
        this.addEventListener('message', event => {
          const data = JSON.parse(event.data);
          if (data.role) window.view = data;
          if (data.error) window.rejected = true;
        });
      }
    };
  });
  return context.newPage();
}
async function layouts(page, stage, target) {
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await target.scrollIntoViewIfNeeded();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), stage + profile.id);
    const box = await target.boundingBox();
    assert(box && box.x >= 0 && box.x + box.width <= profile.viewport.width + 1, stage + profile.id);
    if (primaryViewports.includes(profile)) await page.screenshot({path: output + '/' + stage + '-' + profile.id + '.png'});
  }
  await page.setViewportSize({width:1366, height:650});
}
try {
  const teacher = await client(), student = await client(), other = await client(), projector = await client();
  await teacher.goto(base + '/rhythm/');
  await teacher.locator('.shell-class').click();
  await button(teacher, 'Start class').click();
  const join = await teacher.locator('.suite-menu-body a').getAttribute('href');
  const code = new URL(join).searchParams.get('room');
  await Promise.all([student.goto(join), other.goto(join), projector.goto(join + '&display')]);
  for (const page of [student, other]) await button(page, 'Submit').click();
  await teacher.waitForFunction(() => view.roster.length === 2 && view.roster.every(s => s.submitted));
  const name = await student.evaluate(() => view.name);
  const id = await teacher.evaluate(name => view.roster.find(s => s.name === name).id, name);
  await other.waitForFunction(() => view.accepted);
  const work = await other.evaluate(() => view.accepted);
  await student.reload();
  await student.waitForFunction(() => window.view?.accepted);
  await student.evaluate(() => socket.close());
  await teacher.waitForFunction(() => view.roster.some(s => !s.connected));
  await teacher.waitForFunction(() => view.roster.every(s => s.connected && s.submitted));
  const tab = await student.context().newPage();
  await tab.goto(join);
  await tab.waitForURL(url => url.pathname === '/rhythm/');
  await tab.waitForFunction(() => window.view?.accepted);
  assert.equal(await tab.evaluate(() => view.name), name);
  await projector.waitForFunction(() => window.view?.connected === 2);
  for (const page of [other, projector]) {
    assert.equal(await page.locator('.teacher-remove').count(), 0);
    await page.evaluate(id => socket.send(JSON.stringify({action:'removeStudent', round:view.round, id})), id);
    await page.waitForFunction(() => window.rejected);
  }
  const remove = button(teacher, 'Remove ' + name);
  await layouts(teacher, 'responses', remove);
  await remove.click();
  const dialog = teacher.getByRole('dialog', {name:'Remove ' + name + '?'});
  await layouts(teacher, 'confirm', dialog);
  await button(dialog, 'Cancel').click();
  assert.equal(await teacher.evaluate(() => view.roster.length), 2);
  await teacher.locator('.teacher-seat').filter({hasText:name}).click();
  await button(teacher, 'Show on projector').click();
  await projector.waitForFunction(() => view.projected.kind === 'answer');
  assert(await projector.evaluate(name => !view.roster && !view.preview && !JSON.stringify(view).includes(name), name));
  const stale = await student.evaluate(() => sessionStorage[Object.keys(sessionStorage).find(k => k.endsWith('.student'))]);
  await remove.click();
  await button(dialog, 'Remove').click();
  for (const page of [student, tab]) {
    await page.getByText(/Your spot is no longer active/).waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.getItem('tuno.class.seat')), null);
  }
  await layouts(student, 'released', student.getByRole('dialog'));
  await teacher.waitForFunction(() => view.roster.length === 1 && !view.preview && view.roster[0].submitted);
  assert.equal(await teacher.locator('.teacher-seat').count(), 1);
  await projector.waitForFunction(() => view.connected === 1 && view.projected.kind === 'rhythm');
  assert(await teacher.evaluate(async ({code, stale}) => {
    const path = '/class-api/' + code;
    for (const suffix of ['/join', '/join?connect=1', '/resume']) {
      const response = await fetch(path + suffix, {method:'POST', headers:{Authorization:'Bearer ' + stale}});
      if (response.status !== 403) return false;
    }
    return new Promise(resolve => {
      const ws = new WebSocket(socket.url + '?student=1', ['room', stale]);
      ws.onopen = () => resolve(false);
      ws.onerror = () => resolve(true);
    });
  }, {code, stale}));
  await student.getByLabel('Room code').fill(code);
  await button(student.getByRole('dialog'), 'Join class').click();
  await button(student, 'Submit').waitFor();
  await teacher.waitForFunction(() => view.roster.length === 2 && view.roster.some(s => !s.submitted));
  await teacher.evaluate(id => socket.send(JSON.stringify({action:'removeStudent', round:view.round, id})), id);
  const fresh = await student.evaluate(() => view.name);
  await student.context().setOffline(true);
  await student.evaluate(() => socket.close());
  await teacher.waitForFunction(() => view.roster.length === 2 && view.roster.some(s => !s.connected));
  await button(teacher, 'Remove ' + fresh).click();
  await button(teacher.getByRole('dialog'), 'Remove').click();
  await teacher.waitForFunction(() => view.roster.length === 1 && view.roster[0].submitted);
  await student.context().setOffline(false);
  await student.getByText(/Your spot is no longer active/).waitFor();
  await other.reload();
  await other.waitForFunction(() => window.view?.accepted);
  assert.deepEqual(await other.evaluate(() => view.accepted), work);
  console.log('Shared seat, reconnect, removal, authorization, projection, stale traffic, rejoin and offline removal passed.');
} finally {
  await browser.close();
}
