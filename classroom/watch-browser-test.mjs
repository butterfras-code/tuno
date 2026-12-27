// Run against local Wrangler with a live student and a separate tab in that student's browser.
import assert from 'node:assert/strict';
import { chromium, firefox } from '../scripts/test-browsers.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({chromium, firefox})[engine].launch();
try {
  const teacher = await browser.newPage();
  const context = await browser.newContext();
  const student = await context.newPage();
  await teacher.goto(base);
  await teacher.getByRole('button', {name:'Start class', exact:true}).click();
  const display = await teacher.getByRole('link', {name:/Open projector/}).getAttribute('href');
  const code = new URL(display, base).searchParams.get('room');
  const joined = student.waitForEvent('websocket');
  await student.goto(base + '/join/?room=' + code);
  const socket = await joined;
  const roster = teacher.getByText('1 connected', {exact:true});
  await roster.waitFor();
  const seat = () => student.evaluate(() => [sessionStorage.getItem('tuno.class.seat'),
    Object.entries(localStorage).filter(([key]) => key.startsWith('uno234.seat.'))]);
  const before = await seat();
  assert.equal(JSON.parse(before[0]).role, 'student');
  assert.ok(before[1].length);
  const demo = await context.newPage();
  const connections = [];
  demo.on('websocket', socket => connections.push(socket.url()));
  demo.on('request', request => {
    if (request.url().includes('/class-api/')) connections.push(request.url());
  });
  await demo.goto(base + '/watch/');
  await demo.frameLocator('iframe').locator('#practice-counts').filter({hasText:'3 correct / 4 attempts'}).waitFor();
  await demo.locator('strong b').filter({hasText:'Perform'}).waitFor({timeout:50000});
  await demo.frameLocator('iframe.ready').locator('#performance-results-heading').filter({hasText:'Performance results'}).waitFor({state:'attached'});
  await demo.close();
  assert.deepEqual(connections, []);
  assert.deepEqual(await seat(), before);
  assert.ok(!socket.isClosed());
  assert.ok(await roster.isVisible());
  console.log(engine, 'Student stayed connected in the same seat.');
} finally {
  await browser.close();
}
