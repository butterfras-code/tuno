import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { verifySurface } from './board-geometry.mjs';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { fit, near, steady } from './tuner-measure.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';

// Show & Tail runs the Tuner's own stage. It must stay exact and uncovered from the smallest panel to a projector.
const engine = process.env.TUNO_BROWSER || 'chromium', out = process.env.BOARD_CAPTURE || `dist/validation/board-tuner-${engine}`;
await mkdir(out, { recursive: true });
const host = await hostBuild(), browser = await { chromium, firefox }[engine].launch();
const only = process.argv.slice(2);

async function scenario(id, options, run) {
  if (only.length && !only.includes(id)) return;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', ...options }), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.deny) throw new DOMException('denied', 'NotAllowedError');
      const audio = new AudioContext(), tone = audio.createOscillator(), level = audio.createGain(), sink = audio.createMediaStreamDestination();
      tone.connect(level).connect(sink); tone.start(); level.gain.value = 0;
      await audio.resume();
      window.hear = cents => { level.gain.value = cents === null ? 0 : .6; if (cents !== null) tone.frequency.value = 440 * 2 ** (cents / 1200); };
      window.track = sink.stream.getAudioTracks()[0];
      return sink.stream;
    };
  });
  try {
    await page.goto(new URL('/board/?theme=sunny', host.url).href);
    await page.locator('main:not([inert]) .dock').waitFor();
    await page.getByRole('button', { name: 'Tuner', exact: true }).click();
    await page.locator('.tuner-stage[data-layout]').waitFor();
    await run(page, tools(page));
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (error) {
    await page.screenshot({ path: `${out}/failed-${id}.png` });
    throw error;
  } finally { await page.close(); }
}
const tools = page => {
  const panel = page.locator('[data-kind=tuner]'), stage = panel.locator('.tuner-stage');
  const settle = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
  return {
    panel, stage, settle,
    press: name => page.getByRole('button', { name, exact: true }).click(),
    // The panel's own tools appear when it is pointed at.
    async frame(name) { await panel.hover({ position: { x: 100, y: 60 } }); await page.getByRole('button', { name, exact: true }).click(); await settle(); },
    async set(name, value) { await panel.hover({ position: { x: 100, y: 60 } }); await page.getByLabel(name, { exact: true }).selectOption(value); if (name === 'View') await page.locator(`.tuner-stage[data-view=${value}]`).waitFor(); await settle(); },
    async pick(id) { await panel.hover({ position: { x: 100, y: 60 } }); await panel.locator('.choose-buddy').click(); await panel.locator(`.pick[data-id=${id}]`).click(); await settle(); },
    async start() { await page.getByRole('button', { name: 'Start mic', exact: true }).click(); await page.waitForFunction(() => window.hear); },
    async size(w, h) { await panel.evaluate((node, [w, h]) => { node.style.width = w + 'px'; node.style.height = h + 'px'; }, [w, h]); await settle(); },
    async hear(cents) {
      await page.evaluate(cents => window.hear(cents), cents);
      if (cents === null) return page.waitForFunction(() => document.querySelector('.pitch-note').textContent === '—');
      // A drag can land on the very cent that is played. The stage says so in words, without a number.
      const target = Number(await page.locator('.tuner-target').getAttribute('aria-valuenow')), shown = Math.abs(cents - target);
      await page.waitForFunction(shown => { const text = document.querySelector('.pitch-cents').textContent.replace(/[+−]/, ''); if (document.querySelector('.pitch-unit').textContent === 'On target') return shown <= 1; return text !== '' && Math.abs(Number(text) - shown) <= 1; }, shown);
      await page.waitForTimeout(250);
    },
  };
};
const exact = async (page, cents, target, label) => {
  const seen = await steady(page, cents - target, label), slack = 1.6;
  near(seen.target, target, slack, `${label}: house`);
  near(seen.pitch, cents, slack + 1, `${label}: marker`);
  if (seen.needle !== null) near(seen.needle, cents, slack + 1, `${label}: needle`);
  near(seen.enter[0], target - 18, slack, `${label}: in tune starts`); near(seen.enter[1], target + 18, slack, `${label}: in tune ends`);
  near(seen.stay[0], Math.max(-51, target - 25), slack, `${label}: kept from`); near(seen.stay[1], target + 25, slack, `${label}: kept to`);
  return seen;
};

