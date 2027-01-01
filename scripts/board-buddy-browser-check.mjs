// A buddy for each Show & Tail widget: the face button, its row and what the board keeps. Run on a build:
//   node scripts/board-buddy-browser-check.mjs [scenario ...]
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { verifySurface } from './board-geometry.mjs';
import { fillAlarmTime, pressInTray } from './board-press.mjs';
import { buddyInk } from './buddy-ink.mjs';
import { hostBuild } from './test-host.mjs';
import { shard } from './shard.mjs';
import { chromium, firefox } from './test-browsers.mjs';
import { near, steady } from './tuner-measure.mjs';
import { primaryViewports } from './viewport-profiles.mjs';
import { reviewScreenshot } from './verification-screenshots.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', out = process.env.BOARD_CAPTURE || `dist/validation/board-buddy-${engine}`;
await mkdir(out, { recursive: true });
const community = JSON.parse(await readFile('dist/release.json', 'utf8')).edition === 'community';
const host = await hostBuild(), browser = await { chromium, firefox }[engine].launch();
const only = process.argv.slice(2), { mine } = shard();
// Which part of each widget draws its buddy.
const drawn = { metronome: '.pulse-dog', tuner: '.tuner-friend .pitch-dog' };
const names = { timer: 'Clock & timer', metronome: 'Metronome', tuner: 'Tuner' };

async function scenario(id, { time, who, ...options }, run) {
  if (only.length && !only.includes(id) || !mine()) return;
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce', hasTouch: true, ...options });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  if (time) await page.clock.install({ time });
  if (who) await page.addInitScript(who => localStorage.setItem('tuno.buddy.v1', who), who);
  page.on('pageerror', error => errors.push(error.message));
  const ready = async () => { await page.locator('main:not([inert]) .dock').waitFor(); await page.evaluate(() => document.fonts.ready); };
  const h = {
    page, ready,
    widget: kind => page.locator(`[data-kind=${kind}]`),
    face: kind => page.locator(`[data-kind=${kind}] .choose-buddy`),
    row: kind => page.locator(`[data-kind=${kind}] .faces`),
    press: name => page.getByRole('button', { name, exact: true }).click(),
    // Where tools stand one under another, the first press brings a tool that is mostly off the page into full view.
    // Only a tool the teacher can see goes away, so that takes a second press. No press may do nothing.
    async putAway(kind) {
      await h.press(names[kind]);
      if (await h.widget(kind).isVisible()) {
        const shown = await h.widget(kind).evaluate(node => {
          const area = node.closest('.board-area'), box = node.getBoundingClientRect(), view = area.getBoundingClientRect();
          return area.classList.contains('stacked') && (Math.min(box.bottom, view.bottom) - Math.max(box.top, view.top)) / Math.min(box.height, view.height);
        });
        assert(shown > .98, `${kind}: the press neither hid it nor brought it into view (${shown})`);
        await h.press(names[kind]);
      }
      assert(await h.widget(kind).isHidden(), kind + ' is away after two presses');
    },
    async open(kind) { await h.widget(kind).hover({ position: { x: 90, y: 60 } }); await h.face(kind).click(); await h.row(kind).waitFor(); },
    async pick(kind, buddy) { await h.open(kind); await h.row(kind).locator(`[data-id=${buddy}]`).click(); },
    size: (kind, w, ht) => h.widget(kind).evaluate((node, [w, ht]) => { node.style.width = w + 'px'; node.style.height = ht + 'px'; return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); }, [w, ht]),
    shot: (name, options = { path: `${out}/${name}.png` }) => /^fail/i.test(name) ? page.screenshot(options) : reviewScreenshot(page, options),
    saved: () => page.waitForTimeout(700),
  };
  try {
    await page.goto(new URL('/board/?theme=sunny', host.url).href);
    await ready();
    await run(h);
    assert.deepEqual(errors, []);
    console.log(engine, id, 'passed');
  } catch (error) {
    await h.shot('failed-' + id);
    throw error;
  } finally { await context.close(); }
}

const buddies = ['Uno', 'Percy', 'Trooper', 'Daisy', 'Ollie', 'Squirrels'];
const sizes = { timer: [[265, 218]], metronome: [[278, 216]], tuner: [[260, 212]] };
for (const list of Object.values(sizes)) list.push([320, 260], [410, 300], [340, 600], [700, 260], [1100, 700]);

