// Notes, staff lines and words of Chromatic Tug stand out from what is really behind them, in every theme and place.
// The staff is read against the pixels of a picture taken without it, so a missing sheet of paper cannot hide.
import assert from 'node:assert/strict';
import { pressTool } from './board-press.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { captureFailure } from './verification-screenshots.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await tugHost(), problems = [], seen = [];
// Text needs 4.5 to 1, or 3 to 1 when it is large. Notation needs 3 to 1.
const words = 4.5, large = 3, notation = 3;

async function measure(page, where, root, scope = '') {
  await page.locator(root).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const items = await page.evaluate(([root, scope]) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = color => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = color; canvas.fillRect(0, 0, 1, 1); const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
    const out = [];
    const box = [...document.querySelectorAll(root)].find(node => node.checkVisibility() && node.getClientRects().length);
    const add = (kind, name, node, color, rect, big = false) => {
      let opacity = 1;
      for (let up = node; up; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity);
      // A setting that cannot be used now is dim on purpose, and leaves nothing to read.
      if (node.closest(':disabled')) return;
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      if (rect.width < 1 && rect.height < 1 || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return;
      const [r, g, b, a] = rgba(color);
      // Keys scrolled out of their list are not on the screen.
      const list = node.closest('.tug-keys')?.getBoundingClientRect();
      if (list && (rect.top < list.top || rect.bottom > list.bottom)) return;
      out.push({ kind, name, color: [r, g, b, a * opacity], big, spots: [.08, .3, .5, .7, .92].map(share => [Math.min(innerWidth - 1, rect.left + rect.width * share), Math.min(innerHeight - 1, y)]) });
    };
    for (const line of box.querySelectorAll(scope + ' :is(svg.staff, svg[data-music]) line, .tug-keys svg line')) if (line.checkVisibility()) add('notation', 'staff line', line, getComputedStyle(line).stroke, line.getBoundingClientRect());
    for (const head of box.querySelectorAll(scope + ' .notehead, ' + scope + ' [data-symbol], .tug-keys svg > path')) if (head.checkVisibility()) add('notation', head.dataset.symbol ?? 'note', head, getComputedStyle(head).color, head.getBoundingClientRect());
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode, node = text.parentElement, style = getComputedStyle(node);
      if (!text.data.trim() || node.closest('option, .tug-handle, .tug-buddy') || !node.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange(); range.selectNodeContents(text);
      const rect = range.getBoundingClientRect(); if (!rect.width) continue;
      const size = parseFloat(style.fontSize);
      add('text', text.data.trim().slice(0, 24), node, node instanceof SVGElement ? style.fill : style.color, rect, size >= 24 || size >= 18.66 && Number(style.fontWeight) >= 700);
    }
    for (const field of box.querySelectorAll('select, input')) if (field.checkVisibility() && getComputedStyle(field).opacity !== '0') add('text', field.ariaLabel ?? 'field', field, getComputedStyle(field).color, field.getBoundingClientRect());
    return out;
  }, [root, scope]);
  // The same screen without its ink.
  const bare = await page.addStyleTag({ content: `${root}, ${root} * { color: transparent !important; transition: none !important; animation: none !important; } ${root} svg:not(.tug-yard svg) > *, ${root} svg text { visibility: hidden !important; }` });
  const picture = (await page.screenshot({ animations: 'disabled' })).toString('base64');
  await bare.evaluate(node => node.remove());
  const found = await page.evaluate(async ([items, picture]) => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + picture)).blob()), canvas = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
    canvas.drawImage(image, 0, 0);
    const scale = image.width / innerWidth, light = rgb => { const [r, g, b] = rgb.map(n => { n /= 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    return items.map(item => ({ ...item, ratio: Math.min(...item.spots.map(([x, y]) => {
      const back = [...canvas.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data].slice(0, 3), [r, g, b, a] = item.color;
      const ink = [r, g, b].map((n, i) => n * a + back[i] * (1 - a)), [one, two] = [light(ink), light(back)];
      return (Math.max(one, two) + .05) / (Math.min(one, two) + .05);
    })) }));
  }, [items, picture]);
  assert.ok(found.length, where + ' was measured');
  const lowest = {};
  for (const { kind, name, ratio, big } of found) {
    lowest[kind] = Math.min(lowest[kind] ?? 99, ratio);
    const floor = kind === 'notation' ? notation : big ? large : words;
    if (ratio < floor) problems.push(`${where}: ${name} has ${ratio.toFixed(2)}, not ${floor}`);
  }
  seen.push(`${where}: notation ${lowest.notation?.toFixed(1) ?? '-'}, words ${lowest.text?.toFixed(1) ?? '-'}`);
  return found;
}
async function tour(browser, theme, { id, viewport, hasTouch }) {
  const context = await browser.newContext({ viewport, hasTouch: !!hasTouch, reducedMotion: 'reduce', serviceWorkers: 'block' }), page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => problems.push(error.message));
  await page.addInitScript(() => localStorage.setItem('tunotes:fingering-warm-up', 'seen'));
  const at = place => `${theme}, ${id}, ${place}`;
  const notes = async (path = '/notes/?mode=practice') => { const url = new URL(path, host.origin); url.searchParams.set('theme', theme); await page.goto(url.href); };
  await notes();
  const tug = page.locator('.tug-inline:visible');
  await tug.locator('.tug-handle').waitFor();
  const staffed = found => assert.ok(found.filter(item => item.kind === 'notation').length > 5, 'The staff and its notes were measured');
  const show = selector => tug.locator(selector).first().evaluate(node => node.scrollIntoView({ block: 'center' }));
  await measure(page, at('setup'), '.tug-inline', '.tug-score');
  await tug.getByLabel('Major key', { exact: true }).click(); await tug.locator('.tug-keys').waitFor();
  await measure(page, at('key list'), '.tug-keys');
  await tug.locator('.tug-keys').getByRole('button', { name: 'D major', exact: true }).click();
  await tug.getByRole('button', { name: 'Edit notes', exact: true }).click(); await show('.tug-paper');
  staffed(await measure(page, at('editing'), '.tug-inline', '.tug-score'));
  await tug.getByRole('button', { name: 'Done', exact: true }).click();
  await page.getByRole('button', { name: 'Start Practice', exact: true }).first().click();
  await page.locator('.answer:visible').first().waitFor();
  staffed(await measure(page, at('during play'), '.staff-panel'));
  for (let i = 0; i < 4; i++) { await page.locator('.answer:visible:enabled').nth(i).click(); await page.waitForTimeout(250); const next = page.getByRole('button', { name: 'Continue', exact: true }); if (await next.isVisible()) await next.click(); }
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.locator('.tug-outro[open] .outro-score svg').waitFor(); await page.waitForTimeout(500);
  // A note left out of the next goal is dimmed, and still has to be read.
  await page.locator('.outro-note').first().evaluate(node => node.classList.add('is-away'));
  await measure(page, at('results'), '.tug-outro[open]', '.outro-score');
  await page.goto(new URL('/board/?theme=' + theme, host.origin).href);
  await ticket(page);
  await page.locator('.ticket-notes-window .tug-paper').evaluate(node => node.scrollIntoView({ block: 'center' }));
  staffed(await measure(page, at('Entry Ticket'), '.ticket-notes-window', '.tug-score'));
  await context.close();
}
async function ticket(page) {
  await page.locator('main:not([inert]) .dock').waitFor();
  await pressTool(page, 'Entry Ticket');
  const card = page.locator('[data-kind=ticket]'), button = name => card.getByRole('button', { name, exact: true });
  await button('Whole band').click(); await button('Set the range').click(); await button('Change notes').click();
  await page.locator('.ticket-notes-window .tug-handle').waitFor();
}
try {
  const sizes = primaryViewports.filter(({ id }) => ['chromebook', 'phone'].includes(id));
  const jobs = ['sunny', 'under', 'wonderland', 'classic'].flatMap(theme => sizes.map(size => [theme, size]));
  await Promise.all(Array.from({ length: 4 }, async () => {
    const browser = await ({ chromium, firefox })[engine].launch();
    try { while (jobs.length) await tour(browser, ...jobs.shift()); } catch (error) { await captureFailure(browser, error); throw error; } finally { await browser.close(); }
  }));
  console.log(seen.sort().join('\n'));
  assert.deepEqual([...new Set(problems)], []);
  console.log(engine + ': Chromatic Tug stands out from its background in every theme');
} finally { await host.close(); }
