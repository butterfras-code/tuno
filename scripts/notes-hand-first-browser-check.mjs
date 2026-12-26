import { captureFailure } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { warmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';

// The first try that starts from the student's own hand. Reading a hand and choosing its space are covered faster in
// tests/hand-*.test.ts. Chromium gets several real browser touches. Firefox offers no such control, so it gets the
// same pointer events by script. Neither is a phone: no system gestures, no palms, only ideal fingertips.
// node scripts/notes-hand-first-browser-check.mjs [part of a scene name]
const engine = process.env.TUNO_BROWSER || 'chromium', only = process.argv[2] ?? '';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const output = `dist/validation/hand-first-${engine}`;
await mkdir(output, { recursive: true });
const errors = [], failures = [], scenes = [];
const sizes = { tall: [390, 844], wide: [844, 390], small: [360, 640], fold: [400, 650], keys: [1366, 650] };
const saved = instrument => ({ 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': instrument });
const fits = page => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('tunotes:hand-fit:')));

async function open(size, { instrument = 'trumpet-bb', touch = size !== 'keys', query = '?touches', stored = {}, reducedMotion = 'reduce', viewport, ask = false } = {}) {
  const [width, height] = viewport ?? sizes[size];
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, ...(touch && engine === 'chromium' ? { isMobile: true } : {}), reducedMotion, serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(stored => { if (!sessionStorage.ready) { sessionStorage.ready = '1'; for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value); } }, { ...saved(instrument), ...stored });
  await page.goto(new URL(`/notes/${query}`, host.url).href);
  if (ask) { // Chosen from setup, for an instrument these notes do not fit.
    await page.getByRole('button', { name: 'Try fingerings', exact: true }).click();
    await page.getByRole('dialog', { name: 'What do you play?' }).locator(`[data-instrument="${instrument}"]`).click();
  } else await page.locator('#notes-practice .start-split-main').click();
  await page.locator('.hand-first').waitFor(); await page.evaluate(() => document.fonts.ready);
  return hand(page, warmUpLesson(instrument), touch);
}
/** Fingers, by number. The page is asked only what a student could see. */
async function hand(page, lesson, touch) {
  const cdp = engine === 'chromium' && touch ? await page.context().newCDPSession(page) : undefined, points = new Map(), labels = lesson.chart.fingers.map(finger => finger.label);
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const script = (type, list) => page.evaluate(([type, list]) => {
    const from = window.touchTargets ??= new Map();
    for (const { id, x, y, radiusX } of list) {
      if (type === 'pointerdown') from.set(id, document.elementFromPoint(x, y));
      from.get(id)?.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 100 + id, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, clientX: x, clientY: y, width: radiusX * 2, height: radiusX * 2 }));
    }
  }, [type, list]);
  const h = {
    page, plan: lesson, now: [],
    wait: ms => page.waitForTimeout(ms),
    shot: name => page.screenshot({ path: `${output}/${name}.png` }),
    tap: name => page.locator('.hand-first').getByRole('button', { name, exact: true }).click(),
    async down(id, x, y, radius = 12) { const point = { id, x, y, radiusX: radius, radiusY: radius }; points.set(id, point); await (cdp ? send('touchStart', [...points.values()]) : script('pointerdown', [point])); },
    async up(...ids) { const gone = ids.map(id => points.get(id)).filter(Boolean); for (const id of ids) points.delete(id); if (gone.length) await (cdp ? send('touchEnd', points.size ? gone : []) : script('pointerup', gone)); },
    async cancel() { const gone = [...points.values()]; points.clear(); await (cdp ? send('touchCancel', []) : script('pointercancel', gone)); },
    async rest(spots, ms = 420) { let i = 0; for (const [x, y] of spots) { await h.down(i++, x, y); await h.wait(30); } await h.wait(ms); },
    async lift() { for (const id of [...points.keys()]) await h.up(id); await h.wait(80); },
    async hand(spots) { await h.rest(spots); await h.lift(); await h.phase('play'); await h.sound(); },
    phase: want => page.waitForFunction(want => document.querySelector('.hand-stage')?.dataset.phase === want, want),
    says: async pattern => { const text = await h.text(); assert.match(text, pattern); },
    text: async () => `${await page.locator('.warm-up-prompt > span').first().textContent()} / ${await page.locator('.hand-sub').textContent()}`,
    index: () => page.locator('.warm-up-note.is-done').count(),
    readout: async () => (await page.locator('.touch-readout').textContent()).replaceAll('\u00a0', ' '),
    order: async want => assert.equal((await h.readout()).match(/(?:to right|to bottom) ([123T ]+)/)?.[1].trim(), want),
    async at(label) { const box = await page.locator('.hand-valve').nth(labels.indexOf(label)).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; },
    async hold(...list) { for (const label of list) await h.down(10 + labels.indexOf(label), ...await h.at(label)); },
    let: (...list) => h.up(...list.map(label => 10 + labels.indexOf(label))),
    lands: count => page.waitForFunction(count => document.querySelectorAll('.warm-up-note.is-done').length === count, count),
    async lesson(seen = async () => {}) {
      for (let i = await h.index(); i < 4; i++) {
        const { hold } = lesson.notes[i];
        assert.doesNotMatch(await page.locator('.hand-stage').innerText(), /\bpress\b|\btap\b|space/i, 'nothing to press while playing');
        assert.equal(await page.locator('.hand-first').getByRole('button', { name: /open/i }).count(), 0, 'no Open button');
        await h.sound(); await seen(i);
        await h.let(...h.now.filter(label => !hold.includes(label))); await h.hold(...hold.filter(label => !h.now.includes(label))); h.now = [...hold];
        await h.lands(i + 1);
      }
      await h.let(...h.now); h.now = []; await h.phase('done');
    },
    /** Every settled layout: large targets, on screen, apart, and nothing over the music or the valves. */
    async sound() {
      const found = await page.evaluate(() => {
        const box = node => { const { left, top, right, bottom } = node.getBoundingClientRect(); return { name: node.className || node.textContent, left, top, right, bottom }; };
        const shown = selector => [...document.querySelectorAll(selector)].filter(node => node.checkVisibility({ visibilityProperty: true }) && !node.classList.contains('is-away'));
        const pads = shown('.hand-valve').map((node, i) => ({ ...box(node), name: `valve ${i}` })), paper = shown('.warm-up-paper').map(box), controls = shown('.hand-first button:not(.hand-valve)');
        const parts = [...pads, ...paper, ...[...shown('.hand-words'), ...shown('.hand-stage > .uno'), ...shown('.touch-readout'), ...controls, ...shown('.warm-up-other')].map(box)], problems = [];
        for (const part of parts) if (part.left < -1 || part.top < -1 || part.right > innerWidth + 1 || part.bottom > innerHeight + 1) problems.push(`${part.name} is off the screen`);
        parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1 && !(pads.includes(a) && pads.includes(b))) problems.push(`${a.name} meets ${b.name}`); }));
        pads.forEach((a, i) => { if (a.right - a.left < 47.9) problems.push(`${a.name} is small`); pads.slice(i + 1).forEach(b => { if (Math.hypot(a.left + a.right - b.left - b.right, a.top + a.bottom - b.top - b.bottom) / 2 < 47.9) problems.push(`${a.name} and ${b.name} are close`); }); });
        for (const node of controls) { if (node.getBoundingClientRect().height < 47.5) problems.push(`${node.textContent} is short`); if (node.scrollWidth > node.clientWidth + 1) problems.push(`${node.textContent} is squeezed`); }
        const words = document.querySelector('.hand-words'); if (words.scrollWidth > words.clientWidth + 1) problems.push('the words are cut off');
        for (const { top, bottom } of paper) if (bottom - top < 110) problems.push(`the staff is ${Math.round(bottom - top)} tall`);
        if (document.documentElement.scrollWidth > innerWidth) problems.push('the page scrolls sideways');
        return problems;
      });
      assert.deepEqual(found, []);
    },
  };
  return h;
}
const scene = (name, size, run, options) => { if (`${size} ${name}`.includes(only)) scenes.push(async () => {
  let h;
  try { h = await open(size, options); await run(h); await h.page.context().close(); console.log(`${engine}: ${size} ${name} passed.`); }
  catch (error) { failures.push(error); console.error(`${engine}: ${size} ${name} FAILED. ${error.stack}\n  ${h ? await h.text().catch(() => '') : ''}`); await h?.shot(`FAILED-${size}-${name}`).catch(() => {}); await h?.page.context().close(); }
}); };
const low = { tall: [[110, 640], [195, 610], [280, 635]], wide: [[600, 300], [680, 280], [760, 300]], small: [[90, 520], [170, 495], [250, 515]], fold: [[110, 520], [195, 495], [285, 520]] };
const horn = { tall: [[290, 600], [205, 570], [125, 600], [330, 700]], wide: [[330, 230], [250, 210], [170, 235], [370, 320]], small: [[265, 460], [185, 435], [110, 460], [300, 555]], fold: [[290, 470], [205, 445], [120, 470], [335, 565]] };