const sizes = [[260, 212], [382, 340], [340, 600], [600, 240], [640, 340], [900, 420], [1340, 560], [3780, 1850]];
// Firefox sends every page's mouse to a captured drag, so this one runs alone.
await scenario('target', {}, async (page, { start, hear, press, frame, settle, set }) => {
  await start();
  for (const enlarge of [false, true]) {
    if (enlarge) await frame('Enlarge');
    for (const view of ['dial', 'trail']) {
      await set('View', view);
      // Drag from the house to a real tick, however much the stage is scaled.
      const place = await page.locator('.tuner-target').boundingBox(), aim = 25;
      const tick = await page.locator(`.tuner-tick[data-cents="${aim}"]`).boundingBox(), zero = await page.locator('.tuner-tick[data-cents="0"]').boundingBox();
      const x = place.x + place.width / 2, y = place.y + place.height / 2, middle = box => [box.x + box.width / 2, box.y + box.height / 2];
      const [a, b] = [middle(zero), middle(tick)];
      await page.mouse.move(x, y); await page.mouse.down();
      if (view === 'trail') await page.mouse.move(x, y + b[1] - a[1], { steps: 8 });
      else {
        // The house rides just outside the scale, on the same angle as the tick.
        const [l, r] = [middle(await page.locator('.tuner-tick[data-cents="-50"]').boundingBox()), middle(await page.locator('.tuner-tick[data-cents="50"]').boundingBox())];
        const half = (r[0] - l[0]) / 2, drop = r[1] - a[1], radius = (half * half + drop * drop) / 2 / drop, center = [a[0], a[1] + radius], grow = (center[1] - y) / radius;
        await page.mouse.move(center[0] + (b[0] - center[0]) * grow, center[1] + (b[1] - center[1]) * grow, { steps: 8 });
      }
      await page.mouse.up(); await settle();
      near(Number(await page.locator('.tuner-target').getAttribute('aria-valuenow')), aim, 1.5, `${view} dragged to 25${enlarge ? ', enlarged' : ''}`);
      await hear(24);
      assert.equal((await steady(page, 24 - Number(await page.locator('.tuner-target').getAttribute('aria-valuenow')), `${view} at 24`)).tuned, 'true');
      await page.locator('.tuner-reset').click();
      assert.equal(await page.locator('.tuner-target').getAttribute('aria-valuenow'), '0');
      await hear(-32);
    }
  }
  await frame('Restore size');
  // Putting the panel away ends the visit: the microphone stops and the target goes home.
  await page.locator('.tuner-target').press('PageUp');
  await press('Tuner');
  assert.equal(await page.evaluate(() => window.track.readyState), 'ended');
  await press('Tuner');
  assert.equal(await page.locator('.tuner-target').getAttribute('aria-valuenow'), '0');
  await page.getByRole('button', { name: 'Start mic', exact: true }).waitFor();
});

await Promise.all([...['dial', 'trail'].map(view => scenario(`sizes-${view}`, { viewport: { width: 3840, height: 2160 } }, async (page, { set, start, size, hear }) => {
  await set('View', view);
  const problems = [];
  for (const [w, h] of sizes) { await size(w, h); problems.push(...await fit(page, `${view} ${w}x${h} asleep`)); }
  await start();
  for (const target of [0, -20]) {
    await page.locator('.tuner-target').focus();
    for (let i = 0; i < -target / 5; i++) await page.keyboard.press('PageDown');
    for (const cents of [-32, target + 4]) {
      await hear(cents);
      let seen;
      for (const [w, h] of sizes) {
        await size(w, h);
        const label = `${view} ${w}x${h} at ${cents}, target ${target}`;
        seen = await exact(page, cents, target, label);
        problems.push(...await fit(page, label));
        // The words have to be readable from a seat, so nothing shrinks away with the panel.
        const text = await page.locator('.pitch-feedback').evaluate(node => parseFloat(getComputedStyle(node).fontSize) * node.getBoundingClientRect().width / node.offsetWidth);
        if (text < 12) problems.push(`${label}: hint is ${text.toFixed(1)}px`);
      }
      assert.equal(seen.tuned, String(cents !== -32 || target === -20));
    }
  }
  assert.deepEqual(problems, []);
})),

scenario('choices', {}, async (page, { set, start, hear, panel, press, pick }) => {
  await start();
  await hear(null);
  const options = await panel.locator('.pick').evaluateAll(list => list.map(pick => pick.dataset.id));
  for (const buddy of options.filter(id => id !== 'off')) {
    await pick(buddy); await page.waitForTimeout(120);
    const drawn = await page.locator('.tuner-friend .pitch-dog > *').evaluateAll(list => list.filter(node => node.checkVisibility()).length);
    assert.equal(drawn, 1, `${buddy} is drawn once`);
    assert.equal(await page.locator('.tuner-friend .pitch-dog').count(), 1);
  }
  await pick('off');
  assert(await page.locator('.tuner-friend').isHidden());
  assert.equal(await page.evaluate(() => window.track.readyState), 'live', 'choosing a buddy leaves the microphone on');
  await set('View', 'trail');
  await page.waitForTimeout(900);
  await page.reload();
  await page.locator('.tuner-stage[data-view=trail]').waitFor();
  assert.equal(await panel.locator('.choose-buddy').getAttribute('data-id'), 'off');
  await page.getByRole('button', { name: 'Start mic', exact: true }).waitFor();
  // A refused microphone is explained on the panel, clear of the way to try again.
  await page.evaluate(() => { window.deny = true; });
  await press('Start mic');
  await panel.getByText(/Mic off · Microphone permission denied/).waitFor();
  assert.deepEqual(await fit(page, 'refused'), []);
  await page.evaluate(() => { window.deny = false; });
  await start();
  await press('Stop mic');
  assert.equal(await page.evaluate(() => window.track.readyState), 'ended');
}),

scenario('contrast', { forcedColors: 'active', colorScheme: 'dark' }, async (page, { start, hear, panel }) => {
  await start(); await hear(4);
  const [label, words] = await panel.evaluate(node => [getComputedStyle(node.querySelector('.tuner-back text:not(.tuner-on-face)')).fill, getComputedStyle(node.querySelector('.pitch-feedback')).color]);
  assert.equal(label, words, 'the scale is written in the player’s own text color');
}),

scenario('screens', {}, async (page, { start, hear, frame }) => {
  await start(); await hear(4);
  for (const { id, viewport } of [...primaryViewports, { id: 'panel', viewport: { width: 3840, height: 2160 } }]) {
    await page.setViewportSize(viewport); await page.waitForTimeout(350);
    await verifySurface(page, id);
    assert.deepEqual(await fit(page, id), []);
    await frame('Enlarge'); await page.waitForTimeout(150);
    assert.deepEqual(await fit(page, id + ' enlarged'), []);
    await reviewScreenshot(page, { path: `${out}/${id}.png` });
    await frame('Restore size');
  }
})]).finally(async () => {
  await browser.close();
  await host.close();
});
