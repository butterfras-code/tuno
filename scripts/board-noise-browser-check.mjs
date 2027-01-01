import { savesPictures } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { pressTool } from './board-press.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

// Show & Tail's noise meter, with a made-up room in place of the microphone. The page clock runs ahead, so minutes of
// quiet take moments: it jumps in steps the meter accepts, without drawing every frame between. BOARD_CAPTURE names a folder for screenshots, and arguments pick scenarios.
const engine = process.env.TUNO_BROWSER || 'chromium', out = process.env.BOARD_CAPTURE || `dist/validation/board-noise-${engine}`;
await mkdir(out, { recursive: true });
const host = await hostBuild(), browser = await { chromium, firefox }[engine].launch();
const only = process.argv.slice(2);
const pictures = savesPictures() || Boolean(process.env.BOARD_CAPTURE);
const QUIET = 0.002, LOUD = 0.025, SHOUT = 0.45;

async function scenario(id, options, run) {
  if (only.length && !only.includes(id)) return;
  const { live, theme = 'sunny', ...rest } = options;
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, ...rest }), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => { if (/changed shape|no data-drawing/.test(m.text())) errors.push(m.text()); });
  if (!live) await page.clock.install();
  await page.addInitScript((start) => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.deny) throw new DOMException('denied', 'NotAllowedError');
      const audio = new AudioContext(), size = audio.sampleRate * 2, noise = audio.createBuffer(1, size, audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.sqrt(3);
      const source = audio.createBufferSource(), level = audio.createGain(), sink = audio.createMediaStreamDestination();
      source.buffer = noise; source.loop = true; level.gain.value = window.first ?? start;
      source.connect(level).connect(sink); source.start(); await audio.resume();
      window.room = (rms) => { level.gain.value = rms; };
      window.track = sink.stream.getAudioTracks()[0];
      return sink.stream;
    };
  }, QUIET);
  const panel = page.locator('[data-kind=noise]');
  const tools = {
    panel,
    press: (name) => page.getByRole('button', { name, exact: true }).click(),
    here: () => panel.locator('.noise-buddy:not([data-leaving])').count(),
    words: () => panel.locator('.noise-words').textContent(),
    level: async () => Number(await panel.locator('.noise-level').textContent()),
    shot: async (name, scene = id) => { if (pictures) await page.screenshot({ path: `${out}/${scene}-${name}.png` }); },
    // A real pause lets the analyser hear the new level before the page's clock runs on.
    async room(rms) { await page.evaluate((v) => window.room(v), rms); await page.waitForTimeout(220); },
    async pass(ms) { for (let t = 0; t < ms; t += 200) await page.clock.fastForward(Math.min(200, ms - t)); },
    async start() { await tools.press('Start listening'); await page.waitForFunction(() => window.room); await panel.getByRole('button', { name: 'Stop listening', includeHidden: true }).waitFor({ state: 'attached' }); await page.waitForTimeout(220); },
    async wait(value) { await panel.hover({ position: { x: 100, y: 60 } }); await page.getByLabel('Quiet for each buddy').selectOption(String(value)); },
  };
  try {
    await page.goto(new URL('/board/?theme=' + theme, host.url).href);
    await page.locator('main:not([inert]) .dock').waitFor();
    await pressTool(page, 'Noise meter');
    await panel.waitFor();
    await run(page, tools);
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (error) {
    await page.screenshot({ path: `${out}/failed-${id}.png` });
    throw error;
  } finally { await page.close(); }
}

await scenario('quiet', {}, async (page, { panel, wait, here, room, pass, start, press, level, words, shot }) => {
  await wait(15);
  assert.equal(await here(), 0);
  await start();
  await pass(1000);
  assert((await level()) < 30, 'a quiet room reads low');
  await pass(2500);
  assert.equal(await here(), 1, 'the first arrives at once');
  await pass(9000);
  assert.equal(await here(), 1);
  await pass(6500);
  assert.equal(await here(), 2, 'each wait brings another');
  await pass(63000);
  assert.equal(await here(), 6, 'all six places');
  await shot('six');
  // One cough changes nothing.
  await room(SHOUT); await pass(200); await room(QUIET); await pass(3000);
  assert.equal(await here(), 6, 'nobody left for a cough');
  await room(LOUD); await pass(1600);
  assert((await level()) > 45);
  assert.equal(await words(), 'Softer, please');
  await pass(2200);
  assert.match(await words(), /slips? away/);
  await room(SHOUT); await pass(30000);
  assert.equal(await level(), 100);
  assert.equal(await here(), 0, 'even the last visitor can leave');
  assert.match(await panel.locator('.noise-detail').textContent(), /Two quiet seconds/);
  await room(QUIET); await pass(20000);
  assert.equal(await here(), 2, 'and the others come back');
  await panel.hover({ position: { x: 100, y: 60 } }); await press('Start over');
  assert.equal(await here(), 0);
});

