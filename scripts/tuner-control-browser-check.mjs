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

async function exercise(page, theme, hasTouch) {
  await page.goto(host.url + '?theme=' + theme);
  const mic = page.locator('.tuner-mic');
  await mic.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
  assert.equal(await page.locator('.ui-control, .ui-field, .ui-row').count(), 6);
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
    const show = getComputedStyle(document.querySelector('.tuner-options .control--toggle'));
    return ['backgroundColor', 'color', 'boxShadow'].every(key => getComputedStyle(el)[key] === show[key]);
  }));
  await checkMask(wake, 'Wake');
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

  // Test-only palette on the actual production control. Keep the rest of the page intact.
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
