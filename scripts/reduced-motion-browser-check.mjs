import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { community } from './built-brand.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

// Less motion must never take a drawing apart. Each head stays on its own neck in UnoMet
// and on the Show & Tail metronome, stopped or playing, and it never nods.
const engine = process.env.TUNO_BROWSER || 'chromium';
const out = 'dist/validation/reduced-motion-' + engine;
await mkdir(out, { recursive: true });
const themes = ['sunny', 'under', 'wonderland', 'classic'];
const buddies = community ? ['Uno'] : ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels'];
const host = await hostBuild();
const problems = [];
const expect = (ok, message) => { if (!ok) { problems.push(message); console.error('✗ ' + message); } };

// Runs in the page. Everything is measured on screen, after every nested transform and CSS rule.
function install() {
  const dog = () => [...document.querySelectorAll('.pulse-dog')].find(node => node.checkVisibility());
  const drawing = () => dog().querySelector(':scope > svg');
  const head = svg => svg.querySelector('.uno-head') ?? svg.querySelector('[id$="-head"], [id$="-Head"]');
  const heads = svg => svg.querySelector('[data-squirrel]') ? [...svg.querySelectorAll('[data-squirrel] [data-part=head]')] : [head(svg)];
  const place = (svg, skull = head(svg)) => {
    const m = svg.getScreenCTM().inverse().multiply(skull.getScreenCTM());
    return ['a', 'b', 'c', 'd', 'e', 'f'].map(key => +m[key].toFixed(3));
  };
  window.heads = {
    ready: () => !!dog() && !!drawing() && !!head(drawing()),
    place: () => heads(drawing()).flatMap(skull => place(drawing(), skull)),
    // How much of the head lies over solid coat, as a share of the head.
    overlap() {
      const svg = drawing();
      return Math.min(...heads(svg).map(skull => this.contact(svg, skull)));
    },
    contact(svg, skull) {
      const solid = node => {
        if (node.closest('defs, clipPath, mask, [id$="tail" i], .buddy-tail, .uno-tail') || !node.checkVisibility({ opacityProperty: true })) return false;
        // Shading may run past its clip, except on Classic Ollie, whose chest is shaded right up to his neck, and a shadow on the floor is not part of him.
        if ((node.parentElement.closest('[clip-path]') && !node.closest('[data-drawing="ollie/classic-beat"] [id$="-torso"]')) || (node.localName === 'ellipse' && !skull.contains(node))) return false;
        const style = getComputedStyle(node);
        return style.fill !== 'none' && Number(style.fillOpacity) > .9;
      };
      const squirrel = skull.closest('[data-squirrel]');
      const shapes = [...(squirrel ? skull : svg).querySelectorAll('path, ellipse, circle, rect')].filter(solid)
        .map(node => ({ node, inverse: node.getScreenCTM()?.inverse() })).filter(shape => shape.inverse);
      if (squirrel) {
        // The trunk is painted by <use>. Test the original path in the visible instance's
        // coordinates. A second squirrel, a raised paw or a bushy tail cannot stand in for it.
        const coat = squirrel.querySelector('use[href$="-trunk-line"]:not([stroke])');
        if (!coat || !solid(coat)) return 0;
        const node = svg.getElementById(coat.getAttribute('href').slice(1));
        if (!squirrel.contains(node)) return 0;
        shapes.push({ node, inverse: coat.getScreenCTM().inverse() });
      }
      const inside = (list, x, y) => list.some(({ node, inverse }) => node.isPointInFill(new DOMPoint(x, y).matrixTransform(inverse)));
      const face = shapes.filter(shape => skull.contains(shape.node)), body = shapes.filter(shape => !skull.contains(shape.node));
      const box = skull.getBoundingClientRect(), steps = 36;
      let all = 0, both = 0;
      for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) {
        const x = box.x + box.width * (i + .5) / steps, y = box.y + box.height * (j + .5) / steps;
        if (!inside(face, x, y)) continue;
        all++;
        if (inside(body, x, y)) both++;
      }
      return all ? both / all : 0;
    },
    // Every distinct way the head was drawn while the beat ran. One means it held still.
    // His breathing, blinks and beat all have to stop, and nothing may ease.
    async watch(ms, wanted = 0) {
      const seen = new Set(), tail = new Set(), beats = new Set();
      for (const start = performance.now(); performance.now() - start < ms || (beats.size < wanted && performance.now() - start < 6000);) {
        const svg = drawing(), skull = head(svg);
        seen.add(heads(svg).map(node => place(svg, node).join() + node.outerHTML).join());
        tail.add(svg.outerHTML.replace(skull.outerHTML, ''));
        const beat = document.querySelector('.pet-tempo')?.dataset.beat ?? document.querySelector('.beats')?.dataset.current;
        if (beat) beats.add(beat);
        await new Promise(requestAnimationFrame);
      }
      return { heads: seen.size, tails: tail.size, beats: beats.size, moving: heads(drawing()).flatMap(node => node.getAnimations({ subtree: true })).length };
    },
    // Anything placed by a transform attribute that a style then cancels, anywhere on the page.
    cancelled: () => [...document.querySelectorAll('svg [transform]')].filter(node => {
      if (!node.checkVisibility() || node.closest('defs')) return false;
      const own = node.transform?.baseVal.consolidate()?.matrix;
      return own && ['a', 'b', 'c', 'd', 'e', 'f'].some((key, i) => Math.abs(own[key] - [1, 0, 0, 1, 0, 0][i]) > .001) &&
        getComputedStyle(node).transform === 'none';
    }).map(node => (node.closest('svg').dataset.uno ?? '') + ' ' + node.localName + '#' + node.id + '.' + (node.getAttribute('class') ?? '')),
    choose(buddy, theme) {
      for (const [key, newValue] of [['tuno.buddy.v1', buddy], ['tuno.theme.v1', theme]]) {
        localStorage.setItem(key, newValue);
        window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
      }
    },
  };
}

