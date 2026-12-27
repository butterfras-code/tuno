import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { community, names as brand } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { adjustHand } from './hand-stage-helpers.mjs';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const out = 'dist/validation/yard-guard-' + engine;
await mkdir(out, { recursive: true });

function buttonLabelForPitch(pitchLabel) {
  const match = /^([A-G])([♯♭]?)/.exec(pitchLabel);
  assert.ok(match, 'Unexpected pitch label: ' + pitchLabel);
  return match[1] + ({'♯':' sharp','♭':' flat'}[match[2]] ?? '');
}

// Use copies so both orientations can be checked regardless of recruitment order,
// without racing the live game's pose updates or changing its simulation.
async function checkPackArtwork(play) {
  // Storybook Trooper and Daisy are live drawings, like Uno. They keep their place, their direction and their bark label.
  for (const member of ['Trooper', 'Daisy']) {
    const guard = play.locator('.yard-pack-dog[data-member="' + member + '"]');
    assert.equal(await guard.locator('svg[data-uno=storybook]').count(), 1);
    assert.equal(await guard.locator('.yard-pack-rest').count(), 0);
    await guard.evaluate((dog, member) => {
      const svg = dog.querySelector('svg'), label = dog.querySelector('.yard-bark-callout');
      const [slot, art] = [dog, svg].map(node => node.getBoundingClientRect());
      if (Math.abs(slot.width - art.width) > 1 || Math.abs(slot.left - art.left) > 1) throw Error(member + ' left their place');
      const right = svg.classList.contains('yard-face-right');
      if ((svg.getScreenCTM().a < 0) !== right) throw Error(member + ' active direction');
      const hidden = label.hidden, text = label.textContent;
      label.hidden = false;
      label.textContent = 'A';
      const x = label.getBoundingClientRect();
      if ((x.left + x.width / 2 > slot.left + slot.width / 2) !== right) throw Error(member + ' bark label is behind them');
      label.hidden = hidden;
      label.textContent = text;
    }, member);
  }
  const recruits = play.locator('.yard-pack-dog:not([data-member="Uno"], [data-member="Trooper"], [data-member="Daisy"])');
  assert.equal(await recruits.count(), 1);
  await recruits.evaluateAll(dogs => {
    for (const source of dogs) {
      const dog = source.cloneNode(true);
      const name = dog.dataset.member;
      dog.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:300px;opacity:0';
      source.after(dog);
      const active = dog.querySelector('svg');
      const rest = dog.querySelector('.yard-pack-rest');
      const face = active.querySelector('.pack-head-art');
      const jaw = active.querySelector('.pack-bark-jaw path');
      const shown = selector => getComputedStyle(dog.querySelector(selector)).display !== 'none';
      try {
        for (const right of [false, true]) {
          active.classList.toggle('yard-face-right', right);
          dog.dataset.pose = 'happy';
          dog.classList.remove('is-barking');
          if (!shown('.pack-grounded-paws') || shown('.pack-raised-paws') || shown('.pack-bark-jaw')
              || !shown('.pack-quiet-jaw')) throw Error(name + ' grounded pose');
          dog.dataset.pose = 'beg';
          dog.classList.add('is-barking');
          if (shown('.pack-grounded-paws') || !shown('.pack-raised-paws') || !shown('.pack-bark-jaw')
              || shown('.pack-quiet-jaw')) throw Error(name + ' raised paws and bark');
          // Project yardDog's launch point back into the drawn mouth, including head rotation.
          const origin = new DOMPoint(92, 120);
          for (const angle of [0, 12]) {
            active.querySelector('.yard-bark-head').style.transform = 'rotate(' + angle + 'deg)';
            const point = origin.matrixTransform(face.getScreenCTM());
            if (!jaw.isPointInFill(point.matrixTransform(jaw.getScreenCTM().inverse()))) {
              throw Error(name + ' bark starts outside the jaw');
            }
          }
          if ((active.getScreenCTM().a < 0) !== right) throw Error(name + ' active direction');
          dog.dataset.pose = 'rest';
          if (shown('svg:first-child') || !shown('.yard-pack-rest') || (rest.getScreenCTM().a < 0) !== right) {
            throw Error(name + ' resting pose or direction');
          }
        }
      } finally {
        dog.remove();
      }
    }
  });
}

