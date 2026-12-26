import { FingeringWarmUp, type WarmUpLesson } from '../engine/fingering-warm-up.ts';
import { device } from '../../../shared/input/hand-dock.ts';
import { automatic, offerHand, place } from '../../../shared/input/hand-geometry.ts';
import type { HandChart } from '../../../shared/input/fingering-layout.ts';
import { dist, type HandReading, type XY } from '../../../shared/input/hand-reading.ts';
import { HandSensor, PALM_PX, type RestedHand, type Touch } from '../../../shared/input/hand-sensor.ts';
import { settleHand, type Box, type Settled } from '../../../shared/input/hand-space.ts';
import { HeldFingers } from '../../../shared/input/held-fingers.ts';
import { actionButton, button, el } from '../../../shared/ui/components.ts';
import { animatedUno } from './notes-uno.ts';
import { touchReadout } from './touch-readout.ts';
import { warmUpStaff } from './warm-up-staff.ts';
import type { WarmUpOptions } from './fingering-warm-up.ts';
import './hand-first-warm-up.css';

/** Three valves, or three and a horn thumb. Four in a row and strings keep the drawn hand and the fixed pads. */
export const restsHand = (chart: HandChart) => chart.control !== 'finger' && chart.fingers.length === (chart.thumb ? 4 : 3);

interface Placed { points: XY[]; hand: HandReading; how: RestedHand['how'] | 'auto' | 'keys'; width: number; height: number }
interface Contact { p: XY; type: string; pad?: number; off?: boolean }
const count = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const ns = 'http://www.w3.org/2000/svg';
/** A hand resting on empty screen this long moves the valves to it. */
const MOVE_MS = 700;

/**
 * The first try, starting from the student's own hand. The whole screen senses touch, valves appear under the
 * fingers, and the staff and Uno take the room the hand leaves. The lesson and its timing are the ordinary warm-up's.
 * Nothing is scored, and nothing is ever pressed for Open: lifting is the answer (B03).
 */
