import { button, el } from '../../../shared/ui/components.ts';
import type { cast } from './cast.ts';
import { depthOf, levelName, problemWith, settingsOf } from './choice.ts';
import type { Choice } from './choice.ts';
import { drawFind } from './finds.ts';
import { depthToY, drawGrass, drawHole, drawTunnel } from './ground.ts';
import type { Ground, Point } from './ground.ts';
import { layersOf } from './layers.ts';
import { drawField, phone, soil as dirt } from './unearth.ts';

export type Way = 'tap' | 'hold' | 'clap';
/** What waits in the ground: the ways to play next, or help after a try that needs work. */
export type Spot = Way | 'hear' | 'timing';
const labels: Record<Spot, string> = { tap: 'Tap', hold: 'Tap + Hold', clap: 'Clap', hear: 'Hear It', timing: 'Check Timing' };
const icons = {
  tap: '<path d="M9 20 4 13q-2-3 1-4l3 2V4q0-2 2-2t2 2v6l6 2q3 1 2 4l-2 4Z"/>',
  hold: '<path d="M9 20 4 13q-2-3 1-4l3 2V4q0-2 2-2t2 2v6l6 2q3 1 2 4l-2 4ZM16 5h6"/>', hear: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q7 8 0 16"/>', stop: '<path d="M6 6h12v12H6z"/>', timing: '<circle cx="12" cy="13" r="8"/><path d="M12 8v5l3 2M9 2h6"/>',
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
export function createDeeper(dogs: ReturnType<typeof cast>, options: { scores: HTMLElement; way: (way: Spot) => void; changed: (choice: Choice) => void }) {
  const node = el('div', 'deeper'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const soil = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); soil.setAttribute('class', 'unearth-soil'); soil.setAttribute('aria-hidden', 'true');
  const rows = el('div', 'deeper-rows'), treats = el('div', 'deeper-treats'); treats.setAttribute('aria-hidden', 'true');
  /** The treats of a take stand on the hill, under the music. */
  const { scores } = options; let rise = 0;
  let path: Choice[] = [], ways: readonly Spot[] = [], played: ReadonlySet<Spot> = new Set(), ground: Ground, depth = 1, busy = false, offered = false, bare = false, hearing = false;

  function make(name: keyof typeof icons, label: string, act: () => void, quiet = false) {
    const b = button('', act); b.className = quiet ? 'deeper-up' : 'deeper-way'; b.innerHTML = `${icon(name)}<span>${label}</span>`; return b;
  }
  /** A way already played well keeps working, but the one still to try stands out. */
  function waysTo(way: Spot) {
    const label = labels[way], done = played.has(way), helps = way === 'hear' || way === 'timing', b = make(done ? 'done' : way, label, () => helps ? options.way(way) : void leave(way));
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
    if (custom || bare) shown[0]!.querySelector('.deeper-finds')!.replaceChildren();
    rows.replaceChildren(...shown); node.classList.toggle('is-small', small);
    if (bare) shown[0]!.querySelector('.deeper-name')!.textContent = '';
    rise = scores.childElementCount ? scores.offsetHeight : 0;
    const width = Math.ceil(node.getBoundingClientRect().width), sky = (small ? 50 : 62) + rise, half = small ? 42 : 56, middle = small ? width / 2 : 142;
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
    node.parentElement?.style.setProperty('--dirt', dirt[Math.min(layers.length - 1, 2)]!);
    shown.forEach((line, i) => { line.style.top = `${depthToY(ground, i)}px`; line.style.height = `${ground.layers[i]}px`; });
    node.querySelectorAll('.deeper-way, .deeper-up').forEach(b => b.remove());
    const spots: { b: HTMLElement; x: number; y: number }[] = [];
    // Wide screens line them up beside the hole. A phone has one on each side of it.
    let edge = 239;
    ways.forEach((way, i) => {
      const b = waysTo(way); node.append(b); const wide = b.offsetWidth;
      spots.push({ b, x: !small ? edge + wide / 2 : i ? width - 9 - wide / 2 : 9 + wide / 2, y: sky + 46 }); edge += wide + 18;
    });
    shown[0]!.style.paddingLeft = !small && ways.length ? `${edge + 19}px` : '';
    sound();
    if (below) { const b = make('down', 'Dig Deeper', () => void dig()); b.classList.add('is-down'); b.setAttribute('aria-label', `Dig Deeper to ${levelName(below)}`); spots.push({ b, x: middle, y: depthToY(ground, path.length) + 32 }); }
    if (path.length > 1) { const b = make('up', `Back to ${levelName(path.at(-2)!)}`, () => void climb(), true); spots.push({ b, x: small ? width - 66 : width - 84, y: depthToY(ground, path.length - 1) + (small ? 20 : 39) }); }
    for (const { b, x, y } of spots) { b.style.left = `${x}px`; b.style.top = `${y}px`; node.append(b); }
    scores.style.top = `${sky - rise - 25}px`;
    const daisy = dogs.friends[0]!; daisy.place(104, 54, sky + 5); daisy.show(null); daisy.image.hidden = small;
    paint();
  }
  function paint() {
    const art = drawHole(ground, depth), floor = depthToY(ground, depth) - 2;
    const sides = [...node.querySelectorAll<HTMLElement>('.deeper-way:not(.is-down)')].map(b => {
      const x = parseFloat(b.style.left), y = parseFloat(b.style.top), sign = Math.sign(x - ground.middle), way: Point[] = [];
      for (let at = ground.middle + sign * ground.half * .7; (x - at) * sign > 0; at += 4 * sign) way.push({ x: at, y });
      const dug = drawTunnel(way, 24, undefined); return dug.wall + dug.floor;
    }).join('');
    soil.innerHTML = drawField(ground, rise) + drawGrass(ground) + art.shaft + sides + art.pile;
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
  function sound() { const b = node.querySelector<HTMLElement>('[data-way=hear]'); if (b) b.innerHTML = `${icon(hearing ? 'stop' : 'hear')}<span>${hearing ? 'Stop' : labels.hear}</span>`; }
  async function leave(way: Way) {
    if (busy) return; busy = true;
    const b = node.querySelector<HTMLElement>(`[data-way=${way}]`)!, to = parseFloat(b.style.left), y = parseFloat(b.style.top), from = ground.middle;
    const floor = depthToY(ground, 1);
    if (y < floor) { node.append(dogs.solo.image); dogs.solo.image.hidden = false; dogs.pair.show(null, true); dogs.solo.image.style.transform = to < from ? 'scaleX(-1)' : ''; await tween(420, t => { dogs.solo.place(50, from + (to - from) * t, y + 12); dogs.solo.show(t * .42); }); dogs.solo.image.hidden = true; dogs.solo.image.style.transform = ''; }
    busy = false; options.way(way);
  }
  return {
    node,
    /** `plain` leaves out the level, for a try that needs more work. */
    show(choice: Choice, may: readonly Spot[], further: boolean, count: number, done: ReadonlySet<Spot>, plain = false) {
      path = [choice]; ways = may; played = done; offered = further; depth = 1; busy = false; bare = plain; hearing = false;
      node.replaceChildren(soil, rows, dogs.pair.image, dogs.friends[0]!.image, scores, treats);
      dogs.pair.show(null); draw();
      treats.replaceChildren(...Array.from({ length: count }, (_, i) => { const b = el('span'); b.innerHTML = bone; b.style.setProperty('--i', String(i)); return b; }));
      treats.style.top = `${ground.sky - 21}px`;
    },
    /** The same button stops what it started. */
    hearing(on: boolean) { hearing = on; sound(); },
    resize() { if (path.length && node.isConnected && !busy && node.clientWidth) draw(); },
  };
}
