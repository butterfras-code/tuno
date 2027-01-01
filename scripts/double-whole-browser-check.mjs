import { captureFailure, reviewScreenshot } from './verification-screenshots.mjs';
import { names as brand } from './built-brand.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox } from './test-browsers.mjs';
import { hostBuild } from './test-host.mjs';
import { viewportProfiles } from './viewport-profiles.mjs';
import { directions, move, openingBoard } from '../src/apps/tunotes/engine/double-whole.ts';

/**
 * A real game that reaches a maxima in about 140 moves, because every new note is a 16th in the most useful square.
 * Each step has the direction and the two random numbers to feed the page.
 */
function helpfulGame() {
  const path = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12];
  // Prefer long notes early on a winding path, and empty squares.
  const worth = cells => path.reduce((sum, at, i) => sum + 2 ** cells[at] / 2 ** (i + 1) + (cells[at] ? 0 : 30), 0);
  const steps = [];
  let cells = openingBoard(() => 0, 4);
  while (!cells.includes(9)) {
    let best;
    for (const direction of directions) for (let square = 0; square < 16; square++) {
      const rolls = [(square + .5) / 16, .95], queue = [...rolls];
      const next = move(cells, direction, () => queue.shift(), 'beats');
      if (!next) break;
      const score = Math.max(worth(next.cells), ...directions.map(way => move(next.cells, way, () => 0, 'beats')).filter(Boolean).map(after => worth(after.cells)));
      if (!best || score > best.score) best = { score, cells: next.cells, step: { direction, rolls, made: Math.max(0, ...next.merged) + 1 } };
    }
    assert.ok(best && steps.length < 300, 'the helpful game reaches a maxima');
    cells = best.cells;
    steps.push(best.step);
  }
  return steps;
}
const helpful = helpfulGame();

