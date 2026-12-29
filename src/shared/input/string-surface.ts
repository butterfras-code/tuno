import { actionButton, button, el } from '../ui/components.ts';
import { markHandControl } from './hand-icon.ts';
import { device } from './hand-stage.ts';
import { markHandStep, openBounds, type Bounds, type Point } from './hand-geometry.ts';
import type { HandChart } from './fingering-layout.ts';
import { defaultGrip, measureStringHand, readGrip, saveGrip, stringLayout, type StringGrip } from './string-geometry.ts';
import { stringInput } from './string-input.ts';

type Surface = ReturnType<typeof stringInput>;
type Layout = NonNullable<ReturnType<typeof stringLayout>>;

function paint(surface: Surface, g: Layout) {
  const { node, stops, strings, actions } = surface;
  node.dataset.docked = g.edge;
  node.toggleAttribute('data-high-grip', g.edge === 'right');
  function position(pad: HTMLElement, [x, y]: Point, size: number) {
    pad.style.left = x - size / 2 + 'px';
    pad.style.top = y - size / 2 + 'px';
    pad.style.width = pad.style.height = size + 'px';
  }
  stops.querySelectorAll('button').forEach(pad => position(pad, g.stop(pad.dataset.placement!), g.fingers.size));
  strings.querySelectorAll('button').forEach((pad, i) => position(pad, g.attack(i), g.strings.size));
  for (const [key, value] of Object.entries(g.actions)) actions.style.setProperty(key, value + 'px');
}

/** One playing surface for Practice, games and the unscored lesson. */
export function stringSurface(chart: HandChart, submit: Parameters<typeof stringInput>[1], fit: () => void, released: () => void) {
  const input = stringInput(chart, submit, released);
  const move = button('Fit my hand', fit);
  move.className = 'ui-control control--icon move-hand';
  markHandControl(move);
  move.addEventListener('pointerdown', input.reset);
  input.actions.prepend(el('p', 'string-tip', 'Hold a finger, then tap a string. Tap a string alone for open.'));
  input.actions.append(move);
  let bounds: Bounds | undefined, layout: Layout | undefined;
  return {
    input, move, get bounds() { return bounds; },
    dock(b?: Bounds) {
      if (b && input.contact && layout) return layout;
      bounds = b;
      layout = b && stringLayout(b, readGrip(chart, b), chart.placements);
      if (layout) paint(input, layout);
      else {
        input.node.removeAttribute('data-docked');
        input.node.removeAttribute('data-high-grip');
      }
      return layout;
    },
  };
}

