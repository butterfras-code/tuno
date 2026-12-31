import { parseFingering } from './fingering-code.ts';
import type { HandChart } from './fingering-layout.ts';
import { automatic, markHandStep, newHand, openBounds, place, saveFit, type Bounds, type Edge, type Fit } from './hand-geometry.ts';
import { dist } from './hand-reading.ts';
import { regions, worth, type Box, type Settled } from './hand-space.ts';
import { device, handStage, setHand, type Placed } from './hand-stage.ts';
import { actionButton, button, el } from '../ui/components.ts';

export type Way = 'portrait' | 'landscape';
const wayOf = (b: { width: number; height: number }): Way => b.width > b.height ? 'landscape' : 'portrait';
interface Draft { placed: Placed; fit: Fit; changed: boolean; adjusted: boolean; space: string }

/**
 * Resting a hand again, from any screen with fingering pads. It never sends a fingering anywhere, so nothing can be
 * scored, and the activity underneath stays as it was.
 */
export function moveHand(chart: HandChart, options: {
  home: HTMLElement;
  /** Before the first round with this instrument: the ways on are Play and Skip. */
  first?: boolean;
  /** The space the activity really has, once it has laid out this way up. */
  bounds(): Bounds | undefined;
  /** What the student is using now. */
  current(b: Bounds): Fit;
  /** Back to automatic for this way up. */
  forget(way: Way): void;
  /** Another hand is placed after this one, so the way on is Next. */
  more?: boolean;
  /** `kept` is false after Cancel or Skip. */
  finish(kept: boolean): void;
}) {
  const noun = chart.control === 'finger' ? 'pads' : 'valves', { first = false } = options, doneLabel = options.more ? 'Next' : first ? 'Play' : 'Done';
  const drafts = new Map<Way, Draft>();
  let held: string[] = [], closed = false, refused = false, moved = false;
  const bounds = () => {
    const live = options.bounds();
    return live && live.width === innerWidth && wayOf(live) === wayOf(device()) ? live : openBounds(device());
  };

  const actions = el('div'), panel = el('div'); panel.hidden = true;
  const adjust = button('Adjust', () => { panel.hidden = false; stage.draw(); panel.querySelector('button')!.focus({ preventScroll: true }); });
  adjust.setAttribute('aria-label', 'Adjust size and spacing');
  actions.append(actionButton('cta', doneLabel, () => close(true)), adjust);

  // ---- For anyone who cannot rest every finger, or wants another size.
  const sides = el('div', 'hand-options'), order = el('div', 'hand-options'), ends = el('div', 'hand-options'), message = el('p'); message.setAttribute('role', 'status');
  const edges = (['left', 'bottom', 'right'] as const).map(edge => {
    const control = button(edge[0]!.toUpperCase() + edge.slice(1), () => change({ edge, from: undefined, shape: undefined, fullEdge: false }));
    sides.append(control); return { edge, control };
  });
  sides.setAttribute('role', 'group'); sides.setAttribute('aria-label', `Side for your ${noun}`);
  const reverse = button('Reverse order', () => { const { flip, shape } = draft().fit; change({ flip: !flip, shape: shape?.map(([x, y]) => [-x, -y]) }); });
  order.append(reverse, button('Reset to automatic', () => stage.placeForMe()));
  const sliders = ([['size', 'Target size', 48, 124], ['pitch', 'Finger spacing', 48, 165], ['reach', 'Nearest center', 34, 0], ['along', 'Along edge', 0, 100]] as const).map(([field, label, min, max]) => {
    const row = el('label'), caption = el('span'), slider = el('input');
    slider.type = 'range'; slider.min = String(min); slider.step = '0.5';
    slider.addEventListener('input', () => change({ [field]: slider.valueAsNumber }));
    row.append(caption, slider);
    return { row, sync(fit: Fit) {
      slider.max = String(max || Math.max(innerWidth, innerHeight)); slider.value = String(fit[field]);
      caption.textContent = `${label} · ${Math.round(fit[field])}${field === 'along' ? '%' : ' px'}`;
    } };
  });
  ends.append(actionButton('cta', doneLabel, () => close(true)), button('Back', () => shut()));
  panel.append(el('h3', '', 'Adjust'), sides, order, ...sliders.map(slider => slider.row), message, ends);
  function shut() { panel.hidden = true; stage.draw(); adjust.focus({ preventScroll: true }); }
  const draft = () => drafts.get(wayOf(device()))!;
  function change(next: Partial<Fit>) {
    const now = draft(), b = bounds(), fit: Fit = { ...now.fit, ...next }, spot = place(chart, b, fit);
    if (!spot) { sync(); message.textContent = 'There is no room for that here. Try another side or smaller spacing.'; return; }
    // Another side is no longer where the hand rested.
    const placed = next.edge ? setHand(chart, next.edge, spot.points) : now.placed;
    drafts.set(wayOf(b), { placed, fit, changed: true, adjusted: true, space: JSON.stringify(b) }); refused = false;
    if (placed === now.placed) stage.refit(); else stage.show(placed);
    message.textContent = place(chart, b, fit)!.changes.join(' ');
  }
  function sync() {
    const { fit } = draft();
    for (const { edge, control } of edges) control.setAttribute('aria-pressed', String(edge === fit.edge));
    reverse.setAttribute('aria-pressed', String(fit.flip));
    for (const slider of sliders) slider.sync(fit);
  }

  function layout(placed: Placed, box: Box): Settled {
    const b = bounds(), way = wayOf(b), now = drafts.get(way), rested = placed.how === 'rested' || placed.how === 'tapped', space = JSON.stringify(b);
    // The activity may lay itself out again behind this screen. The same fingertips are then measured in its new space.
    if (now?.placed !== placed || rested && !now.adjusted && now.space !== space) {
      const points = placed.points.map(({ x, y }): [number, number] => [x, y]);
      const fit = rested ? newHand(chart, b, { edge: placed.hand.edge, points }) : placed.how === 'auto' ? automatic(chart, b) : now?.fit ?? options.current(b);
      drafts.set(way, fit ? { placed, fit, changed: placed.how !== 'set', adjusted: false, space } : { placed, fit: now?.fit ?? options.current(b), changed: !!now?.changed, adjusted: true, space });
      refused = !fit; message.textContent = '';
    }
    let { fit } = drafts.get(way)!, spot = place(chart, b, fit);
    if (!spot) { fit = automatic(chart, b); spot = place(chart, b, fit) ?? place(chart, b, { ...fit, edge: fit.edge === 'bottom' ? 'right' : 'bottom' }); }
    const { size, points } = spot ?? { size: 48, points: placed.points.map(({ x, y }): [number, number] => [x, y]) }, ps = points.map(([x, y]) => ({ x, y }));
    const region = regions(ps, size, placed.hand.f, box).sort((a, c) => worth(c) - worth(a))[0]!;
    sync();
    const shifts = ps.map((p, i) => rested && !refused && !drafts.get(way)!.adjusted && dist(p, placed.points[i]!) > 6);
    moved = shifts.some(Boolean);
    return { points: ps, size, region, moved: shifts };
  }

  const stage = handStage(chart, {
    label: first ? 'Rest your hand' : 'Fit my hand', heading: first ? 'Rest your hand' : 'Fit my hand',
    leave: first ? { label: 'Skip', resting: true, go: () => { markHandStep(chart); close(false); } } : { label: 'Cancel', go: () => close(false) }, actions, panel, layout,
    current() {
      const b = bounds(), now = drafts.get(wayOf(b));
      if (now) return now.placed;
      const fit = options.current(b), spot = place(chart, b, fit) ?? place(chart, b, automatic(chart, b));
      return setHand(chart, fit.edge as Edge, spot?.points ?? chart.fingers.map((_, i) => [innerWidth / 2 + i * 60 - 90, innerHeight - 60]));
    },
    visible() {}, placed() { if (refused) stage.remark(`No room there. Your ${noun} stayed where they were.`); },
    change(code) { const { fingers } = parseFingering(code); held = chart.fingers.filter(finger => fingers[finger.position].length).map(finger => finger.label); stage.draw(); },
    view() {
      const keys = stage.placed?.how === 'rested' || stage.placed?.how === 'tapped' ? '' : ` Press ${chart.fingers.map(finger => finger.key.toUpperCase()).join(', ')} or click.`;
      const here = moved ? `Your ${noun} moved to leave room for the music. They play right here.` : '';
      // How Open works in a round: a held answer lets go. Nothing to press.
      const start = first ? 'Hold each answer until the next note. Lift your fingers to play Open.' : 'Nothing is scored here.';
      return { text: `${options.more ? '1 of 2 · ' : ''}Try your ${noun}.`, held, swap: true, hint: `${[here, first || !moved ? start : ''].filter(Boolean).join(' ')}${device().touch ? '' : keys}` };
    },
    back() { if (panel.hidden) return false; shut(); return true; },
  });
  /** The newest hand wins. Cancel leaves everything as it was. */
  function save() {
    for (const [way, { placed, fit, changed, adjusted }] of drafts) if (changed) {
      const b = { width: placed.width, height: placed.height, touch: device().touch };
      if (placed.how === 'auto' && !adjusted) { saveFit(chart, b); options.forget(way); }
      else saveFit(chart, b, fit);
    }
  }
  function close(keep: boolean, tell = true) {
    if (closed) return;
    closed = true; if (keep) { save(); if (first ? tell : drafts.size) markHandStep(chart, device().touch ? [...drafts.keys()] : undefined); }
    stage.dispose(); if (tell) options.finish(keep);
  }
  options.home.append(stage.node); stage.start();
  return { close, refit() { if (!closed && stage.placed) stage.refit(); } };
}
