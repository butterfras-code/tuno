// A pull never moves the rope, whatever it says or offers above: Save, a long name, a message or another spelling.
import assert from 'node:assert/strict';
import { chromium, firefox } from './test-browsers.mjs';
import { tugHost } from './test-host.mjs';
import { notesMode } from './notes-setup-helpers.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium';
const host = await tugHost();
const problems = [];
const widths = [320, 360, 389, 390, 400, 480, 481, 512, 550, 600, 601, 640, 681, 740, 759, 760, 800, 850, 851, 900, 950, 951, 1024, 1180, 1366, 1920];
const heights = [320, 384, 500, 501, 900];
const sizes = widths.flatMap(width => heights.map(height => ({ width, height })));

async function pulls(browser, start, touch, mode, share) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...(touch && { hasTouch: true, isMobile: true }) });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(host.origin + '/notes/');
  await notesMode(page, mode);
  const tug = page.locator('.tug-inline:visible'), field = name => tug.getByLabel(name, { exact: true });
  await tug.locator('.tug-handle').waitFor();
  if (start === 'long name') {
    await field('Range size').fill('12'); await field('Range size').press('Enter');
    await tug.getByRole('button', { name: 'Save…', exact: true }).click();
    const naming = page.locator('.tug-naming[open]');
    await naming.getByLabel('Range name').fill('Warm up before the winter concert');
    await naming.getByRole('button', { name: 'Save', exact: true }).click();
    await naming.waitFor({ state: 'hidden' });
  }
  if (start === 'message') {
    await field('Activity').selectOption('play'); await field('Part').selectOption('trumpet-bb');
    await field('Answer method').selectOption('trumpet-bb');
  }
  for (const size of sizes.filter((_, i) => i % 3 === share)) {
    await page.setViewportSize(size);
    const handle = await tug.locator('.tug-handle').elementHandle();
    await handle.evaluate(node => { node.scrollIntoView({ block: 'center' }); return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); });
    const box = await handle.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    // Every frame counts, not only the ones between two moves.
    await tug.locator('.tug-yard').evaluate(yard => {
      const watch = window.watchRope = { places: new Set(), message: false, on: true };
      (function look() {
        const at = yard.getBoundingClientRect(); watch.places.add([Math.round(at.top), Math.round(at.height)].join('+'));
        watch.message ||= !!yard.closest('.tug-inline').querySelector('.tug-message:not([hidden])');
        if (watch.on) requestAnimationFrame(look);
      })();
    });
    await page.mouse.move(x, y); await page.mouse.down();
    for (const [dx, dy] of [[50, 0], [90, -30], [90, -110], [-40, -40], [-40, 60]]) await page.mouse.move(x + dx, y + dy, { steps: 3 });
    const seen = () => page.evaluate(() => [...window.watchRope.places]);
    const during = await seen(), said = await page.evaluate(() => window.watchRope.message);
    await page.mouse.up();
    const where = `${size.width}x${size.height}${touch ? ' touch' : ''}, ${mode}, ${start}`;
    if (during.length > 1) problems.push(`${where}: the rope moved during the pull, ${during.join(' to ')}`);
    await page.waitForFunction(() => !document.querySelector('[data-pulling]'));
    // A message may take its line once the pull is over. Nothing else may.
    if (!said) { const after = await seen(); if (after.length > during.length) problems.push(`${where}: the rope moved after the pull, ${after.join(' to ')}`); }
    if (start === 'message') messages += said;
    await page.evaluate(() => { window.watchRope.on = false; });
    await tug.getByRole('button', { name: '↶ Undo', exact: true }).evaluate(button => button.click());
  }
  await context.close();
}
let messages = 0;
try {
  // Together these cover every size at least twice.
  const jobs = [['a built-in name', false, 'Practice', 0], ['a built-in name', false, 'Practice', 1], ['a built-in name', false, 'Challenge', 2], ['a built-in name', true, 'Practice', 0],
    ['long name', false, 'Practice', 1], ['long name', true, 'Challenge', 2], ['message', false, 'Challenge', 0], ['a built-in name', false, 'Multi Player', 1]]
    .filter(([, touch]) => !touch || engine === 'chromium');
  await Promise.all(Array.from({ length: 4 }, async () => {
    // Each its own browser: in Firefox a held mouse in one window stalls the others.
    const browser = await ({ chromium, firefox })[engine].launch();
    while (jobs.length) { const job = jobs.shift(); await pulls(browser, ...job).catch(error => problems.push(job.join(', ') + ': ' + error.message.split('\n')[0])); }
    await browser.close();
  }));
  assert.deepEqual(problems, []);
  assert.ok(messages, 'a pull past the fingerings says so');
  console.log(engine + ': the rope holds still in every pull, ' + messages + ' with a message');
} finally { await host.close(); }