// ---- Rest, lift, play
for (const size of ['tall', 'wide', 'small', 'fold']) {
  scene('trumpet', size, async h => {
    assert.equal(await h.page.evaluate(() => document.activeElement.tagName), 'H2');
    assert.equal(await h.page.locator('.warm-up-prompt').getAttribute('role'), 'status');
    assert.equal(await h.page.evaluate(() => localStorage.getItem('tunotes:fingering-warm-up')), 'seen');
    await h.says(/^Rest your three fingers where you want to play\./); assert.ok(await h.page.getByRole('button', { name: 'Skip', exact: true }).isVisible());
    await h.shot(`${size}-1-invite`); await h.rest(low[size]); await h.says(/lift your hand/); await h.shot(`${size}-2-resting`);
    await h.lift(); await h.phase('play'); await h.order('1 2 3'); await h.says(/^Hold 1\./); await h.shot(`${size}-3-play`);
    assert.match(await h.readout(), /Most touches: 3 · Phone cancelled: never · Widest: \d+ px · Guess: bottom edge/);
    await h.lesson(); await h.sound(); await h.shot(`${size}-4-done`);
    await h.tap('Try it without the lights'); await h.says(/Your turn/); await h.lesson(); assert.match(await h.text(), /ready/);
    await h.tap('Start Practice'); await h.page.locator('.hand-first').waitFor({ state: 'detached' });
  });
  scene('horn', size, async h => { await h.rest(horn[size]); await h.shot(`${size}-horn-1-resting`); await h.lift(); await h.phase('play'); await h.sound(); await h.shot(`${size}-horn-2-play`); await h.order('3 2 1 T'); await h.lesson(); }, { instrument: 'horn-f' });
}
for (const instrument of ['euphonium-3', 'tuba-3']) scene(instrument, 'tall', async h => { await h.hand(low.tall); await h.lesson(); await h.sound(); assert.match(await h.page.locator('.warm-up-other').innerText(), /don’t all fit/); await h.shot(`other-${instrument}`); await h.tap('Keep my notes'); await h.page.locator('.hand-first').waitFor({ state: 'detached' }); }, { instrument, ask: true, stored: { 'tunotes:input-method': 'names' } });
scene('horn with the other hand', 'tall', async h => { await h.hand([[110, 600], [195, 570], [280, 600], [60, 700]]); await h.order('T 1 2 3'); assert.match(await h.readout(), /right hand/); }, { instrument: 'horn-f' });
scene('horn, four in a row', 'tall', async h => { await h.hand([[60, 600], [150, 596], [240, 598], [330, 602]]); await h.order('3 2 1 T'); await h.tap('Swap 1 and 3'); await h.order('T 1 2 3'); await h.lesson(); }, { instrument: 'horn-f' });
scene('swap', 'tall', async h => { await h.hand(low.tall); await h.hold('3'); await h.wait(500); await h.says(/Swap 1 and 3/); await h.shot('swap'); await h.let('3'); await h.wait(250); await h.tap('Swap 1 and 3'); await h.order('3 2 1'); await h.lesson(); });

