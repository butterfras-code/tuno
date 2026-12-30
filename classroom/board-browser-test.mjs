import assert from 'node:assert/strict';
import { chromium } from '../scripts/test-browsers.mjs';
import { names } from '../scripts/built-brand.mjs';

const base = process.env.CLASSROOM_URL ?? 'http://localhost:8787';
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.setDefaultTimeout(12000);
  const click = (name) => p.getByRole('button', { name, exact: true }).click();
  const message = 'Rehearsal fixture · page 42';
  const traffic = [];
  p.on('request', (r) => traffic.push(r.url(), r.postData() ?? ''));
  p.on('websocket', (ws) => ws.on('framesent', (frame) => traffic.push(String(frame.payload))));
  await p.goto(base + '/board/');
  await click('Announcement');
  await p.locator('.widget textarea').fill(message);
  await click('Metronome');
  await click('Start');
  await p.getByRole('button', { name: 'Stop', exact: true }).waitFor();
  await click('Class');
  await click('Start class');
  await p.getByRole('heading', { name: 'Your class is gathering' }).waitFor();
  assert.equal(await p.locator('.widget').count(), 0);
  await p.locator('.suite-toolbar summary').click();
  await click('End room');
  await p.locator('dialog.class-confirm[open] [data-confirm]').click();
  await p.waitForFunction(() => !sessionStorage.getItem('tuno.class.seat'));
  await p.getByRole('heading', { name: 'Class has ended' }).waitFor();
  await p.getByRole('link', { name: 'Back to ' + names.board, exact: true }).click();
  assert.equal(await p.locator('.widget textarea').inputValue(), message);
  await p.getByRole('button', { name: 'Start', exact: true }).waitFor();
  assert(!traffic.some((text) => text.includes('Rehearsal fixture') || text.includes('Rehearsal%20fixture')));
  console.log('Board → teacher lobby → end room → saved board with playback stopped passed.');
} finally {
  await browser.close();
}
