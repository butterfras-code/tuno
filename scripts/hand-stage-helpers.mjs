import assert from 'node:assert/strict';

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
  const dialog = page.getByRole('dialog', { name: 'Move my hand', exact: true });
  if (!await dialog.count()) await page.locator('.fingering-panel:visible').getByRole('button', { name: 'Move my hand', exact: true }).click();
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
