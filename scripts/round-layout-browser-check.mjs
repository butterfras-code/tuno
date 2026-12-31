// A round keeps its controls together in every fingering layout: one row for Pause and Finish,
// nothing cut off or on top of something else, and nothing that moves when a student answers.
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { primaryViewports } from './viewport-profiles.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const browser = await ({ chromium, firefox })[engine].launch();
const host = await hostBuild();
const sizes = [...primaryViewports.map(({ viewport, hasTouch }) => ({ ...viewport, hasTouch })),
  { width: 844, height: 390, hasTouch: true }, { width: 768, height: 1024, hasTouch: true }, { width: 360, height: 640, hasTouch: true }];
// Part, way of answering, wrong-ish keys, and the edge where a hand was rested.
const layouts = [
  ['trumpet-bb', 'trumpet-bb', ['j', 'k', 'l']],
  ['horn-f', 'horn-f', ['q', 'w', 'e', 'v'], 4, 'left'],
  ['horn-f', 'horn-f', ['q', 'w', 'e', 'v'], 4, 'right'],
  ['trombone', 'trombone', ['7']],
  ['violin', 'violin', ['a', 'j']],
  ['keyboards', 'piano', ['s']],
  ['clarinet-bb', 'names', null],
];
const jobs = sizes.flatMap(size => layouts.flatMap(layout => ['Normal', 'Auto Every'].map(pace => ({ size, layout, pace }))));
const problems = [];

async function run({ size, layout: [part, method, keys, valves, edge], pace }) {
  const where = `${size.width}x${size.height} ${method}${edge ? ' ' + edge : ''}, ${pace}`;
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, hasTouch: !!size.hasTouch, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => problems.push(`${where}: ${error.message}`));
  await page.addInitScript(([part, valves, edge]) => {
    localStorage.setItem('tunotes:fingering-warm-up', 'seen');
    localStorage.setItem('tunotes:fingering-tip-dismissed', 'true');
    if (edge) for (const turn of ['portrait', 'landscape']) for (const device of ['touch', 'keys']) for (const height of ['short', 'regular'])
      localStorage.setItem(['tunotes:hand-fit:v1', part, valves, turn, device, height].join(':'), JSON.stringify({ edge, flip: false, size: 60, pitch: 70, reach: 12, along: 50 }));
  }, [part, valves, edge]);
  await page.goto(new URL('/notes/?mode=practice', host.url).href);
  const setup = page.locator('.tug-inline:visible'), field = name => setup.getByLabel(name, { exact: true });
  await setup.waitFor();
  await field('Activity').selectOption('play');
  await field('Part').selectOption(part);
  await field('Answer method').selectOption(method);
  if (pace !== 'Normal') await page.getByRole('button', { name: pace, exact: true }).first().click();
  await page.locator('#notes-practice .start-split-main').click();
  const actions = page.locator('.practice-play > .control-row');
  await actions.getByRole('button', { name: 'Finish', exact: true }).waitFor();
  await page.waitForTimeout(400);
  const places = () => actions.locator('button:visible').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect(); return node.textContent + ' ' + Math.round(box.x) + ',' + Math.round(box.y);
  }).join(' | '));
  const before = await places();
  if (keys) {
    for (const key of keys) await page.keyboard.down(key);
    await page.waitForTimeout(350);
    for (const key of keys) await page.keyboard.up(key);
  } else await page.locator('.answer:visible').nth(9).click();
  await page.waitForTimeout(250);
  const after = await places();
  if (before !== after) problems.push(`${where}: moved, ${before} -> ${after}`);
  for (const problem of await page.evaluate(() => {
    const shown = [...document.querySelectorAll('#home button, #home select, #home summary, .staff-panel')]
      .filter(node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && node.getClientRects().length);
    const name = node => (node.ariaLabel || node.textContent || node.className).trim().slice(0, 24), found = [];
    const boxes = new Map(shown.map(node => [node, node.getBoundingClientRect()]));
    for (const [node, box] of boxes)
      if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) found.push('off the screen: ' + name(node));
    shown.forEach((a, i) => shown.slice(i + 1).forEach(b => {
      if (a.contains(b) || b.contains(a) || a.closest('.piano') && b.closest('.piano')) return;
      const x = boxes.get(a), y = boxes.get(b);
      if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 2) found.push(`overlap: ${name(a)} and ${name(b)}`);
    }));
    const row = document.querySelector('.practice-play > .control-row'), edge = row.getBoundingClientRect();
    const items = [...row.children].filter(node => shown.includes(node) || node.matches('.practice-help')).map(node => node.getBoundingClientRect());
    const middles = items.map(box => (box.top + box.bottom) / 2);
    if (Math.max(...middles) - Math.min(...middles) > 12) found.push('the row of actions wraps');
    if (items.some(box => box.left < edge.left - 1 || box.right > edge.right + 1)) found.push('the row of actions is cut off');
    return found;
  })) problems.push(`${where}: ${problem}`);
  await page.close();
}
try {
  const total = jobs.length;
  await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await run(jobs.shift()); }));
  assert.deepEqual(problems, []);
  console.log(`${engine}: ${total} round layouts hold together`);
} finally { await browser.close(); await host.close(); }
