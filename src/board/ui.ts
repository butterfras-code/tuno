import { actionButton, button, el, field } from '../shared/ui/components.ts';
export { actionButton, el };
export type View = {
  body: HTMLElement;
  changed: () => void;
  settings: (label: string, open: () => void) => void;
  dispose: (fn: () => void) => void;
};
const paths = {
  announcement: 'M3 9h4l13-6v18L7 15H3z M7 9v6l2 6H6l-2-6',
  timer: 'M9 2h6 M12 2v3 M19 5l-2 2 M12 9v5l3 2 M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  metronome: 'M3 21 9 3h5l6 18z M7 17h9 M11 17 21 4 M17 7l3 2',
  tuner: 'M7 2v8a5 5 0 0 0 10 0V2 M12 15v7 M10 22h4 M5 3h4 M15 3h4',
  picker: 'M3 7h3c5 0 6 10 11 10h4l-3-3 M18 20l3-3 M3 17h3l3-2 M15 8l2-1h4l-3-3 M18 10l3-3',
  whiteboard: 'M4 19 5 14 17 2l5 5-12 12-6 1z M14 5l5 5 M13 21h9',
  qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4 M14 19v2h2 M21 14h.1',
  close: 'M6 6l12 12 M6 18 18 6',
  resize: 'M7 20 20 7 M14 20l6-6',
  expand: 'M4 10V4h6 M14 4h6v6 M20 14v6h-6 M10 20H4v-6',
  shrink: 'M10 4v6H4 M20 10h-6V4 M14 20v-6h6 M4 14h6v6',
  options: 'M3 7h5m4 0h9 M3 17h9m4 0h5 M8 4h4v6H8z M12 14h4v6h-4z',
  drag: 'M9 6h.5m5.5 0h.5 M9 12h.5m5.5 0h.5 M9 18h.5m5.5 0h.5',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  unlock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0 M12 14v3',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  celebrate: 'M3 21 8 7l9 9z M6 13l5 5 M12 9l1-2q3-1 1-5 M16 12q4-5 6-2 M19 5l2-2 M6 3h.2 M21 16h.2 M11 4h.2',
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
  b.title = b.ariaLabel = label;
  b.append(icon(key));
  if (caption) b.append(el('span', '', caption));
  return b;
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