await scenario('mic', {}, async (page, { panel, here, pass, press, words }) => {
  await page.evaluate(() => { window.deny = true; });
  await press('Start listening');
  await panel.locator('.noise-detail', { hasText: 'permission denied' }).waitFor();
  // A muted microphone earns nothing.
  await page.evaluate(() => { window.deny = false; window.first = 0; });
  await press('Start listening');
  await page.waitForFunction(() => window.track);
  await pass(20000);
  assert.equal(await words(), 'No sound yet');
  assert.equal(await here(), 0);
  // Putting the meter away stops the microphone.
  await press('Noise meter');
  assert.equal(await page.evaluate(() => window.track.readyState), 'ended');
});

await scenario('own-sounds', {}, async (page, { wait, here, room, pass, start, press, words }) => {
  await wait(15); await start(); await pass(19000);
  assert.equal(await here(), 2);
  await press('Metronome');
  await page.locator('[data-kind=metronome]').getByRole('button', { name: 'Start', exact: true }).click();
  await room(SHOUT); await pass(9000);
  assert.equal(await words(), 'Not counting');
  assert.equal(await here(), 2, 'the metronome sends nobody away');
});

await scenario('settings', {}, async (page, { panel, wait, pass, start, here, level }) => {
  const line = page.getByLabel('Quiet line');
  await line.focus(); await line.press('Home'); await line.press('ArrowRight');
  await wait(15);
  await page.waitForTimeout(50); await pass(2000);
  await page.reload(); await panel.waitFor();
  assert.equal(await line.inputValue(), '6'); assert.equal(await page.getByLabel('Quiet for each buddy').inputValue(), '15');
  await start(); await pass(20000);
  assert((await level()) > 6);
  assert.equal(await here(), 0, 'a line this low makes a still room loud');
});

await scenario('reduced', { reducedMotion: 'reduce' }, async (page, { wait, pass, start, here, room }) => {
  await wait(15); await start(); await pass(40000);
  assert.equal(await here(), 3);
  await pass(42000);
  assert.equal(await here(), 6);
  assert.equal(await page.locator('.noise-walk').count(), 0, 'nobody walks');
  await room(SHOUT); await pass(850);
  const rows = await page.locator('.noise-buddy').evaluateAll(nodes => nodes.map(n => {
    const pair = n.dataset.id === 'Squirrels';
    const faces = [...n.querySelectorAll(pair ? '[data-part="head"]' : '[id$="-head"]')]
      .filter(e => !e.id.includes('toy') && e.getBoundingClientRect().width)
      .map(e => e.getBoundingClientRect().toJSON());
    return { z: Number(getComputedStyle(n).zIndex), bed: n.getBoundingClientRect().bottom, pair, faces };
  }));
  for (const [i, row] of rows.entries()) {
    if ([1, 2, 5].includes(i)) assert(row.z < rows[0].z && row.bed < rows[0].bed, 'back row sits higher and behind');
    assert.equal(row.faces.length, row.pair ? 2 : 1, 'everyone looks up');
  }
  const faces = rows.flatMap(row => row.faces);
  assert.equal(faces.length, 7);
  // The two squirrel heads share one drawing, including the space between them.
  // Check both against every other visitor.
  for (const [i, row] of rows.entries())
    for (const face of row.faces)
      for (const other of rows.slice(0, i).flatMap(r => r.faces))
        assert(face.right < other.left || other.right < face.left, 'each face has room');
  await pass(10000);
  assert.equal(await here(), 0);
});

await scenario('classic', { theme: 'classic' }, async (page, { wait, pass, start, here, shot }) => {
  await wait(15); await start(); await pass(82000);
  assert.equal(await here(), 6);
  if (pictures) { await page.waitForTimeout(1200); await shot('six'); }
});

