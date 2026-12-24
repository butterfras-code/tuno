import QRCode from 'qrcode';
import { editResources } from './resource-editor.ts';
import { destination, embedUrl, maxResources, type Resource, type Resources } from './resource.ts';
import { actionButton, btn, dialog, el, row, sym, type View } from './ui.ts';
import './resources.css';

const glyph = { Website: '↗', Music: '♫', Video: '▶', Slides: '▣', Document: '▤', PDF: 'PDF' };
const name = (r: Resource) => r.title.trim() || new URL(r.url).hostname;
function link(r: Resource, text: string) {
  const a = el('a', '', text);
  a.href = destination(r.url);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.title = 'Open ' + new URL(r.url).hostname + ' in a new tab';
  a.draggable = false;
  return a;
}
function caption(r: Resource) {
  return r.showUrl ? r.display.trim() || r.url : '';
}
function card(r: Resource) {
  const a = link(r, '');
  a.className = 'resource-card';
  const mark = el('span', 'resource-mark', glyph[r.type]);
  mark.ariaHidden = 'true';
  a.append(mark, el('strong', '', name(r)), el('small', '', r.description), el('small', '', caption(r)));
  return a;
}
function render(host: HTMLElement, r: Resource, mode: Exclude<Resources['mode'], 'Collection'>) {
  host.replaceChildren();
  if (mode === 'QR code') {
    const a = link(r, name(r));
    a.className = 'qr-label';
    if (caption(r)) a.append(el('small', '', caption(r)));
    const canvas = el('canvas');
    canvas.ariaLabel = 'QR code for ' + name(r);
    canvas.role = 'img';
    void QRCode.toCanvas(canvas, a.href, { margin: 4, scale: 10, errorCorrectionLevel: 'M' });
    host.append(a, canvas);
  } else if (mode === 'Link') host.append(card(r));
  else {
    const src = embedUrl(r.url);
    const fallback = link(r, 'Open resource ↗');
    const hint = el(
      'small',
      '',
      src ? 'If blank or blocked, open in a new tab.' : 'This address only opens in a new tab.',
    );
    const bar = row(fallback);
    bar.classList.add('resource-bar');
    if (src) {
      const load = actionButton('primary', 'Load embed', () => {
        if (!navigator.onLine) return;
        const frame = el('iframe');
        frame.title = name(r);
        frame.sandbox.add('allow-scripts', 'allow-same-origin');
        frame.allow =
          "camera 'none'; microphone 'none'; geolocation 'none'; autoplay 'none'; fullscreen 'none'";
        frame.referrerPolicy = 'strict-origin';
        frame.src = src;
        bar.append(btn('Unload', () => render(host, r, mode)));
        host.replaceChildren(bar, hint, frame);
      });
      load.disabled = !navigator.onLine;
      host.append(el('strong', 'resource-title', name(r)), el('small', '', new URL(src).hostname), load);
    }
    host.append(bar, hint);
  }
}

export function resources(data: Resources, view: View) {
  const { body, controls, changed } = view;
  let modal: HTMLDialogElement | undefined;
  function present(r: Resource, mode: 'Link' | 'QR code' | 'Embed') {
    const host = el('div', 'resource-view');
    const panel = dialog('Resource', host);
    modal = panel;
    panel.classList.add('resource-stage');
    panel.addEventListener('close', () => {
      if (modal === panel) modal = undefined;
    });
    render(host, r, mode);
  }
  function edit(index = 0) {
    stop();
    editResources(
      data,
      () => {
        show();
        changed();
      },
      index,
    );
  }
  const add = sym('Add link to this widget', 'plus', () => edit(data.entries.length));
  add.dataset.hint = 'Add link to this widget';
  function show() {
    add.hidden = !data.entries.length || data.entries.length >= maxResources;
    body.replaceChildren();
    if (!data.entries.length) {
      body.append(actionButton('primary', 'Add resource', () => edit()));
      return;
    }
    if (data.mode !== 'Collection') {
      render(body, data.entries[0]!, data.mode);
      return;
    }
    const list = el('div', 'resource-list');
    if (data.heading) list.append(el('strong', 'resource-title', data.heading));
    for (const r of data.entries) {
      const item = el('div', 'resource-item');
      const open =
        r.action === 'New tab'
          ? link(r, name(r))
          : btn(name(r), () =>
              present(r, r.action === 'Embed' ? 'Embed' : r.action === 'QR code' ? 'QR code' : 'Link'),
            );
      open.className = 'resource-open';
      open.title = r.action + ' · ' + new URL(r.url).hostname;
      open.prepend(el('span', 'resource-mark', glyph[r.type]));
      if (r.description) open.append(el('small', '', r.description));
      if (caption(r)) open.append(el('small', '', caption(r)));
      const more = sym('More for ' + name(r), 'more', () => {
        const direct = link(r, 'Open in new tab ↗');
        const menu = dialog(name(r), direct);
        modal = menu;
        const option = (label: string, run: () => void) =>
          btn(label, () => {
            menu.close();
            run();
          });
        menu.append(
          option('Present', () => present(r, embedUrl(r.url) ? 'Embed' : 'Link')),
          option('QR code', () => present(r, 'QR code')),
          option('Edit resource', () => edit(data.entries.indexOf(r))),
        );
      });
      more.title = more.ariaLabel!;
      item.append(open, more);
      list.append(item);
    }
    body.append(list);
  }
  function stop() {
    modal?.close();
    if (body.querySelector('iframe')) show();
  }
  const offline = () => {
    if (!navigator.onLine) stop();
    if (data.mode === 'Embed' && !body.querySelector('iframe')) show();
    body.classList.toggle('resource-offline', !navigator.onLine);
  };
  window.addEventListener('online', offline);
  window.addEventListener('offline', offline);
  view.onHide = stop;
  view.dispose(() => {
    stop();
    window.removeEventListener('online', offline);
    window.removeEventListener('offline', offline);
  });
  controls.append(
    add,
    sym('Edit resources', 'whiteboard', () => edit()),
  );
  show();
  body.classList.toggle('resource-offline', !navigator.onLine);
}
