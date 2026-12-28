import { subscribeTheme } from '../../../shared/theme/state.ts';
import { el } from '../../../shared/ui/components.ts';
import { diggers, helpers, inkOf } from './cast.ts';
import type { Actor, Ink } from './cast.ts';
import { depthToY, drawFill, drawGrass, drawGround, drawHole, drawTunnel, pulled, trunkOf, tunnelWay } from './ground.ts';
import type { Ground, Point } from './ground.ts';
import type { FindKey } from './layers.ts';

const ns = 'http://www.w3.org/2000/svg';
const tones = { uno: ['#8d6240', '#7c5338', '#6b4532', '#5a3a30', '#49302d'], uil: ['#86654a', '#6b4d3b', '#4f3a31', '#3b2b27'],
  // Groups are not levels, so the ground does not darken from one to the next.
  custom: ['#6b4836', '#5f3f30', '#6b4836', '#5f3f30', '#6b4836', '#5f3f30'] };
const chevrons = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const scoopsPerLayer = 3, gravity = 900;

export interface SceneOptions {
  /** The rows of finds lie over the ground. The scene sizes them and shows how clean each one is. */
  rows: HTMLElement;
  /** Lay the finds out in this much width. Returns the lines in each layer, for
   * what is shown and for every other way of choosing, so the yard keeps its height. */
  arrange: (room: number, small: boolean) => { lines: readonly number[]; others: readonly (readonly number[])[] };
  /** A find that does not follow the depth: dug out (true) or buried (false) by hand. */
  override: (key: FindKey) => boolean | undefined;
  layer: (key: FindKey) => number;
  /** The hole reached another layer. */
  reached: (depth: number) => void;
  /** A partial scoop, or a tap at the bottom. */
  moved: (event: { kind: 'scoop' | 'bottom'; left?: number; next?: number }) => void;
  /** A finger is on the hole. */
  touched: (on: boolean) => void;
}
/** `wall` is where kicked dirt stops going sideways and slides down. */
interface Clod { x: number; y: number; vx: number; vy: number; r: number; color: string; floor: number; wall?: number; side?: number }
/** A climb goes up in steps, each on fresh dirt. In place, it is a hop. */
interface Hop { from: number; to: number; start: number; length: number; steps: number }
interface Run { key: FindKey; way: readonly Point[]; at: number; back: boolean; start: number }
/** An animal's picture and where it stands. */
function stand<A extends Actor>(actor: A, image: HTMLImageElement, moved: () => void) {
  let ink: Ink = { left: 0, top: 0, right: 1, bottom: 1 }, last: [number, number, number, number, number] | undefined;
  const box = { floor: 0 };
  /** At most this tall and wide. With a side, the edge nearest the hole is at `x`. Otherwise the middle is. */
  function place(tall: number, wide: number, x: number, side: number, floor = 0) {
    last = [tall, wide, x, side, floor];
    const width = ink.right - ink.left, size = Math.min(tall / (ink.bottom - ink.top), wide / width), centre = x + side * width * size / 2, foot = size * ink.bottom, middle = (ink.left + ink.right) / 2;
    box.floor = foot; image.style.width = image.style.height = `${size}px`; image.style.left = `${centre - middle * size}px`; image.style.top = floor ? `${floor - foot}px` : '0'; image.style.transformOrigin = `${middle * 100}% ${ink.bottom * 100}%`;
  }
  return { actor, image, box, place, dress() {
    const src = actor.picture(); if (image.src === src) return;
    image.src = src; void inkOf(src).then(found => { if (image.src !== src) return; ink = found; if (last) place(...last); moved(); });
  } };
}

