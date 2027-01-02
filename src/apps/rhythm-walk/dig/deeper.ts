import { button, el } from '../../../shared/ui/components.ts';
import type { cast } from './cast.ts';
import { depthOf, levelName, problemWith, settingsOf } from './choice.ts';
import type { Choice } from './choice.ts';
import { drawFind } from './finds.ts';
import { depthToY, drawGrass, drawHole, drawTunnel } from './ground.ts';
import type { Ground, Point } from './ground.ts';
import { layersOf } from './layers.ts';
import { drawField, phone } from './unearth.ts';

export type Way = 'tap' | 'clap';
const icons = {
  tap: '<path d="M9 20 4 13q-2-3 1-4l3 2V4q0-2 2-2t2 2v6l6 2q3 1 2 4l-2 4Z"/>',
  done: '<path d="m4 13 5 5L20 6"/>',
  clap: '<rect x="8.500" y="2" width="7" height="12" rx="3.500"/><path d="M5 10q0 7 7 7t7-7M12 17v4M8 21h8"/>',
  down: '<path d="m5 5 7 6 7-6M5 13l7 6 7-6"/>', up: '<path d="m5 14 7-7 7 7"/>',
};
const icon = (name: keyof typeof icons) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const bone = '<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M8 6C7 1 1 1 1 5c0 2 1 3 3 5-2 2-3 3-3 5 0 4 6 4 7-1h16c1 5 7 5 7 1 0-2-1-3-3-5 2-2 3-3 3-5 0-4-6-4-7 1Z"/></svg>';

/** The same choice one layer down, long enough for its notes to fit. */
export function deeper(choice: Choice): Choice | null {
  const { track } = choice; if (track === 'custom') return null;
  const levels = layersOf(track, choice.scope).filter(layer => layer.label !== 'Extras'), depth = depthOf(choice);
  if (depth >= levels.length) return null;
  const next: Choice = { ...choice, depth: { ...choice.depth, [track]: depth + 1 }, mix: {}, closed: [], extra: [] };
  const fits = [next.measures, 1, 2, 3, 4].find(measures => measures >= next.measures && !problemWith({ ...next, measures }, settingsOf({ ...next, measures })));
  return fits ? { ...next, measures: fits } : null;
}

