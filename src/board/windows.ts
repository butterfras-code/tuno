import {
  clamp,
  fit,
  layout,
  maxItems,
  place,
  relative,
  tools,
  type Board,
  type Item,
  type Kind,
  type Rect,
} from './model.ts';
import { confirmAction, el, notice, sym, type View } from './ui.ts';
import { announcement, picker, qr, timer } from './widgets.ts';
import { whiteboard } from './drawing.ts';
import type { music } from './music.ts';

export function windows(area: HTMLElement, board: Board, audio: ReturnType<typeof music>, changed: () => void) {
  // A first touch on a quiet frame reveals its tools without activating an
  // invisible button. Leave the teaching controls and drawing surface live.
  document.addEventListener(
    'pointerdown',
    (e) => {
      const tapped = (e.target as Element).closest('.widget');
      for (const frame of area.querySelectorAll('.engaged'))
        if (frame !== tapped || e.pointerType === 'mouse') frame.classList.remove('engaged');
      if (e.pointerType !== 'mouse') tapped?.classList.add('engaged');
    },
    true,
  );
  const views = new Map<Item, { frame: HTMLElement; move: HTMLButtonElement; dispose: () => void }>();
  let big: Item | undefined;
  const rect = (item: Item) => fit(item, area.clientWidth, area.clientHeight);
  const shown = new Map<Item, Rect>();
  function position(item: Item, r = rect(item)) {
    shown.set(item, r);
    const { x, y, w, h } = r;
    Object.assign(views.get(item)!.frame.style, {
      left: x + 'px',
      top: y + 'px',
      width: w + 'px',
      height: h + 'px',
    });
  }
  function sync() {
    area.classList.toggle('locked', board.locked);
    area.classList.toggle('expanded', !!big);
    area.classList.toggle('empty', !board.items.length);
    board.items.forEach((item, i) => {
      const { frame, move } = views.get(item)!;
      frame.style.zIndex = String(i + 1);
      frame.hidden = !!big && item !== big;
      move.disabled = !!big || board.locked;
    });
  }
  function reflow() {
    for (const [item, box] of layout(board.items, area.clientWidth, area.clientHeight)) position(item, box);
  }
  new ResizeObserver(reflow).observe(area);
  function front(item: Item) {
    if (board.items.at(-1) === item) return;
    board.items.splice(board.items.indexOf(item), 1);
    board.items.push(item);
    sync();
    changed();
  }
  function expand(item?: Item) {
    const target = big ?? item;
    if (!target) return;
    big = item;
    const frame = views.get(target)!.frame;
    const b = frame.querySelector<HTMLButtonElement>('.maximize')!;
    const next = sym(
      big ? 'Restore size' : 'Enlarge',
      big ? 'shrink' : 'expand',
      () => expand(big ? undefined : target),
      big ? 'Restore' : '',
    );
    next.classList.add('maximize');
    b.replaceWith(next);
    sync();
    next.focus();
  }
  document.addEventListener('keydown', (e) => {
    if (big && e.key === 'Escape' && !document.querySelector('dialog[open],:popover-open')) expand();
  });
  function handle(node: HTMLButtonElement, item: Item, resize: boolean) {
    let drag: { id: number; x: number; y: number; start: Rect } | undefined;
    const t = tools[item.data.kind];
    function edit(r: Rect, dx: number, dy: number) {
      if (board.locked || big) return;
      const W = area.clientWidth,
        H = area.clientHeight;
      const next = resize
        ? { ...r, w: clamp(r.w + dx, t.minW, W - r.x), h: clamp(r.h + dy, t.minH, H - r.y) }
        : { ...r, x: clamp(r.x + dx, 0, W - r.w), y: clamp(r.y + dy, 0, H - r.h) };
      item.box = relative(next, W, H);
      position(item);
    }
    node.onpointerdown = (e) => {
      if (drag || board.locked || big || e.button !== 0) return;
      node.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: shown.get(item)! };
    };
    node.onpointermove = (e) => {
      if (drag && e.pointerId === drag.id) edit(drag.start, e.clientX - drag.x, e.clientY - drag.y);
    };
    node.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) {
        drag = undefined;
        changed();
      }
    };
    node.onkeydown = (e) => {
      const step = e.shiftKey ? 1 : 16;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      edit(
        shown.get(item)!,
        e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
        e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
      );
      changed();
    };
  }
  function mount(item: Item) {
    const d = item.data,
      t = tools[d.kind],
      frame = el('section', 'widget'),
      head = el('div', 'widget-head'),
      body = el('div', 'widget-body');
    frame.dataset.kind = d.kind;
    frame.ariaLabel = t.name;
    const move = sym('Move ' + t.name + ' with arrow keys', 'drag', undefined, t.name);
    move.classList.add('move');
    move.dataset.hint = 'Drag to move · arrow keys to nudge';
    const controls = el('div', 'inline-controls');
    controls.role = 'group';
    controls.ariaLabel = t.name + ' controls';
    const resize = sym('Resize ' + t.name + ' with arrow keys', 'resize');
    resize.classList.add('resize');
    resize.dataset.hint = 'Drag to resize · arrow keys to adjust';
    handle(move, item, false);
    handle(resize, item, true);
    const max = sym('Enlarge', 'expand', () => expand(item));
    max.classList.add('maximize');
    const close = sym('Remove ' + t.name, 'close', () => {
      function remove() {
        views.get(item)!.dispose();
        views.delete(item);
        shown.delete(item);
        board.items.splice(board.items.indexOf(item), 1);
        sync();
        changed();
      }
      if (
        (d.kind === 'picker' && d.names.length) ||
        (d.kind === 'announcement' && d.text) ||
        (d.kind === 'whiteboard' && d.strokes.length) ||
        (d.kind === 'qr' && d.url)
      )
        confirmAction('Remove ' + t.name + '?', 'Its contents will be deleted from this board.', 'Remove', remove);
      else remove();
    });
    close.classList.add('remove');
    head.append(move, controls, max, close);
    frame.append(head, body, resize);
    // Touch browsers hit-test again when synthesizing a click. A tap that
    // landed on the bare frame must not activate a newly revealed control.
    frame.addEventListener(
      'touchend',
      (e) => {
        if (e.target === frame && e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
    frame.onpointerenter = (e) => frame.classList.toggle('hovering', e.pointerType === 'mouse');
    frame.onpointerleave = () => frame.classList.remove('hovering');
    frame.onpointerdown = () => front(item);
    frame.addEventListener('focusin', () => front(item));
    area.append(frame);
    const cleanups: (() => void)[] = [];
    const view: View = {
      body,
      changed,
      controls,
      edit(label, ...fields) {
        const trigger = document.activeElement;
        const editor = el('div', 'widget-editor');
        editor.role = 'group';
        editor.ariaLabel = label;
        function closeEditor() {
          editor.remove();
          cancel.remove();
          body.hidden = false;
          controls.hidden = false;
          close.hidden = false;
          frame.onkeydown = null;
          if (trigger instanceof HTMLElement && frame.contains(trigger)) trigger.focus({ preventScroll: true });
        }
        editor.append(...fields);
        const cancel = sym('Cancel edit', 'close', closeEditor, 'Cancel');
        controls.hidden = body.hidden = close.hidden = true;
        frame.insertBefore(editor, resize);
        head.append(cancel);
        frame.onkeydown = (e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            closeEditor();
          }
        };
        return { append: (...nodes) => editor.append(...nodes), close: closeEditor };
      },
      dispose: (fn) => cleanups.push(fn),
    };
    views.set(item, {
      frame,
      move,
      dispose: () => {
        for (const fn of cleanups) fn();
        frame.remove();
      },
    });
    position(item);
    switch (d.kind) {
      case 'timer':
        timer(d, view);
        break;
      case 'announcement':
        announcement(d, view);
        break;
      case 'whiteboard':
        whiteboard(d, view);
        break;
      case 'qr':
        qr(d, view);
        break;
      case 'picker':
        picker(d, view);
        break;
      case 'metronome':
        audio.metronome(d, view);
        break;
      case 'tuner':
        audio.tuner(d, view);
        break;
    }
  }
  function reveal(item: Item) {
    if (big) expand();
    front(item);
    const { frame } = views.get(item)!;
    frame.tabIndex = -1;
    frame.focus({ preventScroll: true });
  }
  function add(kind: Kind) {
    const t = tools[kind],
      existing = board.items.find((i) => i.data.kind === kind);
    if (t.single && existing) {
      reveal(existing);
      return;
    }
    if (board.locked) {
      notice('Unlock the layout to add tools.');
      return;
    }
    if (board.items.length >= maxItems) {
      notice('Remove a tool to make room for another.');
      return;
    }
    if (big) expand();
    const item = place(board.items, kind, area.clientWidth, area.clientHeight);
    board.items.push(item);
    mount(item);
    sync();
    changed();
    views
      .get(item)!
      .frame.querySelector<HTMLElement>(
        'textarea,.widget-body button.control--transport,.widget-body button.control--primary',
      )
      ?.focus({ preventScroll: true });
  }
  function clear() {
    big = undefined;
    for (const view of views.values()) view.dispose();
    views.clear();
    shown.clear();
  }
  function reload() {
    board.items.forEach(mount);
    reflow();
    sync();
  }
  reload();
  return { add, clear, sync, reveal, reload };
}
