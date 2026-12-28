/** The measured ground: where each layer starts, and the outlines drawn in it. Depth 2.5 is halfway through layer 3. */
export interface Ground {
  width: number;
  height: number;
  /** Where the grass meets the first layer. */
  sky: number;
  /** Height of each layer. */
  layers: readonly number[];
  /** Middle and half width of the hole. */
  middle: number;
  half: number;
  small: boolean;
}
/** Steady scatter, so the ground looks the same each time it is drawn. */
export const scatter = (seed: number) => { const v = Math.sin(seed * 127.1) * 43758.5453; return v - Math.floor(v); };

export function depthToY(ground: Ground, depth: number): number {
  let y = ground.sky;
  ground.layers.forEach((height, i) => { y += height * Math.max(0, Math.min(1, depth - i)); });
  return y;
}
/** Move a depth by a distance on the screen. Thicker layers take a longer pull. */
export function pulled(ground: Ground, depth: number, distance: number): number {
  const total = ground.layers.length;
  let left = distance, at = depth;
  for (let guard = 0; Math.abs(left) > 1e-6 && guard < 40; guard++) {
    const layer = left > 0 ? Math.floor(at + 1e-9) : Math.ceil(at - 1e-9) - 1;
    const height = ground.layers[layer] ?? ground.layers[left > 0 ? total - 1 : 0]!;
    const room = (left > 0 ? layer + 1 : layer) - at, step = Math.abs(left) < Math.abs(room * height) ? left / height : room;
    at += step; left -= step * height;
  }
  // Each layer resists a little, then gives way.
  const layer = Math.floor(at), part = at - layer;
  return Math.max(1, Math.min(total, layer + part * part * (3 - 2 * part) * .55 + part * .45));
}

function edge({ width }: Ground, y: number, seed: number) {
  const steps = Math.max(6, Math.round(width / 60)), step = width / steps;
  let d = `M0 ${y}`;
  for (let i = 1; i <= steps; i++) d += ` Q${step * (i - .5)} ${y + (scatter(seed + i) - .5) * 11} ${step * i} ${y + (scatter(seed * 3 + i) - .5) * 5}`;
  return d;
}
export function drawGround(ground: Ground, tones: readonly string[]): string {
  const { width, height, sky } = ground;
  let art = `<rect width="${width}" height="${height}" fill="#cfe3c4"/><path d="M0 ${sky * .62} Q${width * .2} ${sky * .3} ${width * .45} ${sky * .55} T${width} ${sky * .42} V${sky + 14} H0Z" fill="#9dbf83"/>`;
  ground.layers.forEach((_, i) => { art += `<path d="${edge(ground, depthToY(ground, i), i * 13 + 5)} V${height} H0Z" fill="${tones[i]}"/>`; });
  for (let i = 0; i < width * height / 2600; i++) {
    const x = scatter(i + 9) * width, y = sky + 8 + scatter(i + 77) * (height - sky - 12), r = 1.4 + scatter(i + 5) * 4.2;
    art += `<ellipse cx="${x}" cy="${y}" rx="${r * 1.35}" ry="${r}" fill="${scatter(i) > .5 ? '#fff' : '#1f120c'}" opacity="${.05 + scatter(i + 3) * .1}"/>`;
  }
  return art;
}
function grass({ width, sky }: Ground) {
  let d = `M0 ${sky + 12}`;
  for (let x = 0; x <= width; x += 7) d += ` L${x} ${sky + 4 + scatter(x) * 6} L${x + 3} ${sky - 5 - scatter(x + 2) * 8}`;
  return `${d} L${width} ${sky + 12}Z`;
}
function shaft({ sky, middle, half }: Ground, bottom: number, wide = half) {
  const steps = Math.max(2, Math.round((bottom - sky) / 15)), left: string[] = [], right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = sky - 2 + (bottom - 14 - sky) * i / steps, reach = wide * (1 - .16 * i / steps);
    left.push(`${middle - reach + (scatter(i + 4) - .5) * 8} ${y}`); right.unshift(`${middle + reach + (scatter(i + 31) - .5) * 8} ${y}`);
  }
  return `M${left.join(' L')} Q${middle - wide * .7} ${bottom + 5} ${middle} ${bottom + 5} Q${middle + wide * .7} ${bottom + 5} ${right.join(' L')} Z`;
}
/** The hole, the loose dirt pushed back below it, and the pile beside it, which grows with the dig. */
export function drawHole(ground: Ground, depth: number, deepest: number): { back: string; shaft: string; pile: string } {
  const { sky, middle, half } = ground, bottom = depthToY(ground, depth) - 4, old = depthToY(ground, deepest) - 4;
  let back = '';
  if (deepest > depth + .02) {
    back += `<path d="${shaft(ground, old)}" fill="#a77a52"/>`;
    for (let i = 0; i < 46; i++) {
      const y = bottom + 8 + scatter(i + 200) * (old - bottom - 14);
      if (y < old - 8) back += `<circle cx="${middle + (scatter(i + 60) - .5) * half * 1.45}" cy="${y}" r="${3 + scatter(i) * 5}" fill="${scatter(i + 8) > .5 ? '#bd8f64' : '#8b6140'}" opacity=".75"/>`;
    }
  }
  back += `<path d="${grass(ground)}" fill="#6d9a4c"/>`;
  const front = `<path d="${shaft(ground, bottom)}" fill="#2a1a15"/><path d="${shaft(ground, bottom, half * .82)}" fill="#3a251c"/>`;
  const grown = Math.min(1, depth / ground.layers.length), x = (n: number, extra = 0) => middle + half * n + extra * grown;
  const pile = `<path d="M${x(.8)} ${sky + 5} Q${x(1.25)} ${sky - 12 - 34 * grown} ${x(1.5, 30)} ${sky - 8 - 22 * grown} T${x(2.1, 34)} ${sky + 5}Z" fill="#94683f"/>` +
    `<path d="M${x(1)} ${sky + 5} Q${x(1.4)} ${sky - 6 - 22 * grown} ${x(1.8, 16)} ${sky + 5}Z" fill="#ab7e52"/>`;
  return { back, shaft: front, pile };
}
/** A side tunnel from the bottom of the hole to a note lying in a deeper layer. */
export function tunnelPath(ground: Ground, depth: number, layer: number, target: { x: number; y: number; height: number }): string {
  const bottom = depthToY(ground, depth) - 4, startX = ground.middle + ground.half * .6, startY = bottom - 16, down = ground.middle + ground.half + 1;
  const floor = Math.min(depthToY(ground, layer) - 5, target.y + target.height / 2 + 4);
  return `M${startX} ${startY} C${startX + 24} ${startY} ${down} ${startY + 8} ${down} ${startY + 30} L${down} ${floor - 11} Q${down} ${floor} ${down + 11} ${floor} ` +
    `L${target.x - 9} ${floor} Q${target.x} ${floor} ${target.x} ${floor - 9} L${target.x} ${target.y}`;
}
