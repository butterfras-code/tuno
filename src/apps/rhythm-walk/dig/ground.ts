/** The measured ground: where each layer starts, and the outlines drawn in it. Depth 2.5 is halfway through layer 3. */
export interface Ground {
  width: number;
  height: number;
  /** Underside of the plywood. The pill hangs on it. */
  roof: number;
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
/** Two cinder blocks, one on the other, standing back from the hole. */
function blocks(x: number, wide: number, top: number, bottom: number) {
  const tall = (bottom - top) / 2, core = wide * .3;
  return [0, 1].map(i => {
    const y = top + tall * i;
    return `<rect x="${x}" y="${y}" width="${wide}" height="${tall}" fill="${i ? '#97948d' : '#a5a29b'}"/><path d="M${x} ${y + 1}h${wide}" stroke="#c4c1ba" stroke-width="2"/><path d="M${x} ${y + tall - 1}h${wide}" stroke="#74716b" stroke-width="2"/>` +
      [.12, .58].map(at => `<rect x="${x + wide * at}" y="${y + tall * .24}" width="${core}" height="${tall * .52}" rx="2.5" fill="#55524d"/><path d="M${x + wide * at + 1} ${y + tall * .24 + 2}h${core - 2}" stroke="#3d3a36" stroke-width="3"/>`).join('');
  }).join('');
}
/** The plywood over the yard: face grain, two knots, and the plies along its cut edge. */
export function plywood({ width, roof }: Pick<Ground, 'width' | 'roof'>) {
  const face = roof - 9;
  let grain = '';
  for (let i = 0; i < 6; i++) {
    const y = 5 + i * (face - 8) / 5; let d = `M0 ${y}`;
    for (let x = 0; x < width; x += 90) d += ` q45 ${(scatter(i * 7 + x) - .5) * 9} 90 0`;
    grain += `<path d="${d}" fill="none" stroke="#b98a50" stroke-width="${1 + scatter(i) * .8}" opacity="${.35 + scatter(i + 4) * .3}"/>`;
  }
  const knot = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="4.5" fill="none" stroke="#a97840" stroke-width="1.4"/><ellipse cx="${x}" cy="${y}" rx="4.5" ry="2" fill="#8d5f30"/>`;
  return `<rect width="${width}" height="${face}" fill="#dcb378"/>${grain}${knot(width * .04 + 9, face * .62)}${knot(width * .93, face * .4)}` +
    `<rect y="${face}" width="${width}" height="9" fill="#c4935a"/><path d="M0 ${face + 1}H${width}M0 ${face + 5}H${width}" stroke="#8a5c33" stroke-width="1.6"/><path d="M0 ${roof - .6}H${width}" stroke="#5e3d22" stroke-width="1.6"/>`;
}
/** Everything that stays put while Uno digs. */
export function drawGround(ground: Ground, tones: readonly string[]): string {
  const { width, height, roof, sky, small } = ground, open = sky - roof, post = small ? 25 : 54;
  let art = `<defs><linearGradient id="dig-shade" x2="0" y2="1"><stop stop-color="#1d2b26" stop-opacity=".5"/><stop offset="1" stop-color="#1d2b26" stop-opacity="0"/></linearGradient></defs>` +
    `<rect width="${width}" height="${height}" fill="#cfe3c4"/><path d="M0 ${roof + open * .62} Q${width * .2} ${roof + open * .3} ${width * .45} ${roof + open * .55} T${width} ${roof + open * .42} V${sky + 14} H0Z" fill="#9dbf83"/>` +
    blocks(small ? -8 : 0, post, roof, sky) + blocks(width - post + (small ? 8 : 0), post, roof, sky) + `<rect y="${roof}" width="${width}" height="${open * .75}" fill="url(#dig-shade)"/>` + plywood(ground);
  ground.layers.forEach((_, i) => { art += `<path d="${edge(ground, depthToY(ground, i), i * 13 + 5)} V${height} H0Z" fill="${tones[i]}"/>`; });
  for (let i = 0; i < width * height / 2600; i++) {
    const x = scatter(i + 9) * width, y = sky + 8 + scatter(i + 77) * (height - sky - 12), r = 1.4 + scatter(i + 5) * 4.2;
    art += `<ellipse cx="${x}" cy="${y}" rx="${r * 1.35}" ry="${r}" fill="${scatter(i) > .5 ? '#fff' : '#1f120c'}" opacity="${.05 + scatter(i + 3) * .1}"/>`;
  }
  return art;
}
export function drawGrass({ width, sky }: Ground): string {
  let d = `M0 ${sky + 12}`;
  for (let x = 0; x <= width; x += 7) d += ` L${x} ${sky + 4 + scatter(x) * 6} L${x + 3} ${sky - 5 - scatter(x + 2) * 8}`;
  return `<path d="${d} L${width} ${sky + 12}Z" fill="#6d9a4c"/>`;
}
function shaft({ sky, middle, half }: Ground, bottom: number, wide = half) {
  const steps = Math.max(2, Math.round((bottom - sky) / 15)), left: string[] = [], right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = sky - 2 + (bottom - 14 - sky) * i / steps, reach = wide * (1 - .16 * i / steps);
    left.push(`${middle - reach + (scatter(i + 4) - .5) * 8} ${y}`); right.unshift(`${middle + reach + (scatter(i + 31) - .5) * 8} ${y}`);
  }
  return `M${left.join(' L')} Q${middle - wide * .84} ${bottom + 2} ${middle - wide * .68} ${bottom + 2} H${middle + wide * .68} Q${middle + wide * .84} ${bottom + 2} ${right.join(' L')} Z`;
}
/** Loose dirt filling what was dug before. The hole is drawn over its top. */
export function drawFill(ground: Ground, deepest: number): string {
  const { sky, middle, half } = ground, old = depthToY(ground, deepest) - 4;
  let art = `<path d="${shaft(ground, old)}" fill="#a77a52"/>`;
  for (let i = 0, count = Math.round((old - sky) / 5); i < count; i++) {
    art += `<circle cx="${middle + (scatter(i + 60) - .5) * half * 1.45}" cy="${sky + 8 + scatter(i + 200) * (old - sky - 16)}" r="${3 + scatter(i) * 5}" fill="${scatter(i + 8) > .5 ? '#bd8f64' : '#8b6140'}" opacity=".75"/>`;
  }
  return art;
}
/** The hole and the pile beside it, which grows with the dig. `help` is how high fresh dirt lies against both walls. */
export function drawHole(ground: Ground, depth: number, help = 0): { shaft: string; pile: string } {
  const { sky, middle, half } = ground, bottom = depthToY(ground, depth) - 4;
  let front = `<path d="${shaft(ground, bottom)}" fill="#2a1a15"/><path d="${shaft(ground, bottom, half * .82)}" fill="#3a251c"/>`;
  if (help > 0) for (const side of [-1, 1]) {
    const x = (n: number) => middle + side * half * n, top = bottom - 6 - help * half * .5;
    front += `<path d="M${x(-.05)} ${bottom + 3} Q${x(.5)} ${bottom - 4} ${x(.64)} ${top + (bottom - top) * .4} Q${x(.74)} ${top} ${x(.86)} ${top - 3} L${x(.86)} ${bottom + 3}Z" fill="#a77a52"/>` +
      [.5, .62, .7, .78].map((at, i) => `<circle cx="${x(at)}" cy="${bottom - (at - .4) * half * .7 * help}" r="${2 + scatter(i + 5 + side) * 2}" fill="${i % 2 ? '#bd8f64' : '#8b6140'}"/>`).join('');
  }
  const grown = Math.min(1, depth / ground.layers.length), x = (n: number, extra = 0) => middle + half * n + extra * grown;
  const pile = `<path d="M${x(.8)} ${sky + 5} Q${x(1.25)} ${sky - 8 - 22 * grown} ${x(1.5, 18)} ${sky - 6 - 14 * grown} T${x(2.1, 22)} ${sky + 5}Z" fill="#94683f"/>` +
    `<path d="M${x(1)} ${sky + 5} Q${x(1.4)} ${sky - 4 - 14 * grown} ${x(1.8, 10)} ${sky + 5}Z" fill="#ab7e52"/>` +
    `<path d="M${x(-.82)} ${sky + 5} Q${x(-1.1)} ${sky - 5 - 9 * grown} ${x(-1.65)} ${sky + 5}Z" fill="#a0744a"/>`;
  return { shaft: front, pile };
}

export interface Point { x: number; y: number }
/** Side tunnels go down beside the hole, and along the bare lane under a line of notes. */
export const trunkOf = ({ middle, half }: Ground) => middle + half * .84 + 2;
/** The middle of a tunnel from the grass to a note, in even steps. The same place always gives the same points, so
 * tunnels share the stretch they have in common. The hole hides what lies above its floor. */
export function tunnelWay(ground: Ground, target: Point & { height: number }, lane: number): Point[] {
  const x = trunkOf(ground), floor = target.y + target.height / 2 + lane / 2, step = 4, way: Point[] = [];
  const line = (a: Point, b: Point) => { const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step)); for (let i = 0; i < n; i++) way.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); };
  const bend = (a: Point, corner: Point, b: Point) => { for (let i = 0; i < 4; i++) { const t = i / 4; way.push({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * corner.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * corner.y + t * t * b.y }); } };
  line({ x, y: ground.sky }, { x, y: floor - 10 }); bend({ x, y: floor - 10 }, { x, y: floor }, { x: x + 10, y: floor });
  line({ x: x + 10, y: floor }, { x: target.x - 7, y: floor }); bend({ x: target.x - 7, y: floor }, { x: target.x, y: floor }, { x: target.x, y: floor - 7 });
  line({ x: target.x, y: floor - 7 }, target); way.push({ x: target.x, y: target.y });
  return way;
}
/** Roughness that belongs to a place, from -1 to 1. */
function rough(x: number, y: number, side: number) {
  const at = (x + y) / 9 + side * 40, cell = Math.floor(at), part = at - cell, a = scatter(cell + 11), b = scatter(cell + 12);
  return (a + (b - a) * part * part * (3 - 2 * part)) * 2 - 1;
}
/** A paw-dug passage along these points: an uneven wall, a wider pocket at the bend, claw marks and a few clods.
 * `wide` is the most it may take up, walls and all. */
export function drawTunnel(way: readonly Point[], wide: number, bend: Point | undefined): { wall: string; floor: string } {
  const sides = (inset: number) => {
    const near: string[] = [], far: string[] = [];
    way.forEach((p, i) => {
      const a = way[Math.max(0, i - 1)]!, b = way[Math.min(way.length - 1, i + 1)]!, long = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / long, ny = (b.x - a.x) / long;
      const pocket = bend ? 3 * Math.exp(-(((p.x - bend.x) ** 2 + (p.y - bend.y) ** 2) / 130)) : 0;
      for (const [list, side] of [[near, 1], [far, -1]] as const) {
        const reach = wide / 2 - 1.6 + 1.6 * rough(p.x, p.y, side) + pocket - inset;
        list.push(`${(p.x + nx * reach * side).toFixed(1)} ${(p.y + ny * reach * side).toFixed(1)}`);
      }
    });
    const end = way.at(-1)!, r = Math.max(1, wide / 2 - inset);
    return `<path d="M${near.join('L')}L${far.reverse().join('L')}Z"/><circle cx="${end.x}" cy="${end.y}" r="${r}"/>`;
  };
  let marks = '', clods = '', last = NaN;
  way.forEach((p, i) => {
    const cell = Math.floor((p.x + p.y) / 27), next = way[i + 1];
    if (cell === last || !next) return;
    last = cell; const along = Math.abs(next.x - p.x) > Math.abs(next.y - p.y), chance = scatter(cell + 90);
    if (chance < .45) for (const n of [-3.4, 0, 3.4]) marks += along ? `M${p.x + n} ${p.y - wide * .2}l2.6 ${wide * .36}` : `M${p.x - wide * .18} ${p.y + n}l${wide * .36} 2.4`;
    else if (chance > .66) clods += `<ellipse cx="${p.x + (along ? 0 : wide * .2)}" cy="${p.y + (along ? wide * .24 : 0)}" rx="${1.6 + chance * 1.2}" ry="1.7" fill="${chance > .83 ? '#a77a52' : '#8b6140'}"/>`;
  });
  return { wall: `<g fill="#21130e">${sides(0)}</g>`, floor: `<g fill="#432b20">${sides(2.2)}</g><path d="${marks}" fill="none" stroke="#1f120d" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>${clods}` };
}