/** When everything is right, the ground opens up again: this level, and the one below it. */
export function createDeeper(dogs: ReturnType<typeof cast>, options: { way: (way: Way) => void; changed: (choice: Choice) => void }) {
  const node = el('div', 'deeper'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const soil = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); soil.setAttribute('class', 'unearth-soil'); soil.setAttribute('aria-hidden', 'true');
  const rows = el('div', 'deeper-rows'), treats = el('div', 'deeper-treats'); treats.setAttribute('aria-hidden', 'true');
  let path: Choice[] = [], ways: readonly Way[] = [], played: ReadonlySet<Way> = new Set(), ground: Ground, depth = 1, busy = false, offered = false;

  function make(name: keyof typeof icons, label: string, act: () => void, quiet = false) {
    const b = button('', act); b.className = quiet ? 'deeper-up' : 'deeper-way'; b.innerHTML = `${icon(name)}<span>${label}</span>`; return b;
  }
  /** A way already played well keeps working, but the one still to try stands out. */
  function waysTo(way: Way, label: string) {
    const done = played.has(way), b = make(done ? 'done' : way, label, () => void leave(way));
    b.dataset.way = way; b.classList.toggle('is-played', done); if (done) b.setAttribute('aria-label', `${label} again`); return b;
  }
  const finds = (choice: Choice) => layersOf(choice.track, choice.scope)[depthOf(choice) - 1]!.lines.flat();
  function cards(choice: Choice, clean: boolean) {
    return finds(choice).map(find => { const card = el('span', `deeper-find${clean ? ' is-clean' : ''}`); card.title = find.name; card.append(drawFind(find)); return card; });
  }
  function row(choice: Choice, kind: 'start' | 'passed' | 'here' | 'next') {
    const line = el('div', `deeper-row is-${kind}`), name = el('span', 'deeper-name', levelName(choice)), list = el('div', 'deeper-finds');
    list.append(...kind === 'passed' ? [] : cards(choice, kind !== 'next')); line.append(name, list); return line;
  }
  function draw() {
    const small = phone.matches, here = path.at(-1)!, below = offered ? deeper(here) : null, custom = here.track === 'custom';
    const shown = [...path.map((c, i) => row(c, !i ? 'start' : i < path.length - 1 ? 'passed' : 'here')), ...below ? [row(below, 'next')] : []];
    if (custom) shown[0]!.querySelector('.deeper-finds')!.replaceChildren();
    rows.replaceChildren(...shown); node.classList.toggle('is-small', small);
    const width = node.clientWidth, sky = small ? 50 : 62, half = small ? 42 : 56, middle = small ? width / 2 : 142;
    const layers = shown.map((line, i) => {
      const kind = line.className, finds_ = line.querySelector<HTMLElement>('.deeper-finds')!;
      // On a phone the hole runs down the middle, so what was dug out lies on both sides of it.
      if (small && kind.includes('is-here')) { const all = [...finds_.children], left = el('div', 'deeper-half'), right = el('div', 'deeper-half'); all.forEach((c, n) => (n < Math.ceil(all.length / 2) ? left : right).append(c)); finds_.replaceChildren(left, right); }
      const tall = kind.includes('passed') ? 40 : !i ? small ? ways.length ? 96 : 78 : 92 : kind.includes('next') ? finds_.offsetHeight + (small ? 74 : 46) : finds_.offsetHeight + (small ? 46 : 32);
      return Math.max(40, tall);
    });
    const height = sky + layers.reduce((a, b) => a + b, 0) + (below ? 0 : 18);
    ground = { width, height, roof: 0, sky, layers: below ? layers : layers.map((h, i) => h + (i === layers.length - 1 ? 18 : 0)), middle, half, small };
    node.style.height = `${height}px`; soil.setAttribute('width', String(width)); soil.setAttribute('height', String(height)); soil.setAttribute('viewBox', `0 0 ${width} ${height}`);
    shown.forEach((line, i) => { line.classList.toggle('has-ways', !i && ways.length > 0); line.style.top = `${depthToY(ground, i)}px`; line.style.height = `${ground.layers[i]}px`; });
    node.querySelectorAll('.deeper-way, .deeper-up').forEach(b => b.remove());
    const spots: { b: HTMLElement; x: number; y: number }[] = [];
    if (ways.includes('tap')) spots.push({ b: waysTo('tap', 'Tap'), x: small ? 58 : 288, y: sky + 46 });
    if (ways.includes('clap')) spots.push({ b: waysTo('clap', 'Clap'), x: small ? width - 58 : 404, y: sky + 46 });
    if (below) { const b = make('down', 'Dig Deeper', () => void dig()); b.classList.add('is-down'); b.setAttribute('aria-label', `Dig Deeper to ${levelName(below)}`); spots.push({ b, x: middle, y: depthToY(ground, path.length) + 32 }); }
    if (path.length > 1) { const b = make('up', `Back to ${levelName(path.at(-2)!)}`, () => void climb(), true); spots.push({ b, x: small ? width - 66 : width - 84, y: depthToY(ground, path.length - 1) + (small ? 20 : 39) }); }
    for (const { b, x, y } of spots) { b.style.left = `${x}px`; b.style.top = `${y}px`; node.append(b); }
    paint();
  }
  function paint() {
    const art = drawHole(ground, depth), floor = depthToY(ground, depth) - 2;
    const sides = [...node.querySelectorAll<HTMLElement>('.deeper-way:not(.is-down)')].map(b => {
      const x = parseFloat(b.style.left), y = parseFloat(b.style.top), sign = Math.sign(x - ground.middle), way: Point[] = [];
      for (let at = ground.middle + sign * ground.half * .7; (x - at) * sign > 0; at += 4 * sign) way.push({ x: at, y });
      const dug = drawTunnel(way, 24, undefined); return dug.wall + dug.floor;
    }).join('');
    soil.innerHTML = drawField(ground) + drawGrass(ground) + art.shaft + sides + art.pile;
    dogs.pair.place(ground.half * 1.85, ground.middle, floor + 1);
  }
  function tween(ms: number, step: (t: number) => void) {
    return new Promise<void>(done => { const start = performance.now(), next = () => { const t = still.matches ? 1 : Math.min(1, (performance.now() - start) / ms); step(t); if (t < 1) requestAnimationFrame(next); else done(); }; next(); });
  }
  async function dig() {
    const below = deeper(path.at(-1)!); if (busy || !below) return;
    busy = true; const from = depth;
    await tween(850, t => { depth = from + t; paint(); dogs.pair.show(t * 1.7); });
    dogs.pair.show(null); path.push(below); depth = path.length; busy = false; draw(); options.changed(below);
    (node.querySelector<HTMLElement>('.is-down') ?? node.querySelector<HTMLElement>('.deeper-up'))?.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'instant' : 'smooth' });
  }
  async function climb() {
    if (busy || path.length < 2) return;
    busy = true; const from = depth; await tween(420, t => { depth = from - t; paint(); });
    path.pop(); depth = path.length; busy = false; draw(); options.changed(path.at(-1)!); node.querySelector<HTMLElement>('.is-down')?.focus({ preventScroll: true });
  }
  async function leave(way: Way) {
    if (busy) return; busy = true;
    const b = node.querySelector<HTMLElement>(`[data-way=${way}]`)!, to = parseFloat(b.style.left), y = parseFloat(b.style.top), from = ground.middle;
    const floor = depthToY(ground, 1);
    if (y < floor) { node.append(dogs.solo.image); dogs.solo.image.hidden = false; dogs.pair.show(null, true); dogs.solo.image.style.transform = to < from ? 'scaleX(-1)' : ''; await tween(420, t => { dogs.solo.place(50, from + (to - from) * t, y + 12); dogs.solo.show(t * .42); }); dogs.solo.image.hidden = true; dogs.solo.image.style.transform = ''; }
    busy = false; options.way(way);
  }
  return {
    node,
    show(choice: Choice, may: readonly Way[], further: boolean, count: number, done: ReadonlySet<Way>) {
      path = [choice]; ways = may; played = done; offered = further; depth = 1; busy = false;
      node.replaceChildren(soil, rows, dogs.pair.image, dogs.friends[0]!.image, treats);
      dogs.pair.show(null); const daisy = dogs.friends[0]!;
      draw(); daisy.place(104, 54, ground.sky + 5); daisy.show(null); daisy.image.hidden = phone.matches;
      treats.replaceChildren(...Array.from({ length: count }, (_, i) => { const b = el('span'); b.innerHTML = bone; b.style.setProperty('--i', String(i)); return b; }));
      treats.style.top = `${ground.sky - 21}px`;
    },
    resize() { if (path.length && node.isConnected && !busy && node.clientWidth) draw(); },
  };
}
