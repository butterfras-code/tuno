import type { Bounds, Edge, Point } from '../../../shared/input/hand-geometry.ts';

/** Nominal equal-tempered extension. Each semitone multiplies the sounding
 * length by the same ratio. Both legs extend, so the factor of two cancels
 * when normalizing the travel from first to seventh. */
export const slideStops = Array.from({length: 7}, (_, i) => (2 ** (i/12) - 1) / (2 ** (6/12) - 1));
/** The brace sits closer to the rim in third than in fourth. */
export const bellRim = slideStops[2]! + (slideStops[3]! - slideStops[2]!) / 3;

export type Swipe = [Point, Point];
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/** Reserve a strip for the slide, leaving room for the music and actions.
 * Preserve the swipe vector and midpoint as far as the available rectangle permits. */
export function fitSlide(b: Bounds, swipe?: Swipe) {
  const l = b.safe.left + 28, r = b.width - b.safe.right - 28;
  const t = b.top + 30, bottom = b.height - b.safe.bottom - 30;
  const width = r-l, height = bottom-t;
  const [[x,y],[endX,endY]] = swipe ?? [[l,bottom],[r,bottom]];
  const dx = endX-x, dy = endY-y;
  const vertical = Math.abs(dy) > Math.abs(dx) && height >= 264 && width >= 290;
  const edge: Edge = vertical ? (x+endX < b.width ? 'left' : 'right') : 'bottom';
  const roomX = vertical ? Math.min(width-245, width*.36) : width;
  const roomY = vertical ? height : Math.max(0,Math.min(height-245,height*.45));
  const angle = Math.atan2(dy,dx);
  const span = Math.hypot(dx,dy);
  let vx = Math.cos(angle), vy = Math.sin(angle);
  const max = Math.min(roomX/Math.abs(vx),roomY/Math.abs(vy));
  const adjusted = max < 258 || !Number.isFinite(max);
  if (adjusted) {
    vx = vertical ? 0 : dx < 0 ? -1 : 1;
    vy = vertical ? dy < 0 ? -1 : 1 : 0;
  }
  const length = Math.min(adjusted ? vertical ? height : width : max, swipe ? Math.max(span,264) : 480);
  const w = Math.abs(vx)*length/2, h = Math.abs(vy)*length/2;
  const cx = clamp((x+endX)/2, (edge==='right'?r-roomX:l)+w, (edge==='left'?l+roomX:r)-w);
  const cy = clamp((y+endY)/2, (vertical?t:bottom-roomY)+h,bottom-h);
  const depth = edge === 'bottom' ? b.height-cy+h+32 : (edge==='left'?cx:b.width-cx)+w+32;
  return {edge,depth,adjusted, length, vx, vy, startX:cx-vx*length/2, startY:cy-vy*length/2};
}

export function positionAt(fit: ReturnType<typeof fitSlide>, x: number, y: number, held?: number) {
  const dx = x-fit.startX, dy = y-fit.startY;
  const along = dx*fit.vx + dy*fit.vy;
  if (Math.abs(dx*fit.vy-dy*fit.vx)>52 || along < -40 || along > fit.length+40) return;
  const reach = clamp(along / fit.length, 0, 1);
  const hi = slideStops.findIndex(stop => stop >= reach);
  if (hi === 0) return 1;
  const left = slideStops[hi-1]!;
  const value = hi + (reach-left)/(slideStops[hi]!-left);
  if (held && Math.abs(value-held) < .64) return held;
  return clamp(Math.round(value),1,7);
}
