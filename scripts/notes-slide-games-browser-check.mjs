import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { choosePreset, notesMode, printedNote } from './notes-setup-helpers.mjs';
import { hostBuild } from './test-host.mjs';
import { shard } from './shard.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { primarySlide } from '../src/apps/tunotes/domain/fingering.ts';
import { parsePitch } from '../src/apps/tunotes/domain/notation.ts';

// Trombone slide positions in Challenge and every game that offers fingerings: easy to find, laid out clear of the
// music, and answered on the real screen. Practice is covered by notes-slide-browser-check.mjs.
// node scripts/notes-slide-games-browser-check.mjs [part of a scene name]
const engine = process.env.TUNO_BROWSER || 'chromium', only = process.argv[2] ?? '';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild(), folder = `dist/validation/slide-games-${engine}`;
await mkdir(folder, { recursive: true });
const errors = [], failures = [];
const button = (root, name) => root.getByRole('button', { name, exact: true });
const position = label => primarySlide(parsePitch(label.replace('♭', 'b').replace('♯', '#')));

async function chooseNotes(page, id, relay) {
  await button(page, relay ? 'Choose Notes for all' : 'Choose notes').click();
  const editor = page.getByRole('dialog', { name: 'Choose Notes for All' });
  if (relay) await button(editor, 'Choose range').click();
  const picker = page.locator('.range-picker-dialog[open]');
  await button(picker, 'Band instruments').click(); await button(picker, 'Trombone').click();
  await picker.locator(`[data-preset-id="${id}"]`).click();
  const keep = button(picker, 'Keep this range');
  if (!relay) { await keep.or(page.locator('body:not(:has(.range-picker-dialog[open]))')).first().waitFor(); if (await keep.isVisible()) await keep.click(); }
  else await button(editor, 'Use notes').click();
}
/** Choosing Fingering is enough: the trombone notes already say which instrument. */
async function chooseSlide(page) {
  await page.getByRole('button', { name: /^Input method:/ }).filter({ visible: true }).click();
  const input = page.getByRole('dialog', { name: 'Answer with' });
  await input.locator('[data-input-tile="instrument"]').click();
  const trombone = input.locator('[data-instrument="trombone"]');
  assert.ok(await trombone.isVisible() && await trombone.isEnabled());
  assert.equal(await trombone.getAttribute('aria-pressed'), 'true', 'trombone notes choose the trombone');
  await button(input, 'Close input options').click();
}
const press = async (page, n, ms = 260) => { await page.keyboard.down(String(n)); await page.waitForTimeout(ms); await page.keyboard.up(String(n)); };
const useDefault = async page => { const sheet = page.locator('.slide-place'); await sheet.waitFor(); await button(sheet, 'Use default').click(); await sheet.waitFor({ state: 'detached' }); };

const activities = {
  challenge: {
    async setup(page) { await choosePreset(page, 'trombone-two-octaves'); await notesMode(page, 'Challenge'); },
    start: page => button(page, 'Start Challenge').click(), ready: page => button(page, 'Ready').click(),
    playing: '.challenge-scene[data-phase="playing"]', music: '.challenge-notation .staff',
    async answer(page) {
      const counts = page.locator('#practice-counts');
      // Held until it scores: a busy computer can deliver a timed release before the position settles.
      const key = String(position(await printedNote(page, '.challenge-notation .staff')));
      await page.keyboard.down(key);
      await page.waitForFunction(() => /1 correct/.test(document.querySelector('#practice-counts').textContent));
      await page.keyboard.up(key);
      assert.match(await counts.textContent(), /1 correct/);
    },
  },
  yard: {
    path: '?game=yard-guard', setup: page => chooseNotes(page, 'trombone-one-octave'),
    start: page => button(page, 'Start game').click(), playing: '.yard-play .slide-rail', music: '.yard-queue-staff .staff-queue',
    async answer(page) {
      const treats = page.locator('.yard-hud-treats').first(), amount = async () => Number.parseInt(await treats.textContent());
      const tempo = page.locator('[data-upgrade="tempo"]'), level = tempo.locator('.yard-upgrade-detail');
      /** Reads the highlighted card and holds its position until the next one takes its place. */
      const read = async () => {
        const card = page.locator('.queue-note--active').first(), before = await amount();
        const key = String(position(await card.getAttribute('data-pitch')));
        await page.keyboard.down(key);
        await page.waitForFunction(before => Number.parseInt(document.querySelector('.yard-hud-treats').textContent) > before, before);
        await page.keyboard.up(key);
      };
      // Numbers are positions here, and never spend Treats. Only Shift with a number reaches an upgrade.
      assert.equal(await tempo.locator('.yard-upgrade-key').textContent(), '⇧1');
      for (let i = 0; i < 6 && await amount() < 25; i++) await read();
      await read(); assert.match(await level.textContent(), /Lv 1/);
      await page.keyboard.press('Shift+Digit1');
      await page.waitForFunction(() => /Lv 2/.test(document.querySelector('[data-upgrade="tempo"] .yard-upgrade-detail').textContent));
    },
  },
  memory: {
    path: '?game=memory', setup: page => chooseNotes(page, 'trombone-one-and-half-octaves'),
    start: page => button(page, 'Start game').click(), playing: '.memory-view[data-phase="response"]', music: '.memory-stage',
    before: async page => { await page.locator('.memory-view[data-phase="watch"] .memory-stage .notehead').waitFor(); return printedNote(page, '.memory-stage .staff'); },
    async answer(page, note) {
      await press(page, position(note));
      await page.locator('.memory-view:is([data-phase="complete"],[data-phase="watch"])').waitFor();
    },
  },
  relay: {
    path: '?game=hot-dog', setup: page => chooseNotes(page, 'trombone-starter', true),
    start: page => page.getByRole('button', { name: /^Start Relay$/i }).click(), playing: '.relay-play .notehead', music: '.relay-staff .staff',
    async answer(page) {
      await press(page, position(await printedNote(page, '.relay-staff .staff')));
      // A wrong position would end a two-player relay. Passing hands the device over.
      await page.getByText('Pass to Player 2').waitFor();
      await button(page, 'Continue').click();
      await page.locator('.relay-play .notehead').first().waitFor();
      assert.match(await page.locator('.relay-stats').innerText(), /2 left/);
    },
  },
};
/** All seven stops on the screen, reachable, and nothing over the music. */
async function clear(page, music) {
  await page.waitForFunction(() => [...document.querySelectorAll('.slide-rail')].some(rail => rail.checkVisibility() && rail.style.width));
  assert.deepEqual(await page.evaluate(music => {
    const seen = selector => [...document.querySelectorAll(selector)].filter(node => node.checkVisibility({ visibilityProperty: true }));
    const out = [], staff = seen(music)[0]?.getBoundingClientRect(), pads = seen('.slide-rail span');
    if (!staff || staff.height < 50) out.push('no music');
    if (pads.length !== 7) out.push(pads.length + ' positions');
    if (staff && (staff.top < -1 || staff.left < -1 || staff.right > innerWidth + 1 || staff.bottom > innerHeight + 1)) out.push('the music leaves the screen');
    for (const node of [...pads, ...seen('.slide-input .hand-control')]) {
      const b = node.getBoundingClientRect(), name = node.textContent;
      if (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) out.push(name + ' leaves the screen');
      if (!document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)?.closest('.slide-rail,.hand-control')) out.push(name + ' is covered');
      if (staff && Math.min(b.right, staff.right) - Math.max(b.left, staff.left) > 1 && Math.min(b.bottom, staff.bottom) - Math.max(b.top, staff.top) > 1) out.push(name + ' covers the music');
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page scrolls sideways');
    return out;
  }, music), []);
}

