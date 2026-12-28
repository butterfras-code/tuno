import { portrait } from '../../../official/shared/ui/buddies.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { el } from '../../../shared/ui/components.ts';
import { depthToY, drawGround, drawHole, pulled, tunnelPath } from './ground.ts';
import type { Ground } from './ground.ts';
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
  /** Lay the finds out in this much width, with or without a label beside them. Returns the lines in each layer, for
   * what is shown and for every other way of choosing, so the yard keeps its height. */
  arrange: (room: (flat: boolean) => number, small: boolean) => { lines: readonly number[]; others: readonly (readonly number[])[] };
  /** A find that does not follow the depth: dug out (true) or buried (false) by hand. */
  override: (key: FindKey) => boolean | undefined;
  layer: (key: FindKey) => number;
  /** The hole reached another layer. */
  reached: (depth: number) => void;
  /** Uno finished moving, or ran into the bottom. */
  moved: (event: { kind: 'arrived' | 'scoop' | 'bottom'; left?: number; next?: number }) => void;
  /** A finger is on the hole. */
  touched: (on: boolean) => void;
}
interface Clod { x: number; y: number; vx: number; vy: number; r: number; color: string; floor: number }
interface Hop { from: number; to: number; start: number; length: number }
interface Run { key: FindKey; path: SVGPathElement; length: number; at: number; back: boolean; start: number }