// ---- One finger at a time
const taps = async (h, xs, y = 600) => { for (const x of xs) { await h.down(1, x, y); await h.up(1); await h.wait(40); } };
scene('one at a time', 'tall', async h => { await taps(h, [100]); await h.says(/finger 2/); await h.shot('one-at-a-time'); await taps(h, [190, 280]); await h.phase('play'); await h.sound(); await h.order('1 2 3'); await h.lesson(); });
scene('one finger plays', 'tall', async h => {
  await taps(h, [300, 210, 120]); await h.phase('play'); await h.order('3 2 1');
  await h.hold('1'); await h.lands(1); await h.let('1'); await h.wait(500); await h.tap('One finger'); await h.wait(250);
  for (const label of ['1', '2']) { await h.hold(label); await h.let(label); } await h.lands(2); await h.lands(3); // Open arrives without a press.
  for (const label of ['1', '3']) { await h.hold(label); await h.let(label); } await h.lands(4);
});

// ---- Calm recovery
scene('four fingers', 'tall', async h => { for (const [i, x] of [70, 150, 230, 310].entries()) await h.down(i, x, 600); await h.wait(300); await h.says(/That’s four. Trumpet uses three.*Lift the extra/); await h.shot('four-fingers'); await h.up(3); await h.wait(320); await h.says(/lift your hand/); await h.lift(); await h.phase('play'); await h.order('1 2 3'); });
scene('four lifted together', 'tall', async h => { for (const [i, x] of [70, 150, 230, 310].entries()) await h.down(i, x, 600); await h.wait(100); await h.up(0, 1, 2, 3); await h.wait(400); await h.says(/just your three fingers/); await h.hand(low.tall); await h.order('1 2 3'); });
scene('only two seen', 'tall', async h => { await h.down(0, 100, 600); await h.down(1, 185, 580); await h.wait(1500); await h.says(/Two of three.*Spread/); await h.lift(); await h.says(/Two of three. Tap where/); await h.down(3, 270, 600); await h.up(3); await h.phase('play'); await h.order('1 2 3'); });
scene('stray touch and palm', 'tall', async h => { await h.down(9, 370, 150); for (const [i, p] of low.tall.entries()) await h.down(i, ...p); await h.wait(420); await h.says(/lift your hand/); await h.down(8, 300, 800, 55); await h.wait(60); await h.lift(); await h.phase('play'); await h.sound(); await h.order('1 2 3'); });
scene('palm only', 'tall', async h => { await h.down(8, 200, 700, 55); await h.wait(50); await h.up(8); await h.wait(80); await h.says(/fingertips/); await h.hand(low.tall); });
scene('phone takes over while resting', 'tall', async h => { await h.down(0, 100, 600); await h.down(1, 185, 580); await h.wait(150); await h.cancel(); await h.wait(100); await h.says(/one spot at a time.*Two of three saved/); await h.shot('cancelled'); assert.match(await h.readout(), /cancelled: 1×, last with 2/); await h.down(1, 270, 600); await h.up(1); await h.phase('play'); await h.sound(); });
scene('phone takes over a whole hand', 'tall', async h => { await h.rest(low.tall); await h.cancel(); await h.phase('play'); await h.says(/spots are saved/); await h.lesson(); });
scene('phone takes over while playing', 'tall', async h => { await h.hand(low.tall); await h.hold('1'); await h.wait(100); await h.cancel(); await h.wait(100); await h.says(/^Hold 1.*interrupted/); assert.equal(await h.index(), 0); await h.lesson(); });
scene('back gesture', 'tall', async h => { // A cancel with fingers down is Android's edge swipe. On its own it means leave.
  await h.rest(low.tall); const cancel = () => h.page.evaluate(() => document.querySelector('.hand-first').dispatchEvent(new Event('cancel', { cancelable: true })));
  await cancel(); await h.lift(); await h.phase('play'); await h.wait(1100); await cancel(); await h.page.locator('.hand-first').waitFor({ state: 'detached' });
});

