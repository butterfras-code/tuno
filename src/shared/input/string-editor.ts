import { actionButton, button, el } from '../ui/components.ts';
import type { HandChart } from './fingering-layout.ts';
import { markHandStep, openBounds, type Bounds, type Point } from './hand-geometry.ts';
import { PALM_PX } from './hand-sensor.ts';
import { device } from './hand-stage.ts';
import { adjustStringHand, defaultGrip, measureStringHand, readGrip, saveGrip, stringLayout, type StringGrip } from './string-geometry.ts';
import { stringInput } from './string-input.ts';
import { paint } from './string-paint.ts';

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
  preview.node.inert = true;
  const drafts = new Map<string, { b: Bounds; grip: StringGrip }>();
  let hand: keyof StringGrip = 'fingers', closed = false;
  const bounds = () => {
    const b = options.bounds();
    return b && b.width === innerWidth && b.height === innerHeight ? b : openBounds(device());
  };
  function draft() {
    const b = bounds(), id = b.width > b.height ? 'landscape' : 'portrait';
    const grip = drafts.get(id)?.grip ?? readGrip(chart, b);
    drafts.set(id, { b, grip });
    return grip;
  }
  const sliders = ([['size', 'Pad size', 48, 96], ['pitch', 'Spacing', 52, 124],
    ['along', 'Position', 0, 100], ['reach', 'Edge gap', 8, 90]] as const).map(([key, label, min, max]) => {
    const field = el('label'), caption = el('span'), slider = el('input'), value = el('output');
    slider.type = 'range';
    slider.addEventListener('input', () => change({ [key]: slider.valueAsNumber }));
    field.append(caption, slider, value); form.append(field);
    return { key, label, min, max, caption, slider, value };
  });
  function ordinary(text: string, run: () => void) {
    const control = button(text, run); control.className = 'ui-control'; return control;
  }
  const back = ordinary('Back', () => step('fingers'));
  const reset = ordinary('Reset', () => { draft()[hand] = defaultGrip(bounds())[hand]; step(hand); });
  const leave = ordinary(options.first ? 'Skip' : 'Cancel', () => close(false));
  const next = actionButton('cta', 'Next', () => hand === 'fingers' ? step('strings') : close(true));
  const fine = el('details'), summary = el('summary', 'ui-control', '•••');
  summary.title = 'Adjust hand placement';
  summary.setAttribute('aria-label',summary.title);
  fine.append(summary, form);
  controls.append(leave, fine, next);
  const reverse = ordinary('Reverse order', () => change({ flip: !draft()[hand].flip }));
  const adjustments = el('div','string-adjust-actions');
  adjustments.append(reverse, reset);
  form.prepend(adjustments);
  const status = el('p','string-fit-status'), adjustment = el('p','string-fit-adjustment');
  status.setAttribute('role','status');
  adjustment.setAttribute('role','status');
  const guide = el('div','string-print');
  guide.setAttribute('aria-hidden','true');
  const editor = el('div', 'string-editor');
  const offer = el('p','string-invert'), question = el('span');
  let timeout = 0;
  const invert = button('Reverse order', () => {
    change({ flip: !draft()[hand].flip });
    showOffer(invert.textContent !== 'Undo');
  });
  invert.className = 'string-reverse';
  offer.append(question, invert);
  offer.hidden = true;
  function hideOffer() {
    clearTimeout(timeout);
    offer.hidden = true;
  }
  function showOffer(reversed = false) {
    question.textContent = reversed ? 'Order reversed. ' : 'Fingers backwards? ';
    invert.textContent = reversed ? 'Undo' : 'Reverse order';
    offer.hidden = false;
    clearTimeout(timeout);
    timeout = window.setTimeout(() => {
      if (document.activeElement !== invert) hideOffer();
    }, 8000);
  }
  invert.onblur = () => { if (!offer.matches(':hover')) hideOffer(); };
  editor.append(heading, hint, status, offer, adjustment);
  dialog.append(controls, editor, preview.node, guide);

  const taps: Point[] = [];
  const active = new Set<number>();
  let candidate: StringGrip[typeof hand] | undefined;
  function clearPrint() {
    taps.length = 0;
    candidate = undefined;
    active.clear();
    guide.replaceChildren();
    dialog.removeAttribute('data-capturing');
    next.disabled = false;
  }
  function change(values: Partial<StringGrip['fingers']>) {
    const grip = draft();
    clearPrint();
    grip[hand] = adjustStringHand(bounds(), hand, grip[hand], values);
    status.textContent = 'Tap four fingertips to try another position.';
    refit();
  }
  function refit() {
    if (closed) return;
    const b = bounds(), saved = draft();
    const grip = candidate ? { ...saved, [hand]: candidate } : saved;
    const fit = grip[hand], g = stringLayout(b, grip);
    const measured = !!fit.points;
    const fitted = measured || !!fit.shape;
    reverse.hidden = !fitted || taps.length > 0;
    reverse.setAttribute('aria-pressed', String(fit.flip));
    const visible = fitted || fine.open || hand === 'strings';
    dialog.toggleAttribute('data-preview', visible);
    dialog.toggleAttribute('data-show-strings', hand === 'strings' && (fitted || fine.open));
    if (!g) {
      editor.removeAttribute('style');
      form.removeAttribute('style');
      preview.node.removeAttribute('data-docked');
      adjustment.textContent = 'A little more screen space is needed to preview both hands.';
    } else {
      paint(preview, g);
      // The toolbar uses the space normally occupied by navigation. Everything
      // else follows the same clear rectangle as the music, including the sliders.
      const area = visible ? g.reading : undefined;
      const left = area?.left ?? b.safe.left;
      const top = Math.max(controls.getBoundingClientRect().bottom, area?.top ?? 0);
      const width = area?.width ?? b.width-left-(!visible ? b.safe.right : g.edge === 'right' ? g.depth : g.rightInset);
      const bottom = area ? g.actions.top+g.actions.height : b.height-(visible && g.edge === 'bottom' ? g.depth : b.safe.bottom);
      for (const panel of [editor, form]) {
        panel.style.left = left + 'px';
        panel.style.right = b.width-left-width + 'px';
        panel.style.top = top + 'px';
        panel.style.bottom = b.height-bottom + 'px';
      }
      adjustment.textContent = fitted ? g.adjustment ?? '' : '';
    }
    for (const { key, label, min, max, caption, slider, value } of sliders) {
      const axis = measured && (key === 'along' || key === 'reach');
      caption.textContent = axis ? key === 'along' ? 'Across' : 'Down' : label;
      slider.setAttribute('aria-label',caption.textContent);
      slider.min = String(axis ? 0 : min);
      slider.max = String(axis ? 100 : max);
      slider.value = String(Math.round(fit[key]));
      const actual = g && key !== 'along' && !axis ? Math.round(g[hand][key]) : slider.value;
      value.value = actual + (axis || key === 'along' ? '%' : ' px');
      slider.setAttribute('aria-valuetext', value.value);
    }
  }
  function step(which: keyof StringGrip) {
    hideOffer(); clearPrint(); hand = which; fine.open = false;
    const fingers = hand === 'fingers';
    dialog.dataset.step = hand;
    heading.textContent = fingers ? '1 of 2 · Left hand' : '2 of 2 · Right hand';
    hint.hidden = false;
    hint.textContent = fingers ? "Place your left fingertips where you'd like to finger the notes." :
      "Place your right fingertips where you'd like to pluck the strings.";
    status.textContent = 'Four fingers, together or one at a time.';
    next.textContent = fingers ? 'Next' : options.first ? 'Play' : 'Done';
    // Only the current way back and the next step occupy the playing area.
    if (fingers) {
      back.remove();
      controls.prepend(leave);
    } else {
      controls.prepend(back);
      adjustments.append(leave);
    }
    refit(); heading.focus({ preventScroll: true }); editor.scrollTop = 0;
  }

  fine.addEventListener('toggle', () => { if (fine.open) hideOffer(); refit(); });
  // The text is part of the usable surface. Only the toolbar and its open
  // controls consume taps. Wait for the final lift before replacing a fit.
  dialog.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (e.target as Element).closest('.string-fit-actions, .string-editor button')) return;
    e.preventDefault(); e.stopPropagation();
    if (e.pointerType === 'touch' && Math.max(e.width,e.height) >= PALM_PX) return;
    if (taps.length >= 4) return interrupt();
    if (e.isTrusted) dialog.setPointerCapture(e.pointerId);
    if (fine.open) fine.open = false;
    hideOffer();
    active.add(e.pointerId);
    taps.push([e.clientX,e.clientY]);
    const mark = el('i');
    mark.style.left = e.clientX+'px'; mark.style.top = e.clientY+'px';
    guide.append(mark);
    next.disabled = true;
    reverse.hidden = true;
    dialog.setAttribute('data-capturing','');
    status.textContent = taps.length + ' of 4 fingertips';
    // Show the fit as soon as all four land. A cancelled chord leaves the
    // previous draft unchanged, even if the other three fingers have lifted.
    if (taps.length === 4) {
      candidate = measureStringHand(bounds(), hand, taps);
      if (candidate) {
        guide.replaceChildren();
        dialog.removeAttribute('data-capturing');
        refit();
      }
    }
  }, true);
  dialog.onpointerup = e => {
    if (!active.delete(e.pointerId) || active.size || taps.length !== 4) return;
    const fit = candidate;
    clearPrint();
    if (fit) draft()[hand] = fit;
    refit();
    hint.hidden = !!fit;
    if (fit) showOffer();
    status.textContent = fit ? 'Fitted. Tap four again to move them.' : 'Spread your fingers a little and try again.';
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
    closed = true; hideOffer();
    if (keep) for (const { b, grip } of drafts.values()) saveGrip(chart, b, grip);
    if (keep || options.first && tell) markHandStep(chart, [...drafts.keys()]);
    window.removeEventListener('blur', interrupt);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', isolate, true);
    window.removeEventListener('keyup', isolate, true);
    preview.dispose(); dialog.close(); dialog.remove();
    if (tell) options.finish();
  }
  function resize() {
    interrupt();
    status.textContent = 'Check both hands after resizing.';
    refit();
  }
  function isolate(e: KeyboardEvent) { e.stopPropagation(); }
  window.addEventListener('resize', resize);
  window.addEventListener('keydown', isolate, true);
  window.addEventListener('keyup', isolate, true);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(false); });
  options.home.append(dialog); dialog.showModal(); step('fingers');
  return { close, refit };
}
