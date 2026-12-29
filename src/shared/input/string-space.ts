import type { Bounds, Point } from './hand-geometry.ts';
import { readHand } from './hand-reading.ts';
import { MIN, type Box } from './hand-space.ts';

export type Area = { left: number; top: number; width: number; height: number };
const gap = 4, toolbar = 48 + gap;
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x,a),b);
const square = ([x,y]: Point, r: number): Box => ({ left:x-r, right:x+r, top:y-r, bottom:y+r });
const distance = (a: Point, b: Point) => Math.max(Math.abs(a[0]-b[0]), Math.abs(a[1]-b[1]));

/** Use the largest common target that keeps the hand at its measured centers.
 * The touchable boxes are square even when their corners are rounded. */
function padSize(stage: Box, points: Point[], size: number) {
  for (const [i,p] of points.entries()) {
    const [x,y] = p;
    size = Math.min(size, 2*Math.min(x-stage.left, stage.right-x, y-stage.top, stage.bottom-y));
    for (const q of points.slice(i+1)) size = Math.min(size,distance(p,q)-gap);
  }
  return Math.max(MIN, Math.floor(size));
}

/** Move only colliding pads, to the closest legal point. The nearest clear
 * point lies at the desired coordinate or along an obstacle's edge on each
 * axis. Reserve actual touches before automatic suggestions. */
function settle(stage: Box, raw: Point[], sizes: number[], rightFirst: boolean, music?: Box) {
  const points: Point[] = [], occupied: Box[] = music ? [music] : [];
  let cost = 0;
  for (let i = 0; i < raw.length; i++) {
    const j = rightFirst ? (i+4)%8 : i, [x,y] = raw[j]!, r = sizes[j]!/2;
    const left = stage.left+r, right = stage.right-r, top = stage.top+r, bottom = stage.bottom-r;
    const xs = [clamp(x,left,right)], ys = [clamp(y,top,bottom)];
    const obstacles = occupied.map(box => {
      const near = {left:box.left-r, right:box.right+r, top:box.top-r, bottom:box.bottom+r};
      xs.push(near.left, near.right);
      ys.push(near.top, near.bottom);
      return near;
    });
    let best: Point | undefined, displacement = Infinity;
    for (const u of xs) for (const v of ys) {
      const d = (x-u)**2 + (y-v)**2;
      if (d >= displacement || u < left || u > right || v < top || v > bottom) continue;
      if (obstacles.some(o => u > o.left && u < o.right && v > o.top && v < o.bottom)) continue;
      best = [u,v]; displacement = d;
    }
    if (!best) return;
    points[j] = best;
    // Spend the preferred gap before displacing adjacent minimum targets.
    occupied.push(square(best,r));
    cost += displacement;
  }
  return {points,cost};
}

/** Find an unobstructed rectangle, including a strip for the playing tools.
 * Its left and right edges must be against a hand or the usable viewport.
 * Scan the blocked vertical intervals only for pads spanning that column. */
function readingRoom(stage: Box, blocks: Box[], minimum: Bounds['reading']) {
  const columns = [stage.left, ...blocks.map(b => b.right)];
  const ends = [stage.right, ...blocks.map(b => b.left)];
  const sorted = blocks.slice().sort((a,b) => a.top-b.top);
  let best: Area | undefined, score = 0;
  for (const left of columns) for (const right of ends) {
    const width = right-left;
    if (width < minimum.width) continue;
    let top = stage.top;
    const consider = (bottom: number) => {
      const height = bottom-top;
      if (height < minimum.height) return;
      // A narrow, tall strip is less useful for reading than a balanced area.
      const value = Math.min(width, (height-toolbar)*1.4) * Math.sqrt(width*(height-toolbar));
      if (value > score) { best = {left,top,width,height}; score = value; }
    };
    for (const o of sorted) {
      if (o.right <= left || o.left >= right) continue;
      consider(Math.min(stage.bottom,o.top));
      top = Math.max(top,o.bottom);
    }
    consider(stage.bottom);
  }
  return best;
}

