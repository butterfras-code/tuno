import { actionButton, button, el } from '../ui/components.ts';
import { markHandControl } from './hand-icon.ts';
import { device } from './hand-stage.ts';
import { markHandStep, openBounds, type Bounds, type Point } from './hand-geometry.ts';
import type { HandChart } from './fingering-layout.ts';
import { defaultGrip, readGrip, saveGrip, stringLayout, type StringGrip } from './string-geometry.ts';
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
      layout = b && stringLayout(b, readGrip(chart, b));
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
  const reset = ordinary('Reset', () => change(defaultGrip(bounds())[hand]));
  const leave = ordinary(options.first ? 'Skip' : 'Cancel', () => close(false));
  const next = actionButton('cta', 'Next', () => hand === 'fingers' ? step('strings') : close(true));
  controls.append(leave, back, reset, next);
  const editor = el('div', 'string-editor');
  editor.append(heading, hint, form, controls); dialog.append(editor, preview.node);
  function change(values: Partial<StringGrip['fingers']>) {
    const grip = draft();
    grip[hand] = { ...grip[hand], ...values };
    refit();
  }
  function refit() {
    if (closed) return;
    const grip = draft(), g = stringLayout(bounds(), grip);
    if (g) {
      paint(preview, g);
      editor.style.right = g.edge === 'right' ? g.depth + 'px' : '0';
      editor.style.bottom = g.edge === 'bottom' ? g.depth + 'px' : '0';
    }
    for (const { key, slider, value } of sliders) {
      slider.value = String(grip[hand][key]);
      const actual = g && key !== 'along' ? Math.round(g[hand][key]) : slider.value;
      value.value = actual + (key === 'along' ? '%' : ' px');
      slider.setAttribute('aria-valuetext', value.value);
    }
  }
  function step(which: keyof StringGrip) {
    drag = undefined; hand = which;
    const fingers = hand === 'fingers';
    dialog.dataset.step = hand;
    heading.textContent = fingers ? '1 of 2 · Fit your fingers' : '2 of 2 · Fit your strings';
    hint.textContent = fingers ? 'Drag the finger pads to your left hand. Keep 1 under your index finger.' :
      'Drag the strings where your right hand can tap. Tap a string alone for open.';
    next.textContent = fingers ? 'Next' : options.first ? 'Play' : 'Done';
    back.hidden = fingers;
    refit(); heading.focus({ preventScroll: true }); editor.scrollTop = 0;
  }

  // Drag the row as a unit. This preserves clearance for every neighboring
  // low/high placement even when the student rests a second finger.
  let drag: { id: number; x: number; y: number; travel: number; along: number; reach: number } | undefined;
  preview.node.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (drag || e.button !== 0) return;
    preview.node.setPointerCapture(e.pointerId);
    const grip = draft(), g = stringLayout(bounds(), grip);
    if (!g) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: g[hand].travel, along: grip[hand].along, reach: grip[hand].reach };
  }, true);
  preview.node.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, fingers = hand === 'fingers';
    const shift = drag.travel ? (fingers ? dy : dx) * 100 / drag.travel : 0;
    change({ along: Math.round(Math.max(0, Math.min(100, drag.along + shift))),
      reach: Math.round(Math.max(8, Math.min(90, drag.reach - (fingers ? dx : dy)))) });
  });
  preview.node.addEventListener('lostpointercapture', e => { if (drag?.id === e.pointerId) drag = undefined; });

  function close(keep: boolean, tell = true) {
    if (closed) return;
    closed = true;
    if (keep) for (const { b, grip } of drafts.values()) saveGrip(chart, b, grip);
    if (keep || options.first && tell) markHandStep(chart, [...drafts.keys()]);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', isolate, true);
    window.removeEventListener('keyup', isolate, true);
    preview.dispose(); dialog.close(); dialog.remove();
    if (tell) options.finish();
  }
  function resize() { drag = undefined; refit(); }
  function isolate(e: KeyboardEvent) { e.stopPropagation(); }
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', isolate, true);
  window.addEventListener('keyup', isolate, true);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(false); });
  options.home.append(dialog); dialog.showModal(); step('fingers');
  return { close, refit };
}