/** The yard. It owns drawing, touch and motion. What the levels mean is decided elsewhere. */
export function createScene(options: SceneOptions) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const { rows } = options;
  const node = el('div', 'dig-yard');
  const soil = document.createElementNS(ns, 'svg'); soil.setAttribute('class', 'dig-soil'); soil.setAttribute('aria-hidden', 'true');
  // A tunnel's edge lies behind the hole and its floor in front, so the two open into each other.
  const group = () => soil.appendChild(document.createElementNS(ns, 'g'));
  const groundArt = group(), backArt = group(), grassArt = group(), edgeArt = group(), holeArt = group(), tunnelArt = group(), pileArt = group();
  // Finished tunnels are drawn once. As the hole deepens, this only moves the line where they start.
  type Mouth = Record<'done' | 'going', SVGGElement> & { mouth: SVGCircleElement };
  const [edgeMouth, tunnelMouth] = [edgeArt, tunnelArt].map(art => {
    const done = art.appendChild(document.createElementNS(ns, 'g')), mouth = art.appendChild(document.createElementNS(ns, 'circle')), going = art.appendChild(document.createElementNS(ns, 'g'));
    done.setAttribute('class', 'dig-tunnels'); done.setAttribute('clip-path', 'url(#dig-below)'); mouth.setAttribute('fill', art === edgeArt ? '#21130e' : '#432b20'); return { done, mouth, going };
  }) as [Mouth, Mouth];
  const clip = soil.appendChild(document.createElementNS(ns, 'clipPath')), below = clip.appendChild(document.createElementNS(ns, 'rect')); clip.id = 'dig-below'; below.setAttribute('height', '9999');
  const picture = (name: string) => { const image = el('img', name); image.alt = ''; image.setAttribute('aria-hidden', 'true'); image.draggable = false; return image; };
  const inHole = diggers.map(actor => stand(actor, picture('dig-digger'), paint)), friends = helpers.map(actor => stand(actor, picture('dig-friend'), paint)), runner = picture('dig-runner'); runner.hidden = true;
  const dress = () => { runner.src = diggers[0]!.picture(); for (const animal of [...inHole, ...friends]) animal.dress(); };
  dress(); subscribeTheme(dress);
  const rim = el('div', 'dig-rim'); rim.setAttribute('aria-hidden', 'true');
  const canvas = el('canvas', 'dig-clods'); canvas.setAttribute('aria-hidden', 'true');
  const pen = canvas.getContext('2d')!;
  const hole = el('div', 'dig-hole');
  hole.setAttribute('role', 'slider'); hole.tabIndex = 0; hole.setAttribute('aria-orientation', 'vertical'); hole.setAttribute('aria-label', 'Rhythm level');
  const up = el('span', 'dig-grip dig-up'), down = el('span', 'dig-grip dig-down');
  up.innerHTML = chevrons('M5 11l7-6 7 6M5 19l7-6 7 6'); down.innerHTML = chevrons('M5 5l7 6 7-6M5 13l7 6 7-6');
  for (const grip of [up, down]) grip.setAttribute('aria-hidden', 'true');
  hole.append(up, down);
  node.append(soil, ...friends.map(f => f.image), ...inHole.map(d => d.image), rim, canvas, rows, runner, hole);

  let ground: Ground = { width: 0, height: 0, roof: 0, sky: 0, layers: [1], middle: 0, half: 0, small: false };
  let palette: keyof typeof tones = 'uno';
  let depth = 1, deepest = 1, target = 1, level = 1;
  let grab: { y: number; depth: number; grip: Element | null; moved: boolean } | null = null;
  let hop: Hop | null = null, run: Run | null = null, clods: Clod[] = [];
  let digging = 0, frame = 0, before = 0;
  /** The friends are kicking dirt in until this moment. `heap` is how much lies beside Uno. */
  let helping = 0, heap = 0, unoSize = 0;
  let lane = 16, firstMouth = 0, tunnels = new Map<FindKey, { way: Point[]; wall: string; floor: string }>(), shown = '?', filled = NaN;
  /** A scoop reaches a layer only when it breaks through. A pull settles on the nearest one. */
  let scooping = false;
  /** The deepest layer Uno's hole can reach. There may be ground below it. */
  let levels = 1;
  /** No levels: the hole stays as it is, and each find is simply dug out or buried. */
  let flat = false;
  const total = () => levels;
  const bottom = () => depthToY(ground, depth) - 4;
  const finds = () => rows.querySelectorAll<HTMLElement>('[data-key]');

  function measure() {
    const { width } = node.getBoundingClientRect();
    if (!width) return;
    const small = width < 620;
    // On a phone the hole is narrow enough to leave a friend some ground on its left, and a full line of notes on its right.
    // Give Daisy more grass without taking a card out of a full row at 360px.
    const half = small ? Math.min(48, width * .098 - 5) : 84;
    const middle = small ? half + Math.max(36, width * .074 + 10) : Math.max(118, width * .2);
    const left = middle + half + (small ? 6 : 26), roof = small ? 57 : 60, sky = roof + (small ? 58 : 72);
    lane = small ? 15 : 18;
    const { lines, others } = options.arrange(width - left - 6, small), sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
    // Custom can tunnel to the very first line. Only the first preset layer is always above the tunnels.
    const gap = (i: number, custom: boolean) => custom || i ? lane : 5;
    const needsOf = (list: readonly number[], custom: boolean) => list.map((n, i) =>
      (i ? 0 : small ? 9 : 6) + (small ? 20 : 6) + n * ((small ? 45 : 46) + gap(i, custom)));
    const needs = needsOf(lines, flat), need = sum(needs);
    node.style.minHeight = `${sky + Math.max(need, ...others.map((list, i) => sum(needsOf(list, i === others.length - 1)))) + 10}px`;
    const { height } = node.getBoundingClientRect(), room = (height - sky - 10) / need;
    ground = { width, height, roof, sky, layers: needs.map(n => n * room), middle, half, small };
    soil.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = width * ratio; canvas.height = height * ratio; pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    // Heads stay under the plywood, even in the shallowest hole.
    unoSize = Math.min(half * 1.6, depthToY(ground, 1) - roof - 14);
    for (const stand of inHole) { const { at, share } = stand.actor; stand.place(unoSize, half * 1.42 * share, middle + at * half * .7, 0); }
    for (const stand of friends) {
      const { side } = stand.actor;
      // They are decoration. On a phone they are as small as the ground left of the hole asks, and the notes keep their room.
      stand.place(small ? 40 : 66, small ? middle - half - 1 : 99, middle + side * half + side * (small ? side < 0 ? -1 : 18 : 44), side, sky + 4);
    }
    hole.style.top = `${roof}px`; hole.style.left = `${middle - half - 5}px`; hole.style.width = `${half * 2 + 10}px`;
    rows.style.left = `${left}px`; rows.style.top = `${sky}px`; rows.classList.toggle('is-small', small);
    [...rows.children].forEach((row, i) => { (row as HTMLElement).style.height = `${ground.layers[i]}px`; (row as HTMLElement).style.setProperty('--lane', `${gap(i, flat)}px`); });
    groundArt.innerHTML = drawGround(ground, tones[palette]); grassArt.innerHTML = drawGrass(ground);
    // A wrapped Notes group can extend well below its first branch.
    if (flat) {
      const first = placeOf(finds()[0]!);
      firstMouth = first.y + first.height / 2 - 4;
    }
    tunnels.clear(); shown = '?'; filled = NaN;
    paint();
  }
  /** Where a find lies in the yard, whatever its tilt. */
  function placeOf(find: HTMLElement) {
    let x = find.offsetWidth / 2, y = find.offsetHeight / 2;
    for (let at: HTMLElement | null = find; at && at !== node; at = at.offsetParent as HTMLElement | null) { x += at.offsetLeft; y += at.offsetTop; }
    return { x, y, height: find.offsetHeight };
  }
  const wide = () => ground.small ? 12.5 : 15;
  const mouthAt = (floor: number) => flat ? firstMouth : floor - 18;
  function tunnelTo(find: HTMLElement) {
    const key = find.dataset.key as FindKey; let tunnel = tunnels.get(key);
    if (!tunnel) {
      const place = placeOf(find), way = tunnelWay(ground, place, lane);
      tunnel = { way, ...drawTunnel(way, wide(), { x: trunkOf(ground), y: place.y + place.height / 2 + lane / 2 }) }; tunnels.set(key, tunnel);
    }
    return tunnel;
  }
  function paintTunnels(floor: number) {
    const open = [...finds()].filter(find => {
      const key = find.dataset.key as FindKey;
      return (flat || options.layer(key) > depth + .4) && options.override(key) && (run?.key !== key || run.back);
    });
    const now = open.map(find => find.dataset.key).join(); let lit = '';
    if (now !== shown) { shown = now; const all = open.map(tunnelTo); edgeMouth.done.innerHTML = all.map(t => t.wall).join(''); tunnelMouth.done.innerHTML = all.map(t => t.floor).join(''); }
    const top = mouthAt(floor), going = run && !run.back ? drawTunnel(run.way.slice(0, Math.max(2, Math.ceil(run.at * run.way.length))), wide(), undefined) : undefined;
    if (run) { const { x, y } = spotOf(run); lit = `<circle cx="${x}" cy="${y}" r="46" fill="#ffd68a" opacity=".2"/><circle cx="${x}" cy="${y}" r="27" fill="#ffe2a6" opacity=".26"/>`; }
    below.setAttribute('width', String(ground.width)); below.setAttribute('y', String(top));
    for (const [part, inset, art] of [[edgeMouth, 0, going?.wall ?? ''], [tunnelMouth, 2.2, (going?.floor ?? '') + lit]] as const) {
      part.mouth.setAttribute('cx', String(trunkOf(ground))); part.mouth.setAttribute('cy', String(top)); part.mouth.setAttribute('r', open.length || run ? String(wide() / 2 - inset) : '0');
      if (part.going.innerHTML || art) part.going.innerHTML = art;
    }
  }
  const spotOf = ({ way, at }: Run) => way[Math.min(way.length - 1, Math.floor(at * way.length))]!;
  function paint() {
    if (!ground.width) return;
    const { middle, half, height, roof } = ground, floor = bottom(), size = unoSize, now = performance.now();
    const drawn = drawHole(ground, depth, heap);
    const back = deepest > depth + .02 ? deepest : 0; if (back !== filled) { filled = back; backArt.innerHTML = back ? drawFill(ground, back) : ''; }
    holeArt.innerHTML = drawn.shaft; pileArt.innerHTML = drawn.pile;
    paintTunnels(floor);
    const spot = run && spotOf(run), kicking = helping > now;
    // Dirt for a climb falls behind Uno and the friends.
    canvas.classList.toggle('is-behind', kicking || clods.some(clod => clod.wall));
    for (const { image, actor } of friends) { const { y, turn } = kicking ? actor.work(now) : { y: 0, turn: 0 }; image.classList.toggle('is-kicking', kicking); image.style.transform = `translateY(${y}px) rotate(${turn}deg) scaleX(${actor.flip ? -1 : 1})`; }

    rim.style.cssText = `left:${middle - half * .86}px;width:${half * 1.72}px;top:${floor - 13}px`;
    const step = { y: 0, turn: 0 };
    if (hop) { const t = Math.min(1, (now - hop.start) / hop.length); step.y = hop.steps ? -Math.abs(Math.sin(Math.PI * hop.steps * t)) * 6 : -Math.sin(Math.PI * t) * 20; step.turn = Math.sin(Math.PI * (hop.steps || 2) * t) * (hop.steps ? 3 : 6); }
    for (const [i, { image, actor, box }] of inHole.entries()) {
      const { y, turn, squash = 1 } = digging > now ? actor.work(now) : { y: 0, turn: 0 };
      image.style.transform = `translateY(${floor + 3 - box.floor + y + step.y}px) rotate(${turn + step.turn}deg) scale(${actor.flip ? -1 : 1},${squash})`; image.style.opacity = run && !i ? '0' : '1';
    }
    runner.hidden = !spot;
    if (spot) { const mini = Math.max(38, half * .5); runner.style.cssText = `width:${mini}px;height:${mini}px;left:${spot.x - mini / 2}px;top:${spot.y - mini * .72}px;transform:rotate(${Math.sin(now / 45) * 7}deg)`; }
    down.style.top = `${Math.min(floor + 2, height - 46) - roof}px`; down.hidden = depth > total() - .02;
    up.style.top = `${Math.max(2, floor - size - 43 - roof)}px`; up.hidden = depth < 1.02;

    [...rows.children].forEach((row, i) => {
      const clean = flat ? 1 : Math.max(0, Math.min(1, depth - i));
      (row as HTMLElement).style.setProperty('--dug', String(clean)); row.classList.toggle('is-next', !flat && i === Math.ceil(depth - .02));
      for (const find of row.querySelectorAll<HTMLElement>('.dig-find')) {
        const key = find.dataset.key as FindKey | undefined, own = key ? options.override(key) : undefined;
        // While Uno is on the way, the note is still in the ground.
        find.style.setProperty('--dug', String(run && !run.back && run.key === key ? 0 : own === undefined ? clean : Number(own)));
        const mine = !flat && own !== undefined && own !== i < level;
        find.classList.toggle('is-mine', mine && own); find.classList.toggle('is-covered', mine && !own);
      }
    });
  }

  function throwClods(count: number) {
    if (still.matches) return;
    const y = bottom() - 12, { middle, half, sky } = ground;
    for (let i = 0; i < count; i++) clods.push({ x: middle + (Math.random() - .5) * half, y, vx: (Math.random() < .28 ? -1 : 1) * (40 + Math.random() * 130),
      vy: -Math.sqrt(2 * gravity * (y - sky + 24 + Math.random() * 46)), r: 2 + Math.random() * 4.5, color: tones[palette][Math.min(total() - 1, Math.floor(depth))]!, floor: sky + 1 });
  }
  /** The friends kick dirt off the pile. It slides down both walls, clear of Uno, and heaps up under the paws. */
  function kick(now: number) {
    helping = now + 150;
    const { middle, half, sky } = ground;
    for (const { actor: { side, throws } } of friends) {
      if (!throws(now)) continue;
      const x = middle + side * half * (1.2 + Math.random() * (side < 0 ? .35 : .8)), wall = middle + side * half * (.76 + Math.random() * .08), vy = -120 - Math.random() * 70;
      clods.push({ x, y: sky - 8, vx: (wall - x) / (-2 * vy / gravity), vy, r: 1.5 + Math.random() * (ground.small ? 1.6 : 3), color: Math.random() < .5 ? '#bd8f64' : '#a77a52', floor: bottom() - heap * half * .4, wall, side });
    }
  }
  function setDepth(next: number) {
    depth = Math.max(1, Math.min(total(), next)); deepest = Math.max(deepest, depth);
    const now = Math.max(1, scooping ? Math.floor(depth + .02) : Math.round(depth));
    if (now !== level) { level = now; hole.setAttribute('aria-valuenow', String(level)); options.reached(level); }
  }
  function arrive() { depth = target; paint(); }
  function tick(now: number) {
    const dt = Math.min(.04, (now - before) / 1000 || .016); before = now;
    if (hop) {
      const t = Math.min(1, (now - hop.start) / hop.length), eased = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      // The dirt lands first, then Uno steps onto it.
      const stair = hop.steps ? Math.min(1, (Math.floor(t * hop.steps) + Math.max(0, t * hop.steps % 1 * 1.7 - .7) ** 1.5) / hop.steps) : eased;
      if (hop.steps && t < .88) kick(now);
      setDepth(hop.from + (hop.to - hop.from) * stair);
      if (t >= 1) { hop = null; arrive(); }
    } else if (!grab && Math.abs(depth - target) > .004) {
      const left = target - depth;
      if (left > 0) { digging = now + 90; if (diggers.some(digger => digger.throws(now)) && Math.random() < .55) throwClods(2); }
      setDepth(depth + Math.sign(left) * Math.min(Math.abs(left), dt * 2.3));
      if (Math.abs(depth - target) <= .004) { setDepth(target); arrive(); }
    }
    heap = Math.max(0, Math.min(1, heap + dt * (helping > now ? 5 : -4)));
    if (run) advance(run, now);
    pen.clearRect(0, 0, ground.width, ground.height);
    clods = clods.filter(clod => {
      clod.vy += gravity * dt; clod.x += clod.vx * dt;
      if (clod.wall && (clod.x - clod.wall) * clod.side! <= 0) { clod.x = clod.wall; clod.vx = 0; } clod.y += clod.vy * dt;
      if (clod.vy > 0 && clod.y > clod.floor) return false;
      pen.fillStyle = clod.color; pen.beginPath(); pen.ellipse(clod.x, clod.y, clod.r * 1.2, clod.r, 0, 0, 7); pen.fill();
      return true;
    });
    paint();
    frame = grab?.moved || hop || run || clods.length || digging > now || helping > now || heap || Math.abs(depth - target) > .004 ? requestAnimationFrame(tick) : 0;
  }
  function advance(current: Run, now: number) {
    const long = Math.min(1100, 420 + current.way.length * 6), t = (now - current.start) / (current.back ? long * .55 : long);
    current.at = Math.max(0, Math.min(1, current.back ? 1 - t : t));
    if (!current.back && Math.random() < .6) {
      const { x, y } = spotOf(current);
      clods.push({ x, y, vx: (Math.random() - .5) * 90, vy: -50 - Math.random() * 60, r: 1.5 + Math.random() * 3, color: '#a77a52', floor: y + 8 });
    }
    if (t < 1) return;
    if (current.back) run = null; else { current.back = true; current.start = now; }
  }
  function wake() { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } }
  function finishRun() { if (run) { run = null; paint(); } }

  /** The student did something else, so the friends stop at once. */
  function quiet() { helping = heap = 0; clods = clods.filter(clod => !clod.wall); hop = null; }

  function goTo(next: number) {
    const to = Math.max(1, Math.min(total(), next));
    quiet(); grab = null; scooping = false; finishRun(); target = to;
    if (still.matches) { hop = null; setDepth(to); arrive(); return; }
    // Up is a climb, two steps to a layer. With nowhere to go, Uno hops in place.
    const up = depth - to;
    hop = up > .01 ? { from: depth, to, start: performance.now(), length: Math.min(2000, 420 + 420 * up), steps: Math.max(1, Math.round(up * 2)) } : up > -.01 ? { from: depth, to, start: performance.now(), length: 400, steps: 0 } : null;
    wake();
  }
  /** One tap on Uno. Three scoops make a layer. */
  function scoop() {
    finishRun(); quiet();
    if (depth >= total() - .01) {
      if (!still.matches) { hop = { from: depth, to: depth, start: performance.now(), length: 420, steps: 0 }; target = depth; wake(); }
      options.moved({ kind: 'bottom' }); return;
    }
    scooping = true;
    target = Math.min(total(), Math.round((Math.max(depth, target) + 1 / scoopsPerLayer) * scoopsPerLayer) / scoopsPerLayer);
    const next = Math.ceil(target - .02), left = Math.round((next - target) * scoopsPerLayer);
    if (!left) target = next;
    if (left) options.moved({ kind: 'scoop', left, next });
    if (still.matches) { setDepth(target); arrive(); return; }
    digging = performance.now() + 240; throwClods(9); wake();
  }
  /** Send Uno down a side tunnel for a buried note, or scratch dirt around a shallow one. */
  function fetch(find: HTMLElement, out: boolean) {
    finishRun(); quiet(); scooping = false; target = level; setDepth(level);
    const key = find.dataset.key as FindKey, { x, y } = placeOf(find);
    if (!still.matches && out && (flat || options.layer(key) > level)) {
      const from = mouthAt(bottom());
      run = { key, way: [{ x: ground.middle + ground.half * .5, y: from }, ...tunnelTo(find).way.filter((p, i, way) => p.y >= from || way[i]!.x > trunkOf(ground) + 1)], at: 0, back: false, start: performance.now() };
    } else if (!still.matches) {
      digging = performance.now() + 420;
      for (let i = 0; i < 14; i++) clods.push(out
        ? { x, y, vx: (Math.random() - .5) * 220, vy: -120 - Math.random() * 160, r: 2 + Math.random() * 3.5, color: '#b0845a', floor: y + 40 }
        : { x: x + (Math.random() - .5) * find.offsetWidth, y: y - 40 - Math.random() * 20, vx: 0, vy: 30, r: 3 + Math.random() * 4, color: '#a77a52', floor: y + 10 });
    }
    paint(); wake();
  }

  /** Where a climb was going when a finger came down on it, so that a second tap goes one further. */
  let aim: number | undefined;
  hole.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary) return;
    aim = hop?.steps ? hop.to : undefined;
    options.touched(true); finishRun(); quiet(); target = depth; hole.setPointerCapture(event.pointerId); hole.classList.add('is-held');
    grab = { y: event.clientY, depth, grip: (event.target as Element).closest('.dig-grip'), moved: false };
  });
  hole.addEventListener('pointermove', event => {
    if (!grab || !event.isPrimary) return;
    if (!grab.moved) {
      if (Math.abs(event.clientY - grab.y) < 7) return;
      grab = { ...grab, y: event.clientY, depth, moved: true }; scooping = false;
    }
    const was = depth; setDepth(pulled(ground, grab.depth, event.clientY - grab.y)); target = depth;
    if (depth > was + .004) { digging = performance.now() + 110; if (Math.random() < .7) throwClods(2); } else if (depth < was - .004 && !still.matches) kick(performance.now());
    wake();
  });
  function release() {
    if (!grab) return null;
    const last = grab; grab = null; hole.classList.remove('is-held'); options.touched(false);
    if (last.moved) { target = Math.max(1, Math.min(total(), Math.round(depth))); if (still.matches) { setDepth(target); arrive(); } else if (Math.abs(depth - target) <= .004) arrive(); else wake(); }
    return last;
  }
  hole.addEventListener('pointerup', () => {
    const last = release();
    if (!last || last.moved) return;
    if (last.grip === up) goTo((aim ?? Math.ceil(depth - .02)) - 1); else if (last.grip === down) goTo(Math.floor(depth + .02) + 1); else scoop();
  });
  hole.addEventListener('pointercancel', () => { if (release()?.moved === false) goTo(Math.round(depth)); });
  hole.addEventListener('keydown', event => {
    const to = ({ ArrowDown: level + 1, ArrowRight: level + 1, ArrowUp: level - 1, ArrowLeft: level - 1, PageDown: level + 1, PageUp: level - 1, Home: 1, End: total() } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault(); goTo(to);
  });
  new ResizeObserver(measure).observe(node);

  return {
    node, hole, goTo, fetch, finishRun, repaint: paint,
    /** Start over on a track, with the hole already dug to this depth. */
    open(track: keyof typeof tones, at: number, count: number, reach: number) {
      flat = track === 'custom'; hole.hidden = flat; rows.classList.toggle('is-flat', flat);
      palette = track; levels = reach; hop = run = grab = null; clods = []; scooping = false; digging = helping = heap = 0;
      depth = deepest = target = level = at; ground = { ...ground, layers: Array<number>(count).fill(1) };
      hole.setAttribute('aria-valuemin', '1'); hole.setAttribute('aria-valuemax', String(reach)); hole.setAttribute('aria-valuenow', String(at));
      measure();
    },
  };
}