// No buddy may be cut off by their panel or lie on a number of the dial. On the dial the floor cuts a bust on purpose.
const framed = {
  metronome: ['.pulse-dog', {}],
  tuner: ['.tuner-friend .pitch-dog', { floor: false, labels: '.tuner-back text' }],
};
async function look(h, kind, step, problems) {
  const [drawing, options] = framed[kind], { cut, covered, empty, words } = await buddyInk(h.page, h.widget(kind).locator(drawing), options);
  if (empty) problems.push(`${kind} ${step}: nobody is there`);
  if (kind === 'tuner' && words < 4) problems.push(`${kind} ${step}: only ${words} labels`);
  for (const [side, by] of Object.entries(cut)) problems.push(`${kind} ${step}: ${by}px cut off at the ${side}`);
  if (covered.length) problems.push(`${kind} ${step}: covers ${covered.join(' and ')}`);
}
// The dial can crop a torso, but both faces must clear the progress bar.
async function checkHuddle(h, step) {
  const margins = await h.widget('tuner').evaluate(panel => {
    const friend = panel.querySelector('.tuner-friend');
    const floor = friend.getBoundingClientRect().bottom;
    const bar = panel.querySelector('.hold-caption').getBoundingClientRect();
    return [...friend.querySelectorAll('[data-squirrel] [data-part=mouth]')].map(part => {
      const { left, right, bottom } = part.getBoundingClientRect();
      return (right > bar.left && left < bar.right ? Math.min(bar.top, floor) : floor) - bottom;
    });
  });
  assert.equal(margins.length, 2, `${step} shows both faces`);
  assert.ok(margins.every(gap => gap > 0), `${step} cuts off a smile (${margins})`);
}
// A pitch for the tuner, so that the buddy is awake and turns to it.
const singer = page => page.evaluate(() => {
  navigator.mediaDevices.getUserMedia = async () => {
    const audio = new AudioContext(), tone = audio.createOscillator(), level = audio.createGain(), sink = audio.createMediaStreamDestination();
    tone.connect(level).connect(sink); tone.start(); level.gain.value = .6;
    await audio.resume();
    window.sing = cents => { tone.frequency.value = 440 * 2 ** (cents / 1200); };
    return sink.stream;
  };
});

// Every choice stays inside its widget and is big enough to touch.
const fits = (h, kind) => h.widget(kind).evaluate(widget => {
  const frame = widget.getBoundingClientRect(), row = widget.querySelector('.faces'), issues = [];
  for (const node of [row, ...row.children]) {
    const r = node.getBoundingClientRect();
    if (r.left < frame.left || r.right > frame.right || r.top < frame.top || r.bottom > frame.bottom) issues.push(node.className + ' outside');
    if (node !== row && (r.width < 44 || r.height < 44)) issues.push(`${node.dataset.id} ${r.width}x${r.height}`);
    if (node.scrollWidth > node.clientWidth + 1) issues.push((node.dataset.id ?? 'row') + ' cut off');
  }
  const head = widget.querySelector('.widget-head');
  if (head.scrollWidth > head.clientWidth + 1) issues.push('controls ' + head.scrollWidth + '/' + head.clientWidth);
  const face = widget.querySelector('.choose-buddy').getBoundingClientRect();
  for (const other of head.querySelectorAll('button:not(.choose-buddy),select,input')) {
    const r = other.getBoundingClientRect();
    if (r.width && Math.min(r.right, face.right) - Math.max(r.left, face.left) > 1) issues.push('face over ' + other.ariaLabel);
  }
  if (face.width < 40 || face.height < 40) issues.push(`face ${face.width}x${face.height}`);
  return issues;
});

