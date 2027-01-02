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
  ['trumpet-bb', 'trumpet-bb', ['j', 'k', 'l'], 3, 'left'],
  ['trombone', 'trombone', ['7']],
  ['violin', 'violin', ['a', 'j']],
  ['keyboards', 'piano', ['s']],
  ['clarinet-bb', 'names', null],
];
const autoEveryLayouts = new Set(['horn-f:left', 'names:']);
const mirrorSizes = new Set(['390x844', '844x390', '1366x650']);
const jobs = sizes.flatMap(size => {
  const key = `${size.width}x${size.height}`;
  return layouts.flatMap(layout => {
    const [, method, , , edge] = layout;
    const layoutKey = `${method}:${edge ?? ''}`;
    const paces = autoEveryLayouts.has(layoutKey) ? ['Normal', 'Auto Every'] : ['Normal'];
    if (layoutKey === 'horn-f:right' && !mirrorSizes.has(key)) return [];
    return paces.map(pace => ({ size, layout, pace }));
  });
});
// ROUND_SHARD=2/4 runs the second of four equal parts, so that parts can run side by side.
const [shard, shards] = (process.env.ROUND_SHARD ?? '1/1').split('/').map(Number);
jobs.splice(0, jobs.length, ...jobs.filter((_, index) => index % shards === shard - 1));
assert.ok(jobs.length, 'ROUND_SHARD names no round');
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
  const places = () => page.locator('.practice-play > .control-row button:visible, .interaction-selector button:visible, .staff-panel').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect(); return (node.matches('.staff-panel') ? 'music ' + Math.round(box.height) : node.textContent) + ' ' + Math.round(box.x) + ',' + Math.round(box.y);
  }).join(' | '));
  // Every way to answer stays in reach: beside the round, or behind Tools where there is no room.
  // An upright phone always has room under the music while the hand rests at the side.
  const ways = page.locator('.interaction-selector'), upright = size.width < 440 && size.height > size.width;
  if (!await ways.locator('button:visible').count()) {
    if (edge && upright) problems.push(`${where}: the ways to answer are hidden`);
    const tools = page.locator('.stand-tools');
    await tools.click();
    for (const way of ['Note Names', 'Solfège', 'Mic'])
      if (!await page.locator('.interaction-selector:visible').getByRole('button', { name: way, exact: true }).count()) problems.push(`${where}: ${way} is out of reach`);
    await tools.click();
    await page.locator('.practice-play-header h2').evaluate(node => node.focus());
  } else if (edge && upright) {
    const [found, music] = await Promise.all([ways.evaluate(node => {
      const range = document.createRange(), all = [...node.querySelectorAll('button')].filter(button => button.checkVisibility());
      // A word on two lines has more than one box.
      const broken = all.flatMap(button => [...button.childNodes].filter(child => child.nodeType === 3).flatMap(text => [...text.data.matchAll(/[^\s–-]+/g)].filter(word => {
        range.setStart(text, word.index); range.setEnd(text, word.index + word[0].length);
        return new Set([...range.getClientRects()].map(box => Math.round(box.top))).size > 1;
      }).map(word => word[0])));
      const spilled = all.filter(button => button.scrollWidth > button.clientWidth + 1 || button.offsetHeight < 44).map(button => button.textContent);
      return { count: all.length, top: node.getBoundingClientRect().top, broken, spilled };
    }), page.locator('.staff-panel').boundingBox()]);
    if (found.count !== 4 || found.top < music.y + music.height - 1) problems.push(`${where}: ${found.count} ways to answer, from ${found.top}, are not under the music`);
    if (found.broken.length || found.spilled.length) problems.push(`${where}: names of the ways to answer break, ${[...found.broken, ...found.spilled]}`);
    if (music.height < 118) problems.push(`${where}: the music is only ${music.height} high`);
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
  // The keys may or may not be right, and a right answer makes the score longer. Measure that one every time.
  await page.locator('.practice-play .counts > span').evaluate(node => { node.textContent = '1 correct / 1 attempts · Accuracy 100% · Streak 1 (best 1)'; });
  await page.waitForTimeout(100);
  const scored = await places();
  if (after !== scored) problems.push(`${where}: moved with a longer score, ${after} -> ${scored}`);
  for (const problem of await page.evaluate(() => {
    const shown = [...document.querySelectorAll('#home button, #home select, #home summary, .staff-panel')]
      .filter(node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && node.getClientRects().length);
    const name = node => (node.ariaLabel || node.textContent || node.className).trim().slice(0, 24), found = [];
    // The paper holds the score and the actions. What they may not touch is the music drawn on it.
    const marks = [...document.querySelectorAll('.staff-panel > svg.staff:not(.upcoming-note) *')].map(node => node.getBoundingClientRect()).filter(box => box.width || box.height);
    const drawn = () => {
      const left = Math.min(...marks.map(box => box.left)), top = Math.min(...marks.map(box => box.top)), right = Math.max(...marks.map(box => box.right)), bottom = Math.max(...marks.map(box => box.bottom));
      return { left, top, right, bottom };
    };
    const boxes = new Map(shown.map(node => [node, node.matches('.staff-panel') ? drawn() : node.getBoundingClientRect()]));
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
    // Nor may the music cover the score, or the bottom of the page cut off the actions.
    const text = document.createRange(); text.selectNodeContents(document.querySelector('.practice-play .counts'));
    const line = text.getBoundingClientRect(), page = document.querySelector('.play-viewport').getBoundingClientRect();
    if (line.height && marks.some(mark => Math.min(line.bottom, mark.bottom) - Math.max(line.top, mark.top) > 2 && line.left < mark.right && line.right > mark.left)) found.push('the music covers the score');
    if (document.querySelector('.practice-play > .control-row').getBoundingClientRect().bottom > page.bottom + 1) found.push('the actions run off the page');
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