// Growing six visitors needs 410 meter ticks. Keep one live microphone
// for each board layout and measure the whole group before and after Enlarge.
for (const touch of [false, true]) {
  const group = primaryViewports.filter(p => p.hasTouch === touch && (!only.length || only.includes('fit-' + p.id)));
  if (!group.length) continue;
  const first = group[0];
  await scenario('fit-' + first.id, { viewport: first.viewport }, async (page, { panel, wait, pass, start, shot, here }) => {
    await wait(15); await start(); await pass(82000); await page.waitForTimeout(1200);
    for (const { id, viewport } of group) {
      if (id !== first.id) await page.setViewportSize(viewport);
      for (const size of ['panel', 'enlarged']) {
        if (size === 'enlarged') {
          await panel.hover({ position: { x: 100, y: 60 } });
          await panel.getByRole('button', { name: 'Enlarge', exact: true }).click();
          await page.waitForTimeout(300);
        }
        await pass(200);
        assert.equal(await here(), 6, id + ' keeps all six visitors');
        const over = await panel.evaluate((node) => {
          const body = node.querySelector('.widget-body'), frame = node.getBoundingClientRect();
          return { clip: body.scrollHeight - body.clientHeight, out: [...node.querySelectorAll('.noise-telling,.noise-meter,.b-row button:not([hidden])')].filter((n) => { const r = n.getBoundingClientRect(); return n.checkVisibility() && (r.left < frame.left - 1 || r.right > frame.right + 1 || r.bottom > frame.bottom + 1); }).length, stage: node.querySelector('.noise-stage').clientHeight };
        });
        assert(over.clip <= 1 && !over.out, `${id} ${size} fits ` + JSON.stringify(over));
        assert(over.stage >= 60, `${id} ${size} leaves room for the buddies ` + JSON.stringify(over));
        await shot(size, 'fit-' + id);
      }
      if (id !== group.at(-1).id) {
        await panel.hover({ position: { x: 100, y: 60 } });
        await panel.getByRole('button', { name: 'Restore size', exact: true }).click();
        await page.waitForTimeout(300);
      }
    }
  });
}

await scenario('bare', {}, async (page, { panel, wait, pass, start, shot }) => {
  const paint = () => panel.evaluate((n) => getComputedStyle(n).backgroundColor);
  const solid = await paint();
  await wait(15); await start(); await pass(82000);
  // Compare Ollie to a dog at the same distance, whichever row he drew.
  const cat = panel.locator('.noise-buddy[data-id=Ollie]');
  const row = await cat.evaluate(n => n.classList.contains('back-row') ? '.back-row' : ':not(.back-row)');
  const dog = panel.locator('.noise-buddy:not([data-id=Ollie],[data-id=Squirrels])' + row).first();
  assert((await cat.boundingBox()).width < (await dog.boundingBox()).width * 0.65, 'Ollie is a cat beside a dog');
  const hide = panel.getByRole('button', { name: 'Hide background', exact: true });
  await hide.click();
  assert.equal(await hide.getAttribute('aria-pressed'), 'true');
  assert.equal(await paint(), 'rgba(0, 0, 0, 0)');
  await shot('controls');
  await page.mouse.move(1300, 400); await page.evaluate(() => document.activeElement.blur());
  if (pictures) { await page.waitForTimeout(1200); await shot('yard'); }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'under'; }); await page.waitForTimeout(300); await shot('under');
  await pass(2000); await page.reload(); await panel.waitFor();
  assert.equal(await paint(), 'rgba(0, 0, 0, 0)', 'the choice is saved');
  await panel.hover({ position: { x: 100, y: 60 } }); await hide.click(); assert.equal(await paint(), solid);
});

for (const { id, viewport } of primaryViewports) await scenario('advisory-' + id, { viewport }, async (page, { press, panel, shot }) => {
  await press('Board menu'); await press('New board'); await press('Advisory'); await press('Create board');
  await panel.waitFor(); await page.locator('[data-kind=timer] .clock-now').waitFor();
  assert.equal(await page.locator('.widget').count(), 3);
  if (pictures) { await page.waitForTimeout(400); await shot('board'); }
});

// Real time, for the eye: tiptoeing in, holding still at a noise, a super toast and leaving.
if (only.includes('film')) await scenario('film', { live: true }, async (page, { panel, wait, start, room }) => {
  await wait(15); await panel.hover({ position: { x: 100, y: 60 } });
  await panel.getByRole('button', { name: 'Enlarge', exact: true }).click(); await start();
  const roll = async (name, seconds) => { for (let i = 0; i < seconds * 2; i++) { await page.waitForTimeout(380); await panel.screenshot({ path: `${out}/film-${name}-${String(i).padStart(3, '0')}.png` }); } };
  await roll('in', 62); await room(LOUD); await roll('out', 8);
});
await browser.close(); await host.close();