function clearArea(b: Bounds, stage: Box, points: Point[], sizes: number[], minimum: Bounds['reading']) {
  const pads = points.map((p,i) => square(p,sizes[i]!/2+gap));
  // The palm normally covers the space behind the fingertips. Treat that
  // estimate as expendable before asking a student to move actual fingers.
  const palms = [0,4].map(i => {
    const hand = points.slice(i,i+4).map(([x,y]) => ({x,y}));
    const {f} = readHand(hand,b,i ? 'right' : 'left');
    const xs = hand.map(p => p.x), ys = hand.map(p => p.y);
    return {
      left:Math.min(...xs)+Math.min(0,-100*f.x), right:Math.max(...xs)+Math.max(0,-100*f.x),
      top:Math.min(...ys)+Math.min(0,-100*f.y), bottom:Math.max(...ys)+Math.max(0,-100*f.y),
    };
  });
  return readingRoom(stage,[...pads,...palms],minimum) ?? readingRoom(stage,pads,minimum);
}

export function stringSpace(b: Bounds, raw: Point[], fingerSize: number, stringSize: number, rightFirst: boolean) {
  const stage = {left:b.safe.left, top:Math.max(56,b.top), right:b.width-b.safe.right, bottom:b.height-b.safe.bottom};
  const minimum = {width:Math.max(196,b.reading.width),
    height:Math.max(Math.min(180,stage.bottom-stage.top-toolbar),b.reading.height)+toolbar};
  if (stage.right-stage.left < minimum.width || stage.bottom-stage.top < minimum.height) return;
  let a = padSize(stage,raw.slice(0,4),fingerSize), z = padSize(stage,raw.slice(4),stringSize);
  const across = Math.min(...raw.slice(0,4).flatMap(p => raw.slice(4).map(q => distance(p,q)))) - gap;
  if ((a+z)/2 > across) {
    a = Math.max(MIN, Math.min(a,2*across-MIN));
    z = Math.max(MIN, Math.min(z,2*across-a));
  }
  const sizes = raw.map((_,i) => i < 4 ? a : z);
  let fit = settle(stage,raw,sizes,rightFirst);
  let room = fit && clearArea(b,stage,fit.points,sizes,minimum);
  if (!room) {
    sizes.fill(MIN);
    a = z = MIN;
    fit = settle(stage,raw,sizes,rightFirst);
    room = fit && clearArea(b,stage,fit.points,sizes,minimum);
  }
  if (!room) {
    // No clear patch for notation. Compare short nudges around a minimum
    // reading area at both ends and the center of each axis.
    fit = undefined;
    for (const u of [0,.5,1]) for (const v of [0,.5,1]) {
      const left = stage.left + (stage.right-stage.left-minimum.width)*u;
      const top = stage.top + (stage.bottom-stage.top-minimum.height)*v;
      const box = {left:left-gap, top:top-gap, right:left+minimum.width+gap, bottom:top+minimum.height+gap};
      const candidate = settle(stage,raw,sizes,rightFirst,box);
      if (candidate && (!fit || candidate.cost < fit.cost)) fit = candidate;
    }
    if (fit) room = clearArea(b,stage,fit.points,sizes,minimum);
  }
  if (!room || !fit) return;
  const reading = {...room, height:room.height-toolbar};
  const width = Math.min(room.width,320);
  const actions = {left:reading.left+(reading.width-width)/2, top:reading.top+reading.height+gap, width, height:48};
  const adjustment = fit.cost > 1 ? 'Moved nearby pads to keep them clear of the screen edges, each other and the music.'
    : a < fingerSize || z < stringSize ? 'Reduced pad size to keep your fingertips in place.' : undefined;
  return {points:fit.points, fingerSize:a, stringSize:z, reading, actions, adjustment};
}
