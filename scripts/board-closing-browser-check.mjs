// Closing a tab keeps its last edit, once, and leaves nothing else behind. Run on a build:
//   node scripts/board-closing-browser-check.mjs [scenario ...]
// Firefox can end a closing tab's script before it writes anything. It does not happen every time, so each way of
// losing an edit gets several tries. Add no pagehide listener here: even an empty one hides the problem.
import assert from 'node:assert/strict';
import { hostBuild } from './test-host.mjs';
import { chromium, firefox } from './test-browsers.mjs';

const engine = process.env.TUNO_BROWSER || 'chromium', only = process.argv.slice(2), tries = 8;
const host = await hostBuild(), url = new URL('/board/', host.url).href;
const browser = await { chromium, firefox }[engine].launch();

const message = (page) => page.locator('[data-kind=announcement] .message');
const saved = (page) => page.waitForTimeout(450);
async function open(context) {
  const page = await context.newPage();
  await page.goto(url);
  await page.locator('main:not([inert]) .dock').waitFor();
  return page;
}
async function announce(context, text) {
  const page = await open(context);
  await page.locator('.tools').getByRole('button', { name: 'Announcement', exact: true }).click();
  await message(page).fill(text);
  await saved(page);
  return page;
}
/** Two tabs on one board. The first can no longer save its words. */
async function conflict(context) {
  const page = await announce(context, 'Initial'), other = await open(context);
  await message(other).fill('Newer words');
  await saved(other);
  await message(page).fill('Last words');
  await page.locator('.storage-warning').filter({ hasText: 'Another tab' }).waitFor();
  return [page, other];
}
/** Everything stored: the name and words of each board, and how many copies wait to be recovered. */
const stored = (page) => page.evaluate(() => new Promise((resolve) => {
  indexedDB.open('tuno.board').onsuccess = ({ target: { result: db } }) => {
    const found = new Map(), transaction = db.transaction('boards');
    transaction.objectStore('boards').openCursor().onsuccess = ({ target: { result: cursor } }) => {
      if (!cursor) return;
      found.set(cursor.key, cursor.value);
      cursor.continue();
    };
    transaction.oncomplete = () => {
      db.close();
      const words = (record) => record.board.items.map((item) => item.data.text).join();
      resolve({
        boards: found.get('library').entries.map((entry) => entry.name + ': ' + words(found.get(entry.id))),
        waiting: [...found.keys()].filter((key) => key.startsWith('draft:')).length,
      });
    };
  };
}));
async function expect(context, boards) {
  const page = await open(context);
  assert.deepEqual(await stored(page), { boards, waiting: 0 });
  return page;
}

const scenarios = {
  // An ordinary board, closed before the edit is saved.
  async edit(context) {
    const page = await announce(context, 'Initial');
    await message(page).fill('Last words');
    await page.close({ runBeforeUnload: true });
    await expect(context, ['My board: Last words']);
  },
  // The tab showing “Another tab” can only leave a copy.
  async conflict(context) {
    const [page, other] = await conflict(context);
    await page.close({ runBeforeUnload: true });
    await other.close();
    await expect(context, ['My board: Newer words', 'Recovered · My board: Last words']);
  },
  // Its copy can be recovered while it is still open. Closing it then adds no second one.
  async once(context) {
    const [page, other] = await conflict(context), boards = ['My board: Newer words', 'Recovered · My board: Last words'];
    await other.close();
    const next = await expect(context, boards);
    await page.close({ runBeforeUnload: true });
    await next.close();
    await expect(context, boards);
  },
  // Saved work leaves no copy and recovers nothing.
  async ordinary(context) {
    const page = await announce(context, 'Saved words');
    assert.equal((await stored(page)).waiting, 0);
    await page.reload();
    await page.locator('main:not([inert]) .dock').waitFor();
    await page.close({ runBeforeUnload: true });
    await expect(context, ['My board: Saved words']);
  },
};
const repeated = ['edit', 'conflict'];

try {
  for (const [id, run] of Object.entries(scenarios)) {
    if (only.length && !only.includes(id)) continue;
    let left = repeated.includes(id) ? tries : 1, lost = 0, first;
    const count = left;
    // Four visitors at a time, each with storage of its own.
    await Promise.all(Array.from({ length: Math.min(4, count) }, async () => {
      while (left-- > 0) {
        const context = await browser.newContext();
        context.setDefaultTimeout(8000);
        try { await run(context); }
        catch (error) { lost++; first ??= error; }
        finally { await context.close(); }
      }
    }));
    if (first) throw new Error(`${engine} ${id} failed in ${lost} of ${count} tries`, { cause: first });
    console.log(engine, id, 'passed');
  }
} finally {
  await browser.close();
  await host.close();
}
