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
  { width: 844, height: 390, hasTouch: true }, { width: 768, height: 1024, hasTouch: true }, { width: 360, height: 640, hasTouch: true }, { width: 512, height: 384 }];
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
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => problems.push(`${where}: ${error.message}`));
  await page.addInitScript(([part, valves, edge]) => {
    localStorage.setItem('tunotes:fingering-warm-up', 'seen');
    localStorage.setItem('tunotes:fingering-tip-dismissed', 'true');
    if (edge) for (const turn of ['portrait', 'landscape']) for (const device of ['touch', 'keys']) for (const height of ['short', 'regular'])
      localStorage.setItem(['tunotes:hand-fit:v1', part, valves, turn, device, height].join(':'), JSON.stringify({ edge, flip: false, size: 60, pitch: 70, reach: 12, along: 50 }));
  }, [part, valves, edge]);
  await page.goto(new URL('/notes/?mode=practice', host.url).href);
  // Offline storage is off here, and its notice would take a line in the middle of a round.
  await page.addStyleTag({ content: '#offline-status { display: none !important }' });
  const setup = page.locator('.tug-inline:visible'), field = name => setup.getByLabel(name, { exact: true });
  await setup.waitFor();
  await field('Activity').selectOption('play');
  await field('Part').selectOption(part);
  await field('Answer method').selectOption(method);
  if (pace !== 'Normal') await page.getByRole('button', { name: pace, exact: true }).first().click();
  await page.locator('#notes-practice .start-split-main').click();
  const actions = page.locator('.practice-play > .control-row');
  await actions.getByRole('button', { name: 'Finish', exact: true }).waitFor();
  // The slide asks where to go before its first round.
  const place = page.locator('dialog.slide-place[open]');
  await page.waitForTimeout(400);
  if (await place.count()) { await place.getByRole('button', { name: 'Use default', exact: true }).click(); await place.waitFor({ state: 'hidden' }); await page.waitForTimeout(300); }
  const places = () => actions.locator('button:visible').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect(); return node.textContent + ' ' + Math.round(box.x) + ',' + Math.round(box.y);
  }).join(' | '));
  // Every way to answer stays in reach: beside the round, or behind Tools where there is no room.
  if (!await page.locator('.interaction-selector button:visible').count()) {
    const tools = page.locator('.stand-tools');
    await tools.click();
    for (const way of ['Note Names', 'Solfège', 'Mic'])
      if (!await page.locator('.interaction-selector:visible').getByRole('button', { name: way, exact: true }).count()) problems.push(`${where}: ${way} is out of reach`);
    await tools.click();
    await page.locator('.practice-play-header h2').evaluate(node => node.focus());
  }
  // The count-in gives way to the beats without moving anything beside them.
  const heading = () => page.locator('.practice-play-header').evaluate(header => [...header.querySelectorAll('h2, .practice-beats, .practice-beats b, button')].filter(node => node.getClientRects().length).map(node => {
    const box = node.getBoundingClientRect(); return (node.ariaLabel || node.textContent) .replace(/^(Count in|Beat)/, '') + ' ' + [box.x, box.y, box.width].map(Math.round);
  }).join(' | '));
  if (pace !== 'Normal') {
    const label = page.locator('.practice-beats[data-counting-in="true"]');
    if (!await label.count()) problems.push(`${where}: the count-in was over before it was measured`);
    const counting = await heading();
    await page.locator('.practice-beats[data-counting-in="false"]').waitFor();
    const beating = await heading();
    if (counting !== beating) problems.push(`${where}: the header moved after the count-in, ${counting} -> ${beating}`);
  }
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
    // Start focuses the name of the notes. Its frame must not reach the score.
    const title = document.querySelector('.practice-play-header h2'), style = getComputedStyle(title), score = document.querySelector('.practice-play .counts').getBoundingClientRect();
    const reach = title.getBoundingClientRect().bottom + (title === document.activeElement ? parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth) : 0);
    if (score.height && score.top < reach - 1 && score.left < title.getBoundingClientRect().right) found.push('the name of the notes covers the score');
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
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (jobs.length) { const job = jobs.shift(); await run(job).catch(error => problems.push(`${job.size.width}x${job.size.height} ${job.layout[1]}, ${job.pace}: ${error.message}`)); }
  }));
  assert.deepEqual(problems, []);
  console.log(`${engine}: ${total} round layouts hold together`);
} finally { await browser.close(); await host.close(); }
