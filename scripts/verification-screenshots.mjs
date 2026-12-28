import { basename, join } from 'node:path';
import { copyFile, mkdir } from 'node:fs/promises';

// Only opt in at call sites that produce human review artifacts. Assertions
// that need image data must always use Playwright's screenshot API directly.
// `savesPictures` is also for a pause that only lets a picture settle.
export const savesPictures = () => !process.env.TUNO_FAILURE_DIR || process.env.TUNO_SCREENSHOTS === '1';
export async function reviewScreenshot(target, options) {
  if (savesPictures()) {
    await target.screenshot(options);
  } else if (target.waitFor) {
    // A locator screenshot also checked that the element became visible.
    await target.waitFor({ state: 'visible' });
  }
}

const recorded = new WeakSet();

// Call before closing the browser or an inner fixture's context. A crashed
// renderer or an already closed page must never mask the original failure.
export async function captureFailure(browser, error, mode = '') {
  const directory = process.env.TUNO_FAILURE_DIR;
  if (!directory || !browser || recorded.has(error)) return;
  try {
    const pages = browser.contexts().flatMap(context => context.pages()).filter(page => !page.isClosed());
    if (error instanceof Error) recorded.add(error);
    await Promise.all(pages.map(async (page, index) => {
      const path = join(directory, `${mode ? mode + '-' : ''}page-${index + 1}.png`);
      try {
        await page.screenshot({ path, timeout: 4000 });
        console.error(`Failure screenshot: ${path}`);
        const output = join('dist/validation/failures', basename(directory));
        await mkdir(output, { recursive: true });
        await copyFile(path, join(output, basename(path)));
      } catch (cause) { console.error('Failure screenshot unavailable:', cause.message); }
    }));
  } catch (cause) { console.error('No browser pages available:', cause.message); }
}