// ---- Awkward places
scene('too close', 'small', async h => { await h.rest([[150, 520], [178, 512], [205, 520]]); await h.lift(); await h.phase('play'); await h.sound(); await h.says(/moved a little/); await h.shot('too-close'); await h.order('1 2 3'); await h.lesson(); });
scene('off the edge', 'tall', async h => { await h.hand([[380, 700], [384, 610], [386, 520]]); assert.match(await h.readout(), /right edge.*top to bottom 3 2 1/); });
scene('bottom corner', 'tall', h => h.hand([[240, 838], [310, 800], [385, 770]]));
scene('diagonal', 'tall', async h => { await h.hand([[190, 640], [215, 560], [290, 505]]); await h.order('3 2 1'); });
for (const size of ['tall', 'wide', 'small', 'fold']) {
  const [w, t] = sizes[size];
  scene('middle', size, async h => { await h.hand([[w / 2 - 85, t / 2 + 10], [w / 2, t / 2 - 12], [w / 2 + 85, t / 2 + 8]]); await h.order('1 2 3'); await h.shot(`${size}-middle`); });
  scene('right side', size, async h => { const x = w * .74, y = t * .56; await h.hand([[x, y + 80], [x - 14, y], [x, y - 80]]); assert.match(await h.readout(), /right edge.*top to bottom 3 2 1/); await h.shot(`${size}-right`); await h.lesson(); });
  scene('left side', size, async h => { const x = w * .26, y = t * .56; await h.hand([[x, y + 80], [x + 14, y], [x, y - 80]]); assert.match(await h.readout(), /left edge.*top to bottom 1 2 3/); });
  scene('top', size, async h => { await h.hand([[110, 110], [195, 95], [280, 110]]); await h.shot(`${size}-top`); });
}

