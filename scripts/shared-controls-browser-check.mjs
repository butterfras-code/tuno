// Each shared button, menu and choice by itself, in every theme: readable, big enough to tap, usable from the keyboard
// and visibly pressed. It opens the control reference page (scripts/controls/specimen.ts), so no server or build is needed.
import assert from 'node:assert/strict';
import { THEMES } from '../src/shared/theme/registry.ts';
import { specimenPage } from './controls/build.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { captureFailure } from './verification-screenshots.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const TEXT = 4.5, EDGE = 3, TAP = 44;
const html = await specimenPage();
const browser = await { chromium, firefox }[process.env.TUNO_BROWSER || 'chromium'].launch();

/** Runs in the page. What someone can see of each control: its text against what is really behind it, and its size. */
function look() {
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const paint = colors => {
    ctx.clearRect(0, 0, 1, 1);
    for (const color of colors) { ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); }
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const light = rgb => rgb.reduce((sum, byte, i) => { const c = byte / 255; return sum + [.2126, .7152, .0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); }, 0);
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const behind = node => { const layers = []; for (let at = node; at; at = at.parentElement) layers.unshift(getComputedStyle(at).backgroundColor); return ['white', ...layers]; };
  return [...document.querySelectorAll('#shared :is(h2, .ui-control, .field-label, .segmented-option)')].map(node => {
    const css = getComputedStyle(node), box = node.getBoundingClientRect(), back = behind(node);
    return {
      name: node.getAttribute('aria-label') || node.textContent.trim().slice(0, 20), control: node.matches('.ui-control'), disabled: node.matches(':disabled'),
      width: box.width, height: box.height, text: contrast(paint([...back, css.color]), paint(back)),
      cut: node.matches('button') && (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1),
    };
  });
}

/** Runs in the page. The focus ring of the focused control against the surface around it. */
function ring() {
  const node = document.activeElement, css = getComputedStyle(node), around = getComputedStyle(node.closest('section')).backgroundColor;
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const light = color => {
    ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).reduce((sum, byte, i) => { const c = byte / 255; return sum + [.2126, .7152, .0722][i] * (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); }, 0);
  };
  const [x, y] = [light(css.outlineColor), light(around)].sort((a, b) => b - a);
  return { seen: node.matches(':focus-visible') && css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) >= 2, contrast: (x + .05) / (y + .05) };
}

async function exercise(theme, { id, viewport, hasTouch }) {
  const page = await browser.newPage({ viewport, hasTouch, reducedMotion: 'reduce' }), errors = [], at = `${theme} ${id}`;
  page.setDefaultTimeout(10_000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('http://tuno.test/**', route => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('http://tuno.test/?theme=' + theme);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at}: the page is wider than the screen`);

  const readable = async when => {
    const seen = await page.evaluate(look);
    assert.equal(seen.filter(item => item.control).length, 8, `${at}: every shared control is on the page`);
    for (const item of seen) {
      if (!item.disabled) assert.ok(item.text >= TEXT, `${at}: “${item.name}” is hard to read ${when} (${item.text.toFixed(2)})`);
      if (item.control) assert.ok(item.width >= TAP && item.height >= TAP, `${at}: “${item.name}” is too small to tap (${item.width.toFixed(0)}×${item.height.toFixed(0)})`);
      assert.ok(!item.cut, `${at}: “${item.name}” does not fit its button`);
    }
  };
  await readable('at rest');

  const shared = page.locator('#shared'), button = name => shared.getByRole('button', { name, exact: true }), hints = button('Hints');
  await page.evaluate(() => {
    window.pressed = [];
    for (const node of document.querySelectorAll('#shared button')) node.addEventListener('click', () => window.pressed.push(node.getAttribute('aria-label') || node.textContent));
  });
  const names = ['Continue', 'Cancel', 'Start', 'Delete', 'Add', 'Hints'];

  // A press shows while it is held, and only then.
  for (const name of names) {
    const paint = () => button(name).evaluate(node => { const css = getComputedStyle(node); return [css.boxShadow, css.translate, css.backgroundColor].join(); });
    await button(name).hover();
    const before = await paint();
    await page.mouse.down();
    assert.notEqual(await paint(), before, `${at}: “${name}” looks the same while it is pressed`);
    await page.mouse.up();
  }
  assert.deepEqual(await page.evaluate(() => window.pressed.splice(0)), names, `${at}: each press counts once`);
  assert.equal(await hints.getAttribute('aria-pressed'), 'true', `${at}: a choice stays on`);
  await page.mouse.move(0, 0);
  await readable('when it is on');
  await button('Unavailable').click({ force: true });
  assert.deepEqual(await page.evaluate(() => window.pressed.splice(0)), [], `${at}: a switched-off button does nothing`);

  // The same again from the keyboard alone, in reading order.
  await page.getByLabel('Theme', { exact: true }).focus();
  for (const name of names) {
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent), name, `${at}: Tab goes to the next button`);
    const focus = await page.evaluate(ring);
    assert.ok(focus.seen && focus.contrast >= EDGE, `${at}: “${name}” does not show clearly that the keyboard is on it (${focus.contrast.toFixed(2)})`);
    await page.keyboard.press(name === 'Hints' ? 'Space' : 'Enter');
  }
  assert.deepEqual(await page.evaluate(() => window.pressed.splice(0)), names, `${at}: the keyboard presses every button`);
  assert.equal(await hints.getAttribute('aria-pressed'), 'false', `${at}: Space turns a choice off again`);
  const level = shared.getByLabel('Level', { exact: true });
  await page.keyboard.press('Tab');
  assert.ok(await level.evaluate(node => node === document.activeElement), `${at}: Tab reaches the menu`);
  assert.ok((await page.evaluate(ring)).seen, `${at}: the menu shows that the keyboard is on it`);
  await page.keyboard.press('ArrowDown');
  assert.equal(await level.inputValue(), '2', `${at}: the arrow keys change the menu`);
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  assert.ok(await shared.getByRole('radio', { name: 'Rhythm' }).isChecked(), `${at}: the arrow keys change a choice of two`);
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  const screens = primaryViewports.filter(({ id }) => ['phone', 'chromebook'].includes(id));
  assert.equal(screens.length, 2);
  for (const { id } of THEMES) await Promise.all(screens.map(screen => exercise(id, screen)));
  console.log(`Shared controls passed in ${THEMES.length} themes.`);
} catch (error) {
  await captureFailure(browser, error);
  throw error;
} finally {
  await browser.close();
}
