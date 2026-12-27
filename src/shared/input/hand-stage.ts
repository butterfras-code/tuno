import type { FingeringCode } from './fingering-code.ts';
import type { HandChart } from './fingering-layout.ts';
import { automatic, place, type Point } from './hand-geometry.ts';
import { dist, type HandReading, type XY } from './hand-reading.ts';
import { HandSensor, PALM_PX, type RestedHand, type Touch } from './hand-sensor.ts';
import { settleHand, type Box, type Settled } from './hand-space.ts';
import { HeldFingers } from './held-fingers.ts';
import { button, el } from '../ui/components.ts';
import { touchReadout } from './touch-readout.ts';

export function device() {
  return { width: innerWidth, height: innerHeight, touch: matchMedia('(any-pointer: coarse)').matches };
}
/** Someone to keep the student company. The app brings its own character. */
export interface Companion { node: HTMLElement; pose(name: 'beg'): void; dispose(): void }
/** `set` pads were not placed by a hand: automatic, for keys, or the ones already in use. */
export interface Placed { points: XY[]; hand: HandReading; how: RestedHand['how'] | 'set' | 'auto'; width: number; height: number }
/** What the student sees once their fingers are placed. */
export interface PlayView {
  text: string; tone?: string;
  /** Pads whose keys help here. */
  keys?: readonly string[];
  /** Shown unless the stage has something to say about the hand itself. */
  hint: string;
  cues?: ReadonlyMap<string, string>; held: readonly string[];
  /** Offer to turn the finger order around. `ask` when the student seems to need it. */
  swap: boolean; ask?: boolean;
  /** One finger can hold several pads in turn. */
  oneFinger?: boolean;
  /** `choices` replace the pads. Otherwise `actions` sit under the words. */
  choices?: boolean; finished?: boolean;
}
export interface StageHost {
  label: string; heading: string;
  /** The way out that is always there. */
  leave: { label: string; go: () => void; /** Offered only until a hand is placed. */ resting?: boolean };
  companion?: Companion;
  view(): PlayView;
  /** A hand has just been placed. */
  placed(first: boolean): void;
  change(code: FingeringCode, intentional: boolean): void;
  /** False while there are no pads to play. */
  visible(on: boolean): void;
  /** Where the pads really go for this hand. Without it they stay under the fingers. */
  layout?(placed: Placed, stage: Box): Settled;
  /** The pads to show before any hand rests, on a device without touch. */
  current?(): Placed;
  /** More buttons beside the usual ones, while there are pads. */
  tools?: readonly HTMLElement[];
  /** The music, drawn as large as the free space allows. `aspect` is width over height. */
  paper?: { node: HTMLElement; aspect(): number };
  /** Choices under the words, and a panel that takes the words' place. */
  actions?: HTMLElement; panel?: HTMLElement;
  /** Back or Escape. True when something smaller closed instead. */
  back?(): boolean;
}
interface Contact { p: XY; type: string; pad?: number; off?: boolean }
const count = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const ns = 'http://www.w3.org/2000/svg';
/** A hand resting on empty screen this long moves the pads to it. */
const MOVE_MS = 700;
const f = { bottom: { x: 0, y: -1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } };
/** Pads nobody has rested on, read as a hand coming from that edge. */
export function setHand(chart: HandChart, edge: 'bottom' | 'left' | 'right', points: readonly Point[], how: 'set' | 'auto' = 'set'): Placed {
  return { points: points.map(([x, y]) => ({ x, y })), hand: { order: points.map((_, i) => i), f: f[edge], edge, hand: chart.hand ?? 'right', flat: false }, how, width: innerWidth, height: innerHeight };
}

/**
 * The one place a student sets up fingering pads. The whole screen senses a resting hand, the pads appear under the
 * fingers, and everything else takes the room the hand leaves. What the pads then do belongs to the host.
 */
