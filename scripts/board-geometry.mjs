import assert from 'node:assert/strict';

// On a full board an addition may layer over existing cards, but cannot shift them.
export const otherCards = (page, kind) =>
  page.locator(`.widget:not([data-kind="${kind}"])`).evaluateAll(nodes =>
    nodes.map(n => n.getBoundingClientRect().toJSON()));

// Test actual layout boxes, including the scrollport under the fixed dock.
// A stacked item can be below the fold but must be reachable by scrolling.
export async function verifySurface(page, label, { allowOverlap = false } = {}) {
  // A tool that was just added gets its size in the browser's next layout, before anyone sees it. Look again for up to a
  // second before calling it a defect. Wait out here: some checks stop the page's clock, and its animation frames with it.
  let defects = await surfaceDefects(page, allowOverlap);
  for (let i = 0; defects.length && i < 10; i++) { await page.waitForTimeout(100); defects = await surfaceDefects(page, allowOverlap); }
  assert.deepEqual(defects, [], label + ': ' + defects.join(', '));
}
const surfaceDefects = (page, allowOverlap) =>
  page.evaluate(allowOverlap => {
    const area = document.querySelector('.board-area'),
      dock = document.querySelector('.dock');
    const stacked = area.classList.contains('stacked'),
      issues = [];
    if (document.documentElement.scrollWidth > innerWidth + 1 || area.scrollWidth > area.clientWidth + 1)
      issues.push('horizontal page overflow');
    if (
      area.getBoundingClientRect().bottom > dock.getBoundingClientRect().top + 1 ||
      dock.getBoundingClientRect().bottom > innerHeight + 1
    )
      issues.push('dock obstructed');
    const boxes = [];
    // Scroll distances are in local pixels. Compare them with viewport
    // rectangles at the page's zoom, independent of each card's own zoom.
    const bounds = area.getBoundingClientRect(), scale = area.currentCSSZoom || 1;
    const top = bounds.top - area.scrollTop * scale;
    const bottom = stacked ? top + area.scrollHeight * scale : bounds.bottom;
    for (const widget of area.querySelectorAll('.widget:not([hidden])')) {
      const kind = widget.dataset.kind;
      // CSS zoom changes the painted size of compact cards, not their offsets.
      const r = widget.getBoundingClientRect();
      if (r.left < bounds.left - 1 || r.right > bounds.right + 1 ||
          r.top < top - 1 || r.bottom > bottom + 1)
        issues.push(kind + ' outside board');
      if (
        (stacked || !allowOverlap) && boxes.some(
          (b) =>
            Math.min(b.right, r.right) - Math.max(b.left, r.left) > 1 &&
            Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 1,
        )
      )
        issues.push(kind + ' overlap');
      boxes.push(r);
      for (const node of widget.querySelectorAll('.widget-head,.widget-body,.widget-editor,.inline-controls')) {
        // One pixel on screen is more than one in a card shown smaller.
        if (node.scrollWidth > node.clientWidth + 1 / Math.min(1, widget.currentCSSZoom || 1))
          issues.push(kind + ' ' + node.className + ' width ' + node.scrollWidth + '/' + node.clientWidth);
      }
      for (const node of widget.querySelectorAll(
        '.widget-body .control--transport,.widget-body .control--primary,.paper,.time,.beats,.beat,.tempo button,.tempo input,.tap-friend,.pitch-note,.tuner-stage',
      )) {
        if (!node.checkVisibility()) continue;
        const c = node.getBoundingClientRect();
        if (c.top < r.top - 1 || c.bottom > r.bottom + 1 || c.width < 12 || c.height < 10)
          issues.push(kind + ' ' + node.className + ' clipped');
      }
    }
    return issues;
  }, allowOverlap);

/**
 * A celebration ends by itself after 3.6 s, and a slow screenshot can use all of that. From
 * here on, keep each one open until the check dismisses it. Only its closing timers are
 * dropped: they are the only ones of 3 s or more set while a celebration is opening. A
 * message that waits for the end of a performance comes at once, so its layout is checked too.
 */
export const holdCelebrations = (page) =>
  page.evaluate(() => {
    const later = window.setTimeout;
    window.setTimeout = (run, ms, ...args) => {
      const stage = document.querySelector('.celebration[open]');
      // The board's own long wait, before its controls fade, is not the celebration's.
      if (ms < 3000 || ms > 30000 || !stage) return later(run, ms, ...args);
      if (!stage.classList.contains('waiting') || stage.dataset.held) return 0;
      stage.dataset.held = 'true';
      return later(run, 0, ...args);
    };
  });
