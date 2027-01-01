import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { THEMES } from '../src/shared/theme/registry.ts';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { hostBuild } from './test-host.mjs';
import { checkPairs } from './controls/measure.mjs';
import { checkControlDeployment } from './controls/deployment.mjs';
import { captureFailure } from './verification-screenshots.mjs';

const probe = await readFile(new URL('controls/probe.css', import.meta.url), 'utf8');
const host = await hostBuild();
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();

/** Every control on this page that uses the shared styles, by tool and role. A new one is listed here once it has been reviewed. */
const START = ['Start listening', 'Play tone', 'Start metronome'];
const OPTED_IN = {
  'transport tuner': [START[0]], 'transport tone': [START[1]], 'transport metronome': [START[2]],
  'compact transport strip': START,
  'list tuner': ['Transposition'], 'setting tuner': ['A4 = 440 Hz'], 'segment tuner': ['Dial', 'Trail'], 'picture tuner': ['Show Uno'],
  'list metronome': ['Accent', 'Subdivision', 'Click sound'], 'picture metronome': ['Show beats', 'Show Uno'],
  'setting metronome': ['+1', '+5', '−1', '−5', 'Volume · 50%'],
  'segment tone': ['8', '15', '22'],
};
async function optedIn(page) {
  const { found, raised } = await page.evaluate(() => {
    const found = {}, raised = [];
    for (const node of document.querySelectorAll('.ui-control, .ui-field, .ui-row')) {
      const name = node.ariaLabel || node.textContent, has = role => node.classList.contains('control--' + role);
      const role = has('transport') ? has('compact') ? 'compact transport' : 'transport' : node.closest('.segmented') ? 'segment' : node.closest('.option-select') ? 'list' : node.classList.contains('icon-toggle') ? 'picture' : node.closest('.option-group') ? 'setting' : node.className;
      (found[role + ' ' + (node.closest('.practice-view')?.id.replace('view-', '') ?? 'strip')] ??= []).push(name);
      if (!/^none$|inset$/.test(getComputedStyle(node).boxShadow)) raised.push(name);
    }
    return { found, raised };
  });
  assert.deepEqual(found, OPTED_IN);
  assert.deepEqual(raised, START, 'Only the Start of each tool is raised');
  assert.equal(await page.locator('.option-group .control').count(), 0, 'A strip holds no control in the old style');
  // A strip paints one surface behind its settings, so read their ink against that, in every tool.
  const faint = await page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const light = color => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      if (a !== 255) throw Error('Not opaque: ' + color);
      return [r, g, b].map(c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
    };
    return [...document.querySelectorAll('.option-group .ui-control:not(.icon-toggle), .segmented .ui-control, .option-group .option-name')].map(node => {
      const [dark, bright] = [light(getComputedStyle(node).color), light(getComputedStyle(node.matches('.segmented [aria-pressed=true]') ? node : node.closest('.segmented, .option-group')).backgroundColor)].sort((a, b) => a - b);
      return { name: node.ariaLabel || node.textContent, ratio: (bright + .05) / (dark + .05) };
    }).filter(({ ratio }) => ratio < 4.5);
  });
  assert.deepEqual(faint, [], 'Every setting is readable');
}

async function check(page, role) {
  const mic = page.locator('.tuner-mic');
  const active = role === 'teal';
  assert.equal(await mic.getAttribute('aria-pressed'), String(active));
  assert.equal(await mic.getAttribute('aria-label'), active ? 'Stop listening' : 'Start listening');
  assert.equal(await mic.evaluate(el => getComputedStyle(el, '::before').content), 'none');
  const pairs = await page.evaluate(checkPairs, [['.tuner-mic', role]]);
  assert.equal(pairs.length, 1);
  assert(pairs[0].paired && pairs[0].ratio >= 4.5, JSON.stringify(pairs));
  // Prove that the rendered mask has foreground pixels, even without a visible label.
  await checkMask(mic, role);
}

