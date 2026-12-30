import type { Rect } from './model.ts';

/** A corner under another tool is still in view. More than this share of it is not. */
const HIDDEN_SHARE = 0.12;
const GRID = 16;

/** Whether tools in front cover enough of this one that a teacher would call it covered. */
export function covered(box: Rect, front: readonly Rect[], share = HIDDEN_SHARE) {
  let under = 0;
  for (let i = 0; i < GRID; i++)
    for (let j = 0; j < GRID; j++) {
      const x = box.x + ((i + 0.5) / GRID) * box.w,
        y = box.y + ((j + 0.5) / GRID) * box.h;
      if (front.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)) under++;
    }
  return under > GRID * GRID * share;
}

/** Whether the page has scrolled to most of this tool, or as much of it as fits. */
export function scrolledTo(box: Rect, top: number, height: number) {
  const shown = Math.min(box.y + box.h, top + height) - Math.max(box.y, top);
  return shown >= Math.min(box.h, height) * 0.6;
}

type Copy<T> = { item: T; inView: boolean };
/**
 * What the next press of a tool's button brings into view, or nothing when every copy has had its turn and the press
 * can put them away. `seen` lasts while the same button is pressed again, so copies that cover each other take turns
 * instead of trading places forever.
 */
export function nextCopy<T>(copies: readonly Copy<T>[], seen: Set<T>): T | undefined {
  for (const { item, inView } of copies) if (inView) seen.add(item);
  const next = copies.find(({ item }) => !seen.has(item))?.item;
  if (next) seen.add(next);
  return next;
}