// ---- Moving and turning
scene('turning while playing', 'tall', async h => {
  await h.hand(low.tall); await h.hold('1'); await h.lands(1); await h.let('1'); await h.page.setViewportSize({ width: 844, height: 390 });
  await h.phase('rest'); await h.says(/turned the screen/); await h.shot('turned'); await h.hand(low.wide); assert.equal(await h.index(), 1); await h.says(/Hold 1 and 2/);
  await h.page.setViewportSize({ width: 390, height: 844 }); await h.wait(300); await h.sound(); await h.phase('play');
});
scene('turning while resting', 'tall', async h => { await h.rest(low.tall); await h.page.setViewportSize({ width: 844, height: 390 }); await h.wait(300); await h.says(/turned/); });
scene('Move my hand', 'tall', async h => {
  await h.hand(low.tall); await h.hold('2'); await h.wait(60); const box = await h.page.getByRole('button', { name: 'Move my hand' }).boundingBox();
  await h.down(5, box.x + 20, box.y + 20); await h.up(5); await h.wait(80); await h.phase('play'); await h.let('2'); await h.wait(300); await h.tap('Move my hand'); await h.phase('rest');
  await h.hand([[60, 560], [130, 540], [200, 560]]); await h.says(/^Hold 1/);
});
scene('resting somewhere else', 'tall', async h => { await h.hand([[60, 780], [140, 760], [220, 780]]); await h.rest([[110, 560], [195, 540], [280, 560]], 850); await h.says(/lift your hand/); await h.lift(); await h.phase('play'); assert.ok((await h.at('1'))[1] < 600); });
scene('playing never moves the valves', 'tall', async h => { await h.hand(low.tall); await h.hold('1', '2', '3'); await h.wait(1000); await h.phase('play'); });
scene('Place them for me', 'tall', async h => { await h.tap('Place them for me'); await h.phase('play'); await h.sound(); await h.lesson(); });
scene('ordinary motion', 'small', async h => { await h.hand(low.small).catch(() => {}); await h.wait(700); await h.sound(); await h.lesson(); }, { reducedMotion: 'no-preference', query: '' });

// ---- Without touch
const keys = { 1: 'j', 2: 'k', 3: 'l' };
scene('keys', 'keys', async h => {
  await h.phase('play'); await h.sound(); await h.says(/^Hold 1\. \/ .*J, K, L or click/); await h.shot('keys-1'); let now = [];
  for (const [i, { hold }] of h.plan.notes.entries()) { for (const l of now.filter(l => !hold.includes(l))) await h.page.keyboard.up(keys[l]); for (const l of hold.filter(l => !now.includes(l))) await h.page.keyboard.down(keys[l]); now = hold; await h.lands(i + 1); await h.sound(); }
  for (const l of now) await h.page.keyboard.up(keys[l]); await h.phase('done'); await h.sound(); await h.shot('keys-2-done');
});
scene('mouse', 'keys', async h => { const click = async l => h.page.mouse.click(...await h.at(l)); await h.phase('play'); await click('1'); await h.lands(1); await click('2'); await h.lands(3); await click('2'); await h.wait(500); await h.says(/Lift 2/); await click('2'); await click('1'); await click('3'); await h.lands(4); });
scene('Escape is Skip', 'keys', async h => { await h.phase('play'); await h.page.keyboard.press('Escape'); await h.page.locator('.hand-first').waitFor({ state: 'detached' }); });
scene('horn keys', 'keys', async h => { await h.phase('play'); await h.sound(); await h.shot('keys-horn'); }, { instrument: 'horn-f' });

