import { toFeedback } from './dig-ending.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { THEMES } from '../src/shared/theme/registry.ts';
import { chromium, firefox } from './test-browsers.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { hostBuild } from './test-host.mjs';
import { tugOnScreen, notesMode, choosePreset, configureMultiplayerNotes, openIntro } from './notes-setup-helpers.mjs';
import { checkPairs } from './controls/measure.mjs';
import { checkControlDeployment } from './controls/deployment.mjs';
import { captureFailure } from './verification-screenshots.mjs';

const probe = await readFile(new URL('controls/probe.css', import.meta.url), 'utf8');
const host = await hostBuild();
const browser = await ({ chromium, firefox })[process.env.TUNO_BROWSER || 'chromium'].launch();

async function exercise(page, theme, touch, full = true) {
  const open = async route => {
    await page.goto(new URL('/' + route + '/?theme=' + theme, host.url).href);
    await page.locator('html[data-theme=' + theme + ']').waitFor();
    await page.evaluate(() => document.fonts.ready);
    // A browser fills an open menu itself wherever its options have no surface, usually with white.
    const bare = await page.evaluate(() => [...document.querySelectorAll('option')].filter(node => /, 0\)$|^transparent$/.test(getComputedStyle(node).backgroundColor)).map(node => node.text));
    assert.deepEqual(bare, [], route + ' in ' + theme + ': menus sit on a theme surface');
  };
  const activate = node => touch ? node.tap() : node.press('Space');
  async function inspect(selector, role, active = false) {
    const node = page.locator(selector + ':visible');
    await node.waitFor();
    assert(await node.evaluate((el, role) => el.matches('button.ui-control.control--' + role + ':not(.control)'), role), selector);
    const pair = role === 'alternative' ? role : role === 'primary' ? 'accent' : active ? 'teal' : 'cta';
    assert.equal(await node.evaluate(el => el.classList.contains('control--alternative')), role === 'alternative');
    assert.equal(await node.evaluate(el => getComputedStyle(el).opacity), '1');
    const check = async () => {
      const pairs = await page.evaluate(checkPairs, [[selector, pair]]);
      assert(pairs.length && pairs.every(p => p.paired && p.ratio >= 4.5), JSON.stringify({ selector, pairs }));
    };
    await page.mouse.move(0, 0);
    await check();
    if (full) {
      const style = await page.addStyleTag({ content: probe.replace('#probe', '.ui-controls:has(' + selector + ')') });
      await check();
      assert.equal(await node.evaluate(el => getComputedStyle(el).backgroundColor), {
        alternative: 'rgb(255, 221, 251)', accent: 'rgb(0, 76, 82)', teal: 'rgb(50, 51, 116)', cta: 'rgb(69, 17, 120)',
      }[pair]);
      if (pair === 'cta' || pair === 'alternative') {
        const [line, shadow] = await node.evaluate(el => {
          const split = el.closest('.start-split');
          return [getComputedStyle(el).borderTopColor, getComputedStyle(split ?? el).boxShadow];
        });
        if (selector !== '.start-split-main') assert.equal(line, 'rgb(52, 16, 83)');
        // On a phone, Tug's Start floats over the page and has a ring to set it apart.
        if (selector === '.start-split-main' && await page.evaluate(() => innerWidth < 760 && !!document.querySelector('.tug-layout'))) assert.match(shadow, / 0px 0px 0px 4px$/);
        else assert.equal(shadow, 'rgb(40, 6, 61) 0px 3px 0px 0px');
      }
      await style.evaluate(el => el.remove());
    }
    if (role === 'transport') {
      assert.equal(await node.getAttribute('aria-pressed'), String(active));
      assert.equal(await node.evaluate(el => getComputedStyle(el, '::before').content), 'none');
    } else assert.equal(await node.getAttribute('aria-pressed'), null);
    assert(await node.isEnabled());
    if (!full) return node;
    await node.evaluate(el => { el.disabled = true; });
    assert.equal(await node.evaluate(el => getComputedStyle(el).opacity), '0.6');
    await node.evaluate(el => { el.disabled = false; });
    await page.keyboard.press('Tab');
    await node.focus();
    assert(await node.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'));
    if (!touch) {
      const border = await node.evaluate(el => getComputedStyle(el).borderColor);
      await node.hover();
      assert(await node.evaluate((el, previous) => el.matches(':hover') && (previous
        ? getComputedStyle(el).borderColor !== previous
        : getComputedStyle(el).textDecorationLine === 'underline'), role === 'transport' ? border : null), selector);
      await page.mouse.down();
      assert(await node.evaluate((el, transport) => el.matches(':active') && (transport
        ? getComputedStyle(el).translate === '0px 2px'
        : getComputedStyle(el).boxShadow.includes('inset')), role === 'transport'), selector);
      // Release away from the button. Only the keyboard or touch should activate it.
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
    return node;
  }
  for (const [route, selector, start, stop] of [
    ['tone', '.tone-play', 'Play tone', 'Stop tone'],
    ['tempo', '.metronome-play', 'Start metronome', 'Stop metronome'],
  ]) {
    await open(route);
    const play = await inspect(selector, 'transport');
    const named = name => play.and(page.getByRole('button', { name, exact: true })).waitFor();
    await named(start);
    await activate(play);
    await named(stop);
    await inspect(selector, 'transport', true);
    await activate(play);
    await named(start);
    assert.equal(await play.getAttribute('aria-pressed'), 'false');
  }
  await open('notes');
  const inline = await tugOnScreen(page);
  if (full) {
    if (inline) assert.equal(await page.locator('#activity-notes-tab').isVisible(), false);
    const choose = inline ? page.locator('.tug-presets:visible') : await inspect('#activity-notes-tab', 'cta');
    await activate(choose);
    await page.locator('.range-picker-dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.range-picker-dialog[open]').waitFor({state:'hidden'});
    const start = await inspect('.start-split-main', inline ? 'cta' : 'alternative');
    const toggle = page.locator('.start-split-toggle:visible');
    const a = await start.boundingBox(), b = await toggle.boundingBox();
    assert(Math.abs(a.x + a.width - b.x) < .01);
    assert.equal(a.height, b.height);
    await page.keyboard.press('Tab'); // The ring is for the keyboard, and a tap put it away.
    await start.focus();
    assert(await start.evaluate(el => {
      const css = getComputedStyle(el);
      return css.outlineOffset === '-3px' && css.outlineColor === css.color && css.boxShadow === 'none';
    }));
    assert(await toggle.evaluate(el => !el.matches('.ui-control') && el.getAttribute('aria-haspopup') === 'dialog'));
    await activate(toggle);
    await page.locator('.start-split-toggle[aria-expanded=true]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.start-split-toggle[aria-expanded=false]:visible').waitFor();
    if (inline) await openIntro(page, page.url()); else await activate(start);
    await inspect('.preview-start', 'cta');
    await page.locator('.preview-back').click();
    if (inline) await open('notes');
    await choosePreset(page, 'treble-lines-and-spaces');
    if (!inline) assert.equal(await (await inspect('#activity-notes-tab', 'alternative')).innerText(), 'Change notes');
    assert.equal(await (await inspect('.start-split-main', 'cta')).innerText(), 'Start Practice');
    await page.reload();
    assert.equal(await (await inspect('.start-split-main', 'cta')).innerText(), 'Continue');
    await notesMode(page, 'Challenge');
    await inspect('.start-split-main', 'cta');
    await notesMode(page, 'Multi Player');
    if (!inline) await inspect('#multiplayer-notes-tab', 'cta');
    await inspect('.multiplayer-start', inline ? 'cta' : 'alternative');
    await configureMultiplayerNotes(page);
    await inspect('.multiplayer-start', 'cta');

    await open('rhythm');
    await activate(await inspect('.dig-start', 'cta'));
    await inspect('.count-check', 'cta');
    await page.reload();
    const next = await inspect('.exercise-next', 'alternative');
    await activate(next);
    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    const feedback = await inspect('.feedback-action', 'cta');
    await activate(feedback);
    // Nothing is written yet, so the first Check only points to the first count.
    await page.locator('.passage .count-slot').first().focus(); await page.keyboard.press('4');
    await page.locator('.count-check').click(); await toFeedback(page);
    await activate(await inspect('.feedback-action', 'cta'));
    const again = await inspect('.count-check', 'cta');
    assert.equal(await again.innerText(), 'Check Again');
    await activate(again); await toFeedback(page);
    await page.locator('.feedback-snapshot').getByRole('button', { name: 'Edit Counts', exact: true }).waitFor();
    await inspect('.exercise-next', 'alternative');
    await activate(next);
    assert.equal(await (await inspect('.count-check', 'cta')).innerText(), 'Check');
  } else {
    if (!inline) await inspect('#activity-notes-tab', 'cta');
    await inspect('.start-split-main', inline ? 'cta' : 'alternative');
    await notesMode(page, 'Multi Player');
    await inspect('.multiplayer-start', inline ? 'cta' : 'alternative');
    await open('rhythm');
    await activate(await inspect('.dig-start', 'cta'));
    await inspect('.count-check', 'cta');
    await page.reload();
    await inspect('.exercise-next', 'alternative');
  }
}

try {
  checkControlDeployment(host.files);
  const profilesById = Object.fromEntries(primaryViewports.map(profile => [profile.id, profile]));
  const runs = [
    ['chromebook', 'sunny', true],
    ['phone', 'sunny', true],
    ['chromebook', 'classic', true],
    ['chromebook', 'under', false],
    ['chromebook', 'wonderland', false],
    ['phone', 'classic', false],
  ];
  assert.deepEqual(new Set(runs.map(([, theme]) => theme)), new Set(THEMES.map(theme => theme.id)));
  for (const [id, theme, full] of runs) {
    const { viewport, hasTouch } = profilesById[id];
    const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6000);
    await exercise(page, theme, hasTouch, full);
    console.log(id, theme, full ? 'action controls passed' : 'action control theme contrast passed');
    await page.close();
  }
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
  await host.close();
}
