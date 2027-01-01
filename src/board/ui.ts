import { actionButton, button, el, field } from '../shared/ui/components.ts';
export { actionButton, el };
export type View = {
  body: HTMLElement;
  changed: () => void;
  controls: HTMLElement;
  edit: (
    label: string,
    ...fields: HTMLElement[]
  ) => { append: (...items: HTMLElement[]) => void; close: () => void };
  onHide?: () => void;
  /** The widget changed what full screen means for it. */
  reshaped?: () => void;
  /** Opens this widget as its own enlarge button does. */
  enlarge?: () => void;
  dispose: (fn: () => void) => void;
};
const paths = {
  more: 'M11 5a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0 M11 19a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  zoom: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6M7 10h6M10 7v6',
  plus: 'M12 4v16M4 12h16',
  boards: 'M3 4h18v16H3z M3 11h18 M11 11v9',
  announcement: 'M3 9h4l13-6v18L7 15H3z M7 9v6l2 6H6l-2-6',
  timer: 'M9 2h6 M12 2v3 M19 5l-2 2 M12 9v5l3 2 M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  metronome: 'M3 21 9 3h5l6 18z M7 17h9 M11 17 21 4 M17 7l3 2',
  tuner: 'M7 2v8a5 5 0 0 0 10 0V2 M12 15v7 M10 22h4 M5 3h4 M15 3h4',
  picker: 'M3 7h3c5 0 6 10 11 10h4l-3-3 M18 20l3-3 M3 17h3l3-2 M15 8l2-1h4l-3-3 M18 10l3-3',
  whiteboard: 'M4 19 5 14 17 2l5 5-12 12-6 1z M14 5l5 5 M13 21h9',
  classroom: 'M3 4h18v12H3z M12 16v5 M7 21h10 M7 8h10 M7 12h6',
  qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4 M14 19v2h2 M21 14h.1',
  ticket: 'M3 6h18v3.5a2.5 2.5 0 0 0 0 5V18H3v-3.5a2.5 2.5 0 0 0 0-5z M14 8v1.5 M14 11.2v1.6 M14 14.5V16',
  backdrop: 'M7 5h14v13 M17 19H3V6 M3 3l18 18',
  noise: 'M3 10v4 M7 7v10 M11 3v18 M15 8v8 M19 5v14 M22.5 10.5v3',
  edit: 'M4 20l1-5L16 4l4 4L9 19z M13.5 6.5l4 4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l3 2',
  close: 'M6 6l12 12 M6 18 18 6',
  buddySize: 'M4 4h7M4 4v7M4 4l16 16M20 20v-7M20 20h-7',
  resize: 'M7 20 20 7 M14 20l6-6',
  expand: 'M4 10V4h6 M14 4h6v6 M20 14v6h-6 M10 20H4v-6',
  shrink: 'M10 4v6H4 M20 10h-6V4 M14 20v-6h6 M4 14h6v6',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 3 4 0 M12 2v1',
  silent: 'M3 3l18 18 M7 7q-1 1-1 3v3l-2 4h13 M10 20q2 3 4 0 M10 4q8-2 8 6v3',
  bold: 'M6 4h7a4 4 0 0 1 0 8H6z M6 12h8a4 4 0 0 1 0 8H6z',
  italic: 'M10 4h9 M5 20h9 M9 20l6-16',
  center: 'M3 5h18 M6 10h12 M3 15h18 M6 20h12',
  left: 'M3 5h18 M3 10h12 M3 15h18 M3 20h12',
  right: 'M3 5h18 M9 10h12 M3 15h18 M9 20h12',
  sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 4q7 8 0 16',
  quiet: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6 M22 9l-6 6',
  copy: 'M9 8h12v13H9z M15 8V3H3v13h6',
  check: 'M4 13l5 5L20 6',
  text: 'M2 19 8 5l6 14 M4 14.5h8 M22 12v7 M22 15.5a3.3 3.5 0 1 1-6.6 0 3.3 3.5 0 1 1 6.6 0',
  heading: 'M5 4v16 M19 4v16 M5 12h14',
  number: 'M10 5h11 M10 12h11 M10 19h11 M3 4l2-1v6 M3 15q2.600-2 2.800.300-.300 1.700-2.800 4.700h3',
  list: 'M4 5h.5 M4 12h.5 M4 19h.5 M9 5h12 M9 12h12 M9 19h12',
  repeat: 'M3 10V8q0-3 3-3h13l-3-3 M16 8l3-3 M21 14v2q0 3-3 3H5l3 3 M8 16l-3 3',
  drag: 'M9 6h.5m5.5 0h.5 M9 12h.5m5.5 0h.5 M9 18h.5m5.5 0h.5',
  pin: 'M7 3h10l-1 2v5l3 4v1H5v-1l3-4V5z M12 15v7',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  unlock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3',
  arrange: 'M3 3h11v7H3z M17 3h4v7h-4z M3 13h6v8H3z M12 13h9v8h-9z',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  // One dog treat, then the same treat bursting. The pair has to differ by shape alone.
  celebrate: 'M8.2 12.6L12.6 8.2A3 3 0 1 1 17.6 6.4A3 3 0 1 1 15.8 11.4L11.4 15.8A3 3 0 1 1 6.4 17.6A3 3 0 1 1 8.2 12.6z',
  super: 'M9.2 12.4L12.4 9.2A2.2 2.2 0 1 1 16.1 7.9A2.2 2.2 0 1 1 14.8 11.6L11.6 14.8A2.2 2.2 0 1 1 7.9 16.1A2.2 2.2 0 1 1 9.2 12.4zM6.2 6.2L4.2 4.2M17.8 17.8L19.8 19.8M10.4 3.4L10.2 1.2M3.4 10.4L1.2 10.2M20.6 13.6L22.8 13.8M13.6 20.6L13.8 22.8',
  shapes: 'M3 3h11v11H3z M17 10a6 6 0 1 1-7 7',
  rectangle: 'M2 5h20v14H2z',
  ellipse: 'M22 12a10 7 0 1 1-20 0 10 7 0 1 1 20 0',
  arrow: 'M3 20 20 3M9 3h11v11',
  highlight: 'M4 14 15 3l6 6-11 11z M6 16l-3 4h5l1-1 M14 21h7',
  erase: 'M3 14 14 3l7 7-10 11H9z M9 8l7 7 M10 21h11',
  undo: 'M9 4 3 10l6 6 M4 10h10q7 0 7 10',
  redo: 'M15 4l6 6-6 6 M20 10H10q-7 0-7 10',
  clear: 'M4 6h16 M6 6l1 15h10l1-15 M9 6V3h6v3 M10 10v7 M14 10v7',
};
export type Icon = keyof typeof paths;
export function icon(key: Icon) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[key]);
  svg.append(path);
  return svg;
}
export function sym(label: string, key: Icon, run?: () => void, caption = '') {
  const b = button('', run);
  b.className = 'symbol';
  b.ariaLabel = label;
  b.append(icon(key));
  if (caption) b.append(el('span', '', caption));
  return b;
}
export function doublePress() {
  return matchMedia('(pointer: coarse)').matches ? 'Double-tap' : 'Double-click';
}

