// A pull never moves the rope's place on the page, whatever it says or offers above: Save, a long name, a message or
// another spelling. Inside that place, the end of the rope stays under the finger. That part can run alone:
//   node scripts/tug-pull-browser-check.mjs follow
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
  await page.clock.install();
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
    // Firefox can move the page by one more pixel a moment after this. Watch from when it rests.
    await handle.evaluate(async node => {
      node.scrollIntoView({ block: 'center' });
      for (let last, same = 0, frames = 0; same < 6; frames++) {
        if (frames > 300) throw Error('The page never came to rest');
        await new Promise(requestAnimationFrame);
        const at = node.getBoundingClientRect().top + ' ' + scrollY;
        same = at === last ? same + 1 : 0; last = at;
      }
    });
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
    if (!await page.evaluate(() => !!document.querySelector('[data-pulling]'))) problems.push(where + ': pull did not start');
    if (during.length > 1) problems.push(`${where}: the rope moved during the pull, ${during.join(' to ')}`);
    // The pull itself is real. Jump only the idle grace after release, keeping
    // a real-time release in every mode as well as the interrupted touch cases.
    if (size.height !== heights[0] || size.width > widths[2]) await page.clock.fastForward(750);
    await page.waitForFunction(() => !document.querySelector('[data-pulling]'));
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => done())));
    // A message may take its line once the pull is over. Nothing else may.
    if (!said) { const after = await seen(); if (after.length > during.length) problems.push(`${where}: the rope moved after the pull, ${after.join(' to ')}`); }
    if (start === 'message') messages += said;
    await page.evaluate(() => { window.watchRope.on = false; });
    await tug.getByRole('button', { name: '↶ Undo', exact: true }).evaluate(button => button.click());
  }
  await context.close();
}
/** The handle and the drawn end of the rope go where the finger goes: left, right, up and down. */
async function follows(browser) {
  for (const reducedMotion of ['reduce', 'no-preference']) for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    const page = await browser.newPage({ viewport, reducedMotion, serviceWorkers: 'block' });
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => problems.push(error.message));
    await page.goto(host.origin + '/notes/');
    await notesMode(page, 'Practice');
    const tug = page.locator('.tug-inline:visible'), handle = tug.locator('.tug-handle');
    await handle.scrollIntoViewIfNeeded();
    const ends = () => tug.locator('.tug-yard').evaluate(async yard => {
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const middle = node => { const box = node.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; };
      return { handle: middle(yard.querySelector('.tug-handle')), rope: middle(yard.querySelector('.tug-handle circle')) };
    });
    const start = await ends(), [x, y] = start.handle;
    await page.mouse.move(x, y); await page.mouse.down();
    // Short pulls: the rope stops at the edges of the yard, and the ground is close below it.
    for (const [way, dx, dy] of [['left', -24, 0], ['up', -24, -16], ['down', -24, 9], ['right', 8, 0]]) {
      await page.mouse.move(x + dx, y + dy, { steps: 3 });
      const now = await ends(), where = `${viewport.width}x${viewport.height}, ${reducedMotion}, pulled ${way}`;
      // The dog tugs back a little, which moves the drawn end but never the handle.
      for (const [part, near] of [['handle', 2], ['rope', 11]]) {
        const off = [now[part][0] - start[part][0] - dx, now[part][1] - start[part][1] - dy].map(Math.round);
        if (Math.hypot(...off) > near) problems.push(`${where}: the ${part} is ${off.join(' and ')} px away from the finger`);
      }
    }
    await page.mouse.up();
    await page.close();
  }
}
/** What else can happen while the rope is held: a second finger, a turned phone, and a warning over the row below. */
async function interrupted() {
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1024, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block', hasTouch: true, isMobile: true });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => problems.push(error.message));
  await page.goto(host.origin + '/notes/');
  await notesMode(page, 'Challenge');
  const tug = page.locator('.tug-inline:visible'), field = name => tug.getByLabel(name, { exact: true }), handle = tug.locator('.tug-handle');
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
  const top = () => tug.locator('.tug-yard').evaluate(yard => Math.round(yard.getBoundingClientRect().top));
  const loose = () => page.waitForFunction(() => !document.querySelector('[data-pulling]'));
  const middle = async () => { await handle.scrollIntoViewIfNeeded(); const box = await handle.boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };
  const lands = name => field(name).evaluate(node => { const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); });
  await field('Activity').selectOption('play'); await field('Part').selectOption('trumpet-bb'); await field('Answer method').selectOption('trumpet-bb');

  let [x, y] = await middle();
  const held = await top();
  await touch('touchStart', [x, y, 1]); await touch('touchMove', [x + 60, y - 120, 1]); await touch('touchMove', [x + 110, y - 240, 1]);
  await tug.locator('.tug-message:not([hidden])').waitFor();
  await touch('touchStart', [x + 110, y - 240, 1], [20, 700, 2]); await touch('touchEnd', [20, 700, 2]);
  await page.waitForTimeout(900);
  assert.equal(await top(), held, 'Another finger does not let go of the rope');
  await touch('touchEnd');
  assert.ok(await page.locator('[data-pulling]').count(), 'Just let go');
  assert.ok(await lands('Answer method'), 'The warning lets a press through to the setting it names');
  await loose();
  await tug.getByRole('button', { name: '↶ Undo', exact: true }).evaluate(button => button.click());

  await notesMode(page, 'Practice');
  await page.setViewportSize({ width: 844, height: 390 });
  [x, y] = await middle();
  await touch('touchStart', [x, y, 1]); await touch('touchMove', [x + 35, y, 1]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.ok(await page.locator('[data-pulling]').count(), 'Still pulling');
  await page.evaluate(() => scrollTo(0, 0));
  for (const name of ['Activity', 'Answer method', 'Range size']) assert.ok(await lands(name), `${name} is clear after the phone is turned`);
  await touch('touchEnd'); await loose();
  await browser.close();
  console.log('chromium: a second finger, a turned phone and a warning leave the setup in order');
}

let messages = 0, followed = false;
try {
  const alone = process.argv[2] === 'follow';
  if (engine === 'chromium' && !alone) await interrupted();
  // Together these cover every size at least twice.
  const jobs = [['a built-in name', false, 'Practice', 0], ['a built-in name', false, 'Practice', 1], ['a built-in name', false, 'Challenge', 2], ['a built-in name', true, 'Practice', 0],
    ['long name', false, 'Practice', 1], ['long name', true, 'Challenge', 2], ['message', false, 'Challenge', 0], ['a built-in name', false, 'Multi Player', 1]]
    .filter(([, touch]) => !alone && (!touch || engine === 'chromium'));
  await Promise.all(Array.from({ length: 4 }, async () => {
    // Each its own browser: in Firefox a held mouse in one window stalls the others.
    const browser = await ({ chromium, firefox })[engine].launch();
    if (!followed) { followed = true; await follows(browser).catch(error => problems.push('following the finger: ' + error.message.split('\n')[0])); }
    while (jobs.length) { const job = jobs.shift(); await pulls(browser, ...job).catch(error => problems.push(job.join(', ') + ': ' + error.message.split('\n')[0])); }
    await browser.close();
  }));
  assert.deepEqual(problems, []);
  assert.ok(alone || messages, 'a pull past the fingerings says so');
  console.log(engine + ': the rope keeps its place and follows the finger in every pull, ' + messages + ' with a message');
} finally { await host.close(); }
