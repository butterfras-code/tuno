import type { Point } from '../../../shared/input/hand-geometry.ts';
import type { Area } from '../../../shared/input/string-space.ts';
import { button, el } from '../../../shared/ui/components.ts';
import { fitPartials, PARTIAL_HEADING, readReach, type Reach, type Side } from '../engine/partial-fit.ts';
import './trombone.css';
import './partial-axis.css';

function build(keys: string) {
  const node = el('div', 'partial-axis'), rail = el('div', 'partial-rail');
  const stops = [...keys].map((key, i) => {
    const stop = el('span', '', String(i + 1));
    stop.append(el('kbd', '', key)); rail.append(stop);
    return stop;
  });
  node.append(el('strong', '', 'Partial'), rail);
  return { node, rail, stops, draw(fit: ReturnType<typeof fitPartials>) {
    const { left, top, width, height } = fit.rail;
    Object.assign(node.style, { left: left + 'px', top: top - PARTIAL_HEADING + 'px', width: width + 'px', height: height + PARTIAL_HEADING + 'px' });
  } };
}

const way = () => innerWidth > innerHeight ? 'landscape' : 'portrait';
const session = new Map<string, Reach | undefined>();
function store(id: string, reach?: Reach) {
  session.set(id, reach);
  try {
    if (reach) localStorage.setItem(id, JSON.stringify(reach)); else localStorage.removeItem(id);
  } catch { /* Kept for this visit. */ }
}
function read(id: string) {
  if (session.has(id)) return session.get(id);
  try {
    const r: Reach | null = JSON.parse(localStorage.getItem(id) ?? 'null');
    if (r && [r.x, r.top, r.bottom].every(n => Number.isFinite(n) && n >= 0 && n <= 1) && r.top < r.bottom) return r;
  } catch { /* Automatic placement. */ }
}

/**
 * The air for a brass instrument. A held partial is a player blowing, and letting go is silence. It knows nothing
 * about pitch or sound, so any host can pair it with valves or a slide.
 */
