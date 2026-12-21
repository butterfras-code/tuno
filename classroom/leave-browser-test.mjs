// Run against local Wrangler. Use real tabs for the shared-seat case.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../scripts/test-browsers.mjs';
import { primaryViewports } from '../scripts/viewport-profiles.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const output = 'dist/validation/class-leave';
await mkdir(output, {recursive:true});
const browser = await chromium.launch();
const button = (page, name) => page.getByRole('button', {name, exact:true});
async function client() {
  const context = await browser.newContext({viewport:{width:1366,height:650}});
  const p = await context.newPage();
  p.context().setDefaultTimeout(10000);
  await p.context().addInitScript(() => {
    localStorage.setItem('tuno.theme.v1','wonderland');
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', e => {
          const data = JSON.parse(e.data);
          if (data.role) window.view = data;
        });
      }
    };
  });
  return p;
}
async function leave(page) {
  await button(page,'Leave Class').click();
  await button(page.getByRole('dialog',{name:'Leave class?'}),'Leave Class').click();
  await page.waitForURL(base+'/');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tuno.class.seat')), null);
}
try {
  const teacher = await client(), student = await client();
  await teacher.goto(base+'/rhythm/');
  await teacher.locator('.shell-class').click();
  await button(teacher,'Start class').click();
  const join = await teacher.locator('.suite-menu-body a, .teacher-menu-body a').getAttribute('href');
  await student.goto(join);
  const slots = student.locator('.count-slot');
  await slots.first().click();
  const count = await slots.count();
  await slots.nth(1).click();
  for (let i=1; i<count; i++) await student.keyboard.press('1');
  assert(await slots.first().evaluate(b => b === document.activeElement));
  await student.getByRole('button',{name:'Enter 1',exact:true}).focus();
  await student.keyboard.down('Enter');
  await student.keyboard.down('Enter');
  await student.keyboard.up('Enter');
  const submit = button(student,'Submit');
  assert(await submit.evaluate(b => b === document.activeElement));
  assert.equal(await student.locator('.count-slot[aria-pressed=true]').count(),0);
  assert.equal(await teacher.evaluate(() => view.roster[0].submitted),0);
  for (const profile of primaryViewports) {
    await student.setViewportSize(profile.viewport);
    await student.screenshot({path:output+'/'+profile.id+'.png'});
    assert(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1),profile.id);
  }
  await student.keyboard.press('ArrowLeft');
  assert(await slots.first().evaluate(b => b === document.activeElement));
  await slots.last().click();
  await student.keyboard.press('1');
  assert(await submit.evaluate(b => b === document.activeElement));
  await student.keyboard.press('ArrowLeft');
  assert(await slots.last().evaluate(b => b === document.activeElement));
  await student.keyboard.press('1');
  await submit.click();
  await teacher.waitForFunction(() => view.roster[0]?.submitted === 1);
  await button(student,'Leave Class').click();
  await button(student,'Cancel').click();
  assert.equal(await teacher.evaluate(() => view.roster.length),1);
  const other = await student.context().newPage();
  await other.goto(join);
  await other.getByText('Received by teacher',{exact:true}).waitFor();
  await leave(student);
  await other.waitForURL(base+'/');
  await teacher.waitForFunction(() => view.roster.length === 0);
  await student.goto(join);
  await teacher.waitForFunction(() => view.roster.length === 1 && !view.roster[0].submitted);
  await slots.first().click();
  await student.keyboard.press('1');
  await leave(student);
  await teacher.waitForFunction(() => view.roster.length === 0);
  const host = await client();
  await host.goto(base);
  await button(host,'Start class').click();
  const lobby = await host.locator('.suite-menu-body a').getAttribute('href');
  await student.goto(lobby);
  await student.locator('.class-lobby').waitFor();
  await leave(student);
  await host.waitForFunction(() => !view.roster.length);
  const players = [student, await client(), await client()];
  await Promise.all(players.map(p => p.goto(lobby)));
  await host.waitForFunction(() => view.roster.length === 3);
  await host.goto(base+'/notes/?game=hot-dog');
  await host.getByLabel('Note range on student devices').selectOption('assigned');
  await button(host,'Open class relay').click();
  await button(host,'Start round').click();
  for (const p of players) await button(p,'I’m ready').click();
  await host.getByText('3 ready · 3 joined').waitFor();
  await student.setViewportSize({width:1366,height:650});
  await button(host,'Start relay').click();
  await student.waitForFunction(() => view.classMode.relay.self?.status === "playing");
  await student.screenshot({path:output+'/relay.png'});
  await leave(student);
  await host.waitForFunction(() => view.roster.length === 2 && Object.keys(view.classMode.relay.roster).length === 2);
  await players[1].waitForFunction(() => view.classMode.relay.self?.status === "playing");
  await leave(players[2]);
  await host.waitForFunction(() => view.classMode.relay.phase === 'over' && view.roster.length === 1);
  await button(host,'Rematch').click();
  await Promise.all([student.goto(lobby), players[2].goto(lobby)]);
  for (const p of players) await button(p,'I’m ready').click();
  await host.getByText('3 ready · 3 joined').waitFor();
  const active = await student.evaluate(() => view.name);
  await button(host,'Start relay').click();
  await host.waitForFunction(name => view.classMode.relay.roster[name]?.status === "playing", active);
  await button(host,'Remove ' + active).click();
  await button(host.getByRole('dialog'),'Remove').click();
  await student.getByText(/Your spot is no longer active/).waitFor();
  await host.waitForFunction(() => view.roster.length === 2 && Object.keys(view.classMode.relay.roster).length === 2);
  await players[1].waitForFunction(() => view.classMode.relay.self?.status === "playing");
  console.log('Live relay departure, handoff, finish and teacher removal passed.');
  console.log('Submit focus, revision, cancellation, shared tabs, roster, rejoin, draft and lobby exit passed.');
} finally { await browser.close(); }