export function handFirstWarmUp(lesson: WarmUpLesson, options: WarmUpOptions) {
  const { chart } = lesson, need = chart.fingers.length, usual = chart.hand === 'left' ? 'left' as const : 'right' as const;
  const name = { 'trumpet-bb': 'Trumpet', 'horn-f': 'Horn', euphonium: 'Euphonium', tuba: 'Tuba' }[chart.instrument] ?? lesson.label;
  const whole = chart.thumb ? 'three fingers and thumb' : 'three fingers';
  let touch = device().touch || navigator.maxTouchPoints > 0;
  const keyboard = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;

  const node = el('dialog', 'warm-up hand-first ui-controls'); node.setAttribute('aria-label', `${lesson.label} fingering warm-up`);
  const heading = el('h2', 'hand-heading', `${lesson.label}. Four notes to try. No score. No clock.`); heading.tabIndex = -1;
  const stage = el('div', 'hand-stage'), dots = el('div', 'hand-dots'), padLayer = el('div', 'hand-valves');
  const trail = document.createElementNS(ns, 'svg'); trail.classList.add('hand-trail'); trail.setAttribute('aria-hidden', 'true');
  const words = el('div', 'hand-words'), prompt = el('p', 'warm-up-prompt'), sub = el('p', 'hand-sub'); prompt.setAttribute('role', 'status'); words.append(prompt, sub);
  const paper = el('div', 'warm-up-paper'), dog = animatedUno(), insets = el('div', 'hand-insets');
  const controls = el('div', 'hand-controls'), actions = el('div', 'hand-actions');
  /** A control only answers a lone tap, never one that comes with playing fingers. */
  const lone = (act: () => void) => () => { if (!contacts.size && performance.now() - lastPlayed > 180) act(); };
  const swapButton = button('Swap 1 and 3', lone(swap)), oneButton = button('One finger', lone(() => { oneFinger = !oneFinger; unlatch(); remark(oneFinger ? 'Valves stay down for you.' : ''); }));
  const showMe = button('Show me', lone(() => warm.showMe())), autoButton = button('Place them for me', lone(() => placeForMe('auto')));
  const moveButton = button('Move my hand', lone(() => rest())), skipButton = button('Skip', lone(() => leave(options.skip)));
  controls.append(swapButton, oneButton, showMe, autoButton, moveButton, skipButton);
  const other = el('p', 'warm-up-other', options.other?.message);
  const alone = actionButton('cta', 'Try it without the lights', lone(() => begin(false)));
  const next = actionButton('cta', options.next.label, lone(() => leave(options.next.go)));
  const keep = button(options.other?.label ?? '', lone(() => leave(() => options.other?.go()))), repeat = button('Again', lone(() => begin(true)));
  actions.append(other, alone, next, keep, repeat);
  const readout = touchReadout();
  stage.append(trail, paper, dog.node, words, dots, padLayer, controls, actions, insets);
  node.append(heading, stage); if (readout) node.append(readout.node);

  let phase: 'rest' | 'play' | 'done' = 'rest', started = false, disposed = false, wrongEnd = false;
  let placed: Placed | undefined, settled: Settled | undefined, way = turned();
  const remembered = new Map<string, Placed>(), contacts = new Map<number, Contact>(), onControl = new Map<number, { p: XY; type: string; palm: boolean }>();
  const held = new HeldFingers(), latched = new Set<number>();
  let oneFinger = false, offerOne = false, singles = 0, lastSingle = -1, lastPlayed = -Infinity, note = '';
  const timers: Record<'note' | 'land' | 'move' | 'trail' | 'resize', ReturnType<typeof setTimeout> | undefined> = { note: undefined, land: undefined, move: undefined, trail: undefined, resize: undefined };
  const later = (name: keyof typeof timers, act: () => void, ms: number) => { clearTimeout(timers[name]); timers[name] = setTimeout(act, ms); };
  const warm = new FingeringWarmUp(lesson, lessonEvent);
  const sensor = new HandSensor({ need, usual, ...(chart.thumb ? { thumb: chart.thumb.index } : {}), size: () => ({ width: innerWidth, height: innerHeight }), changed: () => draw(),
    rested: ({ points, hand, how, interrupted }) => { settle({ points, hand, how, width: innerWidth, height: innerHeight }); if (interrupted) remark('Your phone interrupted, but your spots are saved.'); } });

  function turned() { return innerWidth > innerHeight ? 'wide' : 'tall'; }
  function box(): Box {
    const style = getComputedStyle(insets), top = parseFloat(style.paddingTop);
    return { left: parseFloat(style.paddingLeft), right: innerWidth - parseFloat(style.paddingRight), bottom: innerHeight - parseFloat(style.paddingBottom), top: readout ? readout.node.getBoundingClientRect().bottom : top };
  }

  // ---- Resting a hand
  function rest(reason: HandSensor['trouble'] = '') {
    phase = 'rest'; placed = settled = undefined; wrongEnd = false; note = '';
    contacts.clear(); release(); sensor.reset(reason); warm.setVisible(false); draw();
  }
  function placeForMe(how: 'auto' | 'keys') {
    const b = box(), bounds = { width: innerWidth, height: innerHeight, top: b.top, reading: { width: 0, height: 0 }, safe: { left: b.left, right: innerWidth - b.right, bottom: innerHeight - b.bottom }, touch: how === 'auto' };
    const choice = automatic(chart, bounds), spot = place(chart, bounds, choice);
    const f = { bottom: { x: 0, y: -1 }, left: { x: 1, y: 0 }, right: { x: -1, y: 0 } }[choice.edge];
    const points = spot?.points.map(([x, y]) => ({ x, y })) ?? chart.fingers.map((_, i) => ({ x: innerWidth / 2 + (i - 1) * 76, y: b.bottom - 60 }));
    sensor.reset();
    settle({ points, hand: { order: points.map((_, i) => i), f, edge: choice.edge, hand: usual, flat: false }, how, width: innerWidth, height: innerHeight });
  }
  const byHand = (value = placed) => value?.how === 'rested' || value?.how === 'tapped';
  function settle(value: Placed) {
    placed = value; if (byHand()) remembered.set(turned(), value);
    phase = 'play'; settled = settleHand(value.points, value.hand.f, box(), byHand());
    buildPads(value.points);
    warm.setVisible(!document.hidden);
    if (started) draw(); else begin(true);
    if (settled.moved.some(Boolean)) {
      const names = chart.fingers.filter((_, i) => settled!.moved[i]).map(finger => finger.label), far = Math.max(...settled.points.map((p, i) => dist(p, value.points[i]!))) > 70;
      if (!far) drawTrail(value.points, settled);
      remark(far ? 'Moved to keep the music in view.' : names.length === need ? 'Your valves moved a little to fit.' : `${names.join(' and ')} moved a little to fit.`);
    }
  }
  function swap() {
    if (!placed) return;
    const [one, two, three, thumb] = placed.points as [XY, XY, XY, XY?];
    // Four in a row turn around together. A real thumb stays where it is.
    placed.points = !thumb ? [three, two, one] : placed.hand.flat ? [two, one, thumb, three] : [three, two, one, thumb];
    placed.hand.hand = placed.hand.hand === 'right' ? 'left' : 'right';
    wrongEnd = false; release(); refit(); remark('Swapped. 1 is your index finger.');
  }
  function refit() {
    if (!placed) return;
    if (!byHand() && (placed.width !== innerWidth || placed.height !== innerHeight)) return placeForMe(placed.how as 'auto' | 'keys');
    // The hand holds on to its own edge when browser bars come and go.
    const dx = placed.hand.edge === 'right' ? innerWidth - placed.width : 0, dy = placed.hand.edge === 'bottom' ? innerHeight - placed.height : 0;
    placed.points = placed.points.map(p => ({ x: p.x + dx, y: p.y + dy }));
    placed.width = innerWidth; placed.height = innerHeight;
    settled = settleHand(placed.points, placed.hand.f, box(), byHand()); draw();
  }

  // ---- Playing
  function begin(lights: boolean) {
    if (!placed) { started = false; return rest(sensor.trouble); } // Turned at the end, so the old spot belongs to the other way up.
    started = true; phase = 'play'; note = ''; wrongEnd = false; offerOne ||= placed.how === 'tapped'; singles = 0;
    held.reset(); latched.clear(); dog.pose('beg'); warm.start(lights); warm.change(held.code, false);
    heading.focus({ preventScroll: true });
  }
  function release() { held.reset(); latched.clear(); for (const contact of contacts.values()) contact.pad = undefined; warm.change(held.code, false); }
  function unlatch(kept: readonly string[] = [], from: readonly number[] = [...latched]) {
    let changed = false;
    for (const i of from) if (latched.has(i) && !kept.includes(chart.fingers[i]!.label)) { latched.delete(i); changed = held.up(`latch:${i}`) || changed; }
    if (changed) warm.change(held.code, false);
  }
  /** For a mouse or one finger. A valve stays down until it is chosen again or the next note does not need it. */
  function latch(i: number) {
    if (warm.finished) return;
    if (latched.delete(i)) held.up(`latch:${i}`); else { latched.add(i); held.down(`latch:${i}`, chart.fingers[i]!.position); }
    warm.change(held.code);
  }
  function lessonEvent(event?: 'landed' | 'missed' | 'finished') {
    if (event === 'landed') {
      dog.nod(); wrongEnd = false;
      // Latched valves rise by themselves, so Open never needs a press.
      const index = warm.index, down = [...latched];
      later('land', () => { if (warm.index === index) unlatch(warm.note?.hold, down); }, 450);
    }
    if (event === 'missed' && warm.index === 0 && warm.held.join() === '3') wrongEnd = true;
    if (event === 'finished') { dog.pose('catch'); later('land', () => { dog.pose('happy'); finish(); }, 500); }
    draw();
  }
  function finish() {
    if (!warm.finished || phase !== 'play') return;
    // Fingers may still be down. Choices wait until they lift.
    if (contacts.size) return later('land', finish, 150);
    held.reset(); latched.clear(); phase = 'done'; draw(); (alone.hidden ? next : alone).focus({ preventScroll: true });
  }
  function leave(go: () => void) {
    // Practice may start where this hand already is. It keeps any fit the student made there.
    if (warm.index > 0) for (const value of remembered.values()) if (value.hand.edge !== 'top')
      offerHand(chart, { width: value.width, height: value.height, touch: device().touch }, { edge: value.hand.edge, points: settleHand(value.points, value.hand.f, { left: 0, top: 0, right: value.width, bottom: value.height }).points.map(({ x, y }) => [x, y]) });
    go();
  }
  function valveAt(p: XY) {
    if (!settled) return -1;
    const away = settled.points.map(q => dist(p, q)), i = away.indexOf(Math.min(...away));
    return away[i]! <= Math.max(settled.size / 2, 30) + 14 ? i : -1;
  }
  function playDown(id: number, contact: Contact) {
    contacts.set(id, contact); lastPlayed = performance.now();
    if (warm.finished) return;
    const i = valveAt(contact.p);
    if (i < 0) { contact.off = true; return watchForMove(); }
    if (contact.type === 'mouse' || oneFinger) return latch(i);
    // Two valves tapped in turn and never together may mean one finger is all there is.
    if (contacts.size > 1) singles = 0;
    else { if ((warm.note?.hold.length ?? 0) > 1 && i !== lastSingle) singles++; lastSingle = i; if (singles >= 4) offerOne = true; }
    contact.pad = i; if (held.down(`pointer:${id}`, chart.fingers[i]!.position)) warm.change(held.code);
  }
  function playUp(id: number, cancelled: boolean) {
    const contact = contacts.get(id); contacts.delete(id); lastPlayed = performance.now();
    if (contact?.pad !== undefined && held.up(`pointer:${id}`)) warm.change(held.code, !cancelled);
    if (cancelled) remark('Your phone interrupted that touch. Try again.');
  }
  /** Every finger the instrument needs, all clear of the valves and staying put. Playing always touches a valve. */
  function watchForMove() {
    const ready = () => phase === 'play' && contacts.size === need && [...contacts.values()].every(contact => contact.off);
    clearTimeout(timers.move);
    if (ready()) later('move', () => { if (!ready()) return; const hand = [...contacts]; rest(); for (const [id, { p }] of hand) sensor.down(id, p); }, MOVE_MS);
  }

  // ---- Pointers. The stage senses all of them.
  const control = (event: Event) => event.target instanceof Element && !!event.target.closest('.hand-controls button, .hand-actions button');
  const wide = (event: PointerEvent) => event.pointerType === 'touch' ? Math.max(event.width, event.height) : 0;
  const hold = (id: number) => { try { stage.setPointerCapture(id); } catch { /* Already lifted. */ } };
  function take(id: number, p: XY, type: string, palm: boolean) {
    hold(id);
    if (type === 'touch') touch = true;
    if (phase === 'rest') sensor.down(id, p, palm); else playDown(id, { p, type });
  }
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const p = { x: event.clientX, y: event.clientY }, palm = wide(event) >= PALM_PX;
    if (control(event) && !contacts.size && !sensor.touches.size && !onControl.size) { onControl.set(event.pointerId, { p, type: event.pointerType, palm }); return; }
    if (phase === 'done') return;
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
    onControl.delete(event.pointerId);
    const cancelled = event.type !== 'pointerup', known = contacts.has(event.pointerId) || sensor.touches.has(event.pointerId);
    if (known && cancelled) readout?.cancelled(contacts.size + sensor.touches.size);
    if (contacts.has(event.pointerId)) playUp(event.pointerId, cancelled); else sensor.up(event.pointerId, cancelled);
  };
  stage.addEventListener('pointerdown', down); stage.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(type, up);
  // No scroll, zoom, callout or selection while fingers rest. A lone tap on a control still clicks.
  const calm = (event: Event) => { if (event.cancelable && (!control(event) || contacts.size + sensor.touches.size > 0)) event.preventDefault(); };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange']) stage.addEventListener(type, calm, { passive: false });
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) stage.addEventListener(type, event => event.preventDefault());

  // ---- Keys
  const keydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || phase === 'done') return;
    const focused = pads.findIndex(pad => pad.node === event.target);
    const i = focused >= 0 && (event.key === ' ' || event.key === 'Enter') ? focused : chart.fingers.findIndex(finger => finger.key === event.key.toLowerCase());
    if (i < 0) return;
    event.preventDefault(); if (event.repeat) return;
    if (phase === 'rest') return placeForMe('keys');
    if (held.down(`key:${event.code || event.key}`, chart.fingers[i]!.position)) warm.change(held.code);
  };
  const keyup = (event: KeyboardEvent) => { if (held.up(`key:${event.code || event.key}`)) warm.change(held.code); };
  const drop = () => { contacts.clear(); onControl.clear(); if (phase === 'rest' && sensor.touches.size) sensor.reset(); release(); draw(); };
  const visibility = () => { if (document.hidden) drop(); warm.setVisible(!document.hidden && phase === 'play'); };
  // Android's back gesture arrives as a cancel. A hand resting near the edge did not mean to leave.
  const recent = () => contacts.size + sensor.touches.size > 0 || performance.now() - lastTouch < 1000;
  let lastTouch = -Infinity;
  const touched = () => { lastTouch = performance.now(); };
  stage.addEventListener('pointerdown', touched); stage.addEventListener('pointerup', touched); stage.addEventListener('pointercancel', touched);
  node.addEventListener('cancel', event => { event.preventDefault(); if (!recent()) leave(options.skip); });
  node.addEventListener('close', () => { if (disposed) return; if (recent()) node.showModal(); else leave(options.skip); });

  function resized() {
    if (disposed) return;
    if (turned() !== way) {
      way = turned(); contacts.clear(); onControl.clear(); release();
      if (phase === 'rest') return rest(sensor.touches.size || sensor.tapped.length || sensor.captured ? 'turned' : sensor.trouble);
      if (!byHand()) return refit();
      placed = remembered.get(way);
      if (phase === 'done') { settled = undefined; return draw(); }
      if (!placed) return rest('turned');
      buildPads(placed.points); return refit();
    }
    // Do not move a valve from under a finger.
    if (contacts.size) return later('resize', resized, 300);
    if (phase === 'play') refit(); else draw();
  }

  // ---- Drawing
  const at = (item: HTMLElement, x: number, y: number, width?: number, height?: number) => { item.style.transform = `translate(${x}px,${y}px)`; if (width !== undefined) item.style.width = `${width}px`; if (height !== undefined) item.style.height = `${height}px`; };
  let pads: { node: HTMLButtonElement; cue: HTMLElement }[] = [];
  function buildPads(from: readonly XY[]) {
    pads = chart.fingers.map((finger, i) => {
      const pad = el('button', 'fingering-valve hand-valve'), cue = el('span', 'warm-up-cue'); pad.type = 'button';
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
  /** Shows where each moved valve came from. */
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
    if (captured) return ['Got it. Now lift your hand.', trouble === 'cancelled' ? 'Your phone interrupted, but your spots are saved.' : '1 is your index finger.'];
    if (trouble === 'extra') return now > need ? [`That’s ${count[now]?.toLowerCase() ?? now}. ${name} uses ${uses}.`, 'Lift the extra finger.'] : [`Try again with just your ${whole}.`, 'Or tap one spot at a time.'];
    if (trouble === 'cancelled') return ['Tap one spot at a time instead.', tapped.length ? `Your phone interrupted. ${count[tapped.length]} of ${uses} saved.` : 'Your phone interrupted that touch.'];
    if (trouble === 'palm' && !all) return ['Just your fingertips.', 'Keep your palm off the screen.'];
    if (tapped.length && !now && tapped.every(spot => spot.label !== undefined)) return [`Now tap where ${sensor.next === chart.thumb?.index ? 'your thumb' : `finger ${chart.fingers[sensor.next!]!.label}`} goes.`, `Or rest your ${whole} together.`];
    if (all) return [`${count[all]} of ${uses}. ${now ? 'Add the rest.' : 'Tap where the next one goes.'}`, slow && now ? 'Only seeing some? Spread your fingers a little.' : ''];
    if (trouble === 'turned') return ['You turned the screen.', `Rest your ${whole} where they fit now.`];
    return [`Rest your ${whole} where you want to play.`, keyboard ? `Or tap one spot at a time. Or press ${chart.fingers.slice(0, 3).map(finger => finger.key.toUpperCase()).join(', ')}.` : 'Or tap one spot at a time.'];
  }
  let spoken = '', drawn = '', restSlot: 'top' | 'bottom' = 'top';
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
    const b = box(), width = b.right - b.left, playing = phase === 'play', done = phase === 'done', first = warm.index === 0 && warm.lights;
    stage.dataset.phase = phase; drawDots(b);
    // Read from across a room.
    const scale = width >= 1500 && b.bottom - b.top >= 900 ? 1.3 : 1; stage.style.setProperty('--scale', String(scale));
    for (const [item, shown] of [
      [swapButton, playing && first && byHand()], [oneButton, playing && touch && !warm.finished && !first && (offerOne || oneFinger)],
      [showMe, playing && !warm.finished && !warm.showing], [autoButton, phase === 'rest'], [moveButton, playing && touch && !warm.finished], [skipButton, !done && !(started && warm.finished)],
      [alone, warm.lights], [keep, !!options.other], [other, !!options.other], [actions, done], [paper, !!started && phase !== 'rest'], [padLayer, playing],
    ] as const) item.hidden = !shown;
    controls.classList.toggle('is-quiet', phase === 'rest' && sensor.live.length > 0);
    swapButton.classList.toggle('is-asking', wrongEnd); oneButton.setAttribute('aria-pressed', String(oneFinger));
    next.classList.toggle('control--alternative', !alone.hidden);
    if (phase === 'rest') return drawRest(b, width);
    const staffId = [warm.index, warm.missed].join();
    if (staffId !== drawn) { drawn = staffId; paper.replaceChildren(warmUpStaff(lesson.notes.map(item => item.pitch), lesson.starter.clef, warm.index, warm.missed)); }
    const keys = placed?.how === 'keys';
    const hint = wrongEnd && byHand() ? 'Is that your index finger? Swap 1 and 3.' : note || (warm.finished ? 'No score. No clock.' : !first ? '' : keys ? `1 is your index finger. Use ${chart.fingers.map(finger => finger.key.toUpperCase()).join(', ')} or click.` : '1 is your index finger.');
    speak(warm.prompt.text, hint, warm.prompt.tone, keyboard && (keys || !touch) ? warm.prompt.pads : []);
    drawScene(b, scale, done);
    if (!playing || !settled) return;
    const cues = warm.cues, heldNow = new Set(warm.held), { points, size } = settled;
    points.forEach((p, i) => {
      const { node: pad, cue } = pads[i]!, { label } = chart.fingers[i]!, state = cues.get(label) ?? '';
      at(pad, p.x - size / 2, p.y - size / 2, size, size); pad.dataset.cue = state; pad.setAttribute('aria-pressed', String(heldNow.has(label)));
      pad.classList.toggle('is-small', size < 62); pad.classList.toggle('has-key', keys);
      cue.textContent = { hold: '↓ Hold', keep: 'Keep', lift: '↑ Lift', '': '' }[state];
    });
  }
  function drawRest(b: Box, width: number) {
    speak(...restWords());
    const { captured, live, tapped } = sensor, w = Math.min(width - 32, 460), h = 100, size = Math.min(150, (b.bottom - b.top) * .24);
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
    at(words, x, y, room); dog.node.classList.toggle('is-away', !showDog);
    if (showDog) at(dog.node, x + (room - size) / 2, y - size - 4, size, size);
  }
  /** Words, staff and Uno, in the space the hand leaves free. */
  function drawScene(b: Box, scale: number, done: boolean) {
    const region = done || !settled ? { ...b, place: 'above' as const } : settled.region, below = region.place === 'below';
    const side = region.right - region.left < 350 ? 4 : 8, w = region.right - region.left - side * 2, left = region.left + side, promptH = (w >= 380 ? 40 : 60) * scale, wordsH = promptH + 26 * scale;
    let actionsH = 0;
    if (done) { actions.style.width = `${w}px`; actionsH = actions.offsetHeight + 12; at(actions, left, b.bottom - actionsH, w); }
    const top = region.top + (below || done ? 8 : 56), room = region.bottom - top - (below ? 56 : 0) - actionsH - wordsH - 4;
    const [, , vw, vh] = paper.firstElementChild!.getAttribute('viewBox')!.split(' ').map(Number), aspect = vw! / vh!;
    const staffW = Math.max(120, Math.min(w, room * aspect, 620 * scale)), staffH = staffW / aspect, spare = room - staffH;
    let size = 0, beside = false, other: Box | undefined;
    if (spare >= 92) size = Math.min(170 * scale, spare - 8);
    else if (w - staffW >= 100) { beside = true; size = Math.min(150, w - staffW - 12, room); }
    const y = top + Math.min(90, Math.max(0, (room - staffH - (beside ? 0 : size)) / 2)), dogW = beside ? size + 12 : 0, staffX = left + (w - staffW - dogW) / 2 + dogW, staffY = y + wordsH;
    at(controls, region.left, below ? region.bottom - 52 : region.top + 4, region.right - region.left);
    words.style.setProperty('--prompt-height', `${promptH}px`); at(words, left, y, w); at(paper, staffX, staffY, staffW, staffH);
    if (!size && settled && placed && !done) { other = elsewhere(b, settled, placed.hand.f); if (other) size = Math.min(150, other.right - other.left - 12, other.bottom - other.top - 12); if (size < 76) size = 0; }
    dog.node.classList.toggle('is-away', !size);
    if (!size) return;
    if (other) at(dog.node, (other.left + other.right - size) / 2, other.bottom - size - 6, size, size);
    else if (beside) at(dog.node, staffX - size - 12, staffY + (staffH - size) / 2, size, size);
    else at(dog.node, left + (w - size) / 2, staffY + staffH + 4, size, size);
  }
  /** The largest space that is not the music's, a valve's or the hand's. */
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
    readout.guess(`${hand.edge} edge, ${hand.hand} hand, ${side ? 'top to bottom' : 'left to right'} ${order}${phase === 'rest' || !placed ? '' : { rested: '', tapped: ' (tapped in order)', auto: ' (placed for you)', keys: ' (keys)' }[placed.how]}`);
  }

  document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup);
  document.addEventListener('visibilitychange', visibility); window.addEventListener('blur', drop); window.addEventListener('resize', resized);
  return {
    node,
    start() {
      node.classList.add('is-opening'); node.showModal(); dog.pose('beg');
      if (touch) rest(); else placeForMe('keys');
      heading.focus({ preventScroll: true });
      requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove('is-opening')));
      void document.fonts.ready.then(() => draw());
    },
    dispose() {
      if (disposed) return;
      disposed = true; for (const timer of Object.values(timers)) clearTimeout(timer);
      sensor.reset(); warm.dispose(); dog.dispose(); node.remove();
      document.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup);
      document.removeEventListener('visibilitychange', visibility); window.removeEventListener('blur', drop); window.removeEventListener('resize', resized);
    },
  };
}