export function partialAxis(options: {
  instrument: string;
  /** One key for each partial, lowest first. */
  keys: string;
  /** The partial or the air changed. */
  change(): void;
}) {
  const { keys, change } = options, count = keys.length;
  const { node, rail, stops, draw } = build(keys);
  const id = () => ['tunotes:partial-fit:v1', options.instrument, way()].join(':');
  rail.tabIndex = 0;
  for (const [name, value] of Object.entries({ role: 'slider', 'aria-label': 'Partial. Hold to blow.', 'aria-orientation': 'vertical',
    'aria-valuemin': '1', 'aria-valuemax': String(count), 'aria-keyshortcuts': [...keys, 'ArrowUp', 'ArrowDown'].join(' ') })) rail.setAttribute(name, value);
  let partial = 2;
  // The newest contact or key decides. Lifting it returns to one still held.
  const held = new Map<string, number>();
  let pointer: number | undefined;
  function paint() {
    rail.setAttribute('aria-valuenow', String(partial));
    rail.toggleAttribute('data-blowing', held.size > 0);
    stops.forEach((stop, i) => stop.toggleAttribute('data-selected', i + 1 === partial));
  }
  function update() { partial = [...held.values()].at(-1) ?? partial; paint(); change(); }
  function press(source: string, n: number) {
    n = Math.max(1, Math.min(count, n));
    if (held.get(source) === n) return;
    held.set(source, n); update();
  }
  function release(source: string) { if (held.delete(source)) update(); }
  function follow(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const box = rail.getBoundingClientRect();
    press('pointer', Math.floor(count * (box.bottom - e.clientY) / box.height) + 1);
  }
  rail.onpointerdown = e => {
    if (pointer !== undefined || e.button !== 0) return;
    e.preventDefault(); pointer = e.pointerId; rail.setPointerCapture(pointer); follow(e);
  };
  rail.onpointermove = follow;
  rail.onpointerup = rail.onpointercancel = rail.onlostpointercapture = e => {
    if (pointer !== e.pointerId) return;
    pointer = undefined; release('pointer');
  };
  rail.oncontextmenu = e => e.preventDefault();
  function reset() {
    if (pointer !== undefined && rail.hasPointerCapture(pointer)) rail.releasePointerCapture(pointer);
    pointer = undefined;
    if (held.size) { held.clear(); update(); }
  }

  let space: { area: Area; side: Side } | undefined, stopPlacing: (() => void) | undefined;
  const fitted = (reach: Reach | undefined) => fitPartials(space!.area, space!.side, { width: innerWidth, height: innerHeight }, reach);
  paint();
  return {
    node, reset,
    get partial() { return partial; },
    get blowing() { return held.size > 0; },
    focus: () => rail.focus({ preventScroll: true }),
    /** Takes the space the other hand leaves and returns what is left for the music. */
    dock(area: Area, side: Side) {
      space = { area, side };
      const fit = fitted(read(id())); draw(fit);
      return fit.reading;
    },
    /** The second half of Fit my hand. The first hand is already in place behind it. */
    fit(host: { home: HTMLElement; back(): void; finish(): void }) {
      if (!space || stopPlacing) return;
      reset();
      const sheet = el('dialog', 'slide-place partial-place'), preview = build(keys), box = el('div', 'slide-invite');
      sheet.setAttribute('aria-label', 'Place your partials');
      preview.node.setAttribute('aria-hidden', 'true');
      const hint = el('p', '', 'This is your air. Hold a partial to blow and let go to stop.'); hint.setAttribute('role', 'status');
      let reach = read(id()), from: Point | undefined, contact: number | undefined;
      const show = (trial = reach) => { const fit = fitted(trial); preview.draw(fit); sheet.dataset.edge = fit.side; };
      const close = stopPlacing = () => {
        stopPlacing = undefined; window.removeEventListener('resize', resized);
        node.removeAttribute('data-placing'); sheet.close(); sheet.remove();
      };
      const done = (value?: Reach) => { store(id(), value); close(); host.finish(); };
      const next = button('Done', () => done(reach), true);
      box.append(el('strong', '', "2 of 2 · Swipe where you'd like your partials to go."), hint,
        button('Back', () => { close(); host.back(); }), button('Use default', () => done()), next);
      sheet.append(preview.node, box);
      sheet.oncancel = e => { e.preventDefault(); close(); host.finish(); };
      const at = (e: PointerEvent): Point => [e.clientX, e.clientY];
      const measure = (e: PointerEvent) => readReach([from!, at(e)], { width: innerWidth, height: innerHeight });
      sheet.onpointerdown = e => {
        if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
        from = at(e); contact = e.pointerId; sheet.setPointerCapture(contact);
      };
      sheet.onpointermove = e => { if (from && e.pointerId === contact) show(measure(e)); };
      sheet.onpointerup = e => {
        if (!from || e.pointerId !== contact) return;
        const found = measure(e);
        from = contact = undefined; reach = found ?? reach; show();
        hint.textContent = found ? 'Looks good! Swipe again or choose Done.' : 'Try a longer swipe or use the default.';
      };
      sheet.onpointercancel = sheet.onlostpointercapture = e => { if (e.pointerId === contact) { from = contact = undefined; show(); } };
      const resized = () => { from = contact = undefined; reach = read(id()); show(); };
      window.addEventListener('resize', resized);
      node.setAttribute('data-placing', '');
      host.home.append(sheet); sheet.showModal(); show(); next.focus({ preventScroll: true });
    },
    keydown(e: KeyboardEvent) {
      const n = keys.indexOf(e.key.toUpperCase()) + 1, step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!n && !step) return false;
      e.preventDefault();
      if (!e.repeat) press('key:' + (e.code || e.key), n || partial + step!);
      return true;
    },
    keyup(e: KeyboardEvent) { release('key:' + (e.code || e.key)); },
    dispose() { reset(); stopPlacing?.(); node.remove(); },
  };
}