export function showPin(grip: HTMLButtonElement, pinned: boolean, action?: string) {
  if (!action && grip.ariaPressed === String(pinned)) return;
  action ??= doublePress();
  const hint = pinned ? 'Pinned. Arrange leaves this here. ' + action + ' to unpin.'
    : 'Drag to move. ' + action + ' to pin.';
  grip.dataset.hint = hint;
  grip.ariaDescription = hint + ' Enter or Space toggles the pin. Arrows move. Shift moves one pixel.' +
    (grip.classList.contains('move') ? ' Alt skips snapping.' : '');
  if (grip.ariaPressed === String(pinned)) return;
  grip.ariaPressed = String(pinned);
  // Buddy handles draw the same path twice for a contrasting outline.
  for (const path of grip.querySelectorAll('path')) path.setAttribute('d', paths[pinned ? 'pin' : 'drag']);
}

export function isDoublePress(last: PointerEvent, up: PointerEvent) {
  return last.pointerType === up.pointerType && up.timeStamp - last.timeStamp <= 400 &&
    Math.hypot(up.clientX - last.clientX, up.clientY - last.clientY) <= (up.pointerType === 'mouse' ? 6 : 22);
}

// The drag handlers report only stationary releases. Never hold up a drag
// waiting for the second press, or count a click synthesized after a drag.
export function pinGrip(grip: HTMLButtonElement, toggle: () => void) {
  let last: PointerEvent | undefined;
  grip.addEventListener('pointerenter', e => showPin(grip, grip.ariaPressed === 'true',
    e.pointerType === 'touch' ? 'Double-tap' : 'Double-click'));
  grip.onclick = e => {
    if (e.detail === 0) {
      last = undefined;
      toggle();
    }
  };
  return (up?: PointerEvent) => {
    if (up && last && isDoublePress(last, up)) {
      last = undefined;
      toggle();
    } else {
      last = up;
      if (up?.pointerType === 'touch') grip.dispatchEvent(new Event('griptap', { bubbles: true }));
    }
  };
}
export function btn(label: string, run: () => void) {
  const b = button(label, run);
  b.className = 'ui-control';
  return b;
}
export function row(...items: HTMLElement[]) {
  const r = el('div', 'b-row');
  r.append(...items);
  return r;
}
export function input(label: string, value: string, maxLength: number) {
  return Object.assign(el('input', 'ui-control'), {
    ariaLabel: label,
    value,
    maxLength,
    autocomplete: 'off',
    spellcheck: false,
  });
}
export function quick<T extends HTMLInputElement | HTMLSelectElement>(label: string, node: T, hint = label) {
  node.className = 'quick';
  node.ariaLabel = label;
  node.dataset.hint = hint;
  return node;
}
export function labeled(label: string, node: HTMLInputElement | HTMLSelectElement) {
  node.className = 'ui-control';
  const f = field(label, node);
  f.className = 'ui-field';
  return f;
}
export function toggle(label: string, checked: boolean, change: (v: boolean) => void) {
  const l = el('label', 'check');
  const c = el('input');
  c.type = 'checkbox';
  c.checked = checked;
  c.onchange = () => change(c.checked);
  l.append(c, label);
  return l;
}
export function dialog(title: string, ...nodes: HTMLElement[]) {
  const d = el('dialog', 'board-dialog ui-controls');
  d.ariaLabel = title;
  d.append(
    row(
      el('h2', '', title),
      sym('Close', 'close', () => d.close()),
    ),
    ...nodes,
  );
  document.body.append(d);
  d.onclose = () => d.remove();
  d.showModal();
  return d;
}
export function confirmAction(title: string, detail: string, label: string, run: () => void) {
  const d = dialog(title, el('p', '', detail));
  const go = btn(label, () => {
    d.close();
    run();
  });
  go.classList.add('control--destructive');
  const cancel = btn('Cancel', () => d.close());
  d.append(row(cancel, go));
  cancel.focus();
}
export function notice(message: string) {
  dialog('Board', el('p', '', message));
}

