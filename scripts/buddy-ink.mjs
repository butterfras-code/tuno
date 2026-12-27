import { PNG } from 'pngjs';

// What a buddy really paints, whatever their rig hides or moves. Everything else on the page is hidden for one screenshot,
// so hats, beds and toys count, and helper shapes inside the drawing do not.
const css = `html { background: #f0f !important; } body { visibility: hidden !important; } .ink-of { visibility: visible !important; }
.ink-free, .ink-of > svg { overflow: visible !important; }`;

/**
 * `cut`: how many pixels of the buddy their frames cut off on each side. `covered`: the labels they paint over.
 * `node` is a locator for the drawing. `labels` is a selector for text that has to stay readable, in SVG or on the page.
 */
export async function buddyInk(page, node, { labels = null, floor = true } = {}) {
  const seen = await node.evaluate((node, labels) => {
    const widget = node.closest('.widget'), room = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    const meet = r => { room.left = Math.max(room.left, r.left); room.top = Math.max(room.top, r.top); room.right = Math.min(room.right, r.right); room.bottom = Math.min(room.bottom, r.bottom); };
    const drawing = [...node.children].find(child => child.checkVisibility());
    for (let n = drawing; n && n !== widget.parentElement; n = n.parentElement)
      if (getComputedStyle(n).overflowX !== 'visible') { meet(n.getBoundingClientRect()); n.classList.add('ink-free'); }
    const words = labels ? [...widget.querySelectorAll(labels)].filter(text => text.checkVisibility()).map(text => {
      if (!text.getBBox) {
        const range = document.createRange();
        range.selectNodeContents(text);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        return { text: text.textContent, left, right, top, bottom };
      }
      // From the baseline to the top of the figures, plus the tail of a letter.
      const r = text.getBoundingClientRect(), box = text.getBBox(), scale = r.height / box.height;
      const size = Number(text.getAttribute('font-size')), base = r.top + (Number(text.getAttribute('y')) - box.y) * scale;
      return { text: text.textContent, left: r.left, right: r.right, top: base - size * .74 * scale, bottom: base + (/[gp]/.test(text.textContent) ? size * .2 * scale : 0) };
    }) : [];
    node.classList.add('ink-of');
    // Everything that could be painted, inside the page and with room for lines, shadows and the next moments of a movement.
    const boxes = [widget, node, ...node.querySelectorAll('*')].map(n => n.getBoundingClientRect()).filter(r => r.width || r.height).concat(words), spare = 60;
    const x = Math.max(0, Math.floor(Math.min(...boxes.map(r => r.left)) - spare)), y = Math.max(0, Math.floor(Math.min(...boxes.map(r => r.top)) - spare));
    const clip = { x, y, width: Math.min(innerWidth, Math.ceil(Math.max(...boxes.map(r => r.right)) + spare)) - x, height: Math.min(innerHeight, Math.ceil(Math.max(...boxes.map(r => r.bottom)) + spare)) - y };
    return { room, words, clip };
  }, labels);
  const style = await page.addStyleTag({ content: css });
  const { x: left, y: top } = seen.clip, { data, width: across, height: down } = PNG.sync.read(await page.screenshot({ scale: 'css', clip: seen.clip }));
  await style.evaluate(node => node.remove());
  await node.evaluate(node => { node.classList.remove('ink-of'); document.querySelectorAll('.ink-free').forEach(n => n.classList.remove('ink-free')); });
  const inked = (x, y) => { const i = ((y - top) * across + x - left) * 4; return Math.abs(data[i] - 255) + data[i + 1] + Math.abs(data[i + 2] - 255) > 90; };
  const width = left + across, height = top + down;
  const ink = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = top; y < height; y++) for (let x = left; x < width; x++) if (inked(x, y)) {
    ink.left = Math.min(ink.left, x); ink.top = Math.min(ink.top, y); ink.right = Math.max(ink.right, x + 1); ink.bottom = Math.max(ink.bottom, y + 1);
  }
  const { room } = seen, cut = {};
  for (const [side, by] of Object.entries({ top: room.top - ink.top, left: room.left - ink.left, right: ink.right - room.right, bottom: floor ? ink.bottom - room.bottom : 0 }))
    if (by > 1) cut[side] = Math.round(by);
  const covered = seen.words.filter(w => {
    for (let y = Math.max(top, Math.floor(w.top)); y < Math.min(height, room.bottom, w.bottom); y++) for (let x = Math.max(left, Math.floor(w.left)); x < Math.min(width, w.right); x++) if (inked(x, y)) return true;
    return false;
  }).map(w => w.text);
  return { cut, covered, words: seen.words.length, empty: !ink.right };
}
