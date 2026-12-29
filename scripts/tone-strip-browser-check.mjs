import assert from 'node:assert/strict';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports, secondaryViewports } from './viewport-profiles.mjs';
import { TUNER_ACCURACIES } from '../src/music/tool-options.ts';

// The small tuner in Tone must agree with the Tuner and stay clear of its neighbors at every size.
const host = await hostBuild(), browser = await { chromium, firefox }[process.env.TUNO_BROWSER || 'chromium'].launch();
const buddies = ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels'];
const open = (page, name) => page.locator('.practice-navigation').getByRole('link', { name, exact: true }).click();

const look = page => page.evaluate(async () => {
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))));
  const find = name => document.querySelector(name), box = node => node.getBoundingClientRect(), middle = node => { const r = box(node); return (r.left + r.right) / 2; };
  const words = node => { const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect(); };
  const flat = middle(find('.strip-tick[data-cents="-50"]')), sharp = middle(find('.strip-tick[data-cents="50"]')), read = x => (x - flat) / (sharp - flat) * 100 - 50;
  const band = name => [read(box(find(name)).left), read(box(find(name)).right)];
  const coin = find('.strip-marker'), strip = find('.tuner-strip'), friend = find('.tone-friend');
  const shown = node => node && !node.hidden && box(node).width > 0;
  const parts = Object.entries({ mic: box(find('.mini-mic-button')), note: words(find('.mini-note')), words: words(find('.mini-feedback')), friend: box(friend), bar: box(find('.strip-rim')),
    marker: box(coin.querySelector('.tuner-coin')), house: box(find('.tuner-strip .tuner-glass').closest('g[transform*=scale]')), flat: words(find('.strip-flat')), sharp: words(find('.strip-sharp')), title: words(find('.mini-pitch .eyebrow')),
    play: box(find('.tone-play')), sound: box(find('.tone-sound-field')), piano: box(find('.keyboard-layout, .piano')) }).filter(([, r]) => r.width > 0);
  const together = new Set(['bar marker', 'marker house', 'bar house', 'flat marker', 'marker sharp']), problems = [];
  for (const [i, [a, p]] of parts.entries()) for (const [b, q] of parts.slice(i + 1)) {
    // Text boxes and portraits have air around the ink, so a couple of pixels are not a collision.
    if (!together.has(`${a} ${b}`) && !together.has(`${b} ${a}`) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 5) problems.push(`${a} covers ${b}`);
  }
  if (document.documentElement.scrollWidth > innerWidth) problems.push('sideways scrolling');
  return { pitch: coin.style.display === 'none' ? null : read(middle(coin.querySelector('.tuner-coin'))), enter: band('.strip-enter'), stay: band('.strip-stay'), house: read(middle(find('.strip-center'))),
    tuned: strip.dataset.tuned === 'true', check: box(find('.strip-marker .tuner-coin-check')).width > 0, note: find('.mini-note').textContent, words: find('.mini-feedback').textContent, friend: shown(friend), problems };
});
const near = (actual, expected, by, message) => assert.ok(Math.abs(actual - expected) <= by, `${message}: ${actual}, not ${expected}`);

async function atSize({ id, viewport, hasTouch }, index) {
  const page = await browser.newPage({ viewport, hasTouch }), errors = [], buddy = buddies[index % buddies.length];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(buddy => localStorage.setItem('tuno.buddy.v1', buddy), buddy);
  await page.goto(host.url);
  await page.locator('.tuner-stage[data-layout]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await open(page, 'Reference tone');
  const quiet = await look(page);
  assert.equal(quiet.pitch, null, `${id}: no marker without a pitch`); assert.equal(quiet.tuned, false); assert.deepEqual(quiet.problems, [], `${id} quiet`);
  assert.equal(quiet.friend, true, `${id}: ${buddy} sits beside the strip`);
  for (const { label, enterCents, leaveCents } of TUNER_ACCURACIES) {
    await open(page, 'Tuner');
    await page.getByRole('button', { name: 'Tuner accuracy', exact: true }).click();
    await page.getByRole('menuitemradio', { name: label, exact: true }).click();
    for (const cents of [0, enterCents - .6, -(enterCents + 1), 49]) {
      await page.evaluate(cents => { const form = document.querySelector('#pitch-form'); form.querySelector('input').value = String(440 * 2 ** (cents / 1200)); form.requestSubmit(); }, cents);
      await open(page, 'Reference tone');
      const m = await look(page), name = `${id} ${label} ${cents}`, inside = Math.abs(cents) < enterCents, whole = Math.round(cents) || 0;
      near(m.pitch, cents, .6, `${name} marker`); near(m.house, 0, .5, `${name} house`);
      near(m.enter[0], -enterCents, .5, `${name} band`); near(m.enter[1], enterCents, .5, `${name} band`); near(m.stay[0], -leaveCents, .5, `${name} edge`); near(m.stay[1], leaveCents, .5, `${name} edge`);
      assert.equal(m.tuned, inside, `${name} in tune`); assert.equal(m.check, inside, `${name} check mark`); assert.equal(m.note, 'A4');
      assert.equal(m.words, inside ? `${whole > 0 ? '+' : whole < 0 ? '−' : ''}${Math.abs(whole)} cents · in tune` : `${Math.abs(whole)} cents ${cents > 0 ? 'sharp' : 'flat'}`, name);
      assert.deepEqual(m.problems, [], name);
      await open(page, 'Tuner');
    }
  }
  await open(page, 'Tuner'); await page.getByRole('button', { name: `Show ${buddy}` }).click(); await open(page, 'Reference tone');
  const alone = await look(page); assert.equal(alone.friend, false, `${id}: hidden`); assert.deepEqual(alone.problems, [], `${id} without a buddy`);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(id, buddy, 'strip passed');
}
try {
  const jobs = [...primaryViewports, ...secondaryViewports].map((profile, i) => () => atSize(profile, i));
  await Promise.all(Array.from({ length: 5 }, async () => { while (jobs.length) await jobs.shift()(); }));
} finally {
  await browser.close();
  await host.close();
}
