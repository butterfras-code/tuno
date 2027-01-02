import assert from 'node:assert/strict';
import { choosePreset } from './notes-setup-helpers.mjs';
import { warmUpLesson } from '../src/apps/tunotes/engine/fingering-warm-up.ts';
import { reviewScreenshot } from './verification-screenshots.mjs';

export const handSizes = { tall: [390, 844], wide: [844, 390], small: [360, 640], fold: [400, 650], keys: [1366, 650] };
export const handFits = page => page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('tunotes:hand-fit:')));
/** Fingers, by number. The page is asked only what a student could see. */
export async function hand(page, lesson, touch, engine, output) {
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
    shot: (name, options = { path: `${output}/${name}.png` }) => /^fail/i.test(name) ? page.screenshot(options) : reviewScreenshot(page, options),
    tap: name => page.locator('.hand-first').getByRole('button', { name, exact: true }).click(),
    async down(id, x, y, radius = 12) { const point = { id, x, y, radiusX: radius, radiusY: radius }; points.set(id, point); await (cdp ? send('touchStart', [...points.values()]) : script('pointerdown', [point])); },
    /** Several fingers in one movement. One message each can be a third of a second apart on a busy computer, which is a slower hand. */
    async land(spots) {
      const fingers = spots.map(([x, y], id) => ({ id, x, y, radiusX: 12, radiusY: 12 }));
      for (const point of fingers) points.set(point.id, point);
      await (cdp ? send('touchStart', [...points.values()]) : script('pointerdown', fingers));
    },
    async up(...ids) { const gone = ids.map(id => points.get(id)).filter(Boolean); for (const id of ids) points.delete(id); if (gone.length) await (cdp ? send('touchEnd', points.size ? gone : []) : script('pointerup', gone)); },
    async cancel() { const gone = [...points.values()]; points.clear(); await (cdp ? send('touchCancel', []) : script('pointercancel', gone)); },
    async rest(spots, ms = 420) { let i = 0; for (const [x, y] of spots) { await h.down(i++, x, y); await h.wait(30); } await h.wait(ms); },
    async lift() { for (const id of [...points.keys()]) await h.up(id); await h.wait(80); },
    async hand(spots) { await h.rest(spots); await h.lift(); await h.phase('play'); await h.sound(); },
    phase: want => page.waitForFunction(want => document.querySelector('.hand-stage')?.dataset.phase === want, want),
    says: async pattern => { const text = await h.text(); assert.match(text, pattern); },
    text: async () => `${await page.locator('.hand-prompt > span').first().textContent()} / ${await page.locator('.hand-sub').textContent()}`,
    index: () => page.locator('.warm-up-note.is-done').count(),
    readout: async () => (await page.locator('.touch-readout').textContent()).replaceAll('\u00a0', ' '),
    order: async want => assert.equal((await h.readout()).match(/(?:to right|to bottom) ([1234T ]+)/)?.[1].trim(), want),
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
        const parts = [...pads, ...paper, ...[...shown('.hand-words'), ...shown('.hand-companion'), ...shown('.touch-readout'), ...controls, ...shown('.warm-up-other')].map(box)], problems = [];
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

/** The same setup without a hand: sides, order and sizes, for a mouse, a keyboard or one finger. */
export async function adjustHand(page, { side, reverse = false, sliders = [], reset = false, leave = 'Done', during = async () => {} } = {}) {
  const dialog = page.getByRole('dialog', { name: /^(Fit my|Rest your) hand$/ });
  if (!await dialog.count()) await page.locator('.fingering-panel:visible').getByRole('button', { name: 'Fit my hand', exact: true }).click();
  const click = name => dialog.getByRole('button', { name, exact: true }).filter({ visible: true }).click();
  await dialog.locator('.hand-stage').waitFor();
  if (await dialog.locator('.hand-stage').getAttribute('data-phase') === 'rest') await click('Place them for me');
  await click('Adjust size and spacing');
  if (reset) await click('Reset to automatic');
  if (side) await click(side[0].toUpperCase() + side.slice(1));
  if (reverse) await click('Reverse order');
  for (const [name, key] of sliders) await dialog.getByRole('slider', { name }).press(key);
  await during(dialog);
  await click(leave); if (leave !== 'Back') await dialog.waitFor({ state: 'detached' });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/** Fingers across the bottom, or down a side. The thumb of a horn hand sits below its index finger. */
export function spots(instrument, [w, h], where = 'bottom') {
  const count = ['trumpet-bb', 'horn-f'].includes(instrument) ? 3 : 4, gap = Math.min(82, (Math.min(w, 1000) - 100) / count), rise = [0, -18, -16, 6];
  if (where === 'bottom') {
    const middle = w > h ? w * .68 : w / 2, list = Array.from({ length: count }, (_, i) => [middle + (i - (count - 1) / 2) * gap, h * .76 + rise[i]]);
    return instrument === 'horn-f' ? [...list.reverse(), [list[0][0] + 30, Math.min(h - 26, h * .76 + 78)]] : list;
  }
  const step = Math.min(80, (h - 130) / count), x = i => where === 'right' ? w - 74 + rise[i] : 74 - rise[i];
  const list = Array.from({ length: count }, (_, i) => [x(i), h * .56 + (i - (count - 1) / 2) * step]);
  // A left hand's index finger and thumb are at the top on the right side, and at the bottom on the left.
  if (instrument === 'horn-f') return where === 'right' ? [...list, [w - 30, list[0][1] - 62]] : [...list.reverse(), [30, list[0][1] + 62]];
  return list;
}
/** A fresh page with a hand, for any activity with fingering pads. `stored` replaces what the browser remembers. */
export function handPage({ browser, host, engine, output, errors, sizes }) {
return async function open(size, { instrument = 'trumpet-bb', touch = size !== 'keys' && size !== 'class', path = '/notes/', stored = {}, empty = false } = {}) {
  const [width, height] = sizes[size];
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, ...(touch && engine === 'chromium' ? { isMobile: true } : {}), reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(8000); page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(stored => { if (!sessionStorage.ready) { sessionStorage.ready = '1'; for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value); } },
    { ...(empty ? {} : { 'tunotes:input-method': 'instrument', 'tunotes:input-instrument': instrument, 'tunotes:fingering-tip-dismissed': 'true' }), ...stored });
  await page.goto(new URL(path, host.url).href);
  const h = await hand(page, warmUpLesson(instrument), touch, engine, output);
  h.size = sizes[size]; h.instrument = instrument;
  h.choose = async () => { // Notes this instrument can finger.
    if (['trumpet-bb', 'horn-f'].includes(instrument)) return empty ? chooseInput() : undefined;
    const strings = instrument === 'violin', id = `${strings ? 'violin' : 'euphonium'}-starter`;
    if (!path.includes('game=')) { await choosePreset(page, id); return chooseInput(); }
    const relay = path.includes('hot-dog'); await page.getByRole('button', { name: relay ? 'Choose Notes for all' : 'Choose notes', exact: true }).click();
    const editor = page.getByRole('dialog', { name: 'Choose Notes for All' }); if (relay) await editor.getByRole('button', { name: 'Choose range', exact: true }).click();
    const picker = page.locator('.range-picker-dialog[open]');
    await picker.getByRole('button', { name: `${strings ? 'Orchestra' : 'Band'} instruments`, exact: true }).click();
    await picker.getByRole('button', { name: strings ? 'Violin' : 'Euphonium (bass clef)', exact: true }).click();
    await picker.locator(`[data-preset-id="${id}"]`).click();
    if (path.includes('yard')) await picker.getByRole('button', { name: 'Keep this range', exact: true }).click();
    if (relay) await editor.getByRole('button', { name: 'Use notes', exact: true }).click();
    await chooseInput();
  };
  const chooseInput = async () => {
    await page.getByRole('button', { name: /^Input method:/ }).filter({ visible: true }).click(); const input = page.getByRole('dialog', { name: 'Answer with' });
    await input.locator('[data-input-tile="instrument"]').click(); await input.locator(`[data-instrument="${instrument}"]`).click(); await input.getByRole('button', { name: 'Close input options' }).click();
  };
  h.frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  h.move = async () => { await page.locator('.fingering-panel:visible').getByRole('button', { name: 'Fit my hand', exact: true }).click(); await page.locator('.hand-first').waitFor(); await h.wait(200); };
  h.done = async (label = 'Done') => { await h.tap(label); await page.locator('.hand-first').waitFor({ state: 'detached' }); await h.frames(); };
  h.pads = selector => page.locator(selector).evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width]; }));
  h.valves = () => h.pads('.fingering-panel:not([hidden]) .fingering-valve');
  h.place = async (where = 'bottom') => { await h.move(); await h.phase('rest'); await h.hand(spots(instrument, h.size, where)); await h.says(/^Try your/); return h.pads('.hand-valve'); };
  /** The pads as they are in the activity: large enough, on screen, apart, touchable, and over nothing else. */
  h.fits = async (over = []) => {
    const problems = await page.evaluate(over => {
      const root = document.querySelector('.fingering-panel:not([hidden]) .fingering-input'), pads = [...root.querySelectorAll('.fingering-valve')], out = [];
      const boxes = pads.map(node => node.getBoundingClientRect()), others = over.flatMap(selector => [...document.querySelectorAll(selector)]).filter(node => node.checkVisibility({ visibilityProperty: true })).map(node => [node.className || node.textContent, node.getBoundingClientRect()]);
      boxes.forEach((a, i) => {
        if (a.width < 47.9) out.push(`pad ${i} is ${a.width}`);
        if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(`pad ${i} is off the screen`);
        if (!document.elementFromPoint((a.left + a.right) / 2, (a.top + a.bottom) / 2)?.closest('.fingering-valve')) out.push(`pad ${i} is covered`);
        for (const [name, b] of [...boxes.slice(i + 1).map((b, j) => [`pad ${i + j + 1}`, b]), ...others]) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push(`pad ${i} covers ${name}`);
      });
      return out;
    }, over);
    assert.deepEqual(problems, []);
  };
  return h;
}
}