export function handStage(chart: HandChart, host: StageHost) {
  const need = chart.fingers.length, usual = chart.hand ?? 'right', strings = chart.control === 'finger', noun = strings ? 'pads' : 'valves';
  const name = { 'trumpet-bb': 'Trumpet', 'horn-f': 'Horn' }[chart.instrument] ?? (chart.instrument[0]!.toUpperCase() + chart.instrument.slice(1)).replace('-', ' ');
  const whole = chart.thumb ? `${count[need - 1]!.toLowerCase()} fingers and thumb` : `${count[need]!.toLowerCase()} fingers`;
  const row = chart.fingers.map((_, i) => i).filter(i => i !== chart.thumb?.index), ends = [row[0]!, row.at(-1)!].map(i => chart.fingers[i]!.label);
  let touch = device().touch || navigator.maxTouchPoints > 0;
  const keyboard = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;

  const node = el('dialog', 'hand-first ui-controls'); node.setAttribute('aria-label', host.label);
  const heading = el('h2', 'hand-heading', host.heading); heading.tabIndex = -1;
  const stage = el('div', 'hand-stage'), dots = el('div', 'hand-dots'), padLayer = el('div', 'hand-valves');
  const trail = document.createElementNS(ns, 'svg'); trail.classList.add('hand-trail'); trail.setAttribute('aria-hidden', 'true');
  const words = el('div', 'hand-words'), prompt = el('p', 'hand-prompt'), sub = el('p', 'hand-sub'); prompt.setAttribute('role', 'status'); words.append(prompt, sub);
  const { companion: dog, paper, actions, panel } = host, insets = el('div', 'hand-insets'), controls = el('div', 'hand-controls');
  dog?.node.classList.add('hand-companion'); paper?.node.classList.add('hand-paper'); actions?.classList.add('hand-actions'); panel?.classList.add('hand-panel');
  /** A control only answers a lone tap, never one that comes with playing fingers. */
  const lone = (act: () => void) => () => { if (!contacts.size && performance.now() - lastPlayed > 180) act(); };
  const swapButton = button(`Swap ${ends.join(' and ')}`, lone(swap));
  const oneButton = button('One finger', lone(() => { oneFinger = !oneFinger; unlatch(); remark(oneFinger ? `${noun[0]!.toUpperCase()}${noun.slice(1)} stay down for you.` : ''); }));
  const autoButton = button('Place them for me', lone(placeForMe)), moveButton = button('Move my hand', lone(() => rest())), leaveButton = button(host.leave.label, lone(host.leave.go));
  const tools = host.tools ?? [];
  controls.append(swapButton, oneButton, ...tools, autoButton, moveButton, leaveButton);
  const readout = touchReadout();
  stage.append(trail, ...[paper?.node, dog?.node].filter(item => item !== undefined), words, dots, padLayer, controls, ...[actions, panel].filter(item => item !== undefined), insets);
  node.append(heading, stage); if (readout) node.append(readout.node);

  let phase: 'rest' | 'play' = 'rest', started = false, disposed = false;
  let placed: Placed | undefined, settled: Settled | undefined, way = turned();
  const remembered = new Map<string, Placed>(), contacts = new Map<number, Contact>(), onControl = new Map<number, { p: XY; type: string; palm: boolean }>();
  const held = new HeldFingers(), latched = new Set<number>();
  let oneFinger = false, offerOne = false, singles = 0, lastSingle = -1, lastPlayed = -Infinity, note = '';
  const timers: Record<'note' | 'move' | 'trail' | 'resize', ReturnType<typeof setTimeout> | undefined> = { note: undefined, move: undefined, trail: undefined, resize: undefined };
  const later = (name: keyof typeof timers, act: () => void, ms: number) => { clearTimeout(timers[name]); timers[name] = setTimeout(act, ms); };
  const sensor = new HandSensor({ need, usual, strings, ...(chart.thumb ? { thumb: chart.thumb.index } : {}), size: () => ({ width: innerWidth, height: innerHeight }), changed: () => draw(),
    rested: ({ points, hand, how, interrupted }) => { settle({ points, hand, how, width: innerWidth, height: innerHeight }); if (interrupted) remark('Your phone interrupted, but your spots are saved.'); } });

  function turned() { return innerWidth > innerHeight ? 'wide' : 'tall'; }
  function box(): Box {
    const style = getComputedStyle(insets), top = parseFloat(style.paddingTop);
    return { left: parseFloat(style.paddingLeft), right: innerWidth - parseFloat(style.paddingRight), bottom: innerHeight - parseFloat(style.paddingBottom), top: readout ? readout.node.getBoundingClientRect().bottom : top };
  }

  // ---- Resting a hand
  function rest(reason: HandSensor['trouble'] = '') {
    phase = 'rest'; placed = settled = undefined; note = '';
    contacts.clear(); release(); sensor.reset(reason); host.visible(false); draw();
  }
  function placeForMe() {
    const b = box(), bounds = { width: innerWidth, height: innerHeight, top: b.top, reading: { width: 0, height: 0 }, safe: { left: b.left, right: innerWidth - b.right, bottom: innerHeight - b.bottom }, touch };
    const choice = automatic(chart, bounds), spot = place(chart, bounds, choice);
    sensor.reset();
    settle(setHand(chart, choice.edge, spot?.points ?? chart.fingers.map((_, i): Point => [innerWidth / 2 + (i - (need - 1) / 2) * 60, b.bottom - 60]), 'auto'));
  }
  const byHand = (value = placed) => value?.how === 'rested' || value?.how === 'tapped';
  const layout = (value: Placed): Settled => host.layout?.(value, box()) ?? settleHand(value.points, value.hand.f, box(), byHand(value));
  function settle(value: Placed) {
    placed = value; if (byHand()) remembered.set(turned(), value);
    phase = 'play'; settled = layout(value);
    buildPads(value.points);
    host.visible(!document.hidden);
    const first = !started; started = true; offerOne ||= value.how === 'tapped'; note = ''; host.placed(first); draw();
    if (byHand() && settled.moved.some(Boolean)) {
      const names = chart.fingers.filter((_, i) => settled!.moved[i]).map(finger => finger.label), far = Math.max(...settled.points.map((p, i) => dist(p, value.points[i]!))) > 70;
      // A long trail would cross the music.
      if (!far) drawTrail(value.points, settled);
      remark(far ? 'Moved to keep the music in view.' : names.length === need ? `Your ${noun} moved a little to fit.` : `${names.join(' and ')} moved a little to fit.`);
    }
  }
  function swap() {
    if (!placed) return;
    const points = placed.points, thumb = chart.thumb && points[chart.thumb.index]!, turnedAround = row.map(i => points[i]!).reverse();
    // Four horn touches in a row turn around together. A real thumb stays where it is.
    placed = { ...placed, points: !thumb ? turnedAround : placed.hand.flat ? [points[1]!, points[0]!, thumb, points[2]!] : [...turnedAround, thumb],
      hand: { ...placed.hand, hand: placed.hand.hand === 'right' ? 'left' : 'right' } };
    remembered.set(way, placed); release(); refit(); host.placed(false); remark(`Swapped. ${ends[0]} is your index finger.`);
  }
  function refit() {
    if (!placed) return;
    // The lesson's own places depend on the screen alone.
    if (!byHand() && !host.layout && (placed.width !== innerWidth || placed.height !== innerHeight)) return placeForMe();
    // The hand holds on to its own edge when browser bars come and go.
    const dx = placed.hand.edge === 'right' ? innerWidth - placed.width : 0, dy = placed.hand.edge === 'bottom' ? innerHeight - placed.height : 0;
    placed.points = placed.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
    placed.width = innerWidth; placed.height = innerHeight;
    settled = layout(placed); draw();
  }

  // ---- Playing
  /** A fresh start for the same hand. */
  function again() {
    if (!placed) { started = false; return rest(sensor.trouble); } // Turned at the end, so the old spot belongs to the other way up.
    singles = 0; note = ''; held.reset(); latched.clear(); host.change(held.code, false);
    heading.focus({ preventScroll: true });
  }
  function release() { held.reset(); latched.clear(); for (const contact of contacts.values()) contact.pad = undefined; host.change(held.code, false); }
  /** Pads held down for a mouse or one finger rise by themselves, so Open never needs a press. */
  function unlatch(kept: readonly string[] = [], from: readonly number[] = [...latched]) {
    let changed = false;
    for (const i of from) if (latched.has(i) && !kept.includes(chart.fingers[i]!.label)) { latched.delete(i); changed = held.up(`latch:${i}`) || changed; }
    if (changed) host.change(held.code, false);
  }
  /** For a mouse or one finger. A pad stays down until it is chosen again or the next note does not need it. */
  function latch(i: number) {
    if (host.view().finished) return;
    if (latched.delete(i)) held.up(`latch:${i}`); else { latched.add(i); held.down(`latch:${i}`, chart.fingers[i]!.position); }
    host.change(held.code, true);
  }
  function padAt(p: XY) {
    if (!settled) return -1;
    const away = settled.points.map(q => dist(p, q)), i = away.indexOf(Math.min(...away));
    return away[i]! <= Math.max(settled.size / 2, 30) + 14 ? i : -1;
  }
  function playDown(id: number, contact: Contact) {
    contacts.set(id, contact); lastPlayed = performance.now();
    const view = host.view();
    if (view.finished) return;
    const i = padAt(contact.p);
    if (i < 0) { contact.off = true; return watchForMove(); }
    if (contact.type === 'mouse' || oneFinger) return latch(i);
    // Two pads tapped in turn and never together may mean one finger is all there is.
    if (contacts.size > 1) singles = 0;
    else { if (view.oneFinger && i !== lastSingle) singles++; lastSingle = i; if (singles >= 4) offerOne = true; }
    contact.pad = i; if (held.down(`pointer:${id}`, chart.fingers[i]!.position)) host.change(held.code, true);
  }
  function playUp(id: number, cancelled: boolean) {
    const contact = contacts.get(id); contacts.delete(id); lastPlayed = performance.now();
    if (contact?.pad !== undefined && held.up(`pointer:${id}`)) host.change(held.code, !cancelled);
    if (cancelled) remark('Your phone interrupted that touch. Try again.');
  }
  /** Every finger the instrument needs, all clear of the pads and staying put. Playing always touches a pad. */
  function watchForMove() {
    const ready = () => phase === 'play' && contacts.size === need && [...contacts.values()].every(contact => contact.off);
    clearTimeout(timers.move);
    if (ready()) later('move', () => { if (!ready()) return; const hand = [...contacts]; rest(); for (const [id, { p }] of hand) sensor.down(id, p); }, MOVE_MS);
  }

  // ---- Pointers. The stage senses all of them.
  const inPanel = (event: Event) => event.target instanceof Element && !!event.target.closest('.hand-panel');
  const control = (event: Event) => event.target instanceof Element && !!event.target.closest('.hand-controls button, .hand-actions button');
  const wide = (event: PointerEvent) => event.pointerType === 'touch' ? Math.max(event.width, event.height) : 0;
  const hold = (id: number) => { try { stage.setPointerCapture(id); } catch { /* Already lifted. */ } };
  function take(id: number, p: XY, type: string, palm: boolean) {
    hold(id);
    if (type === 'touch') touch = true;
    if (phase === 'rest') sensor.down(id, p, palm); else playDown(id, { p, type });
  }
  let lastTouch = -Infinity;
  const down = (event: PointerEvent) => {
    lastTouch = performance.now();
    if (event.button !== 0 || inPanel(event)) return;
    const p = { x: event.clientX, y: event.clientY }, palm = wide(event) >= PALM_PX;
    if (control(event) && !contacts.size && !sensor.touches.size && !onControl.size) { onControl.set(event.pointerId, { p, type: event.pointerType, palm }); return; }
    if (phase === 'play' && host.view().choices) return;
    // A finger that landed on a control belongs to the hand once others join it.
    for (const [id, first] of onControl) { onControl.delete(id); take(id, first.p, first.type, first.palm); }
    if (event.cancelable) event.preventDefault();
    take(event.pointerId, p, event.pointerType, palm);
    readout?.touched(Math.max(contacts.size, sensor.touches.size), wide(event), event.pointerType);
  };
  const move = (event: PointerEvent) => {
    const p = { x: event.clientX, y: event.clientY }, contact = contacts.get(event.pointerId);
    readout?.touched(0, wide(event), event.pointerType);
    if (contact) contact.p = p; else sensor.move(event.pointerId, p, wide(event) >= PALM_PX);
  };
  const up = (event: PointerEvent) => {
    if (event.type === 'lostpointercapture' && event.target !== stage) return; // Handed from a control to the stage.
    lastTouch = performance.now(); onControl.delete(event.pointerId);
    const cancelled = event.type !== 'pointerup', known = contacts.has(event.pointerId) || sensor.touches.has(event.pointerId);
    if (known && cancelled) readout?.cancelled(contacts.size + sensor.touches.size);
    if (contacts.has(event.pointerId)) playUp(event.pointerId, cancelled); else sensor.up(event.pointerId, cancelled);
  };
  stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(type, up);
  // No scroll, zoom, callout or selection while fingers rest. A lone tap on a control still clicks.
  const calm = (event: Event) => { if (event.cancelable && !inPanel(event) && (!control(event) || contacts.size + sensor.touches.size > 0)) event.preventDefault(); };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange']) stage.addEventListener(type, calm, { passive: false });
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) stage.addEventListener(type, event => event.preventDefault());

  // ---- Keys. The screen underneath hears none of them.
  const keydown = (event: KeyboardEvent) => {
    event.stopPropagation();
    // A key is meant, unlike a back gesture right after a touch.
    if (event.key === 'Escape') lastTouch = -Infinity;
    if (event.altKey || event.ctrlKey || event.metaKey || phase === 'play' && host.view().choices) return;
    const focused = pads.findIndex(pad => pad.node === event.target);
    const i = focused >= 0 && (event.key === ' ' || event.key === 'Enter') ? focused : chart.fingers.findIndex(finger => finger.key === event.key.toLowerCase());
    if (i < 0) return;
    event.preventDefault(); if (event.repeat) return;
    if (phase === 'rest') return showCurrent();
    if (held.down(`key:${event.code || event.key}`, chart.fingers[i]!.position)) host.change(held.code, true);
  };
  const keyup = (event: KeyboardEvent) => { event.stopPropagation(); if (held.up(`key:${event.code || event.key}`)) host.change(held.code, true); };
  const drop = () => { contacts.clear(); onControl.clear(); if (phase === 'rest' && sensor.touches.size) sensor.reset(); release(); draw(); };
  const visibility = () => { if (document.hidden) drop(); host.visible(!document.hidden && phase === 'play'); };
  // Android's back gesture arrives as a cancel. A hand resting near the edge did not mean to leave.
  const recent = () => contacts.size + sensor.touches.size > 0 || performance.now() - lastTouch < 1000;
  node.addEventListener('cancel', event => { event.preventDefault(); if (event.target === node && !recent() && !host.back?.()) host.leave.go(); });
  node.addEventListener('close', () => { if (disposed) return; if (recent()) node.showModal(); else host.leave.go(); });

  function resized() {
    if (disposed) return;
    if (turned() !== way) {
      way = turned(); contacts.clear(); onControl.clear(); release();
      if (phase === 'rest') return rest(sensor.touches.size || sensor.tapped.length || sensor.captured ? 'turned' : sensor.trouble);
      if (!byHand()) return showCurrent();
      placed = remembered.get(way);
      if (host.view().choices) { settled = undefined; return draw(); }
      if (!placed) return rest('turned');
      buildPads(placed.points); return refit();
    }
    // Do not move a pad from under a finger.
    if (contacts.size) return later('resize', resized, 300);
    if (phase === 'play') refit(); else draw();
  }

  // ---- Drawing
  const at = (item: HTMLElement, x: number, y: number, width?: number, height?: number) => { item.style.transform = `translate(${x}px,${y}px)`; if (width !== undefined) item.style.width = `${width}px`; if (height !== undefined) item.style.height = `${height}px`; };
  let pads: { node: HTMLButtonElement; cue: HTMLElement }[] = [];
  function buildPads(from: readonly XY[]) {
    pads = chart.fingers.map((finger, i) => {
      const pad = el('button', 'hand-valve'), cue = el('span', 'hand-cue'); pad.type = 'button';
      pad.setAttribute('aria-label', finger.accessibleLabel); pad.setAttribute('aria-keyshortcuts', finger.key.toUpperCase()); cue.setAttribute('aria-hidden', 'true');
      pad.append(el('b', '', finger.label), cue, el('kbd', '', finger.key.toUpperCase()));
      // Switch and voice control arrive as a bare click. Pointers and keys are handled above.
      pad.addEventListener('click', event => { if (event.detail === 0 && !contacts.size) latch(i); });
      pad.classList.add('is-landing'); at(pad, from[i]!.x - 36, from[i]!.y - 36, 72, 72);
      return { node: pad, cue };
    });
    padLayer.replaceChildren(...pads.map(pad => pad.node));
    void padLayer.offsetWidth; for (const pad of pads) pad.node.classList.remove('is-landing');
  }
  /** Shows where each moved pad came from. */
  function drawTrail(from: readonly XY[], to: Settled) {
    trail.replaceChildren(...from.flatMap((a, i) => {
      if (!to.moved[i]) return [];
      const b = to.points[i]!, ring = document.createElementNS(ns, 'circle'), line = document.createElementNS(ns, 'line');
      for (const [key, value] of Object.entries({ cx: a.x, cy: a.y, r: 24 })) ring.setAttribute(key, String(value));
      for (const [key, value] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })) line.setAttribute(key, String(value));
      return [ring, line];
    }));
    later('trail', () => trail.replaceChildren(), 2500);
  }
  function remark(text: string) { note = text; later('note', () => { note = ''; draw(); }, 3500); draw(); }

  const chips = new Map<object, HTMLElement>();
  function drawDots(b: Box) {
    const { captured, tapped, touches } = sensor, items = phase === 'rest' ? [...new Set([...(captured?.items ?? []), ...tapped, ...touches.values()])] : [];
    for (const [item, chip] of chips) if (!items.includes(item as typeof items[number])) { chip.remove(); chips.delete(item); }
    for (const item of items) {
      let chip = chips.get(item);
      if (!chip) { chip = el('div', 'hand-dot'); chip.append(el('i'), el('b')); chips.set(item, chip); dots.append(chip); }
      const k = captured?.items.indexOf(item) ?? -1, { palm, ignored: extra } = item as Partial<Touch>, ignored = !!(palm || extra);
      const index = k >= 0 ? captured!.hand.order.indexOf(k) : item.label ?? -1, p = k >= 0 ? captured!.points[k]! : item.p;
      chip.classList.toggle('is-ignored', ignored); chip.classList.toggle('is-first', k >= 0 && index === 0);
      // The number sits past the fingertip, where the finger cannot hide it.
      const tag = chip.lastElementChild as HTMLElement, f = captured?.hand.f ?? { x: 0, y: -1 }, out = index === chart.thumb?.index ? -66 : 66;
      tag.textContent = index >= 0 && !ignored ? chart.fingers[index]!.label : '';
      let x = f.x * out, y = f.y * out;
      if (p.x + x < b.left + 18 || p.x + x > b.right - 18 || p.y + y < b.top + 18 || p.y + y > b.bottom - 18) { x = (p.x < innerWidth / 2 ? 58 : -58) * Math.abs(f.y); y = (p.y < innerHeight / 2 ? 58 : -58) * Math.abs(f.x); }
      at(tag, x, y); at(chip, p.x, p.y);
    }
  }
  function restWords(): [string, string] {
    const now = sensor.live.length, { tapped, captured, trouble, slow } = sensor, all = now + tapped.length, uses = count[need]!.toLowerCase();
    if (captured) return ['Got it. Now lift your hand.', trouble === 'cancelled' ? 'Your phone interrupted, but your spots are saved.' : `${ends[0]} is your index finger.`];
    if (trouble === 'extra') return now > need ? [`That’s ${count[now]?.toLowerCase() ?? now}. ${name} uses ${uses}.`, 'Lift the extra finger.'] : [`Try again with just your ${whole}.`, 'Or tap one spot at a time.'];
    if (trouble === 'cancelled') return ['Tap one spot at a time instead.', tapped.length ? `Your phone interrupted. ${count[tapped.length]} of ${uses} saved.` : 'Your phone interrupted that touch.'];
    if (trouble === 'palm' && !all) return ['Just your fingertips.', 'Keep your palm off the screen.'];
    if (tapped.length && !now && tapped.every(spot => spot.label !== undefined)) return [`Now tap where ${sensor.next === chart.thumb?.index ? 'your thumb' : `finger ${chart.fingers[sensor.next!]!.label}`} goes.`, `Or rest your ${whole} together.`];
    if (all) return [`${count[all]} of ${uses}. ${now ? 'Add the rest.' : 'Tap where the next one goes.'}`, slow && now ? 'Only seeing some? Spread your fingers a little.' : ''];
    if (trouble === 'turned') return ['You turned the screen.', `Rest your ${whole} where they fit now.`];
    return [`Rest your ${whole} where you want to play.`, keyboard ? `Or tap one spot at a time. Or press ${row.map(i => chart.fingers[i]!.key.toUpperCase()).join(', ')}.` : 'Or tap one spot at a time.'];
  }
  let spoken = '', restSlot: 'top' | 'bottom' = 'top';
  function speak(text: string, second: string, tone = '', keys: readonly string[] = []) {
    const identity = [text, tone, ...keys].join('|');
    // A repeat would be read aloud again.
    if (identity !== spoken) {
      spoken = identity; prompt.dataset.tone = tone; prompt.replaceChildren(el('span', '', text));
      for (const label of keys) prompt.append(el('kbd', '', chart.fingers.find(finger => finger.label === label)!.key.toUpperCase()));
    }
    if (sub.textContent !== second) sub.textContent = second;
  }
  function draw() {
    if (disposed || !node.isConnected) return;
    report();
    const b = box(), width = b.right - b.left, playing = phase === 'play', view = playing ? host.view() : undefined, choices = !!view?.choices, open = playing && !choices;
    stage.dataset.phase = choices ? 'done' : phase; drawDots(b);
    // Read from across a room.
    const scale = width >= 1500 && b.bottom - b.top >= 900 ? 1.3 : 1; stage.style.setProperty('--scale', String(scale));
    const adjusting = open && !!panel && !panel.hidden;
    for (const [item, shown] of [
      [swapButton, open && !!view?.swap && byHand()], [oneButton, open && touch && !view?.finished && !!view?.oneFinger && (offerOne || oneFinger)],
      [autoButton, phase === 'rest'], [moveButton, open && touch && !view?.finished], [leaveButton, !choices && !view?.finished && !(playing && host.leave.resting)],
      [actions, playing && (choices || !paper) && !adjusting], [paper?.node, playing], [padLayer, open], [words, !adjusting],
    ] as const) if (item) item.hidden = !shown;
    if (!open) for (const item of tools) item.hidden = true;
    controls.classList.toggle('is-quiet', phase === 'rest' && sensor.live.length > 0);
    swapButton.classList.toggle('is-asking', !!view?.ask); oneButton.setAttribute('aria-pressed', String(oneFinger));
    if (!view) { if (panel) panel.hidden = true; return drawRest(b, width); }
    const keys = !byHand();
    speak(view.text, view.ask && byHand() ? `Is that your index finger? ${swapButton.textContent}.` : note || view.hint, view.tone, keyboard && (keys || !touch) ? view.keys : []);
    drawScene(b, scale, choices, adjusting);
    if (!open || !settled) return;
    const heldNow = new Set(view.held), { points, size } = settled;
    points.forEach((p, i) => {
      const { node: pad, cue } = pads[i]!, { label } = chart.fingers[i]!, state = view.cues?.get(label) ?? '';
      at(pad, p.x - size / 2, p.y - size / 2, size, size); pad.dataset.cue = state; pad.setAttribute('aria-pressed', String(heldNow.has(label)));
      pad.classList.toggle('is-small', size < 62); pad.classList.toggle('has-key', keys && keyboard);
      cue.textContent = { hold: '↓ Hold', keep: 'Keep', lift: '↑ Lift' }[state] ?? '';
    });
  }
  function drawRest(b: Box, width: number) {
    speak(...restWords());
    const { captured, live, tapped } = sensor, w = Math.min(width - 32, 460), h = 100, size = dog ? Math.min(150, (b.bottom - b.top) * .24) : 0;
    at(controls, b.left, b.top + 4, width);
    let x = b.left + (width - w) / 2, y: number, room = w, showDog = true;
    if (captured) {
      const { region } = settleHand(captured.hand.order.map(i => captured.points[i]!), captured.hand.f, b);
      room = Math.min(w, region.right - region.left - 16); x = region.left + (region.right - region.left - room) / 2;
      showDog = region.bottom - region.top > 56 + size + h; y = Math.max(region.top + 56, (region.top + region.bottom - h + (showDog ? size : 0)) / 2);
    } else {
      // The words step aside when a finger comes near.
      const top = (slot: typeof restSlot) => slot === 'top' ? b.top + 56 + size : b.bottom - h - 24;
      const near = (slot: typeof restSlot) => [...live, ...tapped].some(({ p }) => p.y > top(slot) - 70 && p.y < top(slot) + h + 50);
      const away = restSlot === 'top' ? 'bottom' : 'top';
      if (!live.length && !tapped.length) restSlot = 'top'; else if (near(restSlot) && !near(away)) restSlot = away;
      y = top(restSlot); showDog = restSlot === 'top';
    }
    at(words, x, y, room); if (!dog) return;
    dog.node.classList.toggle('is-away', !showDog);
    if (showDog) at(dog.node, x + (room - size) / 2, y - size - 4, size, size);
  }
  /** Words, music and company, in the space the hand leaves free. */
  function drawScene(b: Box, scale: number, choices: boolean, adjusting: boolean) {
    const region = choices || !settled ? { ...b, place: 'above' as const } : settled.region, below = region.place === 'below';
    const edge = region.right - region.left < 350 ? 4 : 8, w = region.right - region.left - edge * 2, left = region.left + edge, promptH = (paper ? w >= 380 ? 40 : 60 : 34) * scale;
    // The music keeps its place while the words change. Without music the words take what they need.
    words.style.width = `${w}px`; words.style.setProperty('--prompt-height', `${promptH}px`);
    const wordsH = paper ? promptH + 26 * scale : words.offsetHeight + 4;
    controls.style.width = `${region.right - region.left}px`; const bar = Math.max(48, controls.offsetHeight) + 8;
    at(controls, region.left, below ? region.bottom - bar + 4 : region.top + 4);
    const top = region.top + (below || choices ? 8 : bar), end = region.bottom - (below ? bar : 0);
    if (adjusting) {
      const wide = Math.min(w, 460); at(panel!, left + (w - wide) / 2, top, wide); panel!.style.maxHeight = `${end - top - 6}px`;
      dog?.node.classList.add('is-away'); return;
    }
    let actionsH = 0;
    if (actions && !actions.hidden) { actions.style.width = `${w}px`; actionsH = actions.offsetHeight + 12; }
    const room = end - top - actionsH - wordsH - 4, aspect = paper?.aspect() ?? 1;
    const staffW = paper ? Math.max(120, Math.min(w, room * aspect, 620 * scale)) : 0, staffH = staffW / aspect, spare = room - staffH;
    let size = 0, beside = false, other: Box | undefined;
    if (spare >= 92) size = Math.min(170 * scale, spare - 8);
    else if (paper && w - staffW >= 100) { beside = true; size = Math.min(150, w - staffW - 12, room); }
    if (!dog) size = 0;
    // Without music the choices follow the words. At the end of a lesson they wait at the bottom.
    const under = paper ? 0 : actionsH, y = top + Math.min(90, Math.max(0, (room - staffH - (beside ? 0 : size)) / 2)), dogW = beside ? size + 12 : 0, staffX = left + (w - staffW - dogW) / 2 + dogW, staffY = y + wordsH;
    at(words, left, y, w); if (paper) at(paper.node, staffX, staffY, staffW, staffH);
    if (actionsH) at(actions!, left, paper ? b.bottom - actionsH : staffY + 6, w);
    if (!dog) return;
    if (!size && settled && placed && !choices) { other = elsewhere(b, settled, placed.hand.f); if (other) size = Math.min(150, other.right - other.left - 12, other.bottom - other.top - 12); if (size < 76) size = 0; }
    dog.node.classList.toggle('is-away', !size);
    if (!size) return;
    if (other) at(dog.node, (other.left + other.right - size) / 2, other.bottom - size - 6, size, size);
    else if (beside) at(dog.node, staffX - size - 12, staffY + (staffH - size) / 2, size, size);
    else at(dog.node, left + (w - size) / 2, staffY + staffH + under + 4, size, size);
  }
  /** The largest space that is not the music's, a pad's or the hand's. */
  function elsewhere(b: Box, { region: r, points, size }: Settled, f: XY) {
    const xs = points.map(p => p.x), ys = points.map(p => p.y), gap = size / 2 + 12;
    const left: Box = { ...b, ...{ above: { top: r.bottom }, below: { bottom: r.top }, left: { left: r.right }, right: { right: r.left } }[r.place] }, free: Box[] = [];
    if (r.place !== 'above') free.push({ ...left, bottom: Math.min(...ys) - gap });
    if (f.x > -.3 && r.place !== 'right') free.push({ ...left, left: Math.max(...xs) + gap });
    if (f.x < .3 && r.place !== 'left') free.push({ ...left, right: Math.min(...xs) - gap });
    if (f.y > -.3 && r.place !== 'below') free.push({ ...left, top: Math.max(...ys) + gap });
    const least = (item: Box) => Math.min(item.right - item.left, item.bottom - item.top);
    return free.sort((a, c) => least(c) - least(a))[0];
  }
  function report() {
    if (!readout) return;
    const hand = phase === 'rest' ? sensor.captured?.hand : placed?.hand, points = phase === 'rest' ? sensor.captured && hand!.order.map(i => sensor.captured!.points[i]!) : settled?.points;
    if (!hand || !points) return readout.guess('waiting for a hand');
    const side = hand.edge === 'left' || hand.edge === 'right';
    const order = points.map((p, i) => ({ label: chart.fingers[i]!.label, k: side ? p.y : p.x })).sort((a, c) => a.k - c.k).map(item => item.label).join('\u00a0');
    readout.guess(`${hand.edge} edge, ${hand.hand} hand, ${side ? 'top to bottom' : 'left to right'} ${order}${phase === 'rest' || !placed ? '' : { rested: '', tapped: ' (tapped in order)', auto: ' (placed for you)', set: ' (already set)' }[placed.how]}`);
  }
  function showCurrent() { if (host.current) { sensor.reset(); settle(host.current()); } else placeForMe(); }

  window.addEventListener('keydown', keydown, true); window.addEventListener('keyup', keyup, true);
  document.addEventListener('visibilitychange', visibility); window.addEventListener('blur', drop); window.addEventListener('resize', resized);
  return {
    node, draw, remark, again, unlatch, refit, placeForMe, show: settle,
    /** Every way up a hand was placed, with where its pads ended up. */
    get hands() { return [...remembered.values()]; },
    get placed() { return placed; },
    /** Pads held down for a mouse or one finger. */
    get latched() { return [...latched]; },
    get busy() { return contacts.size > 0; },
    /** The pads now up, all released. */
    release() { held.reset(); latched.clear(); },
    focus() { heading.focus({ preventScroll: true }); },
    start() {
      node.classList.add('is-opening'); node.showModal(); dog?.pose('beg');
      if (touch) rest(); else showCurrent();
      heading.focus({ preventScroll: true });
      requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove('is-opening')));
      void document.fonts.ready.then(() => draw());
    },
    dispose() {
      if (disposed) return;
      disposed = true; for (const timer of Object.values(timers)) clearTimeout(timer);
      sensor.reset(); node.close(); node.remove();
      window.removeEventListener('keydown', keydown, true); window.removeEventListener('keyup', keyup, true);
      document.removeEventListener('visibilitychange', visibility); window.removeEventListener('blur', drop); window.removeEventListener('resize', resized);
    },
  };
}