async function checkMask(control, role) {
  const png = await control.locator('.control-icon').screenshot();
  const ratio = await control.evaluate(async (el, data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = document.createElement('canvas').getContext('2d');
    function pixel(color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const data = ctx.getImageData(0, 0, 1, 1).data;
      const luminance = [.2126, .7152, .0722].reduce((sum, weight, i) => {
        const c = data[i] / 255;
        return sum + weight * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
      }, 0);
      return { rgba: new Uint32Array(data.buffer)[0], luminance };
    }
    const style = getComputedStyle(el);
    const stroke = pixel(style.color);
    const fill = pixel(style.backgroundColor);
    ctx.drawImage(img, 0, 0);
    const pixels = new Uint32Array(ctx.getImageData(0, 0, img.width, img.height).data.buffer);
    if (!pixels.includes(stroke.rgba) || !pixels.includes(fill.rgba)) throw Error('Missing icon stroke or cutout');
    const [dark, light] = [stroke.luminance, fill.luminance].sort((a, b) => a - b);
    return (light + .05) / (dark + .05);
  }, png.toString('base64'));
  assert(ratio >= 4.5, role + ' contrast ' + ratio);
}

/** The two kinds of choice in the strips say what is chosen, by name and by sight. */
async function choices(page) {
  const views = page.getByRole('group', { name: 'Tuner view', exact: true }), stage = page.locator('.tuner-stage');
  for (const name of ['Trail', 'Dial']) {
    await views.getByRole('button', { name, exact: true }).click();
    assert.deepEqual(await views.locator('[aria-pressed=true]').allTextContents(), [name]);
    await page.waitForFunction(name => document.querySelector('.tuner-stage').dataset.view === name, name.toLowerCase());
  }
  const [on, off] = await views.getByRole('button').evaluateAll(all => all.map(node => getComputedStyle(node).backgroundColor));
  assert.notEqual(on, off, 'The chosen view is filled');
  const dog = page.locator('#view-tuner .buddy-toggle'), face = dog.locator('.icon-toggle-face'), look = () => face.evaluate(node => [getComputedStyle(node).borderTopColor, getComputedStyle(node, '::after').content]);
  assert.equal(await dog.getAttribute('aria-pressed'), 'true');
  const shown = await look();
  await dog.click();
  assert.equal(await dog.getAttribute('aria-pressed'), 'false');
  assert.equal(await stage.locator('.tuner-friend').isVisible(), false);
  const hidden = await look();
  assert.ok(shown[0] !== hidden[0] && shown[1] === 'none' && hidden[1] !== 'none', 'A hidden buddy is struck through');
  await dog.click();
  await stage.locator('.tuner-friend').waitFor();
}