// ---- Into Practice, and the test readout
const intoPractice = async h => {
  await h.tap('Skip'); await h.page.locator('.practice-play:visible, .preview-start:visible').first().waitFor();
  if (await h.page.locator('.preview-start').isVisible()) await h.page.locator('.preview-start').click();
  await h.page.locator('.practice-view[data-screen="playing"] .practice-play .fingering-valve').first().waitFor(); await h.wait(300);
  const boxes = await h.page.locator('.practice-play .fingering-valve').evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }));
  return boxes;
};
for (const [instrument, hands] of [['trumpet-bb', { ...low, 'wide left': [[90, 300], [170, 280], [250, 300]] }], ['horn-f', horn]]) for (const [where, spots] of Object.entries(hands)) scene(`carries into Practice from ${where} on ${instrument}`, where.split(' ')[0], async h => {
  await h.hand(spots); const names = h.plan.chart.fingers.map(finger => finger.label), before = []; for (const name of names) before.push(await h.at(name));
  await h.hold('1'); await h.lands(1); await h.let('1'); await h.wait(250);
  const valves = await intoPractice(h); await h.shot(`practice-${where}-${instrument}`);
  const off = valves.map(([x, y], i) => Math.round(Math.hypot(x - before[i][0], y - before[i][1]))); console.log(`  ${where} ${instrument}: Practice valves are ${off.join(', ')} px from the warm-up's.`);
  assert.equal((await fits(h.page)).length, 1); assert.ok(Math.max(...off) <= 52, `${off}`);
  const [panel, staff] = await Promise.all(['.staff-panel', '.staff-panel .staff'].map(part => h.page.locator(part).first().boundingBox()));
  // A horn hand on a sideways phone takes half the screen. Practice then uses its smallest staff.
  assert.ok(panel.height >= (where === 'wide' && instrument === 'horn-f' ? 75 : 100) && staff.y >= panel.y - 1 && staff.y + staff.height <= panel.y + panel.height + 1, `the music is cut off: ${JSON.stringify([panel, staff])}`);
}, { instrument });
const own = JSON.stringify({ edge: 'bottom', size: 60, pitch: 80, reach: 60, along: 40, flip: false }), ownKey = 'tunotes:hand-fit:v1:trumpet-bb:3:portrait:touch:regular';
scene('keeps the student’s own Fit to my hand', 'tall', async h => { await h.hand(low.tall); await h.hold('1'); await h.lands(1); await h.let('1'); await h.wait(250); await h.tap('Skip'); await h.page.locator('#notes-practice .start-split-main').click(); await h.page.locator('.practice-play:visible, .preview-start:visible').first().waitFor(); if (await h.page.locator('.preview-start').isVisible()) await h.page.locator('.preview-start').click(); await h.page.locator('.practice-play .fingering-valve').first().waitFor(); await h.wait(300); assert.deepEqual(await fits(h.page), [[ownKey, own]]); }, { ask: true, stored: { [ownKey]: own } });
scene('Skip without playing leaves Practice alone', 'tall', async h => { await h.hand(low.tall); await h.wait(250); await intoPractice(h); assert.deepEqual(await fits(h.page), []); });
scene('no readout without the address', 'tall', async h => { assert.equal(await h.page.locator('.touch-readout').count(), 0); await h.shot('plain-1-invite'); await h.hand(low.tall); await h.shot('plain-2-play'); }, { query: '' });
scene('works beside ?tug', 'tall', async h => { assert.equal(await h.page.locator('.touch-readout').count(), 1); await h.hand(low.tall); await h.lesson(); }, { query: '?tug&touches' });

// ---- Every size and theme
for (const { id, viewport: { width, height } } of viewportProfiles) for (const instrument of ['trumpet-bb', 'horn-f']) scene(`size ${id} ${instrument}`, 'any', async h => {
  const x = width / 2, y = height * .74, gap = Math.min(85, width * .22), three = [[x - gap, y], [x, y - 22], [x + gap, y - 4]];
  await h.shot(`size-${id}-${instrument}-1-invite`); await h.hand(instrument === 'horn-f' ? [...three.reverse(), [x + gap + 34, Math.min(height - 20, y + 74)]] : three); await h.shot(`size-${id}-${instrument}-2-play`);
  await h.lesson(); await h.sound(); await h.shot(`size-${id}-${instrument}-3-done`);
}, { instrument, viewport: [width, height], query: '' });
for (const theme of ['sunny', 'under', 'wonderland', 'classic']) scene(`theme ${theme}`, 'tall', async h => { await h.rest(low.tall); await h.shot(`theme-${theme}-1`); await h.lift(); await h.phase('play'); await h.hold('2'); await h.wait(500); await h.shot(`theme-${theme}-2`); await h.let('2'); }, { query: `?theme=${theme}` });

try {
  const total = scenes.length;
  // Each has its own browser context, so several can play at once.
  await Promise.all(Array.from({ length: 6 }, async () => { while (scenes.length) await scenes.shift()(); }));
  console.log(`${engine}: ${total - failures.length} of ${total} scenes passed.`);
  assert.deepEqual(errors, []);
  if (failures.length) throw failures[0];
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