// A single top-layer hint stays readable above adjacent windows and the dock.
// A single tap on the move handle offers its otherwise hidden gesture.
export function hints(root: HTMLElement) {
  const tip = el('div', 'board-hint');
  tip.popover = 'manual';
  tip.ariaHidden = 'true';
  document.body.append(tip);
  let timer = 0;
  function hide() {
    clearTimeout(timer);
    if (tip.matches(':popover-open')) tip.hidePopover();
  }
  function offer(e: Event) {
    const tap = e.type === 'griptap';
    hide();
    const target = (e.target as Element).closest<HTMLElement>('.symbol,[data-hint],.ink,.thickness');
    if (!target || target.matches(':disabled') || target.closest('dialog')) return;
    timer = window.setTimeout(() => {
      if (!target.isConnected || !target.checkVisibility() || (!tap && !target.matches(':hover,:focus-visible'))) return;
      const label = target.dataset.hint || target.ariaLabel;
      if (!label || (label === target.textContent && target.querySelector('span')?.offsetWidth)) return;
      tip.textContent = label;
      tip.showPopover();
      const r = target.getBoundingClientRect();
      const scale = tip.getBoundingClientRect().width / tip.offsetWidth;
      const x = (r.left + r.width / 2) / scale - tip.offsetWidth / 2;
      tip.style.left = Math.max(4, Math.min(x, innerWidth / scale - tip.offsetWidth - 4)) + 'px';
      tip.style.top =
        (r.top / scale > tip.offsetHeight + 8 ? r.top / scale - tip.offsetHeight - 6 : r.bottom / scale + 6) + 'px';
      if (tap) timer = window.setTimeout(hide, 2200);
    }, tap ? 410 : 350);
  }
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') offer(e);
  });
  root.addEventListener('focusin', (e) => {
    if ((e.target as HTMLElement).matches(':focus-visible')) offer(e);
  });
  root.addEventListener('griptap', offer);
  root.addEventListener('pointerout', e => {
    if (e.pointerType !== 'touch') hide();
  }, true);
  for (const event of ['pointerdown', 'focusout', 'keydown'])
    root.addEventListener(event, hide, true);
  window.addEventListener('resize', hide);
}