async function exercise(page, theme, hasTouch) {
  await page.goto(host.url + '?theme=' + theme);
  const mic = page.locator('.tuner-mic');
  await page.locator('.wake-uno-button').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
  await optedIn(page);
  await choices(page);
  for (const action of ['tuner-mic', 'tone-play', 'metronome-play']) {
    assert.equal(await page.locator('.ui-control.control--transport.' + action).count(), 1);
  }
  const compact = page.locator('.tool-strip .control--transport.control--compact');
  assert.equal(await compact.count(), 3);
  for (const control of await compact.all()) {
    assert(await control.evaluate(el => {
      const style = getComputedStyle(el);
      const adjacent = getComputedStyle(el.closest('.compact-tools').querySelector('.compact-tool:nth-child(2) > :last-child'));
      return ['backgroundColor', 'color', 'border', 'boxShadow'].every(key => style[key] === adjacent[key]);
    }), 'Idle transport should match adjacent controls');
  }
  const wake = page.locator('.wake-uno-button');
  const stopAll = page.getByRole('button', { name: 'Stop all audio', exact: true });
  assert(await wake.evaluate(el => {
    const mic = getComputedStyle(document.querySelector('.tuner-mic'));
    return ['backgroundColor', 'color', 'boxShadow'].every(key => getComputedStyle(el)[key] === mic[key]);
  }));
  await checkMask(wake, 'Wake');
  // A phone has one main button at a time. Hiding the buddy leaves Start listening in Wake's place.
  const dog = page.locator('#view-tuner .buddy-toggle');
  const phone = page.viewportSize().width <= 650;
  assert.equal(await mic.isVisible(), !phone);
  if (phone) {
    const place = await wake.boundingBox();
    await dog.click();
    const now = await mic.boundingBox();
    assert.ok(Math.abs(place.x + place.width - now.x - now.width) < 2 && Math.abs(place.y - now.y) < 6, 'Start listening takes the same corner');
  }
  await check(page, 'cta');
  for (let i = 0; i < 20 && !await mic.evaluate(el => el.matches(':focus-visible')); i++) {
    await page.keyboard.press('Tab');
  }
  assert(await mic.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'));
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true, writable: true, value: () => new Promise((resolve, reject) => {
        window.deny = () => reject(new DOMException('Denied', 'NotAllowedError'));
      }),
    });
  });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => !!window.deny);
  await check(page, 'teal');
  await page.evaluate(() => window.deny());
  await page.getByText(/Microphone permission denied/).waitFor();
  await check(page, 'cta');
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = undefined; });
  await mic.click();
  await page.getByText(/Microphone access is unavailable/).waitFor();
  await check(page, 'cta');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const osc = context.createOscillator();
      const gain = context.createGain();
      const output = context.createMediaStreamDestination();
      osc.frequency.value = 440;
      gain.gain.value = .2;
      osc.connect(gain).connect(output);
      osc.start();
      window.input = { context, stream: output.stream };
      await context.resume();
      return output.stream;
    };
  });
  await mic.click();
  await page.waitForFunction(() => document.querySelector('.pitch-note').textContent === 'A4');
  await check(page, 'teal');
  // Phones expose the same live panels through lower tabs. Stay in Tune.
  const activate = node => hasTouch ? node.tap() : node.click();
  // Chromium's transient native tap overlay tints every screenshot pixel.
  if (hasTouch) await page.addStyleTag({ content: '.compact-tool button { -webkit-tap-highlight-color: transparent }' });
  const sampled = new Set();
  async function toggle(tool, before, after) {
    const tab = page.locator('#tool-tab-' + tool);
    if (await tab.isVisible()) await activate(tab);
    const panel = page.locator('#tool-panel-' + tool);
    const control = panel.locator('.control--transport');
    async function checkAction(name) {
      const active = name.startsWith('Stop');
      const role = active ? 'teal' : 'tint';
      await panel.getByRole('button', { name, exact: true }).waitFor();
      assert.equal(await control.getAttribute('aria-pressed'), String(active));
      assert.equal(await panel.locator('.compact-label').first().innerText(), name.split(' ')[0].toUpperCase());
      const pairs = await page.evaluate(checkPairs, [['#tool-panel-' + tool + ' .control--transport', role]]);
      assert.equal(pairs.length, 1);
      assert(pairs[0].paired && pairs[0].ratio >= 4.5, JSON.stringify(pairs));
      if (!sampled.has(name)) {
        await checkMask(control, name);
        sampled.add(name);
      }
    }
    await checkAction(before);
    await activate(control);
    await checkAction(after);
    assert(await mic.isVisible());
  }
  const tone = () => toggle('tone', 'Play tone', 'Stop tone');
  const stopTone = () => toggle('tone', 'Stop tone', 'Play tone');
  const playing = name => page.locator('.tool-strip [aria-label="' + name + '"]').getAttribute('aria-pressed');
  await tone();
  await toggle('metronome', 'Start metronome', 'Stop metronome');
  assert.equal(await page.locator('.pitch-note').innerText(), 'A4');
  await stopTone();
  assert.equal(await playing('Stop metronome'), 'true');
  await tone();
  await toggle('metronome', 'Stop metronome', 'Start metronome');
  assert.equal(await playing('Stop tone'), 'true');
  await mic.click();
  assert(await page.evaluate(() => window.input.stream.getTracks().every(t => t.readyState === 'ended')));
  assert.equal(await playing('Stop tone'), 'true');
  await toggle('metronome', 'Start metronome', 'Stop metronome');
  await stopTone();
  assert.equal(await playing('Stop metronome'), 'true');
  await tone();
  await page.evaluate(() => window.input.context.close());
  await toggle('tuner', 'Start listening', 'Stop listening');
  await page.waitForFunction(() => document.querySelector('.pitch-note').textContent === 'A4');
  await toggle('tuner', 'Stop listening', 'Start listening');
  assert.equal(await playing('Stop tone'), 'true');
  assert.equal(await playing('Stop metronome'), 'true');
  await toggle('metronome', 'Stop metronome', 'Start metronome');
  await stopTone();
  assert(await page.evaluate(() => window.input.stream.getTracks().every(t => t.readyState === 'ended')));
  await page.evaluate(() => window.input.context.close());
  await page.mouse.move(0, 0);
  await check(page, 'cta');
  assert.equal(sampled.size, 6);
  if (!hasTouch) {
    for (const control of await page.locator('.compact-tool .control--transport').all()) {
      await page.keyboard.press('Tab');
      await control.focus();
      assert(await control.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'));
      await control.hover();
      assert(await control.evaluate(el => getComputedStyle(el).boxShadow.includes('inset')));
      await page.mouse.down();
      assert(await control.evaluate(el => getComputedStyle(el).translate.includes('2px')));
      await page.mouse.move(0, 0);
      await page.mouse.up();
      await control.evaluate(el => { el.disabled = true; });
      assert.equal(await control.evaluate(el => getComputedStyle(el).opacity), '0.6');
      await control.evaluate(el => { el.disabled = false; });
    }
  }

  // Wake is a second entry to the same microphone. Stop all returns focus
  // to the workspace, even when only the square is visible on a phone.
  if (phone) await dog.click();
  await wake.press('Enter');
  await page.waitForFunction(() => document.querySelector('.pitch-note').textContent === 'A4');
  await tone();
  await toggle('metronome', 'Start metronome', 'Stop metronome');
  assert.equal(await compact.filter({ visible: true }).count(), page.viewportSize().width <= 650 ? 1 : 3);
  assert.equal(await page.locator('.tool-strip .control--compact[aria-pressed=true]').count(), 3);
  await checkMask(stopAll, 'Stop all');
  if (!hasTouch) {
    await stopAll.hover();
    await checkMask(stopAll, 'Stop all hover');
    await page.mouse.down();
    await checkMask(stopAll, 'Stop all pressed');
    await page.mouse.move(0, 0);
    await page.mouse.up();
  }
  await page.keyboard.press('Tab');
  await stopAll.focus();
  assert(await stopAll.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'));
  await checkMask(stopAll, 'Stop all focus');
  await page.keyboard.press('Space');
  assert(await stopAll.isHidden());
  assert(await page.locator('#practice').evaluate(el => document.activeElement === el));
  assert.equal(await page.locator('.tool-strip .control--compact[aria-pressed=false]').count(), 3);
  assert(await page.evaluate(() => window.input.stream.getTracks().every(t => t.readyState === 'ended')));
  await page.evaluate(() => window.input.context.close());

  // A permission failure must remain retryable. Exercise disabled styling separately.
  assert(await mic.isEnabled());
  await mic.evaluate(el => { el.disabled = true; });
  assert.equal(await mic.evaluate(el => getComputedStyle(el).opacity), '0.6');
  await mic.evaluate(el => { el.disabled = false; });

  for (const setting of await page.locator('#view-tuner .option-group .ui-control').all()) {
    await page.keyboard.press('Shift'); await setting.focus();
    assert(await setting.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'), 'A setting shows keyboard focus');
  }

  // Test-only palette on the actual production control. Keep the rest of the page intact.
  if (phone) await dog.click();
  await page.addStyleTag({ content: probe.replace('#probe', '.tuner-options.ui-controls') });
  await check(page, 'cta');
  const css = await mic.evaluate(el => {
    const style = getComputedStyle(el);
    return [style.backgroundColor, style.color, style.borderTopColor, style.boxShadow];
  });
  assert.deepEqual(css, ['rgb(69, 17, 120)', 'rgb(255, 239, 208)', 'rgb(52, 16, 83)', 'rgb(40, 6, 61) 0px 3px 0px 0px']);
}

try {
  checkControlDeployment(host.files);
  for (const { id, viewport, hasTouch } of primaryViewports.filter(p => ['chromebook', 'phone'].includes(p.id))) {
    for (const theme of THEMES) {
      const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(7000);
      await exercise(page, theme.id, hasTouch);
      console.log(id, theme.id, 'microphone states and palette passed');
      await page.close();
    }
  }
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