try {
  await scenario('cast-menu', {}, async h => {
    for (const width of [390, 455, 456, 475, 476, 1366, 2300]) {
      await h.page.setViewportSize({ width, height: 800 });
      await h.press('Board menu');
      const cards = await h.page.locator('.board-menu[open] .buddy-card').evaluateAll(nodes => nodes.map(node => {
        const { width, height, top } = node.getBoundingClientRect();
        return { label: node.textContent, width, height, top, overflow: node.scrollWidth - node.clientWidth };
      }));
      assert.deepEqual(cards.map(c => c.label), community ? ['Pip'] : buddies);
      assert.ok(cards.every(c => c.width >= 44 && c.height >= 44 && c.overflow <= 1), `${width}: ${JSON.stringify(cards)}`);
      if (community) assert.ok(cards[0].width <= 122, 'Pip keeps a compact card');
      else assert.equal(new Set(cards.map(c => c.top)).size, width <= 475 ? 2 : 1, `${width}: full rows of buddies`);
      await h.page.keyboard.press('Escape');
    }
  });
  if (community) {
    await scenario('one-buddy', {}, async h => {
      for (const kind of ['timer', 'metronome']) {
        await h.press(names[kind]);
        assert(await h.face(kind).isHidden(), kind + ' has nothing to choose');
      }
    });
  } else {
    await scenario('choices', {}, async h => {
      for (const kind of Object.keys(names)) await h.press(names[kind]);
      // Until a teacher chooses, every widget uses the practice buddy.
      for (const kind of Object.keys(names)) assert.equal(await h.face(kind).getAttribute('data-id'), 'Uno');
      await h.pick('metronome', 'Percy');
      await h.pick('tuner', 'Daisy');
      await h.pick('timer', 'Trooper');
      const check = async () => {
        assert.equal(await h.page.locator(drawn.metronome).getAttribute('data-buddy'), 'Percy');
        assert.equal(await h.page.locator('[data-kind=metronome] .pulse-dog > svg').count(), 1);
        assert.equal(await h.page.locator(drawn.tuner).getAttribute('data-buddy'), 'Daisy');
        assert.equal(await h.face('timer').getAttribute('data-id'), 'Trooper');
        assert.match(await h.face('timer').getAttribute('aria-label'), /timer: Trooper/);
      };
      await check();
      await h.shot('choices');
      const problems = [];
      for (const kind of Object.keys(framed)) for (const buddy of buddies) {
        await h.pick(kind, buddy); await h.page.mouse.move(700, 600); await h.page.waitForTimeout(80);
        await look(h, kind, 'beside the others, ' + buddy, problems);
      }
      assert.deepEqual(problems, []);
      await h.pick('metronome', 'Percy'); await h.pick('tuner', 'Daisy');
      await h.saved(); await h.page.reload(); await h.ready();
      await check();
      // Time's up brings the timer's own buddy.
      for (const [unit, value] of [['Seconds', '1'], ['Minutes', '0']]) {
        await h.widget('timer').getByLabel(unit, { exact: true }).fill(value);
        await h.page.keyboard.press('Enter');
      }
      await h.widget('timer').getByRole('button', { name: 'Start', exact: true }).click();
      await h.page.locator('.alarm-alert').waitFor();
      assert.equal(await h.page.locator('.alarm-alert .uno').getAttribute('data-buddy'), 'Trooper');
      await h.shot('time-up');
      await h.press('Dismiss');
      // The practice buddy moves only the widgets that never chose.
      await h.page.evaluate(() => { localStorage.setItem('tuno.buddy.v1', 'Ollie'); });
      await h.page.reload(); await h.ready();
      await check();
      await h.pick('tuner', 'off');
      assert(await h.page.locator('.tuner-friend').isHidden());
    });
    // Three timers came due while nobody was there, and an alarm rings on top of them.
    await scenario('missed', { time: new Date(2026, 8, 8, 10, 0, 0) }, async h => {
      const { page } = h, alert = page.locator('.alarm-alert'), hour = 3600000;
      // Advancing the page clock triggers autosave, but IndexedDB commits on its own clock.
      // The menu keeps its status node when closed, including behind a pending alert.
      const saved = () => page.locator('.save-state').filter({ hasText: 'Saved in this browser on this device' }).waitFor({ state: 'attached' });
      await h.press('Board menu');
      await page.keyboard.press('Escape');
      const timer = n => page.locator('[data-kind=timer]').nth(n);
      const shows = async (buddy, title, action) => {
        await alert.getByRole('button', { name: action, exact: true }).waitFor();
        assert.equal(await alert.locator('.uno').count(), 1);
        assert.equal(await alert.locator('.uno').getAttribute('data-buddy'), buddy);
        assert.match(await alert.locator('h2').first().innerText(), title);
        assert(await alert.locator('.control--primary').evaluate(node => node === document.activeElement), 'the button keeps focus');
      };
      const own = async (n, buddy) => {
        await timer(n).hover({ position: { x: 90, y: 60 } });
        await timer(n).locator('.choose-buddy').click();
        await timer(n).locator(`[data-id=${buddy}]`).click();
      };
      const mode = async (n, value) => { await timer(n).hover({ position: { x: 90, y: 60 } }); await timer(n).getByLabel('Timer mode').selectOption(value); await timer(n).getByLabel('Alarm sound').selectOption('Chime'); };
      await h.press('Clock & timer');
      for (let i = 0; i < 3; i++) { await h.press('All tools'); await h.press('Add another Clock & timer'); }
      await h.ready();
      await own(0, 'Percy'); await own(1, 'Ollie'); await own(3, 'Trooper');
      // The third timer never chose, so it brings the practice buddy.
      for (const [n, preset] of [[0, '1 min'], [1, '2 min'], [2, '5 min']]) {
        await mode(n, 'down');
        await timer(n).getByRole('button', { name: preset, exact: true }).click();
        await timer(n).getByRole('button', { name: 'Start', exact: true }).click();
      }
      await mode(3, 'alarm');
      await fillAlarmTime(timer(3), '12:00');
      await timer(3).getByRole('button', { name: 'Set alarm', exact: true }).click();
      await page.clock.fastForward(1.5 * hour);
      const missed = /^Time’s up! · 10:01/;
      await shows('Percy', missed, 'Dismiss');
      await h.shot('missed');
      // The alarm rings with its own buddy. Stopping it goes back to the missed timer's.
      await page.clock.fastForward(await page.evaluate(() => new Date(2026, 8, 8, 12, 0, 1) - Date.now()));
      await shows('Trooper', /^Alarm · 12:00/, 'Stop alarm');
      assert.equal(await alert.locator('h2').count(), 2);
      await h.shot('missed-and-ringing');
      await h.press('Stop alarm');
      await shows('Percy', missed, 'Dismiss');
      // Each notice brings its own buddy, also after a reload.
      await h.press('Dismiss');
      await shows('Ollie', /^Time’s up! · 10:02/, 'Dismiss');
      await page.clock.fastForward(1000);
      await saved();
      await page.reload();
      await shows('Ollie', /^Time’s up! · 10:02/, 'Dismiss');
      await page.keyboard.press('Escape');
      await shows('Uno', /^Time’s up! · 10:05/, 'Dismiss');
      await h.press('Dismiss');
      await alert.waitFor({ state: 'detached' });
      await page.clock.fastForward(1000);
      await h.press('Board menu');
      await saved();
      await page.keyboard.press('Escape');
      await page.reload(); await h.ready();
      assert.equal(await alert.count(), 0);
    });
    await scenario('row', {}, async h => {
      await h.press('Metronome');
      await h.open('metronome');
      assert.equal(await h.page.evaluate(() => document.activeElement.dataset.id), 'Uno', 'the row opens on the current buddy');
      await h.page.mouse.move(5, 5);
      assert(await h.row('metronome').isVisible(), 'the row stays when the pointer leaves');
      await h.page.keyboard.press('Escape');
      assert(await h.row('metronome').isHidden());
      assert(await h.face('metronome').evaluate(node => node === document.activeElement));
      await h.open('metronome');
      await h.page.locator('.board-area').click({ position: { x: 1200, y: 420 } });
      assert(await h.row('metronome').isHidden(), 'a press elsewhere closes the row');
      // In an enlarged widget the first Escape closes the row and the next one restores the size.
      await h.widget('metronome').hover();
      await h.press('Enlarge');
      await h.open('metronome');
      await h.shot('enlarged');
      await h.page.keyboard.press('Escape');
      assert.equal(await h.page.locator('.board-area.expanded').count(), 1);
      await h.page.keyboard.press('Escape');
      assert.equal(await h.page.locator('.board-area.expanded').count(), 0);
      // A new buddy joins in without stopping the beat.
      await h.press('Start');
      await h.pick('metronome', 'Ollie');
      await h.pick('metronome', 'Squirrels');
      assert.equal(await h.page.locator(drawn.metronome + ' [data-squirrel]').count(), 2);
      await h.press('Stop');
      // The row works on a locked board.
      await pressInTray(h.page, 'Lock layout');
      await h.pick('metronome', 'Daisy');
      assert.equal(await h.page.locator(drawn.metronome).getAttribute('data-buddy'), 'Daisy');
    });
    await scenario('sizes', { viewport: { width: 1920, height: 1080 } }, async h => {
      const problems = [];
      for (const kind of Object.keys(names)) {
        await h.press(names[kind]);
        const boundaries = kind === 'tuner' ? [409, 411, 456, 479, 480] : [409, 411];
        for (const [w, ht] of [...sizes[kind], ...boundaries.map(width => [width, 300])]) {
          await h.size(kind, w, ht);
          await h.open(kind);
          problems.push(...(await fits(h, kind)).map(issue => `${kind} ${w}x${ht}: ${issue}`));
          await reviewScreenshot(h.widget(kind), { path: `${out}/${kind}-${w}x${ht}.png` });
          await h.page.keyboard.press('Escape');
        }
        await h.press(names[kind]);
      }
      assert.deepEqual(problems, []);
    });
    await Promise.all(buddies.map(who => scenario('frames-' + who, { who, viewport: { width: 1920, height: 1080 }, reducedMotion: 'no-preference' }, async h => {
      const problems = [], { page } = h, away = () => page.mouse.move(1900, 1000);
      const sized = async (kind, run) => {
        await away();
        for (const [w, ht] of sizes[kind]) {
          await h.size(kind, w, ht); // Includes two frames for the widget to fit.
          await run(`${w}x${ht}`);
        }
      };
      await h.press('Metronome');
      await page.waitForTimeout(700); // Let the initial entrance finish once.
      await sized('metronome', at => look(h, 'metronome', at + ' still', problems));
      await h.press('Start');
      // The browser's sound can take a while on a busy computer, and nothing moves until it is on.
      await page.getByRole('button', { name: 'Stop', exact: true }).waitFor({ timeout: 30000 });
      // Several moments of one beat, and a nod.
      await sized('metronome', async at => {
        await away();
        await page.waitForTimeout(700); // Let the preceding nod end before sampling a beat.
        for (let i = 0; i < 4; i++) { await page.waitForTimeout(40); await look(h, 'metronome', `${at} beat ${i}`, problems); }
        await h.widget('metronome').locator('.tap-friend').click(); await page.waitForTimeout(60);
        await look(h, 'metronome', at + ' nod', problems);
      });
      await h.press('Stop');
      await h.press('Metronome'); await h.press('Tuner'); await singer(page);
      await page.waitForTimeout(700);
      await sized('tuner', async at => { await look(h, 'tuner', at + ' asleep', problems); await reviewScreenshot(h.widget('tuner'), { path: `${out}/dial-${who}-${at}.png` }); });
      await h.press('Start mic'); await page.waitForFunction(() => window.sing, null, { timeout: 30000 });
      // Hold each note across the six sizes. Check the signed pitch on the
      // actual dial before inspecting the artwork, including after a resize.
      for (const cents of [-45, 45, 0]) {
        await page.evaluate(cents => window.sing(cents), cents);
        if (cents !== 0) await page.waitForTimeout(700);
        await sized('tuner', async at => {
          const step = `${who} ${at} at ${cents}`;
          // A steady marker can precede the catch by several seconds. The
          // incoming biscuit crosses the panel edge. Measure the buddy once
          // the catch and the glide back to the dial have finished.
          await page.waitForFunction(onTarget => {
            const dog = document.querySelector('[data-kind=tuner] .tuner-friend .pitch-dog');
            return dog?.dataset.pose === (onTarget ? 'happy' : 'rest') &&
              !dog.getAnimations().some(a => a.playState === 'running' || a.pending);
          }, cents === 0, { timeout: 15000 });
          const { needle, pitch } = await steady(page, cents, step);
          near(pitch, cents, 1.5, step + ' marker follows the note');
          near(needle, pitch, .3, step + ' needle points at the marker');
          if (who === 'Squirrels') await checkHuddle(h, step);
          await look(h, 'tuner', step, problems);
          if (cents === 0) await reviewScreenshot(h.widget('tuner'), { path: `${out}/dial-${who}-${at}-awake.png` });
        });
      }
      assert.deepEqual(problems, []);
    })));
    for (const { id, viewport, hasTouch } of primaryViewports)
      await scenario('screen-' + id, { viewport, hasTouch }, async h => {
        const problems = [];
        for (const kind of Object.keys(names)) {
          await h.press(names[kind]);
          await h.open(kind);
          problems.push(...(await fits(h, kind)).map(issue => `${kind}: ${issue}`));
          await h.shot(`${id}-${kind}`);
          await h.page.keyboard.press('Escape');
        }
        assert.deepEqual(problems, []);
        await verifySurface(h.page, id);
        // One at a time, so that a small screen has the whole panel in view.
        for (const kind of Object.keys(names)) await h.putAway(kind);
        for (const kind of Object.keys(framed)) {
          await h.press(names[kind]);
          for (const buddy of buddies) {
            await h.pick(kind, buddy); await h.page.mouse.move(2, 2); await h.page.waitForTimeout(80);
            await h.widget(kind).evaluate(node => node.scrollIntoView({ block: 'nearest' }));
            await look(h, kind, `${id} ${buddy}`, problems);
          }
          await h.putAway(kind);
        }
        assert.deepEqual(problems, []);
      });
  }
} finally { await browser.close(); await host.close(); }