try {
  const page = await browser.newPage({ viewport: viewportProfiles[0].viewport });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(new URL('/arcade/', host.url).href);
  await page.getByRole('link', { name: 'Play ' + brand.guard }).click();

  const startBtn = page.getByRole('button', { name: 'Start game' });
  await startBtn.waitFor();

  const resultDog = page.locator('.yard-result .notes-dog');
  if (community) {
    assert(await resultDog.locator(':scope > img').evaluate(img => img.complete && img.naturalWidth > 0));
  } else {
    // The result uses the shared rig. The separate sleep image belongs to
    // the guard sprite. Verify the actual result can decode and paint.
    const resultArt = resultDog.locator(':scope > svg[data-uno]');
    assert.equal(await resultArt.count(), 1);
    assert.equal(await resultDog.locator(':scope > img').count(), 0);
    const painted = await resultArt.evaluate(async svg => {
      const image = new Image();
      image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0, 128, 128);
      return ctx.getImageData(0, 0, 128, 128).data.filter((v, i) => i % 4 === 3 && v > 127).length;
    });
    assert.ok(painted > 1000, 'Yard results must paint the Uno illustration');
  }

  // Verify Mic is hidden in input configuration popover.
  await page.getByRole('button', { name: /Input method:/ }).click();
  const inputPopover = page.getByRole('dialog', { name: 'Answer with' });
  await inputPopover.waitFor();
  assert.equal(await inputPopover.locator('.input-mode-tile:visible').count(), 3);
  assert.equal(await inputPopover.locator('[data-input-tile="mic"]').count(), 1);
  assert.equal(await inputPopover.locator('[data-input-tile="mic"]').isVisible(), false);
  await page.keyboard.press('Escape');

  const timer = page.getByRole('group', { name: 'Game timer' });
  const adaptive = page.getByRole('button', { name: 'Adaptive range' });
  const initialAdaptive = await adaptive.getAttribute('aria-pressed');
  await adaptive.press('Space');
  assert.equal(await adaptive.getAttribute('aria-pressed'), String(initialAdaptive === 'false'));
  await adaptive.press('Space');
  assert.equal(await adaptive.getAttribute('aria-pressed'), initialAdaptive);

  async function capture(profile, state) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), profile.id + ' ' + state + ' overflow');
    await reviewScreenshot(page, { path: `${out}/${profile.id}-${state}.png` });
  }

  let rangeChanged = false;
  for (const profile of viewportProfiles) {
    await startBtn.waitFor();
    await page.setViewportSize(profile.viewport);
    await page.evaluate(() => scrollTo(0, 0));

    const preview = await page.locator('.yard-setup .preset-overview').boundingBox();
    const timerBounds = await timer.boundingBox();
    assert.ok(preview && timerBounds && timerBounds.y >= preview.y + preview.height,
      profile.id + ' timer below note preview');

    await timer.getByRole('button', { name: '5 min' }).click();
    assert.equal(await timer.getByRole('button', { name: '5 min' }).getAttribute('aria-pressed'), 'true');
    await timer.getByRole('button', { name: '2 min' }).click();
    await page.evaluate(() => scrollTo(0, 0));
    await capture(profile, 'setup');

    await page.getByRole('button', { name: rangeChanged ? 'Change notes' : 'Choose notes', exact: true }).click();
    const dialog = page.locator('dialog[open]');
    await dialog.waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const bounds = await dialog.boundingBox();
    assert.ok(
      bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= profile.viewport.width + 1 && bounds.y + bounds.height <= profile.viewport.height + 1,
      profile.id + ' dialog bounds ' + JSON.stringify(bounds),
    );
    await page.keyboard.press('Escape');

    await startBtn.click();
    const play = page.locator('.yard-play');
    await play.locator('.queue-note--active').waitFor();
    await page.evaluate(() => scrollTo(0, 0));

    // Storybook Uno is one live drawing here. He shakes a bonk off on his feet instead of becoming a picture.
    const guard = play.locator('.yard-pack-dog[data-member="Uno"]');
    if (community) assert.equal(await guard.locator('.yard-pack-rest').count(), 1);
    else {
      assert.equal(await guard.locator(':scope > svg[data-uno=storybook]').count(), 1);
      assert.equal(await guard.locator('.yard-pack-rest').count(), 0);
    }

    const queueCount = await play.locator('.queue-note').count();
    assert.ok(queueCount >= 4, `${profile.id} queue should show >=4 notes (saw ${queueCount})`);
    if (profile.id === 'classroom') {
      assert.equal(queueCount, 5, 'classroom queue keeps five large notes visible');
    }
    await capture(profile, 'play');

    // Wrong note keeps front note in place and floors Treats at 0.
    const firstPitch = await play.locator('.queue-note--active').getAttribute('data-pitch');
    const wrongTarget = (await play.locator('.answer:enabled').allTextContents()).find(label => label !== buttonLabelForPitch(firstPitch));
    await play.getByRole('button', { name: wrongTarget, exact: true }).first().click();
    assert.equal(await play.locator('.queue-note--active').getAttribute('data-pitch'), firstPitch);
    assert.match(await play.locator('.yard-hud-treats').textContent(), /^0 Treats/);

    // Answer the front note correctly six times to afford an upgrade even in the four-note range.
    for (let i = 0; i < 6; i++) {
      const pitch = await play.locator('.queue-note--active').getAttribute('data-pitch');
      await play.getByRole('button', { name: buttonLabelForPitch(pitch), exact: true }).first().click();
    }
    assert.ok(!/^0 Treats/.test(await play.locator('.yard-hud-treats').textContent() ?? ''));

    const upgrades = play.locator('.yard-upgrades');
    assert.equal(await upgrades.locator('button:visible').count(), 6);
    if (profile.viewport.width >= 961) {
      const stage = await play.locator('.yard-stage-wrap').boundingBox();
      const staff = await play.locator('.yard-queue-panel').boundingBox();
      const keys = await play.locator('.note-entry').boundingBox();
      const controls = await play.locator('.yard-hud-actions').boundingBox();
      const shelf = await upgrades.boundingBox();
      assert.ok(staff.x + staff.width <= stage.x && keys.y >= staff.y + staff.height);
      assert.ok(shelf.y >= keys.y + keys.height && controls.y >= stage.y + stage.height);
      assert.ok(shelf.y + shelf.height <= profile.viewport.height + 1, profile.id + ' visible upgrades');
    }
    if (profile.viewport.width <= 600) {
      const bounds = await upgrades.boundingBox();
      assert.equal(Math.round(bounds.height), 46, profile.id + ' compact upgrade row');
      assert.equal(await upgrades.locator('.yard-upgrade-hint:visible').count(), 6);
    }
    const tempo = upgrades.locator('[data-upgrade="tempo"]');
    await tempo.click();
    assert.match(await tempo.getAttribute('aria-label'), /Lv 2/);
    await capture(profile, 'upgrades');

    if (['classroom', 'chromebook', 'phone', 'fold8-cover'].includes(profile.id)) {
      const ensemble = upgrades.locator('[data-upgrade="ensemble"]');
      for (let recruits = 0; recruits < 3; recruits++) {
        for (let answers = 0; answers < 50 && await ensemble.isDisabled(); answers++) {
          const pitch = await play.locator('.queue-note--active').getAttribute('data-pitch');
          await play.getByRole('button', { name: buttonLabelForPitch(pitch), exact: true }).first().click();
        }
        await ensemble.click();
      }
      const names = await play.locator('.yard-dog-slot:visible .yard-pack-dog').evaluateAll(dogs => dogs.map(d => d.dataset.member));
      assert.deepEqual(names.sort(), ['Daisy', 'Percy', 'Trooper', 'Uno']);
      assert.equal(await play.locator('.yard-dog-slot:visible .yard-pack-rest:visible').count(), 0, 'rest art stays hidden during normal play');
      await play.locator('.yard-stage-wrap').scrollIntoViewIfNeeded();
      await capture(profile, 'pack');
      if (!community && profile.id === 'chromebook') await checkPackArtwork(play);
    }

    // Only run full mid-game picker + pause + setup check on primary profiles to keep check brisk.
    if (['classroom', 'chromebook', 'phone', 'fold8-cover'].includes(profile.id)) {
      await play.getByRole('button', { name: 'Change note range' }).click();
      await page.locator('.yard-pause-overlay').waitFor({ state: 'visible' });
      const midDialog = page.locator('dialog[open]');
      await midDialog.waitFor();
      await midDialog.getByRole('button', { name: /Clef/ }).click();
      await midDialog.getByRole('button', { name: 'Treble' }).click();
      await midDialog.locator('[data-preset-id="treble-spaces"]').click();
      await midDialog.waitFor({ state: 'hidden' });
      await page.locator('.yard-pause-overlay').waitFor({ state: 'hidden' });
      rangeChanged = true;
      const updatedNotes = await play.locator('.queue-note').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-pitch')));
      for (const label of updatedNotes) assert.ok(['F4', 'A4', 'C5', 'E5'].includes(label), 'Queue note revalidated: ' + label);

      await play.getByRole('button', { name: 'Pause' }).click();
      await page.locator('.yard-pause-overlay').waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await page.locator('.yard-pause-overlay').waitFor({ state: 'hidden' });
    }

    await play.getByRole('button', { name: 'Return to setup' }).click();
    await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
  }

  // Verify Fingering mode -> incompatible mid-game range warning + fallback, and upgrades via keyboard & click.
  await page.setViewportSize(viewportProfiles[1].viewport);
  await page.getByRole('button', { name: rangeChanged ? 'Change notes' : 'Choose notes', exact: true }).click();
  const picker = page.locator('dialog[open]');
  await picker.getByRole('button', { name: 'Band instruments' }).click();
  await picker.getByRole('button', { name: 'B♭ Trumpet' }).click();
  await picker.locator('[data-preset-id="trumpet-bb-starter"]').click();
  await picker.getByRole('button', { name: 'Keep this range' }).click();

  await page.getByRole('button', { name: /Input method:/ }).click();
  await inputPopover.locator('[data-input-tile="instrument"]').click();
  await inputPopover.locator('[data-instrument="trumpet-bb"]').click();
  await page.keyboard.press('Escape');

  await startBtn.click();
  const play = page.locator('.yard-play');
  assert.equal(await play.locator('.note-entry').getAttribute('data-input-method'), 'fingering');

  const handStep = page.getByRole('dialog',{name:'Rest your hand',exact:true});
  await handStep.waitFor();
  assert.ok(await play.locator('.yard-pause-overlay').isVisible());
  await adjustHand(page, { leave: 'Play', sliders: [['Target size','ArrowLeft']], async during() {
    assert.ok(await play.locator('.yard-pause-overlay').isVisible());
    assert.equal(await play.locator('.fingering-valve:enabled').count(),0);
  } });
  const overlay = play.locator('.yard-pause-overlay');
  const valves = play.locator('.fingering-valve');
  const open = play.getByRole('button', { name: 'Open (Space)' });
  const move = play.getByRole('button', { name: 'Move my hand', exact: true });
  const placing = page.getByRole('dialog', { name: 'Move my hand', exact: true });
  for (const profile of viewportProfiles) {
    await page.setViewportSize(profile.viewport);
    await play.getByRole('button', { name: 'Pause' }).click();
    await overlay.waitFor({ state: 'visible' });
    const timer = await play.locator('.yard-hud-timer').textContent();
    const treats = await play.locator('.yard-hud-treats').textContent();
    const pitch = await play.locator('.queue-note--active').getAttribute('data-pitch');

    assert.ok(await play.locator('.queue-note--active').isHidden());
    const flipped = await play.locator('.fingering-input').getAttribute('data-flipped');
    await adjustHand(page, { reverse: true, sliders: [['Target size','Home'],['Along edge','End']], async during() {
      assert.equal(await play.locator('.fingering-valve:enabled').count(), 0);
      assert.equal(await open.isDisabled(), true);
      await capture(profile, 'paused-move-hand');
    } });
    assert.notEqual(await play.locator('.fingering-input').getAttribute('data-flipped'), flipped);
    assert.equal(await play.locator('.fingering-valve:visible').count(), 3);
    await capture(profile, 'paused-hand-moved');
    // Leaving with Escape keeps the game paused too.
    await adjustHand(page, { leave: 'Back' });
    await page.keyboard.press('Escape');
    await placing.waitFor({ state: 'detached' });
    await overlay.waitFor({ state: 'visible' });
    assert.equal(await play.locator('.fingering-valve:enabled').count(), 0);
    assert.equal(await open.isDisabled(), true);
    await overlay.getByRole('heading', { name: 'Paused' }).focus();
    await page.keyboard.press('j');
    await page.keyboard.press('Space');
    assert.equal(await play.locator('.yard-hud-timer').textContent(), timer);
    assert.equal(await play.locator('.yard-hud-treats').textContent(), treats);
    assert.equal(await play.locator('.queue-note--active').getAttribute('data-pitch'), pitch);
    const orientation = profile.viewport.width > profile.viewport.height ? 'landscape' : 'portrait';
    const layout = await page.evaluate(orientation => Object.entries(localStorage).filter(([key]) => key.startsWith('tunotes:hand-fit:') && key.includes(`:${orientation}:`)).map(([, value]) => JSON.parse(value)), orientation);
    assert.ok(layout.some(fit => fit.size === 48 && fit.along > 50), JSON.stringify(layout));

    await overlay.getByRole('button', { name: 'Resume' }).click();
    await overlay.waitFor({ state: 'hidden' });
    assert.equal(await open.isEnabled(), true);
    assert.equal(await valves.first().isEnabled(), true);
  }

  await page.setViewportSize(viewportProfiles[1].viewport);
  await play.getByRole('button', { name: 'Pause' }).click();
  await move.click(); await placing.getByRole('button', { name: 'Cancel', exact: true }).click(); await placing.waitFor({ state: 'detached' });
  await play.getByRole('button', { name: 'Return to setup' }).click();
  await page.getByRole('dialog', { name: 'Return to setup?' }).getByRole('button', { name: 'Return to setup' }).click();
  await startBtn.click();
  await valves.first().waitFor();
  assert.equal(await handStep.count(), 0, 'the hand step comes once');
  assert.equal(await open.isEnabled(), true);

  // Switch mid-game to Bass — Lines + Spaces (outside trumpet chart) -> falls back to Note Names with warning.
  await play.getByRole('button', { name: 'Pause' }).click();
  await play.getByRole('button', { name: 'Change note range' }).click();
  const mid = page.locator('dialog[open]');
  await mid.getByRole('button', { name: /Clef/ }).click();
  await mid.getByRole('button', { name: 'Bass' }).click();
  await mid.locator('[data-preset-id="bass-lines-and-spaces"]').click();
  assert.equal(await play.locator('.note-entry').getAttribute('data-input-method'), 'names');
  assert.match(await play.locator('.yard-notice').textContent(), /switched to Note Names/i);
  await overlay.getByRole('button', { name: 'Resume' }).click();

  // Earn enough Treats to buy Tempo (key '1') and trigger Fermata (key '5').
  for (let i = 0; i < 6; i++) {
    const pitch = await play.locator('.queue-note--active').getAttribute('data-pitch');
    await play.getByRole('button', { name: buttonLabelForPitch(pitch), exact: true }).first().click();
  }
  await page.keyboard.press('1');
  assert.match(await play.locator('[data-upgrade="tempo"] .yard-upgrade-detail').textContent(), /Lv 2/);
  await page.keyboard.press('5');
  assert.match(await play.locator('[data-upgrade="fermata"] .yard-upgrade-detail').textContent(), /Frozen!/);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await play.getByRole('button', { name: 'Return to setup' }).click();
  await page.locator('dialog[open]').getByRole('button', {name:'Return to setup', exact:true}).click();
  await startBtn.waitFor();

  assert.deepEqual(errors, []);
  console.log(`Yard Guard passed across ${viewportProfiles.length} profiles in ${engine}`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
