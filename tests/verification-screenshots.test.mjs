import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { captureFailure, reviewScreenshot } from '../scripts/verification-screenshots.mjs';

test('release skips review images, records live pages once and still supports full review', async t => {
  const root = mkdtempSync(join(tmpdir(), 'tuno-images-'));
  const cwd = process.cwd();
  process.chdir(root);
  t.after(() => { process.chdir(cwd); rmSync(root, { recursive: true, force: true }); });
  const directory = join(root, 'retained', 'chromium-example');
  const calls = [];
  const page = {
    isClosed: () => false,
    screenshot: async ({ path }) => {
      calls.push(path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, 'image');
    },
  };
  const browser = { contexts: () => [{ pages: () => [page, { isClosed: () => true }] }] };
  const error = Error('original assertion');
  const review = { path: 'review.png' };
  process.env.TUNO_FAILURE_DIR = directory;
  delete process.env.TUNO_SCREENSHOTS;
  await reviewScreenshot(page, review);
  assert.equal(existsSync(review.path), false);
  const waits = [];
  await reviewScreenshot({ waitFor: options => waits.push(options) }, review);
  assert.deepEqual(waits, [{ state: 'visible' }]);
  await captureFailure(browser, error);
  await captureFailure(browser, error);
  assert.deepEqual(calls, [join(directory, 'page-1.png')]);
  assert.equal(readFileSync('dist/validation/failures/chromium-example/page-1.png', 'utf8'), 'image');
  process.env.TUNO_SCREENSHOTS = '1';
  await reviewScreenshot(page, review);
  assert.equal(existsSync(review.path), true);
  delete process.env.TUNO_SCREENSHOTS;
  delete process.env.TUNO_FAILURE_DIR;
  await reviewScreenshot(page, { path: 'focused.png' });
  assert.equal(existsSync('focused.png'), true);
});