// Every note value keeps one color, the full tile shows it, and the ink on it stays readable.
const readTiles = nodes => nodes.map(node => {
  const channels = color => color.match(/[\d.]+/g).slice(0, 3).map(Number);
  const luminance = color => channels(color).map(v => v / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const style = getComputedStyle(node);
  const [light, dark] = [luminance(style.backgroundColor), luminance(style.color)].sort((a, b) => b - a);
  return {
    color: style.backgroundColor, luminance: luminance(style.backgroundColor), contrast: (light + 0.05) / (dark + 0.05),
    paper: getComputedStyle(node.querySelector('svg')).backgroundColor, value: node.querySelector('.dw-value').textContent,
  };
});
const goalText = 'Swipe matching notes together to make a double whole.';
const values = ['1/32', '1/16', '1/8', '1/4', '1/2', '1', '2', '4', '8'];
let palette, longPalette;

const fullProfiles = new Set(['chromebook', 'phone', 'narrow']);
const engine = process.env.TUNO_BROWSER || 'chromium';
// Each lane has its own browser, because pages in one Firefox share a mouse and would drop each other's drags.
const browsers = await Promise.all([1, 2, 3, 4].map(() => ({ chromium, firefox })[engine].launch()));
const host = await hostBuild();
const out = 'dist/validation/double-whole-' + engine;
await mkdir(out, { recursive: true });
try {
  // Run the three full functional profiles first so both lanes finish evenly.
  const waiting = [...viewportProfiles.filter(profile => fullProfiles.has(profile.id)), ...viewportProfiles.filter(profile => !fullProfiles.has(profile.id))];
  const work = async browser => { for (let next; (next = waiting.shift());) await checkProfile(browser, next); };
  await Promise.all(browsers.map(work));
  async function checkProfile(browser, { id, viewport, hasTouch }) {
    const isFull = fullProfiles.has(id);
    const page = await browser.newPage({ viewport, hasTouch, reducedMotion: id === 'narrow' ? 'reduce' : 'no-preference' });
    const slideMany = (count, offset = 0) => page.evaluate(([n, start]) => {
      for (let i = 0; i < n; i++) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Arrow' + ['Left','Down','Right','Down'][(i + start) % 4], bubbles: true, cancelable: true }));
    }, [count, offset]);
    try {
      await page.addInitScript(theme => {
        Math.random = () => 0;
        // The game paces moves by this clock. Skipping ahead at each look lets the check play long games at once.
        const clock = performance.now.bind(performance);
        let skipped = 0;
        window.realPace = false;
        performance.now = () => clock() + (window.realPace ? skipped : skipped += 1000);
        window.errors = [];
        addEventListener('error', event => window.errors.push(event.message));
        addEventListener('unhandledrejection', event => window.errors.push(String(event.reason)));
        localStorage.setItem('tuno.theme.v1', theme);
      }, id === 'phone' || id === 'chromebook' ? 'default' : 'fireside');
      await page.goto(new URL('/arcade/', host.url).href);
      const link = page.getByRole('link', { name: 'Play ' + brand.merge });
      await link.scrollIntoViewIfNeeded();
      await reviewScreenshot(page, { path: out + '/' + id + '-menu.png' });
      await link.click();
      const counter = page.locator('.dw-counter');
      await counter.waitFor();
      await page.getByRole('heading', { level: 1, name: brand.merge }).waitFor();
      assert.equal(new URL(page.url()).search, '?game=mutt-merge');
      await page.getByRole('heading', { name: '3×3 board' }).waitFor();
      assert.equal(await page.locator('.dw-cell').count(), 9);
      const pill4 = page.getByRole('button', { name: '4×4', exact: true });
      const pill3 = page.getByRole('button', { name: '3×3', exact: true });
      const newGame = page.getByRole('button', { name: 'New Game', exact: true });
      assert.equal(await pill3.getAttribute('aria-pressed'), 'true');
      assert.equal(await pill4.getAttribute('aria-pressed'), 'false');
      assert.equal(await newGame.isVisible(), true);
      assert.equal(await page.getByRole('button', { name: 'Game options' }).count(), 0);
      const quarter = page.getByRole('button', { name: 'Quarter rest, 1/4', exact: true });
      assert.equal(await quarter.isEnabled(), true);
      const ledger = page.getByRole('status', { name: 'Your last move' });
      assert.equal(await ledger.textContent(), goalText);
      await page.evaluate(() => document.fonts.ready);
      const controls = page.locator('.dw-options button, .dw-hole, .dw-pad button:visible');
      for (const control of await controls.all()) {
        const box = await control.boundingBox();
        // Firefox can report a 48 CSS pixel target as 47.99997 at fractional positions.
        assert.ok(box && box.height >= 44 - 0.001 && box.y >= 0 && box.y + box.height <= viewport.height, id + ': first-screen control ' + await control.textContent());
      }
      const goalPill = page.getByRole('group', { name: 'Goal', exact: true });
      assert.deepEqual(await goalPill.getByRole('button').evaluateAll(choices => choices.map(choice => [choice.ariaLabel ?? choice.textContent, choice.ariaPressed])), [['Double whole', 'true'], ['Beats', 'false']]);
      const [box4, box3, boxGoal, boxNew] = await Promise.all([pill4, pill3, goalPill, newGame].map(part => part.boundingBox()));
      assert.ok(await page.locator('.dw-options button').evaluateAll(choices => choices.every(choice => choice.scrollWidth <= choice.clientWidth && choice.offsetWidth >= 36)), id + ': the option labels fit');
      assert.ok(box4 && box3 && boxGoal && boxNew, id + ': option row boxes');
      const centerY = box => box.y + box.height / 2;
      assert.ok(
        Math.abs(centerY(box4) - centerY(box3)) <= 6 &&
        Math.abs(centerY(box3) - centerY(boxNew)) <= 6 &&
        box4.x + box4.width <= box3.x + 1 &&
        Math.abs(centerY(boxGoal) - centerY(boxNew)) <= 6 &&
        box3.x + box3.width <= boxGoal.x + 1 &&
        boxGoal.x + boxGoal.width <= boxNew.x + 1,
        id + ': 4×4, 3×3, the goal and New Game share a single row'
      );
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': no horizontal overflow on opening');
      const board = await page.locator('.dw-board').boundingBox();
      const [bed, last, pad] = await Promise.all(['.dw-bed', '.dw-ledger', '.dw-pad'].map(part => page.locator(part).boundingBox()));
      const below = (a, b) => b.y >= a.y + a.height - 1;
      const beside = (a, b) => b.x >= a.x + a.width - 1;
      for (const part of [board, bed, last, pad]) assert.ok(part.y >= 0 && part.y + part.height <= viewport.height, id + ': fits the first screen');
      if (viewport.width <= 680) assert.ok(below(last, board) && below(board, bed) && below(bed, pad), id + ': ledger, board, rests, arrows');
      else if (viewport.height <= 450) assert.ok([last, bed, pad].every(part => beside(board, part)) && below(last, bed) && below(bed, pad), id + ': everything beside the board');
      else assert.ok(below(board, pad) && beside(board, bed) && beside(board, last) && below(bed, last), id + ': arrows under the board, rests over the ledger beside it');
      await reviewScreenshot(page, { path: out + '/' + id + '-opening.png' });
      await page.getByRole('button', { name: 'How to play' }).click();
      const dialog = page.getByRole('dialog', { name: 'How to play' });
      const rect = await dialog.boundingBox();
      assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= viewport.height + 1, id + ': How to play');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await counter.textContent(), '0 moves');
      const ladder = await page.locator('.dw-example:visible').evaluateAll(readTiles);
      assert.deepEqual(ladder.map(tile => tile.value), values.slice(0, 7), id + ': the first goal ends at the double whole');
      for (const [i, tile] of ladder.entries()) {
        assert.equal(tile.paper, 'rgba(0, 0, 0, 0)', id + ': no paper over the ' + tile.value + ' tile');
        assert.ok(tile.contrast >= 4.5, id + ': ' + tile.value + ' ink contrast ' + tile.contrast.toFixed(2));
        assert.ok(!i || tile.luminance < ladder[i - 1].luminance, id + ': ' + tile.value + ' is deeper than the note before it');
      }
      palette ??= ladder.map(tile => tile.color);
      assert.deepEqual(ladder.map(tile => tile.color), palette, id + ': the same colors in every theme');
      await reviewScreenshot(page, { path: out + '/' + id + '-help.png' });
      await dialog.getByRole('button', { name: 'Close' }).click();
      await page.locator('.dw-board').focus();
      if (isFull) for (let i = 0; i < 48; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
      else await slideMany(48);
      await page.getByRole('heading', { name: 'Stuck? Fill a rest' }).waitFor();
      const settleTiles = () => page.locator('.dw-board').evaluate(async board => {
        await Promise.allSettled(board.getAnimations({ subtree: true }).map(animation => animation.finished));
      });
      await settleTiles();
      await reviewScreenshot(page, { path: out + '/' + id + '-stuck.png' });
      const place = () => page.locator('.dw-board').evaluate(board => [board.offsetTop, board.offsetHeight]);
      const still = await place();
      const empties = () => page.locator('.dw-cell[aria-label$="empty"]').count();
      const say = page.locator('.dw-bed-say');
      const putBack = page.getByRole('button', { name: 'Put back the notes' });
      const eighths = page.locator('.dw-cell[aria-label$="Eighth"]');
      const before = await counter.textContent();
      assert.equal(await empties(), 0);
      // Carry a note from the board into a hole. A finger or mouse does it in one trip.
      const carry = async (from, to) => {
        const center = async element => {
          const box = await element.boundingBox();
          return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        };
        const start = await center(from), end = await center(to);
        if (hasTouch && engine === 'chromium') {
          const client = await page.context().newCDPSession(page);
          const touch = (type, point) => client.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] });
          await touch('touchStart', start);
          await page.waitForTimeout(220);
          await touch('touchMove', end);
          await touch('touchEnd');
          await client.detach();
        } else {
          await page.mouse.move(start.x, start.y);
          await page.mouse.down();
          await page.waitForTimeout(220);
          await page.mouse.move(end.x, end.y, { steps: 4 });
          await page.mouse.up();
        }
      };
      const poke = target => hasTouch ? target.tap() : target.click();
      if (isFull) {
        await carry(eighths.first(), quarter);
        assert.equal(await quarter.getAttribute('aria-expanded'), 'true', id + ': dropping a note opens the rest');
        assert.equal(await page.locator('.dw-ghost').count(), 0);
      } else {
        await poke(quarter);
        await poke(eighths.first().getByRole('button'));
      }
      assert.equal(await say.textContent(), '1/8 is too short. Keep adding.');
      await poke(page.locator('.dw-cell[aria-label$="Quarter"]').first().getByRole('button'));
      assert.equal(await say.textContent(), '1/8 + 1/4 is too long. Tap a faded note to take it back.');
      assert.deepEqual(await place(), still, id + ': filling a rest leaves the board in place');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': no horizontal overflow while filling');
      const backBox = await putBack.boundingBox();
      assert.ok(backBox.height >= 44 - 0.001 && backBox.y + backBox.height <= viewport.height, id + ': Put back');
      await reviewScreenshot(page, { path: out + '/' + id + '-too-long.png' });
      await poke(putBack);
      assert.equal(await page.locator('.dw-cell button').count(), 0);
      assert.equal(await empties(), 0, id + ': putting notes back costs nothing');
      assert.equal(await quarter.isEnabled(), true);
      await poke(quarter);
      await poke(eighths.first().getByRole('button'));
      await poke(eighths.last().getByRole('button'));
      assert.equal(await empties(), 2);
      assert.equal(await counter.textContent(), before);
      assert.equal(await ledger.textContent(), '1/8 + 1/8 = 1/4 Two eighths fill a quarter rest.');
      assert.equal(await page.getByRole('button', { name: 'Quarter rest, 1/4, filled' }).isDisabled(), true);
      assert.deepEqual(await place(), still, id + ': a filled rest leaves the board in place');
      await reviewScreenshot(page, { path: out + '/' + id + '-filled.png' });
      let wide;
      if (isFull) {
        // By keyboard: open, arrow to the half note, press Enter.
        await page.getByRole('button', { name: 'Half rest, 1/2', exact: true }).focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.dw-cell button').count(), 0);
        await page.keyboard.press('Enter');
        const notes = await page.locator('.dw-cell button').evaluateAll(tiles => tiles.map(tile => tile.ariaLabel));
        const reach = async (from, to) => { for (let i = 0; i < (to - from + notes.length) % notes.length; i++) await page.keyboard.press('ArrowRight'); };
        const half = notes.findIndex(name => name.endsWith('Half'));
        const quarters = notes.flatMap((name, i) => name.endsWith('Quarter') ? [i] : []);
        await reach(0, half);
        await page.keyboard.press('Enter');
        assert.equal(await empties(), 2, id + ': one matching note does not fill a rest');
        assert.equal(await say.textContent(), '1/2 is a match! Now take it back and make it from shorter notes.');
        assert.deepEqual(await place(), still, id + ': the match message leaves the board in place');
        await page.keyboard.press('Enter');
        await reach(half, quarters[0]);
        await page.keyboard.press('Enter');
        await reach(quarters[0], quarters[1]);
        await page.keyboard.press('Enter');
        assert.equal(await empties(), 4);
        assert.equal(await ledger.textContent(), '1/4 + 1/4 = 1/2 Two quarters fill a half rest.');
        await pill3.click();
        assert.equal(await page.getByRole('dialog').count(), 0);
        assert.equal(await counter.textContent(), before);
        await pill4.click();
        await page.getByRole('dialog', { name: 'Change board size?' }).waitFor();
        await page.keyboard.press('ArrowDown');
        assert.equal(await counter.textContent(), before);
        await page.getByRole('button', { name: 'Cancel' }).click();
        assert.equal(await page.locator('.dw-cell').count(), 9);
        assert.equal(await pill3.getAttribute('aria-pressed'), 'true');
        await pill4.click();
        await page.getByRole('button', { name: 'Change size', exact: true }).click();
        await page.getByRole('heading', { name: '4×4 board' }).waitFor();
        assert.equal(await page.locator('.dw-cell').count(), 16);
        assert.equal(await counter.textContent(), '0 moves');
        assert.equal(await pill4.getAttribute('aria-pressed'), 'true');
        assert.equal(await pill3.getAttribute('aria-pressed'), 'false');
        assert.equal(await quarter.isEnabled(), true, id + ': the 4×4 board has rests too');
        assert.equal(await ledger.textContent(), goalText);
        const beforeMerge = await place();
        if (hasTouch && engine === 'chromium') {
          const client = await page.context().newCDPSession(page);
          const box = await page.locator('.dw-board').boundingBox();
          const x = box.x + box.width * 0.7;
          const y = box.y + box.height / 2;
          await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 80, y }] });
          await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await client.detach();
        } else if (hasTouch) {
          await page.getByRole('button', { name: 'Slide left' }).tap();
        } else {
          await page.keyboard.press('ArrowLeft');
        }
        assert.equal(await counter.textContent(), '1 move');
        assert.equal(await page.locator('.dw-cell[aria-label$="16th"]').count(), 1);
        assert.equal(await ledger.textContent(), '1/32 + 1/32 = 1/16 Two 32nds made a 16th.');
        assert.deepEqual(await place(), beforeMerge, id + ': the ledger leaves the board in place');
        await newGame.click();
        const restart = page.getByRole('dialog', { name: 'Start a new game?' });
        await restart.waitFor();
        assert.deepEqual(await restart.getByRole('button').allTextContents(), ['Cancel', 'Start new game']);
        assert.equal(await restart.evaluate(d => d.querySelector('button') === document.activeElement), true);
        await reviewScreenshot(page, { path: out + '/' + id + '-restart.png' });
        await page.keyboard.press('Enter');
        await restart.waitFor({ state: 'hidden' });
        assert.equal(await counter.textContent(), '1 move');
        await newGame.click();
        await restart.getByRole('button', { name: 'Start new game' }).click();
        assert.equal(await page.locator('.dw-cell').count(), 16);
        assert.equal(await counter.textContent(), '0 moves');
        assert.equal(await pill4.getAttribute('aria-pressed'), 'true');
        await pill3.click();
        assert.equal(await page.getByRole('dialog').count(), 0);
        await page.getByRole('heading', { name: '3×3 board' }).waitFor();
        assert.equal(await page.locator('.dw-cell').count(), 9);
        assert.equal(await pill3.getAttribute('aria-pressed'), 'true');
        await pill4.click();
        assert.equal(await page.getByRole('dialog').count(), 0);
        await page.getByRole('heading', { name: '4×4 board' }).waitFor();
        assert.equal(await page.locator('.dw-cell').count(), 16);
        assert.equal(await pill4.getAttribute('aria-pressed'), 'true');
        await page.locator('.dw-board').focus();
        for (let i = 0; i < 8; i++) await page.keyboard.press('Arrow' + ['Left','Down','Right','Down'][i % 4]);
        await page.evaluate(() => scrollTo(0, 0));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await settleTiles();
        await reviewScreenshot(page, { path: out + '/' + id + '-board.png' });
        const kept = await page.evaluate(() => {
          for (let i = 8; i < 77; i++) {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Arrow' + ['Left','Down','Right','Down'][i % 4], bubbles: true, cancelable: true }));
            const replay = document.querySelector('.dw-replay');
            if (replay.hidden) continue;
            // Play again lands where the arrows were. A tap still on its way to an arrow must not wipe out the win.
            window.realPace = true;
            replay.click();
            window.realPace = false;
            return document.querySelector('.dw-feedback h2').textContent;
          }
        });
        assert.equal(kept, 'You made a double whole!', id + ': the last taps on the arrows do not start a new game');
        await page.getByRole('heading', { name: 'You made a double whole!' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Slide up' }).count(), 0);
        assert.equal(await newGame.isVisible(), true);
        assert.equal(await ledger.locator('.dw-entry').first().textContent(), '1 + 1 = 2 Two wholes made a double whole.');
        await settleTiles();
        await reviewScreenshot(page, { path: out + '/' + id + '-win.png' });
        await page.getByRole('button', { name: 'Play again' }).click();
        assert.equal(await counter.textContent(), '0 moves');
        // A tie links the two notes before they merge, and a second move does not wait for it.
        const fast = await page.evaluate(() => ['ArrowLeft', 'ArrowDown'].map(key => {
          document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
          return [document.querySelectorAll('.dw-tie').length, document.querySelector('.dw-counter').textContent];
        }));
        assert.deepEqual(fast[0], [1, '1 move']);
        assert.equal(fast[1][1], '2 moves', id + ': the next move is not delayed');
        await settleTiles();
        assert.equal(await page.locator('.dw-tie, .dw-travel').count(), 0);
        // Fill a rest on the 4×4 board.
        await slideMany(70, 2);
        await settleTiles();
        wide = await place();
        const gaps = await empties();
        const pair = page.locator('.dw-cell[aria-label$="Quarter"]');
        await carry(pair.first(), page.locator('.dw-hole[data-rest="5"]'));
        assert.equal(await say.textContent(), '1/4 is too short. Keep adding.');
        assert.deepEqual(await place(), wide, id + ': 4×4 board stays in place');
        await reviewScreenshot(page, { path: out + '/' + id + '-4x4-filling.png' });
        await poke(pair.last().getByRole('button'));
        assert.equal(await empties(), gaps + 2);
        assert.equal(await ledger.textContent(), '1/4 + 1/4 = 1/2 Two quarters fill a half rest.');
        assert.deepEqual(await place(), wide, id + ': 4×4 board stays in place');
      } else {
        await poke(pill4);
        await page.getByRole('button', { name: 'Change size', exact: true }).click();
        await page.getByRole('heading', { name: '4×4 board' }).waitFor();
        assert.equal(await page.locator('.dw-cell').count(), 16);
        assert.equal(await counter.textContent(), '0 moves');
        assert.equal(await quarter.isEnabled(), true, id + ': the 4×4 board has rests too');
        wide = await place();
      }
      const pair = page.locator('.dw-cell[aria-label$="Quarter"]');
      // The beats goal: a score that grows with new notes, falls when notes are buried and never moves the board.
      const chooseGoal = async to => {
        const choice = goalPill.getByRole('button', { name: to, exact: true });
        await poke(choice);
        if (await choice.getAttribute('aria-pressed') !== 'true') {
          await poke(page.getByRole('dialog', { name: 'Change goal?' }).getByRole('button', { name: 'Change goal', exact: true }));
        }
        assert.equal(await choice.getAttribute('aria-pressed'), 'true');
      };
      await chooseGoal('Beats');
      const score = page.locator('.dw-score');
      const stash = page.locator('.dw-stash');
      const treats = () => page.locator('.dw-pit > svg').first().locator('.dw-treat-in').count();
      await page.getByRole('heading', { name: 'A quarter note, 1/4, is 1 beat in 4/4' }).waitFor();
      assert.equal(await score.textContent(), '¼ beat');
      assert.equal(await treats(), 1);
      assert.deepEqual(await place(), wide, id + ': the goal does not move the board');
      await slideMany(72);
      await settleTiles();
      assert.equal(await score.textContent(), '9¼ beats');
      assert.equal(await counter.textContent(), 'Best: 9¼');
      assert.equal(await treats(), 10, id + ': a treat for each beat, and part of one for the rest');
      assert.deepEqual(await place(), wide, id + ': the pile grows without moving the board');
      const music = page.locator('.dw-music');
      assert.equal(await music.textContent(), '2 measures of 4/4 and 1¼ beats About 7 seconds of music at 80 BPM');
      assert.equal(await music.isVisible(), viewport.width > 680 && viewport.height > 450, id + ': the music line shows where there is room');
      const [stashBox, holeBox, scoreBox, padBox] = await Promise.all([stash, page.locator('.dw-hole').first(), score, page.locator('.dw-pad')].map(part => part.boundingBox()));
      assert.ok(stashBox.x + stashBox.width <= holeBox.x + 1 && scoreBox.x + scoreBox.width <= holeBox.x + 6, id + ': the stash is left of the holes');
      assert.ok(padBox.y + padBox.height <= viewport.height && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ': fits with the stash');
      await reviewScreenshot(page, { path: out + '/' + id + '-beats.png' });
      if (isFull) {
        await carry(pair.first(), stash);
        assert.equal(await page.locator('.dw-cell button').count(), 0, id + ': the stash takes no notes');
        await carry(pair.first(), page.locator('.dw-hole[data-rest="5"]'));
        await poke(pair.last().getByRole('button'));
        assert.equal(await score.textContent(), '7¼ beats', id + ': buried notes leave the total');
        assert.equal(await counter.textContent(), 'Best: 9¼');
        assert.equal(await treats(), 8);
        assert.deepEqual(await place(), wide, id + ': the pile shrinks without moving the board');
      }
      // Play to the end, burying whatever fits. The end screen has room for the music line at every size.
      const names = ['', '32nd', '16th', 'Eighth', 'Quarter', 'Half', 'Whole', 'Double whole'];
      const heading = page.locator('.dw-feedback h2');
      const onBoard = () => page.locator('.dw-cell').evaluateAll((cells, names) => cells.map(cell => Math.max(0, names.indexOf(cell.ariaLabel.split(', ').pop()))), [...names, 'Longa', 'Maxima']);
      /** The game at its real pace: quick play loses no moves, and mashing everything at once breaks nothing. */
      const mash = async () => {
        await poke(newGame);
        await poke(page.getByRole('button', { name: 'Start new game', exact: true }));
        const start = await onBoard();
        // Forty presses in one instant are one move now and one that waits.
        await page.evaluate(() => {
          window.realPace = true;
          window.slide = (key, repeat = false) => document.dispatchEvent(new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true }));
          for (let i = 0; i < 40; i++) window.slide(i % 2 ? 'ArrowDown' : 'ArrowLeft');
        });
        await page.waitForTimeout(200);
        let expected = ['left', 'down'].reduce((cells, way) => move(cells, way, () => 0, 'beats')?.cells ?? cells, start);
        assert.deepEqual(await onBoard(), expected, id + ': forty presses at once make two moves');
        // About eleven presses a second, faster than the tie's pause. Every one counts, and none waits for a picture.
        const ways = Array.from({ length: 20 }, (_, i) => ['left', 'down', 'right', 'down'][i % 4]);
        const holds = await page.evaluate(async ways => {
          const holds = [];
          for (const way of ways) {
            window.slide('Arrow' + way[0].toUpperCase() + way.slice(1));
            holds.push(...document.querySelector('.dw-board').getAnimations({ subtree: true }).filter(({ effect }) => effect.target.matches('.dw-travel')).map(({ effect }) => effect.getTiming().delay));
            await new Promise(done => setTimeout(done, 90));
          }
          return holds;
        }, ways);
        expected = ways.reduce((cells, way) => move(cells, way, () => 0, 'beats')?.cells ?? cells, expected);
        assert.deepEqual(await onBoard(), expected, id + ': quick play loses no moves');
        assert.ok(holds.every(delay => delay < 80) && (holds.length || id === 'narrow'), id + ': quick play does not pause for the tie ' + holds);
        // The board holds still while a note is in the hand, so the note that lands is the one that was picked up.
        const note = await page.locator('.dw-cell > .dw-tile').first().boundingBox(), edge = await page.locator('.dw-board').boundingBox();
        await page.mouse.move(note.x + note.width / 2, note.y + note.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(200);
        await page.mouse.move(note.x + note.width / 2, edge.y - 6, { steps: 2 });
        assert.equal(await page.locator('.dw-ghost').count(), 1);
        await page.evaluate(() => { for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft']) window.slide(key); });
        await page.waitForTimeout(100);
        assert.deepEqual(await onBoard(), expected, id + ': the board waits while a note is carried');
        await page.mouse.move(note.x + note.width / 2, note.y + note.height / 2);
        await page.mouse.up();
        // Now everything together: keys, a held Enter, buttons, and drags that end anywhere.
        const area = await page.locator('.double-whole').boundingBox();
        const keys = page.evaluate(async () => {
          let seed = 5;
          const random = n => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % 997 % n;
          Math.random = () => random(997) / 997;
          for (let i = 0; i < 260; i++) {
            const active = document.activeElement;
            const keys = ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Escape'];
            if (random(5)) for (let k = random(4); k >= 0; k--) window.slide(keys[random(5)], !random(3));
            else if (random(3)) active.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true }));
            else { const all = [...document.querySelectorAll('.double-whole button')].filter(item => item.checkVisibility() && !item.disabled); all[random(all.length)]?.click(); }
            await new Promise(done => setTimeout(done, random(12)));
          }
        });
        const drags = (async () => {
          for (let i = 0; i < 14; i++) {
            const spot = n => [area.x + area.width * ((n * 37 + 11) % 97 / 97), Math.min(viewport.height - 2, area.y + area.height * ((n * 53 + 29) % 89 / 89))];
            await page.mouse.move(...spot(i));
            await page.mouse.down();
            if (i % 3 === 0) await page.waitForTimeout(190);
            await page.mouse.move(...spot(i + 5), { steps: 3 });
            await page.mouse.up();
          }
        })();
        await Promise.all([keys, drags]);
        // Whatever it left open closes, and an ordinary game follows.
        for (let i = 0; i < 3 && await page.locator('dialog[open]').count(); i++) await page.keyboard.press('Escape');
        if (await putBack.isVisible()) await poke(putBack);
        await page.waitForTimeout(150);
        await settleTiles();
        assert.deepEqual(await page.evaluate(() => window.errors), [], id + ': mashing throws nothing');
        assert.equal(await page.locator('.dw-ghost, .dw-tie, .dw-travel').count(), 0, id + ': mashing leaves nothing behind');
        const cells = await onBoard();
        assert.ok([9, 16].includes(cells.length) && cells.some(Boolean));
        assert.deepEqual(await page.locator('.dw-cell').evaluateAll(squares => squares.map(square => [...square.children].map(tile => Number(tile.dataset.rank)))), cells.map(rank => rank ? [rank] : []), id + ': one tile for each note');
        await page.evaluate(() => { window.realPace = false; Math.random = () => 0; });
        if (await goalPill.getByRole('button', { name: 'Beats', exact: true }).getAttribute('aria-pressed') !== 'true') {
          await poke(goalPill.getByRole('button', { name: 'Beats', exact: true }));
          if (await page.locator('dialog[open]').count()) await poke(page.getByRole('button', { name: 'Change goal', exact: true }));
        }
        await poke(newGame);
        if (await page.locator('dialog[open]').count()) await poke(page.getByRole('button', { name: 'Start new game', exact: true }));
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })));
        assert.equal(await page.locator('.dw-tie').count(), 1, id + ': play goes on as before');
      };
      for (let turn = 0; turn < 40 && await heading.textContent() !== 'No room left'; turn++) {
        // Slide without waiting between moves until the board is stuck.
        await page.evaluate(() => {
          const slide = key => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
          for (let i = 0; i < 400 && document.querySelector('.dw-pad [aria-label="Slide up"]:not(:disabled)'); i++) slide('Arrow' + ['Left','Down','Right','Down','Up'][i % 9 === 8 ? 4 : i % 4]);
        });
        if (await heading.textContent() !== 'Stuck? Fill a rest') continue;
        const ranks = await page.locator('.dw-cell').evaluateAll((cells, names) => cells.map(cell => names.indexOf(cell.ariaLabel.split(', ').pop())), names);
        for (const rest of await page.locator('.dw-hole:not(:disabled)').evaluateAll(holes => holes.map(hole => Number(hole.dataset.rest)))) {
          let left = 2 ** rest;
          const notes = ranks.map((rank, i) => ({ rank, i })).filter(({ rank }) => rank > 0 && rank < rest).sort((a, b) => b.rank - a.rank)
            .filter(({ rank }) => 2 ** rank <= left && (left -= 2 ** rank, true));
          if (left) continue;
          await poke(page.locator('.dw-hole[data-rest="' + rest + '"]'));
          for (const { i } of notes) await poke(page.locator('.dw-cell').nth(i).getByRole('button'));
          break;
        }
      }
      assert.equal(await heading.textContent(), 'No room left');
      await settleTiles();
      assert.equal(await music.isVisible(), true, id + ': the music line at the end');
      assert.match(await music.textContent(), /^Your best: \d+ measures? of 4\/4.* About .* of music at 80 BPM$/);
      await reviewScreenshot(page, { path: out + '/' + id + '-beats-end.png' });
      // The longest wording, for a total just past the best simulated game, must fit as well, clear of the pile's label.
      await music.evaluate(line => {
        line.querySelector('strong').textContent = 'Your best: 47 measures of 4/4 and 3⅞ beats';
        line.querySelector('span').textContent = 'About 2 minutes 25 seconds of music at 80 BPM';
      });
      await score.evaluate(node => { node.textContent = '191⅞ beats'; });
      const fit = await music.evaluate(line => {
        const range = document.createRange(), label = document.createRange(), box = line.closest('.dw-bed').getBoundingClientRect();
        range.selectNodeContents(line); label.selectNodeContents(document.querySelector('.dw-score'));
        const text = range.getBoundingClientRect(), beats = label.getBoundingClientRect();
        return { height: line.scrollHeight - line.clientHeight, width: line.scrollWidth - line.clientWidth, foot: box.bottom - text.bottom, left: beats.left - box.left, gap: beats.bottom <= text.top ? 99 : text.left - beats.right };
      });
      assert.ok(fit.height <= 0 && fit.width <= 0 && fit.foot >= 0 && fit.left >= 0 && fit.gap >= 4, id + ': the longest music line fits ' + JSON.stringify(fit));
      assert.deepEqual(await place(), wide, id + ': the end does not move the board');
      // A longa and a maxima, reached by real moves in a helpful game.
      await poke(page.getByRole('button', { name: 'Play again' }));
      const toast = page.locator('.dw-toast');
      assert.equal(await toast.getAttribute('role'), 'status');
      await page.evaluate(() => {
        window.toasts = [];
        new MutationObserver(changes => { for (const { addedNodes } of changes) for (const node of addedNodes) window.toasts.push(node.textContent); })
          .observe(document.querySelector('.dw-toast'), { childList: true });
      });
      const playSteps = steps => page.evaluate(steps => {
        for (const { direction, rolls } of steps) {
          const queue = [...rolls];
          Math.random = () => queue.shift() ?? 0;
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Arrow' + direction[0].toUpperCase() + direction.slice(1), bubbles: true, cancelable: true }));
        }
        Math.random = () => 0;
      }, steps);
      const cheer = async (name, beats, shot) => {
        assert.equal(await toast.textContent(), 'Wow, you made it to ' + name + '! This archaic notation is worth ' + beats + ' beats.');
        assert.deepEqual(await place(), wide, id + ': the ' + name + ' message does not move the board');
        await settleTiles();
        await toast.evaluate(node => Promise.allSettled(node.getAnimations({ subtree: true }).map(animation => animation.finished)));
        const card = page.locator('.dw-toast-card');
        const [over, squares, rests, arrows] = await Promise.all([card, page.locator('.dw-board'), page.locator('.dw-holes'), page.locator('.dw-pad')].map(part => part.boundingBox()));
        const apart = (a, b) => a.x + a.width <= b.x + .5 || b.x + b.width <= a.x + .5 || a.y + a.height <= b.y + .5 || b.y + b.height <= a.y + .5;
        assert.ok([squares, rests, arrows].every(part => apart(over, part)) && over.y >= 0, id + ': the ' + name + ' message covers no notes, rests or arrows');
        const room = await card.evaluate(node => {
          const range = document.createRange(), box = node.getBoundingClientRect();
          range.selectNodeContents(node.querySelector('p'));
          const text = range.getBoundingClientRect();
          return { top: text.top - box.top, foot: box.bottom - text.bottom, right: box.right - text.right, lines: Math.round(text.height / parseFloat(getComputedStyle(node.querySelector('p')).lineHeight)) };
        });
        assert.ok(room.top >= 2 && room.foot >= 2 && room.right >= 4, id + ': the ' + name + ' message fits ' + JSON.stringify(room));
        await reviewScreenshot(page, { path: out + '/' + id + '-' + shot + '.png' });
      };
      const longa = helpful.findIndex(step => step.made === 8) + 1;
      await playSteps(helpful.slice(0, longa));
      assert.equal(await ledger.locator('.dw-entry').first().textContent(), '2 + 2 = 4 Two double wholes made a longa.');
      assert.equal(await page.locator('.dw-cell[aria-label$="Longa"]').count(), 1);
      assert.ok(await ledger.evaluate(node => node.scrollHeight <= node.clientHeight + 1), id + ': the longa sentence fits the ledger');
      const arrowsAt = await page.locator('.dw-pad').evaluate(pad => pad.offsetTop);
      await cheer('longa', 16, 'longa');
      // Play goes on underneath, and a tap puts the message away.
      await playSteps(helpful.slice(longa, longa + 1));
      assert.equal(await counter.textContent(), 'Best: ' + (await score.textContent()).replace(/ beats?$/, ''));
      assert.equal(await toast.locator('.dw-toast-card').count(), 1);
      await poke(toast.locator('.dw-toast-card'));
      assert.equal(await toast.textContent(), '');
      await playSteps(helpful.slice(longa + 1));
      assert.equal(await ledger.locator('.dw-entry').first().textContent(), '4 + 4 = 8 Two longas made a maxima.');
      assert.equal(await page.locator('.dw-cell[aria-label$="Maxima"]').count(), 1);
      assert.equal(await page.locator('.dw-pad').evaluate(pad => pad.offsetTop), arrowsAt, id + ': three merges at once do not move the arrows');
      await cheer('maxima', 32, 'maxima');
      assert.equal(await page.evaluate(() => window.toasts.length), 2, id + ': one message for each, though a second longa was made');
      // Reaching a button by keyboard uncovers it.
      await newGame.focus();
      assert.equal(await toast.textContent(), '');
      await poke(page.getByRole('button', { name: 'How to play' }));
      const long = await page.locator('.dw-example:visible').evaluateAll(readTiles);
      assert.deepEqual(long.map(tile => tile.value), values);
      long.forEach((tile, i) => {
        assert.ok(tile.contrast >= 4.5, id + ': ' + tile.value + ' ink contrast ' + tile.contrast.toFixed(2));
        assert.ok(!i || tile.luminance < long[i - 1].luminance, id + ': ' + tile.value + ' is deeper than the note before it');
      });
      longPalette ??= long.map(tile => tile.color);
      assert.deepEqual(long.map(tile => tile.color), longPalette, id + ': the same colors in every theme');
      await reviewScreenshot(page, { path: out + '/' + id + '-beats-help.png' });
      await dialog.getByRole('button', { name: 'Close' }).click();
      if (isFull) {
        await mash();
        await chooseGoal('Double whole');
        assert.equal(await stash.isVisible(), false);
        assert.equal(await counter.textContent(), '0 moves');
      }
    } catch (error) {
      await captureFailure(browser, error);
      throw error;
    } finally { await page.close(); }
  }
  console.log('Mutt Merge passed at all ' + viewportProfiles.length + ' profiles (' + engine + ').');
} finally {
  await Promise.all(browsers.map(browser => browser.close()));
  await host.close();
}