/** The yard. It owns drawing, touch and motion. What the levels mean is decided elsewhere. */
export function createScene(options: SceneOptions) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const { rows } = options;
  const node = el('div', 'dig-yard');
  const soil = document.createElementNS(ns, 'svg'); soil.setAttribute('class', 'dig-soil'); soil.setAttribute('aria-hidden', 'true');
  // A tunnel's edge lies behind the hole and its floor in front, so the two open into each other.
  const [groundArt, backArt, edgeArt, holeArt, tunnelArt, pileArt] = Array.from({ length: 6 }, () => soil.appendChild(document.createElementNS(ns, 'g'))) as [SVGGElement, SVGGElement, SVGGElement, SVGGElement, SVGGElement, SVGGElement];
  const picture = (name: string) => { const image = el('img', name); image.alt = ''; image.draggable = false; return image; };
  const digger = picture('dig-digger'), runner = picture('dig-runner'); runner.hidden = true;
  const dress = () => { digger.src = runner.src = portrait('Uno'); };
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
  node.append(soil, digger, rim, canvas, rows, runner, hole);

  let ground: Ground = { width: 0, height: 0, sky: 0, layers: [1], middle: 0, half: 0, small: false };
  let palette: keyof typeof tones = 'uno';
  let depth = 1, deepest = 1, target = 1, level = 1;
  let grab: { y: number; depth: number; grip: Element | null; moved: boolean } | null = null;
  let hop: Hop | null = null, run: Run | null = null, clods: Clod[] = [];
  let digging = 0, frame = 0, before = 0;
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
    // With no levels the hole needs no room to dig in.
    const holeOf = (level: boolean) => { const half = !small ? 92 : level ? 36 : Math.min(57, width * .144), middle = small ? half + 5 : Math.max(118, width * .2); return { half, middle, left: middle + half + (small ? 6 : 26) }; };
    const { half, middle, left } = holeOf(flat), sky = small ? 68 : 88;
    const { lines, others } = options.arrange(level => width - holeOf(level).left - 6, small), sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
    const needsOf = (list: readonly number[]) => list.map(n => small ? 24 + n * 48 : 12 + n * 50), needs = needsOf(lines), need = sum(needs);
    node.style.minHeight = `${sky + Math.max(need, ...others.map(list => sum(needsOf(list)))) + 10}px`;
    const { height } = node.getBoundingClientRect(), room = (height - sky - 10) / need;
    ground = { width, height, sky, layers: needs.map(n => n * room), middle, half, small };
    soil.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = width * ratio; canvas.height = height * ratio; pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    hole.style.left = `${middle - half - 5}px`; hole.style.width = `${half * 2 + 10}px`;
    rows.style.left = `${left}px`; rows.style.top = `${sky + (small ? 4 : 0)}px`; rows.classList.toggle('is-small', small);
    [...rows.children].forEach((row, i) => { (row as HTMLElement).style.height = `${ground.layers[i]}px`; });
    groundArt.innerHTML = drawGround(ground, tones[palette]);
    paint();
  }
  /** Where a find lies in the yard, whatever its tilt. */
  function placeOf(find: HTMLElement) {
    let x = find.offsetWidth / 2, y = find.offsetHeight / 2;
    for (let at: HTMLElement | null = find; at && at !== node; at = at.offsetParent as HTMLElement | null) { x += at.offsetLeft; y += at.offsetTop; }
    return { x, y, height: find.offsetHeight };
  }
  function paint() {
    if (!ground.width) return;
    const { middle, half, small, height } = ground, floor = bottom(), now = performance.now();
    const drawn = drawHole(ground, depth, deepest);
    backArt.innerHTML = drawn.back; holeArt.innerHTML = drawn.shaft; pileArt.innerHTML = drawn.pile;
    let edges = '', tunnels = '';
    for (const find of finds()) {
      const key = find.dataset.key as FindKey, running = run?.key === key;
      // With no levels, a tunnel closes behind Uno.
      const reach = running ? run!.back && !flat ? 1 : run!.at : !flat && options.override(key) && options.layer(key) > depth + .4 ? 1 : 0;
      if (!reach) continue;
      const path = tunnelPath(ground, depth, options.layer(key), placeOf(find)), wide = small ? 17 : 21;
      const line = (color: string, width: number) => `<path d="${path}" pathLength="1" stroke-dasharray="${reach} 2" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
      edges += line('#241510', wide); tunnels += line('#3a251c', wide - 7);
    }
    const spot = run && run.path.getPointAtLength(run.length * run.at);
    if (spot) tunnels += `<circle cx="${spot.x}" cy="${spot.y}" r="46" fill="#ffd68a" opacity=".2"/><circle cx="${spot.x}" cy="${spot.y}" r="27" fill="#ffe2a6" opacity=".26"/>`;
    edgeArt.innerHTML = edges; tunnelArt.innerHTML = tunnels;

    rim.style.cssText = `left:${middle - half * .86}px;width:${half * 1.72}px;top:${floor - 13}px`;
    const size = half * 1.72;
    let y = floor - size + 7, turn = 0, squash = 1;
    if (digging > now) { const t = now / 52; turn = Math.sin(t) * 7; y += 7 + Math.abs(Math.sin(t)) * 7; squash = .95; }
    if (hop) { const t = Math.min(1, (now - hop.start) / hop.length); y -= Math.sin(Math.PI * t) * 26; turn = Math.sin(Math.PI * 2 * t) * 6; }
    digger.style.cssText = `width:${size}px;height:${size}px;left:${middle - size / 2}px;transform:translateY(${y}px) rotate(${turn}deg) scaleY(${squash});opacity:${run ? 0 : 1}`;
    runner.hidden = !spot;
    if (spot) { const mini = Math.max(38, half * .5); runner.style.cssText = `width:${mini}px;height:${mini}px;left:${spot.x - mini / 2}px;top:${spot.y - mini * .72}px;transform:rotate(${Math.sin(now / 45) * 7}deg)`; }
    down.style.top = `${Math.min(floor + 2, height - 46)}px`; down.hidden = depth > total() - .02;
    up.style.top = `${Math.max(2, floor - size - 38)}px`; up.hidden = depth < 1.02;

    [...rows.children].forEach((row, i) => {
      const clean = flat ? 1 : Math.max(0, Math.min(1, depth - i));
      (row as HTMLElement).style.setProperty('--dug', String(clean)); row.classList.toggle('is-next', !flat && i === Math.ceil(depth - .02));
      for (const find of row.querySelectorAll<HTMLElement>('.dig-find')) {
        const key = find.dataset.key as FindKey | undefined, own = key ? options.override(key) : undefined;
        // While Uno is on the way, the note is still in the ground.
        find.style.setProperty('--dug', String(run && !run.back && run.key === key ? 0 : own === undefined ? clean : Number(own)));
        find.classList.toggle('is-mine', !flat && own !== undefined && own !== i < level);
      }
    });
  }

  function throwClods(count: number) {
    if (still.matches) return;
    const y = bottom() - 12, { middle, half, sky } = ground;
    for (let i = 0; i < count; i++) clods.push({ x: middle + (Math.random() - .5) * half, y, vx: (Math.random() < .28 ? -1 : 1) * (40 + Math.random() * 130),
      vy: -Math.sqrt(2 * gravity * (y - sky + 24 + Math.random() * 46)), r: 2 + Math.random() * 4.5, color: tones[palette][Math.min(total() - 1, Math.floor(depth))]!, floor: sky + 1 });
  }
  function pour(count: number) {
    if (still.matches) return;
    for (let i = 0; i < count; i++) clods.push({ x: ground.middle + (Math.random() - .5) * ground.half * 1.4, y: ground.sky - 14 - Math.random() * 16, vx: (Math.random() - .5) * 30, vy: 20,
      r: 2.5 + Math.random() * 5, color: '#b0845a', floor: bottom() });
  }
  function setDepth(next: number) {
    depth = Math.max(1, Math.min(total(), next)); deepest = Math.max(deepest, depth);
    const now = Math.max(1, scooping ? Math.floor(depth + .02) : Math.round(depth));
    if (now !== level) { level = now; hole.setAttribute('aria-valuenow', String(level)); options.reached(level); }
  }
  function arrive() { depth = target; paint(); if (!scooping || Number.isInteger(target)) options.moved({ kind: 'arrived' }); }
  function tick(now: number) {
    const dt = Math.min(.04, (now - before) / 1000 || .016); before = now;
    if (hop) {
      const t = Math.min(1, (now - hop.start) / hop.length), eased = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      if (hop.to < hop.from && Math.random() < .5) pour(2);
      setDepth(hop.from + (hop.to - hop.from) * eased);
      if (t >= 1) { hop = null; arrive(); }
    } else if (!grab && Math.abs(depth - target) > .004) {
      const left = target - depth;
      if (left > 0) { digging = now + 90; if (Math.random() < .55) throwClods(2); }
      setDepth(depth + Math.sign(left) * Math.min(Math.abs(left), dt * 2.3));
      if (Math.abs(depth - target) <= .004) { setDepth(target); arrive(); }
    }
    if (run) advance(run, now);
    pen.clearRect(0, 0, ground.width, ground.height);
    clods = clods.filter(clod => {
      clod.vy += gravity * dt; clod.x += clod.vx * dt; clod.y += clod.vy * dt;
      if (clod.vy > 0 && clod.y > clod.floor) return false;
      pen.fillStyle = clod.color; pen.beginPath(); pen.ellipse(clod.x, clod.y, clod.r * 1.2, clod.r, 0, 0, 7); pen.fill();
      return true;
    });
    paint();
    frame = grab?.moved || hop || run || clods.length || digging > now || Math.abs(depth - target) > .004 ? requestAnimationFrame(tick) : 0;
  }
  function advance(current: Run, now: number) {
    const long = Math.min(1100, 420 + current.length * 1.5), t = (now - current.start) / (current.back ? long * .55 : long);
    current.at = Math.max(0, Math.min(1, current.back ? 1 - t : t));
    if (!current.back && Math.random() < .6) {
      const { x, y } = current.path.getPointAtLength(current.length * current.at);
      clods.push({ x, y, vx: (Math.random() - .5) * 90, vy: -50 - Math.random() * 60, r: 1.5 + Math.random() * 3, color: '#a77a52', floor: y + 8 });
    }
    if (t < 1) return;
    if (current.back) run = null; else { current.back = true; current.start = now; }
  }
  function wake() { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } }
  function finishRun() { if (run) { run = null; paint(); } }

  function goTo(next: number) {
    const to = Math.max(1, Math.min(total(), next));
    grab = null; scooping = false; finishRun(); target = to;
    if (still.matches) { hop = null; setDepth(to); arrive(); return; }
    // Uno hops up, and in place when there is nowhere to go.
    hop = to < depth + .01 ? { from: depth, to, start: performance.now(), length: 400 + 130 * (depth - to) } : null;
    wake();
  }
  /** One tap on Uno. Three scoops make a layer. */
  function scoop() {
    finishRun(); hop = null;
    if (depth >= total() - .01) {
      if (!still.matches) { hop = { from: depth, to: depth, start: performance.now(), length: 420 }; target = depth; wake(); }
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
    finishRun(); hop = null; scooping = false; target = level; setDepth(level);
    const key = find.dataset.key as FindKey, { x, y } = placeOf(find);
    if (!still.matches && out && options.layer(key) > level) {
      const path = document.createElementNS(ns, 'path'); path.setAttribute('d', tunnelPath(ground, depth, options.layer(key), placeOf(find)));
      run = { key, path, length: path.getTotalLength(), at: 0, back: false, start: performance.now() };
    } else if (!still.matches) {
      digging = performance.now() + 420;
      for (let i = 0; i < 14; i++) clods.push(out
        ? { x, y, vx: (Math.random() - .5) * 220, vy: -120 - Math.random() * 160, r: 2 + Math.random() * 3.5, color: '#b0845a', floor: y + 40 }
        : { x: x + (Math.random() - .5) * find.offsetWidth, y: y - 40 - Math.random() * 20, vx: 0, vy: 30, r: 3 + Math.random() * 4, color: '#a77a52', floor: y + 10 });
    }
    paint(); wake();
  }

  hole.addEventListener('pointerdown', event => {
    if (event.button || !event.isPrimary) return;
    options.touched(true); finishRun(); hole.setPointerCapture(event.pointerId); hole.classList.add('is-held');
    grab = { y: event.clientY, depth, grip: (event.target as Element).closest('.dig-grip'), moved: false };
  });
  hole.addEventListener('pointermove', event => {
    if (!grab || !event.isPrimary) return;
    if (!grab.moved) {
      if (Math.abs(event.clientY - grab.y) < 7) return;
      grab = { ...grab, y: event.clientY, depth, moved: true }; scooping = false; hop = null;
    }
    const was = depth; setDepth(pulled(ground, grab.depth, event.clientY - grab.y)); target = depth;
    if (depth > was + .004) { digging = performance.now() + 110; if (Math.random() < .7) throwClods(2); } else if (depth < was - .004) pour(2);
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
    if (last.grip === up) goTo(Math.ceil(depth - .02) - 1); else if (last.grip === down) goTo(Math.floor(depth + .02) + 1); else scoop();
  });
  hole.addEventListener('pointercancel', release);
  hole.addEventListener('keydown', event => {
    const to = ({ ArrowDown: level + 1, ArrowRight: level + 1, ArrowUp: level - 1, ArrowLeft: level - 1, PageDown: level + 1, PageUp: level - 1, Home: 1, End: total() } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault(); goTo(to);
  });
  new ResizeObserver(measure).observe(node);

  return {
    node, hole, goTo, fetch, repaint: paint,
    /** Start over on a track, with the hole already dug to this depth. */
    open(track: keyof typeof tones, at: number, count: number, reach: number) {
      flat = track === 'custom'; hole.hidden = flat; rows.classList.toggle('is-flat', flat);
      palette = track; levels = reach; hop = run = grab = null; clods = []; scooping = false; digging = 0;
      depth = deepest = target = level = at; ground = { ...ground, layers: Array<number>(count).fill(1) };
      hole.setAttribute('aria-valuemin', '1'); hole.setAttribute('aria-valuemax', String(reach)); hole.setAttribute('aria-valuenow', String(at));
      measure();
    },
  };
}