const wide = { width: 1366, height: 650 };
async function open(browser, path) {
  const context = await browser.newContext({ viewport: wide, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => problems.push(path + ': ' + error.message));
  await page.addInitScript(`(${install})()`);
  await page.goto(new URL(path, host.url).href);
  return page;
}
const surfaces = {
  'UnoMet': {
    path: '/tempo/', modes: ['edges', 'bounce', 'sides'],
    prepare: async () => {},
    async quicken(page) {
      const tempo = page.getByLabel('Tempo (BPM)', { exact: true });
      await tempo.fill('240'); await tempo.press('Enter');
    },
    start: page => page.getByRole('button', { name: 'Start metronome', exact: true }).first().click(),
    stop: page => page.getByRole('button', { name: 'Stop metronome', exact: true }).first().click(),
    tap: page => page.locator('.pet-head').press('Enter'),
    frame: page => page.locator('.pet-tempo'),
    async mode(page, mode) {
      for (let i = 0; i < 3 && await page.locator('.pet-tempo').getAttribute('data-tail-motion') !== mode; i++) await page.locator('.pet-body').press('Enter');
      assert.equal(await page.locator('.pet-tempo').getAttribute('data-tail-motion'), mode);
    },
  },
  'Show & Tail': {
    path: '/board/', modes: ['edges'],
    async prepare(page) {
      await page.locator('.welcome').waitFor();
      await page.getByRole('button', { name: 'Metronome', exact: true }).click();
      await page.getByLabel('Meter', { exact: true }).selectOption('4/4');
    },
    async quicken(page) {
      const bpm = page.getByLabel('Beats per minute', { exact: true });
      await bpm.fill('240'); await bpm.press('Enter');
    },
    start: page => page.locator('.met-face').locator('xpath=..').getByRole('button', { name: 'Start', exact: true }).click(),
    stop: page => page.locator('.met-face').locator('xpath=..').getByRole('button', { name: 'Stop', exact: true }).click(),
    tap: page => page.locator('.tap-friend').press('Enter'),
    frame: page => page.locator('.met-face'),
    mode: async () => {},
  },
};

async function review(browser, name, surface) {
  const page = await open(browser, surface.path);
  try {
    await surface.prepare(page);
    const pairs = themes.flatMap(theme =>
      (theme === 'sunny' || theme === 'classic' ? buddies : ['Uno']).map(buddy => [theme, buddy]),
    );
    for (const [theme, buddy] of pairs) {
      const who = [name, theme, buddy].join(' ');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.evaluate(([b, t]) => window.heads.choose(b, t), [buddy, theme]);
      await page.waitForFunction(b => document.querySelector('.pulse-dog')?.dataset.buddy === b && window.heads.ready(), buddy);
      const size = (await page.evaluate(() => document.querySelector('.pulse-dog > svg').viewBox.baseVal.height));
      // Where his head belongs, from the same drawing with motion allowed. Idle breathing moves it a little.
      const resting = await page.evaluate(() => window.heads.place());
      assert.equal(resting.length, buddy === 'Squirrels' ? 12 : 6, `${who} has all heads`);
      const joined = async state => {
        const { place, overlap, cancelled } = await page.evaluate(() => ({ place: window.heads.place(), overlap: window.heads.overlap(), cancelled: window.heads.cancelled() }));
        const drift = Math.max(...place.flatMap((_, i) => i % 6 === 4 ?
          [Math.hypot(place[i] - resting[i], place[i + 1] - resting[i + 1]) / size] : []));
        expect(drift < .03, `${who}, ${state}: his head is ${(drift * 100).toFixed(1)}% of the drawing away from its place`);
        expect(overlap > .03, `${who}, ${state}: detached head (${(overlap * 100).toFixed(1)}% overlaps the body)`);
        expect(!cancelled.length, `${who}, ${state}: a style cancels the transform that places ${cancelled.join(', ')}`);
        return place;
      };
      // Firefox announces a change of this setting only when it draws. Two changes between drawings would go unnoticed.
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      // Ask for less motion in the middle of a nod. The nod ends at once.
      // A busy browser can take longer than that nod to pass the setting on, so look one drawing after it arrived.
      await page.evaluate(() => {
        const wish = window.wish = matchMedia('(prefers-reduced-motion: reduce)');
        window.calmed = new Promise(done => wish.addEventListener('change', () => requestAnimationFrame(() => requestAnimationFrame(done)), { once: true }));
      });
      await surface.tap(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => window.calmed);
      const still = await joined('stopped');
      const quiet = async (state, ms, beats) => {
        const seen = await page.evaluate(args => window.heads.watch(...args), [ms, beats]);
        expect(seen.heads === 1 && !seen.moving, `${who}, ${state}: his head moved with reduced motion (${seen.heads} drawings, ${seen.moving} animations)`);
        return seen;
      };
      await surface.tap(page);
      await quiet('tapped', 300);
      await reviewScreenshot(surface.frame(page), { path: `${out}/${name.replace(/\W+/g, '-')}-${theme}-${buddy}-stopped.png` });
      // The taps set a slow tempo.
      await surface.quicken(page);
      await surface.start(page);
      const modes = surface.modes.length > 1 && !((theme === 'sunny' || theme === 'classic') && (buddy === 'Uno' || buddy === 'Squirrels'))
        ? ['bounce'] : surface.modes;
      for (const mode of modes) {
        await surface.mode(page, mode);
        await page.waitForFunction(() => document.querySelector('.pet-tempo')?.dataset.beat || document.querySelector('.beats')?.dataset.current >= 0);
        const state = 'playing ' + mode;
        assert.deepEqual(await joined(state), still, `${who}, ${state}: he sits as he did when stopped`);
        const seen = await quiet(state, 500, 2);
        // Watch real beats, however busy the computer is.
        assert(seen.beats > 1, `${who}, ${state}: no beat ran while we watched`);
        if (mode === 'bounce') await reviewScreenshot(surface.frame(page), { path: `${out}/${name.replace(/\W+/g, '-')}-${theme}-${buddy}-playing.png` });
      }
      if (surface.modes.length === 1) await reviewScreenshot(surface.frame(page), { path: `${out}/${name.replace(/\W+/g, '-')}-${theme}-${buddy}-playing.png` });
      await surface.stop(page);
      await joined('stopped again');
      if (theme === 'sunny' || theme === 'classic') for (const profile of primaryViewports) {
        await page.setViewportSize(profile.viewport);
        await joined('at ' + profile.id + ' size');
      }
      await page.setViewportSize(wide);
    }
  } catch (error) {
    await captureFailure(browser, error, name.replace(/\W+/g, '-'));
    throw error;
  } finally {
    await page.context().close();
  }
}

// Run both metronomes sequentially in one browser to avoid concurrent software rendering pressure.
try {
  if (community) console.log('Community pulse has no separate head. Nothing to join.');
  else {
    const browser = await { chromium, firefox }[engine].launch();
    try {
      const failed = [];
      for (const [name, surface] of Object.entries(surfaces)) {
        try { await review(browser, name, surface); }
        catch (error) { failed.push(error); }
      }
      if (failed.length) throw new AggregateError(failed, 'Reduced motion check failed');
      assert.deepEqual(problems, []);
      console.log(`Heads stay joined and still with reduced motion in ${engine}: ${buddies.length} buddies in sunny/classic + Uno in under/wonderland, ${Object.keys(surfaces).join(' and ')}.`);
    } finally {
      await browser.close();
    }
  }
} finally {
  await host.close();
}