/** A separate, silent preview. Both stages are drafts until Done. */
export function fitStrings(chart: HandChart, options: {
  home: HTMLElement;
  first: boolean;
  bounds(): Bounds | undefined;
  finish(): void;
}) {
  const dialog = el('dialog', 'string-fit ui-controls');
  dialog.setAttribute('aria-label', 'Fit my hand');
  const heading = el('h2'), hint = el('p'), form = el('div', 'string-adjust'), controls = el('div', 'string-fit-actions');
  heading.tabIndex = -1;
  const preview = stringInput(chart, () => {});
  preview.actions.hidden = true;
  // The preview is a handle for the sliders, never a second input listener.
  preview.node.setAttribute('aria-hidden', 'true');
  preview.node.querySelectorAll('button').forEach(pad => { pad.tabIndex = -1; pad.disabled = false; });
  const drafts = new Map<string, { b: Bounds; grip: StringGrip }>();
  let hand: keyof StringGrip = 'fingers', closed = false;
  const bounds = () => {
    const b = options.bounds();
    return b && b.width === innerWidth ? b : openBounds(device());
  };
  function draft() {
    const b = bounds(), id = b.width > b.height ? 'landscape' : 'portrait';
    const grip = drafts.get(id)?.grip ?? readGrip(chart, b);
    drafts.set(id, { b, grip });
    return grip;
  }
  const sliders = ([['size', 'Pad size', 48, 96], ['pitch', 'Spacing', 52, 124],
    ['along', 'Position', 0, 100], ['reach', 'Edge gap', 8, 90]] as const).map(([key, label, min, max]) => {
    const field = el('label'), caption = el('span', '', label), slider = el('input'), value = el('output');
    slider.type = 'range'; slider.min = String(min); slider.max = String(max);
    slider.setAttribute('aria-label', label);
    slider.addEventListener('input', () => change({ [key]: slider.valueAsNumber }));
    field.append(caption, slider, value); form.append(field);
    return { key, slider, value };
  });
  function ordinary(text: string, run: () => void) {
    const control = button(text, run); control.className = 'ui-control'; return control;
  }
  const back = ordinary('Back', () => step('fingers'));
  const reset = ordinary('Reset', () => { draft()[hand] = defaultGrip(bounds())[hand]; step(hand); });
  const leave = ordinary(options.first ? 'Skip' : 'Cancel', () => close(false));
  const next = actionButton('cta', 'Next', () => hand === 'fingers' ? step('strings') : close(true));
  controls.append(leave, back, reset, next);
  const fine = el('details'), summary = el('summary', '', 'Fine tune');
  fine.append(summary, form);
  const status = el('p','string-fit-status');
  status.setAttribute('role','status');
  const guide = el('div','string-print');
  guide.setAttribute('aria-hidden','true');
  const tips = Array.from({length:4}, () => el('span','string-tip-guide'));
  guide.append(...tips);
  const editor = el('div', 'string-editor');
  editor.append(heading, hint, status, fine, controls); dialog.append(editor, preview.node, guide);
  const taps: Point[] = [];
  const active = new Set<number>();
  function clearPrint() {
    taps.length = 0;
    active.clear();
    status.textContent = '';
    guide.replaceChildren(...tips);
  }
  function change(values: Partial<StringGrip['fingers']>) {
    const grip = draft();
    clearPrint();
    grip[hand] = { ...grip[hand], ...values };
    if (values.along !== undefined) delete grip[hand].at;
    refit();
  }
  function refit() {
    if (closed) return;
    const grip = draft(), g = stringLayout(bounds(), grip, chart.placements);
    if (g) {
      paint(preview, g);
      const fingers = hand === 'fingers', b = bounds();
      const fitted = !!grip[hand].shape || fine.open;
      dialog.toggleAttribute('data-preview', fitted);
      guide.hidden = fitted && !taps.length;
      editor.style.right = g.edge === 'right' ? g.depth + 'px' : !fitted && fingers ? '84px' : '0';
      editor.style.bottom = g.edge === 'right' ? '0' : fitted ? g.depth + 'px' : fingers ? '0' : '114px';
      tips.forEach((tip, i) => {
        const [x,y] = fingers ? g.stop(String(i+1)) : g.attack(i);
        tip.style.left = (fingers ? b.width-b.safe.right-36 : x)+'px';
        tip.style.top = (fingers ? y : b.height-b.safe.bottom-38)+'px';
        tip.textContent = fingers ? String(i+1) : chart.strings![i]!;
      });
    }
    for (const { key, slider, value } of sliders) {
      slider.value = String(grip[hand][key]);
      const actual = g && key !== 'along' ? Math.round(g[hand][key]) : slider.value;
      value.value = actual + (key === 'along' ? '%' : ' px');
      slider.setAttribute('aria-valuetext', value.value);
    }
  }
  function step(which: keyof StringGrip) {
    clearPrint(); hand = which; fine.open = false;
    const fingers = hand === 'fingers';
    dialog.dataset.step = hand;
    heading.textContent = fingers ? '1 of 2 · Fit your fingers' : '2 of 2 · Fit your strings';
    hint.textContent = fingers ? 'Hold your phone like a fingerboard. Tap four left fingertips along the right edge, index at the top.' :
      'Tap four right fingertips along the bottom edge, index on the left.';
    status.textContent = 'Tap together or one at a time.';
    next.textContent = fingers ? 'Next' : options.first ? 'Play' : 'Done';
    back.hidden = fingers;
    refit(); heading.focus({ preventScroll: true }); editor.scrollTop = 0;
  }

  fine.addEventListener('toggle', refit);
  // Collect a chord or four separate taps. Wait for the last lift so an
  // interrupted gesture never saves a partial print or presses a button.
  dialog.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (e.target as Element).closest('.string-editor :is(button,details)')) return;
    const fingers = hand === 'fingers';
    if (fingers ? e.clientX < innerWidth - 170 : e.clientY < innerHeight - 150) return;
    e.preventDefault(); e.stopPropagation();
    if (taps.length >= 4) return;
    if (e.isTrusted) dialog.setPointerCapture(e.pointerId);
    active.add(e.pointerId);
    const point: Point = [e.clientX,e.clientY];
    taps.push(point);
    const mark = el('i');
    mark.style.left = point[0]+'px'; mark.style.top = point[1]+'px';
    guide.hidden = false; guide.append(mark);
    status.textContent = taps.length + ' of 4 fingertips';
  }, true);
  dialog.onpointerup = e => {
    if (!active.delete(e.pointerId) || active.size || taps.length !== 4) return;
    const fit = measureStringHand(bounds(), hand, taps);
    clearPrint();
    if (fit) { draft()[hand] = fit; fine.open = false; }
    refit();
    status.textContent = fit ? 'Fitted. Tap four again to retry.' : 'Spread your fingers a little and try again.';
  };
  function interrupt() {
    if (!taps.length) return;
    clearPrint(); refit();
    status.textContent = 'Try all four fingers again.';
  }
  dialog.onpointercancel = dialog.onlostpointercapture = e => { if (active.has(e.pointerId)) interrupt(); };
  window.addEventListener('blur', interrupt);

  function close(keep: boolean, tell = true) {
    if (closed) return;
    closed = true;
    if (keep) for (const { b, grip } of drafts.values()) saveGrip(chart, b, grip);
    if (keep || options.first && tell) markHandStep(chart, [...drafts.keys()]);
    window.removeEventListener('blur', interrupt);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', isolate, true);
    window.removeEventListener('keyup', isolate, true);
    preview.dispose(); dialog.close(); dialog.remove();
    if (tell) options.finish();
  }
  function resize() { interrupt(); refit(); }
  function isolate(e: KeyboardEvent) { e.stopPropagation(); }
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', isolate, true);
  window.addEventListener('keyup', isolate, true);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(false); });
  options.home.append(dialog); dialog.showModal(); step('fingers');
  return { close, refit };
}