const byTouch = [
  ['desktop', [viewportProfiles.find(profile => profile.id === 'chromebook'), ...viewportProfiles.filter(profile => !profile.hasTouch && profile.id !== 'chromebook')]],
  ['touch', [viewportProfiles.find(profile => profile.id === 'phone'), ...viewportProfiles.filter(profile => profile.hasTouch && profile.id !== 'phone')]],
];
const scenes = Object.entries(activities).flatMap(([name, activity]) =>
  byTouch.map(([group, groupProfiles]) => ({
    name, activity, group,
    profiles: groupProfiles.filter(profile => `${profile.id} ${name}`.includes(only)),
  })).filter(scene => scene.profiles.length > 0),
).filter(shard().mine);
const total = scenes.length;
const settleResize = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function sweepClear(page, name, activity, profiles, start, restore) {
  let currentId = start.id;
  for (const profile of profiles) {
    if (profile.id !== currentId) {
      await page.setViewportSize(profile.viewport);
      await settleResize(page);
      currentId = profile.id;
    }
    await clear(page, activity.music);
    await reviewScreenshot(page, { path: `${folder}/${name}-${profile.id}.png` });
  }
  if (restore && currentId !== start.id) {
    await page.setViewportSize(start.viewport);
    await settleResize(page);
  }
}
async function play({ name, activity, group, profiles }) {
  const start = profiles[0];
  const page = await browser.newPage({ viewport: start.viewport, hasTouch: start.hasTouch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(new URL('/notes/' + (activity.path ?? ''), host.url).href);
    await activity.setup(page); await chooseSlide(page);
    await activity.start(page);
    if (start.hasTouch) await useDefault(page);
    await activity.ready?.(page);
    const note = await activity.before?.(page);
    await page.locator(activity.playing).first().waitFor();
    assert.equal(await page.locator('.fingering-open:visible').count(), 0, 'trombone has no Open');
    if (name !== 'relay') await sweepClear(page, name, activity, profiles, start, true);
    await activity.answer(page, note);
    if (name === 'relay') await sweepClear(page, name, activity, profiles, start, false);
    else if (name !== 'memory') await clear(page, activity.music);
    console.log(`${engine}: ${group} (${profiles.length} sizes) ${name} passed`);
  } catch (error) {
    failures.push(error); console.error(`${engine}: ${group} ${name} FAILED. ${error.stack}`);
    await page.screenshot({ path: `${folder}/FAILED-${name}-${group}.png` }).catch(() => {});
  }
  await page.close();
}
try {
  // Firefox pages take focus from each other, and a blur cancels a held position.
  await Promise.all(Array.from({ length: engine === 'firefox' ? 1 : 6 }, async () => { while (scenes.length) await play(scenes.shift()); }));
  console.log(`${engine}: ${total - failures.length} of ${total} scenes passed.`);
  assert.deepEqual(errors, []);
  if (failures.length) throw failures[0];
} catch (error) { await captureFailure(browser, error); throw error; }
finally { await browser.close(); await host.close(); }
