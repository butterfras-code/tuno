import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';

const engine = ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'];
const directory = process.env.TUNO_SCREENSHOT_DIR || 'dist/validation/layout';
await mkdir(directory, { recursive: true });
const host = await hostBuild();
const browser = await engine.launch();
const findings = [];
try {
  const page = await browser.newPage();
  await page.addInitScript(() => localStorage.removeItem('tuno.preferences.v1'));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const inspect = async (width, view) => {
    const issues = await page.evaluate(() => {
      const issues = [];
      if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow');
      const visible = el => {
        if (!el.checkVisibility() || !el.getBoundingClientRect().width) return false;
        return true;
      };
      const controls = [...document.querySelectorAll('nav .control, main button, main select, main input:not([type=range]), .tool-strip button, .tool-strip input')]
        .filter(el => visible(el) && !el.closest('.piano, [popover]'));
      for (const el of controls) {
        const box = el.getBoundingClientRect();
        const name = el.getAttribute('aria-label') || el.textContent;
        if (box.left < -1 || box.right > innerWidth + 1) issues.push(`${name}: outside viewport`);
        const parent = el.closest('.practice-surface, .tool-card, .tool-strip, nav, .app-header').getBoundingClientRect();
        if (box.left < parent.left - 1 || box.right > parent.right + 1 || box.top < parent.top - 1 || box.bottom > parent.bottom + 1) issues.push(`${name}: outside container`);
      }
      for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i].getBoundingClientRect(), b = controls[j].getBoundingClientRect();
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)
          issues.push(`overlap: ${controls[i].getAttribute('aria-label') || controls[i].textContent} / ${controls[j].getAttribute('aria-label') || controls[j].textContent}`);
      }
      const metronome = document.querySelector('#view-metronome');
      if (metronome.checkVisibility()) {
        const box = selector => metronome.querySelector(selector).getBoundingClientRect();
        const center = rect => rect.left + rect.width / 2;
        const hint = box('.tempo-pet-hint');
        if (Math.abs(center(hint) - center(box('.pulse-friend .uno'))) > 1) issues.push('Uno and hint centers differ');
        if (hint.bottom > box('.rhythm-controls').top) issues.push('Uno hint overlaps controls');
        const hintLines = [...metronome.querySelectorAll('.tempo-pet-hint-line')].map(line => line.getBoundingClientRect());
        if (hintLines.length !== 2 || hintLines[1].top < hintLines[0].bottom - 1) issues.push('Visualization hint needs its own line');
        const marker = box('.tempo-drag-hint'), label = box('.tempo-drag-label');
        if (Math.abs(center(marker) - center(label)) > 1 || Math.abs(marker.top + marker.height / 2 - label.top - label.height / 2) > 1) issues.push('Adjust label not centered on marker');
        if (Math.abs(box('.tempo-drag-area').height - marker.height) > 1) issues.push('Tempo drag target height changed');
        if (!getComputedStyle(metronome.querySelector('.tempo-input')).textDecorationLine.includes('underline')) issues.push('Tempo edit affordance missing');
        const pills = ['.metronome-heading select', '.subdivision-field select'].map(selector => metronome.querySelector(selector));
        const styles = pills.map(pill => getComputedStyle(pill));
        if (styles.some(style => ['font', 'borderRadius', 'paddingInline', 'textAlign'].some(property => style[property] !== styles[0][property]))) issues.push('Setting pill styles differ');
        if (pills.some(pill => !pill.selectedOptions[0].textContent.includes(': '))) issues.push('Setting label format differs');
      }
      return issues;
    });
    findings.push({ width, view, issues });
    assert.deepEqual(issues, [], `${width}px ${view}`);
  };
  for (const width of [320, 360, 375, 390, 414, 430, 650, 768, 911, 1120]) {
    await page.setViewportSize({ width, height: width === 1120 ? 820 : 900 });
    await page.goto(host.url);
    await page.evaluate(() => document.fonts.ready);
    const selectTool = async name => {
      await page.getByRole('navigation', { name: 'tUno tools' }).getByRole('link', { name, exact: true }).click();
      if (width <= 650) await page.getByRole('tab', { name: { Tuner: 'Tune', 'Reference tone': 'Tone', Metronome: 'UnoMet' }[name], exact: true }).click();
    };
    for (const [name, view] of [['Tuner', 'tune'], ['Reference tone', 'tone'], ['Metronome', 'tempo']]) {
      await selectTool(name);
      assert.equal(await page.locator('.tool-card:visible').count(), width <= 650 ? 1 : 3);
      if (view === 'tone') {
        const rows = await page.locator('#view-tone').evaluate(node => {
          const bounds = element => { const { x, y, width } = element.getBoundingClientRect(); return { x, y, width }; };
          return {
            top: [...node.querySelector('.tone-controls').children].map(bounds),
            bottom: [...node.querySelector('.keyboard-heading').children].map(bounds),
          };
        });
        assert.ok(rows.top.every(box => Math.abs(box.y - rows.top[0].y) < 1), 'Top controls share one row');
        assert.ok(Math.abs(rows.bottom[0].x - rows.top[0].x) < 1, 'Note aligns with Play');
        assert.ok(Math.abs(rows.bottom[0].width - rows.top[0].width) < 1, 'Note matches Play width');
        assert.ok(Math.abs(rows.bottom[1].x - rows.top[1].x) < 1, 'Octave aligns with Sustain');
        assert.ok(Math.abs(rows.bottom[1].x + rows.bottom[1].width - rows.top[3].x - rows.top[3].width) < 1, 'Octave spans remaining controls');
        assert.ok(await page.locator('.mini-mic-button').evaluate(mic => {
          const box = mic.getBoundingClientRect(), panel = mic.closest('.mini-pitch').getBoundingClientRect();
          return box.left >= panel.left - 1 && box.right <= panel.right + 1;
        }), width + ' mic stays inside the tuner readout');
        const key = page.locator('.piano-key--white').first();
        const accidental = page.locator('.piano-key--black').first();
        await key.press('Tab');
        assert.ok(await accidental.evaluate(black => {
          const style = getComputedStyle(black);
          return black.matches(':focus-visible') && style.outlineColor === style.color && parseFloat(style.outlineWidth) >= 3;
        }), 'Black key focus uses its contrasting label color');
        await page.keyboard.press('Shift+Tab');
        assert.ok(await accidental.evaluate(black => {
          const box = black.getBoundingClientRect();
          return document.elementFromPoint(box.left + box.width / 4, box.top + box.height / 2) === black;
        }), 'Focused natural leaves the adjacent accidental exposed');
        const selectedNote = (await key.getAttribute('aria-label')).replace('Select ', '');
        await key.click();
        await page.locator('.note-picker-trigger').filter({ hasText: selectedNote }).waitFor();
        const stop = page.locator('.tone-controls').getByRole('button', { name: 'Stop tone', exact: true });
        // The note label updates before AudioContext.resume() finishes, especially in Firefox.
        // Wait for the key's requested playback before stopping it and testing Play again.
        await stop.waitFor();
        await stop.click();
        await page.locator('.tone-sound:visible').selectOption('triangle');
        await page.getByRole('button', { name: 'Play tone', exact: true }).first().click();
        await page.getByRole('button', { name: 'Stop tone', exact: true }).first().waitFor();
        await inspect(width, 'tone-playing-triangle');
        await page.getByRole('button', { name: 'Stop tone', exact: true }).first().click();
      }
      await inspect(width, view);
      await reviewScreenshot(page, { path: `${directory}/${engine.name()}-${width}-${view}.png`, fullPage: true });
    }
    const tempo = page.getByLabel('Tempo (BPM)', { exact: true });
    await tempo.fill('240'); await tempo.press('Enter');
    await inspect(width, 'tempo-240');
    assert.equal(await page.getByRole('button', { name: 'Show beats', exact: true }).isVisible(), false, 'A steady pulse has no beats to show');
    await page.getByLabel('Accent', { exact: true }).selectOption('4/4');
    const accent = page.getByRole('button', { name: 'Accent beat 3', exact: true });
    await accent.click(); assert.equal(await accent.getAttribute('aria-pressed'), 'true');
    await accent.click(); assert.equal(await accent.getAttribute('aria-pressed'), 'false');
    const meter = page.getByLabel('Accent', { exact: true });
    assert.deepEqual(await meter.locator('option').allTextContents(), ['Accent: None', 'Accent: 6/8', 'Accent: 3/4', 'Accent: 4/4', 'Accent: 5/4', 'Accent: 6/4', 'Accent: 7/4']);
    await meter.selectOption('7/4');
    assert.equal(await page.locator('.beat:visible').count(), 7);
    await page.getByRole('button', { name: 'Accent beat 7', exact: true }).click();
    await inspect(width, 'numbers-240');
    await reviewScreenshot(page, { path: `${directory}/${engine.name()}-${width}-numbers.png`, fullPage: true });
    await tempo.fill('96'); await tempo.press('Enter');
    for (const [trigger, option, focus] of [['Tuner accuracy', 'BEG', 'Tuner'], ['Note', 'A', 'Reference tone'], ['Octave', '4', 'Reference tone'], ['Quick subdivision', '7', 'Metronome']]) {
      await selectTool(focus);
      await page.getByRole('button', { name: trigger, exact: true }).click();
      const menu = page.locator('.selector-popup:popover-open');
      const bounds = await menu.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 901);
      const choice = menu.getByRole('menuitemradio', { name: option, exact: true });
      const frequency = page.locator('.selected-tone .muted');
      if (trigger === 'Octave') {
        await choice.focus();
        assert.equal(await frequency.textContent(), '220.0 Hz', 'Browsing leaves A3 selected');
      }
      await choice.click();
      if (trigger === 'Note') assert.equal(await frequency.textContent(), '220.0 Hz');
      if (trigger === 'Octave') assert.equal(await frequency.textContent(), '440.0 Hz', 'Selecting octave 4 moves A3 to A4');
      assert.equal(await menu.count(), 0);
      assert.equal(await page.locator(`#view-${{ Tuner: 'tuner', 'Reference tone': 'tone', Metronome: 'metronome' }[focus]}`).isVisible(), true, 'Quick selectors preserve focus view');
    }
    await selectTool('Reference tone');
    await page.locator('.tool-card').nth(1).getByRole('button', { name: '40%', exact: true }).click();
    const slider = page.getByLabel('Quick tone volume', { exact: true });
    await slider.fill('63'); await slider.press('ArrowRight');
    await reviewScreenshot(page, { path: `${directory}/${engine.name()}-${width}-volume.png`, fullPage: true });
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.tool-card').nth(1).getByRole('button', { name: '64%', exact: true }).isVisible(), true);
    await selectTool('Metronome');
    const tools = () => page.locator('.focus-navigation a, .shell-bar :is(.shell-home, .shell-area, .activity-share-button, .shell-class)').filter({ visible: true }).evaluateAll(links => links.map(link => { const { x, y, width, height } = link.getBoundingClientRect(); return [x + scrollX, y + scrollY, width, height]; }));
    // The bottom strip can leave the page scrolled. At the top, the button belongs in the header.
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator('.stop-all-slot:not(.stop-all-slot--away)').waitFor({ state: 'attached' });
    const quiet = await tools();
    await page.getByRole('button', { name: 'Start metronome', exact: true }).first().click();
    const stopAll = page.getByRole('button', { name: 'Stop all audio', exact: true });
    await stopAll.waitFor();
    const play = page.locator('.metronome-play');
    assert.equal((await play.textContent()).trim(), 'Stop', `${width}px: one word stops the metronome at every size`);
    if (width <= 650) {
      const [button, strip] = [await play.boundingBox(), await page.locator('.rhythm-controls').boundingBox()];
      assert.ok(Math.abs(button.x - strip.x) < 1 && Math.abs(button.width - strip.width) < 1, `${width}px: Stop fills the card`);
    }
    assert.deepEqual(await tools(), quiet, `${width}px: nothing moves when Stop all audio appears`);
    const stop = await stopAll.boundingBox();
    assert.ok(stop.width >= 44 && stop.height >= 44 && quiet.every(([x, y, w, h]) => w >= 44 && (x + w <= stop.x || stop.x + stop.width <= x || y + h <= stop.y || stop.y + stop.height <= y)), `${width}px: Stop all audio has its own place`);
    for (const name of ['Tuner', 'Reference tone', 'Metronome']) {
      await page.getByRole('navigation', { name: 'tUno tools' }).getByRole('link', { name, exact: true }).click();
      assert.deepEqual([await tools(), await stopAll.boundingBox()], [quiet, stop], `${width}px: ${name} leaves the tools and Stop all audio in place`);
    }
    await page.setViewportSize({ width, height: 420 });
    await page.evaluate(() => scrollTo(0, 260));
    await page.locator('.stop-all-slot--away').waitFor();
    const kept = await stopAll.boundingBox();
    assert.ok(kept.y >= 0 && kept.y + kept.height <= 420 && kept.x >= 0 && kept.x + kept.width <= width, `${width}px: Stop all audio stays in reach after scrolling`);
    assert.ok(await stopAll.evaluate(node => { const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); }), `${width}px: nothing covers it`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.setViewportSize({ width, height: width === 1120 ? 820 : 900 });
    await page.locator('.stop-all-slot:not(.stop-all-slot--away)').waitFor();
    await page.waitForFunction(() => document.querySelector('.beat[aria-current="true"]'));
    await inspect(width, 'playing');
    await page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click();
    if (width <= 650) {
      const nav = page.getByRole('navigation', { name: 'tUno tools' });
      for (const [name, view] of [['Tuner', 'tuner'], ['Reference tone', 'tone'], ['Metronome', 'metronome']]) {
        const selectedBefore = await page.getByRole('tab', { selected: true }).textContent();
        await nav.getByRole('link', { name, exact: true }).click();
        assert.equal(await page.getByRole('tab', { selected: true }).textContent(), selectedBefore, 'Main navigation preserves quick panel');
        for (const quick of ['Tune', 'Tone', 'UnoMet']) {
          await page.getByRole('tab', { name: quick, exact: true }).click();
          assert.equal(await page.locator(`#view-${view}`).isVisible(), true, 'Quick tabs preserve main view');
          assert.equal(await nav.getByRole('link', { name, exact: true }).getAttribute('aria-current'), 'page');
          assert.equal(await page.locator('.tool-card:visible').count(), 1);
          await inspect(width, `${view}-quick-${quick.toLowerCase()}`);
        }
      }
      await page.getByRole('tab', { name: 'UnoMet', exact: true }).focus();
      await page.keyboard.press('Home');
      assert.equal(await page.getByRole('tab', { name: 'Tune', exact: true }).getAttribute('aria-selected'), 'true');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.getByRole('tab', { name: 'Tone', exact: true }).getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('.tool-card').nth(1).getByRole('button', { name: '64%', exact: true }).isVisible(), true);
      await page.locator('.tool-card').nth(1).getByRole('button', { name: 'Play tone', exact: true }).click();
      assert.equal(await page.locator('#view-metronome').isVisible(), true, 'Quick tone playback leaves main Tempo view visible');
      await page.locator('.tool-card').nth(1).getByRole('button', { name: 'Stop tone', exact: true }).waitFor();
      await nav.getByRole('link', { name: 'Tuner', exact: true }).click();
      assert.equal(await page.getByRole('tab', { name: 'Tone', exact: true }).getAttribute('aria-selected'), 'true');
      await page.getByRole('tab', { name: 'UnoMet', exact: true }).click();
      await page.getByRole('tab', { name: 'Tone', exact: true }).click();
      await page.locator('.tool-card').nth(1).getByRole('button', { name: 'Stop tone', exact: true }).click();
      assert.equal(await page.locator('#view-tuner').isVisible(), true);
      await reviewScreenshot(page, { path: `${directory}/${engine.name()}-${width}-independent.png`, fullPage: true });
      await page.setViewportSize({ width: 1120, height: 900 });
      await page.waitForFunction(() => [...document.querySelectorAll('.tool-card')].filter(node => node.checkVisibility()).length === 3);
      await page.setViewportSize({ width, height: 900 });
      await page.getByRole('tab', { name: 'Tone', exact: true }).waitFor();
      await page.waitForFunction(() => [...document.querySelectorAll('.tool-card')].filter(node => node.checkVisibility()).length === 1);
      assert.equal(await page.getByRole('tab', { name: 'Tone', exact: true }).getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('#view-tuner').isVisible(), true);
      await selectTool('Metronome');
    }
    assert.ok(await page.locator('.tool-tap img').getAttribute('src').then(src => src.startsWith('data:image/svg+xml')));
  }
  // A busy browser reports several scroll positions in one batch. Only the last one says where the page is.
  const busy = await browser.newPage({ viewport: { width: 1120, height: 420 } });
  await busy.addInitScript(() => {
    const Native = window.IntersectionObserver;
    window.IntersectionObserver = class extends Native {
      constructor(report, options) {
        const held = [];
        let timer;
        super((entries, observer) => { held.push(...entries); clearTimeout(timer); timer = setTimeout(() => report(held.splice(0), observer), 250); }, options);
      }
    };
  });
  await busy.goto(host.url);
  await busy.getByRole('navigation', { name: 'tUno tools' }).getByRole('link', { name: 'Metronome', exact: true }).click();
  const scrollAndSettle = positions => busy.evaluate(async list => {
    for (const y of list) { scrollTo(0, y); await new Promise(done => setTimeout(done, 80)); }
    await new Promise(done => setTimeout(done, 500));
    return [scrollY > 60 ? 'down' : scrollY, document.querySelector('.stop-all-slot').classList.contains('stop-all-slot--away')];
  }, positions);
  assert.deepEqual(await scrollAndSettle([0]), [0, false]);
  assert.deepEqual(await scrollAndSettle([260, 0]), [0, false], 'Stop all audio returns to the header after a quick scroll down and up');
  assert.deepEqual(await scrollAndSettle([260, 0, 260]), ['down', true], 'Stop all audio stays in reach after a quick scroll up and down');
  await busy.close();
  assert.deepEqual(errors, []);
  await writeFile(`${directory}/${engine.name()}-results.json`, JSON.stringify(findings, null, 2));
  console.log(`${engine.name()}: ${findings.length} layout checks; all views, 10 widths, popovers, live beats, 240 BPM and SVG tap target passed.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally { await browser.close(); await host.close(); }
