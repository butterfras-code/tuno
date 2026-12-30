import { homeRect } from './yard.ts';
import { settleAdded, shares } from './edges.ts';
import { editResources } from './resource-editor.ts';
import { classroom } from './classroom.ts';
import { resources } from './resources.ts';
import { names } from '../shared/brand/names.ts';
import { arrangeBoard } from './arrange.ts';
import { compactZoom, layout, place } from './geometry.ts';
import { covered, nextCopy, scrolledTo } from './layers.ts';
import { magnets } from './snap.ts';
import {
  clamp,
  fit,
  isClock,
  maxItems,
  relative,
  timeOfDay,
  tools,
  type Board,
  type Item,
  type Kind,
  type Rect,
} from './model.ts';
import { confirmAction, el, notice, pinButton, sym, type View } from './ui.ts';
import { picker } from './picker.ts';
import { ticket } from './ticket.ts';
import { announcement, timer } from './widgets.ts';
import { whiteboard } from './drawing.ts';
import type { music } from './music.ts';

export function windows(
  area: HTMLElement,
  board: Board,
  audio: ReturnType<typeof music>,
  changed: () => void,
  /** What the buddies must keep clear of, whether they are out of sight, and the enlarged tool if there is one. */
  scene: (rects: Rect[], hidden: boolean, enlarged?: Item) => void,
  /** Where the teacher has put buddies, on a board of this size. Arrange leaves room for them. */
  placed: (W: number, H: number) => Rect[],
) {
  // A first touch on a quiet frame reveals its tools without activating an
  // invisible button. Leave the teaching controls and drawing surface live.
  document.addEventListener(
    'pointerdown',
    (e) => {
      const tapped = (e.target as Element).closest('.widget');
      for (const frame of area.querySelectorAll('.engaged'))
        if (frame !== tapped) frame.classList.remove('engaged');
      if (e.pointerType !== 'mouse') tapped?.classList.add('engaged');
      else {
        tapped?.classList.add('hovering');
        tapped?.classList.remove('engaged');
      }
    },
    true,
  );
  const views = new Map<Item, { frame: HTMLElement; move: HTMLButtonElement; hide: () => void; dispose: () => void }>();
  let big: Item | undefined;
  let stacked = false,
    previous: (Pick<Board, 'spots' | 'cast'> & { items: Map<Item, { box: Rect; pinned?: true; auto?: true; compact?: true }>; hidden: Set<Item> }) | undefined;
  let scroll = 0;
  const vertical = el('div', 'guide vertical'),
    horizontal = el('div', 'guide horizontal');
  vertical.hidden = horizontal.hidden = true;
  area.append(vertical, horizontal);
  function resetGuides() {
    vertical.hidden = horizontal.hidden = true;
    area.classList.remove('manipulating');
  }
  let cancelDrag: (() => void) | undefined;
  const shown = new Map<Item, Rect>();
  function position(item: Item, r: Rect) {
    shown.set(item, r);
    const { x, y, w, h } = r;
    const frame = views.get(item)!.frame;
    // Keep the live view mounted at a usable internal size, even in a tiny overview.
    const zoom = item.compact && !big ? compactZoom(item, r) : 1;
    Object.assign(frame.style, {
      zoom: zoom === 1 ? '' : String(zoom),
      left: x / zoom + 'px', top: y / zoom + 'px',
      width: w / zoom + 'px', height: h / zoom + 'px',
    });
    const preview = zoom < 0.65;
    frame.classList.toggle('tiny-tool', preview);
    for (const child of frame.querySelectorAll<HTMLElement>(':scope > .widget-head, :scope > .widget-body, :scope > .widget-editor'))
      child.inert = preview;
    frame.querySelector<HTMLButtonElement>('.open-tiny')!.hidden = !preview;
    frame.style.setProperty('--board-handle', 44 / zoom + 'px');
  }
  const visible = () => board.items.filter((item) => !item.hidden);
  function sync() {
    area.classList.toggle('locked', board.locked);
    area.classList.toggle('expanded', !!big);
    area.classList.toggle('empty', !board.items.length);
    board.items.forEach((item, i) => {
      const { frame, move } = views.get(item)!;
      frame.querySelector<HTMLButtonElement>('.layout-pin')!.ariaPressed = String(!!item.pinned);
      frame.style.zIndex = String(i + 1);
      frame.hidden = !!item.hidden || (!!big && item !== big);
      move.disabled = !!big || board.locked || stacked;
    });
  }
  function environment() {
    if (big && isClock(big)) {
      // The clock is a card in the yard, with the buddies around it.
      const base = area.getBoundingClientRect(),
        card = views.get(big)!.frame.querySelector('.widget-body')!.getBoundingClientRect(),
        scale = base.width / area.offsetWidth || 1;
      const rect = {
        x: (card.x - base.x) / scale,
        y: (card.y - base.y) / scale,
        w: card.width / scale,
        h: card.height / scale,
      };
      scene([rect], false, big);
    } else scene([...shown.values()], !!big || stacked, big);
  }
  function reflow() {
    cancelDrag?.();
    const width = area.offsetWidth,
      height = area.clientHeight;
    const items = visible();
    shown.clear();
    const count = placed(width, height).length;
    const projection = layout(items, width, height, count);
    stacked = projection.stacked;
    area.classList.toggle('stacked', stacked && !big);
    const boxes =
      stacked && area.clientWidth !== width
        ? layout(items, area.clientWidth, height, count).boxes
        : projection.boxes;
    for (const [item, r] of boxes) position(item, r);
    sync();
    if (!stacked || big) area.scrollTop = 0;
    environment();
  }
  function placeTool(item: Item, box: Rect, compact = false, unpin = false) {
    if (item.pinned && !unpin) return;
    if (unpin) delete item.pinned;
    if (compact) item.compact = true;
    else delete item.compact;
    item.box = box;
    delete item.auto;
  }
  function arrangeNow() {
    if (board.locked) return;
    arrangeBoard(area, board, ({ boxes, cast, spots, compact, unpin }) => {
      if (big) expand();
      cancelDrag?.();
      previous = {
        items: new Map(visible().map(i => [i, { box: i.box, pinned: i.pinned, auto: i.auto, compact: i.compact }])),
        hidden: new Set(),
        cast: board.cast,
        spots: board.spots,
      };
      board.cast = cast;
      if (spots) board.spots = spots;
      for (const item of visible()) {
        const box = boxes.get(item);
        if (!box) {
          previous.hidden.add(item);
          views.get(item)!.hide();
          item.hidden = true;
          continue;
        }
        placeTool(item, box, compact, unpin);
      }
      reflow();
      area.scrollTop = 0;
      changed();
    });
  }
  function undo() {
    if (board.locked || !previous) return;
    if (big) expand();
    cancelDrag?.();
    board.cast = previous.cast;
    if (previous.spots) board.spots = previous.spots;
    else delete board.spots;
    for (const [item, saved] of previous.items) {
      if (previous.hidden.has(item)) delete item.hidden;
      if (saved.pinned) item.pinned = true;
      else delete item.pinned;
      if (saved.compact) item.compact = true;
      else delete item.compact;
      item.box = saved.box;
      if (saved.auto) item.auto = true;
      else delete item.auto;
    }
    previous = undefined;
    reflow();
    changed();
  }
  new ResizeObserver(reflow).observe(area);
  function front(item: Item) {
    turn = undefined;
    if (stacked || board.items.at(-1) === item) return;
    board.items.splice(board.items.indexOf(item), 1);
    board.items.push(item);
    sync();
    changed();
  }
  // An Entry Ticket stands at the door on its own, and a clock is worth leaving up, so each takes the whole screen.
  // Other tools fill the board.
  const fills = (item: Item) => item.data.kind === 'ticket' || isClock(item);
  function sizer(item: Item, on: boolean) {
    const full = fills(item);
    const b = sym(
      full
        ? (on ? 'Exit ' : '') + (isClock(item) ? names.yardView : on ? 'full screen ticket' : 'Full screen ticket')
        : on
          ? 'Restore size'
          : 'Enlarge',
      on ? 'shrink' : 'expand',
      () => expand(on ? undefined : item),
      on ? (full ? 'Exit' : 'Restore') : '',
    );
    b.classList.add('maximize');
    return b;
  }
  // The page itself goes full screen, because alarms and notices live outside the widget. Where the browser
  // refuses, the ticket still fills the page. `ours` leaves a teacher's own full screen as it was.
  let door = false,
    ours = false;
  const page = () => area.closest('.board')!.classList;
  function enterDoor() {
    door = true;
    page().add('at-door');
    if (document.fullscreenElement) return;
    ours = true;
    void document.documentElement
      .requestFullscreen?.({ navigationUI: 'hide' })
      .then(() => {
        // The teacher may already be back on the board.
        if (!door && document.fullscreenElement) return document.exitFullscreen();
        return undefined;
      })
      .catch(() => (ours = false));
  }
  function leaveDoor() {
    if (!door) return;
    door = false;
    page().remove('at-door');
    if (ours && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    ours = false;
  }
  document.addEventListener('fullscreenchange', () => {
    if (!door || document.fullscreenElement) return;
    ours = false;
    // Browsers spend Escape on full screen. While an alarm is up, that press was for the alarm: the ticket stays,
    // filling the page, and the next Escape returns to the board.
    if (!document.querySelector('.alarm-alert[open]')) expand();
  });
  function expand(item?: Item) {
    const target = big ?? item;
    if (!target) return;
    if (!big) scroll = area.scrollTop;
    big = item;
    const frame = views.get(target)!.frame;
    const b = frame.querySelector<HTMLButtonElement>('.maximize')!;
    const next = sizer(target, !!big);
    page().toggle('in-yard', !!big && isClock(big));
    if (big && fills(big)) enterDoor();
    else leaveDoor();
    b.replaceWith(next);
    reflow();
    if (!big) area.scrollTop = scroll;
    (frame.querySelector<HTMLButtonElement>('.open-tiny:not([hidden])') ?? next).focus({ preventScroll: true });
    if (!big && target === visiting) {
      visiting = undefined;
      // A clock that only came for the view leaves with it, unless it now has an alarm to keep.
      if (target.data.kind === 'timer' && !target.data.since) discard(target);
      returnTo?.focus({ preventScroll: true });
    }
  }
  let visiting: Item | undefined, returnTo: HTMLElement | undefined;
  /** Show the board's clock large among the buddies. A board without one borrows it for the visit. */
  function yard() {
    const from = document.activeElement;
    if (big) expand();
    let clock = board.items.find((item) => isClock(item) && !item.hidden) ?? board.items.find(isClock);
    if (!clock) {
      if (board.items.length >= maxItems) {
        notice('Remove a tool to make room for the clock.');
        return;
      }
      clock = place(board.items, 'timer', area.offsetWidth, area.clientHeight);
      if (clock.data.kind === 'timer') clock.data.alarm = timeOfDay(new Date(Date.now() + 5 * 60000));
      board.items.push(clock);
      mount(clock);
      visiting = clock;
    }
    delete clock.hidden;
    expand(clock);
    returnTo = from instanceof HTMLElement ? from : undefined;
  }
  function discard(item: Item) {
    cancelDrag?.();
    views.get(item)!.dispose();
    views.delete(item);
    shown.delete(item);
    board.items.splice(board.items.indexOf(item), 1);
    reflow();
    changed();
  }
  document.addEventListener('keydown', (e) => {
    if (big && e.key === 'Escape' && !document.querySelector('dialog[open],:popover-open')) expand();
  });
  function handle(node: HTMLButtonElement, item: Item, resize: boolean) {
    const t = tools[item.data.kind];
    const blocked = () => board.locked || big || stacked;
    const raw = (r: Rect, dx: number, dy: number, W: number, H: number) =>
      resize
        ? { ...r, w: clamp(r.w + dx, Math.min(r.w, t.minW), W - r.x), h: clamp(r.h + dy, Math.min(r.h, t.minH), H - r.y) }
        : { ...r, x: clamp(r.x + dx, 0, W - r.w), y: clamp(r.y + dy, 0, H - r.h) };
    function commit(r: Rect, W: number, H: number) {
      item.box = relative(r, W, H);
      delete item.auto;
      previous = undefined;
      position(item, r);
      environment();
      changed();
    }
    node.onpointerdown = (e) => {
      if (blocked() || cancelDrag || e.button !== 0 || !e.isPrimary) return;
      const id = e.pointerId,
        start = shown.get(item)!,
        W = area.clientWidth,
        H = area.clientHeight;
      const scale = area.getBoundingClientRect().width / W;
      const adjust = magnets(
        start,
        [...shown.values()].filter((r) => r !== start),
        W,
        H,
        Math.min(start.w, t.minW),
        Math.min(start.h, t.minH),
        resize,
      );
      const touch = e.pointerType !== 'mouse';
      let moved = false,
        frame = 0;
      let latest = e;
      function draw() {
        frame = 0;
        const dx = (latest.clientX - e.clientX) / scale,
          dy = (latest.clientY - e.clientY) / scale;
        if (!moved && Math.hypot(dx, dy) < (touch ? 6 : 3)) return;
        if (!moved && resize) views.get(item)!.frame.classList.add('resizing');
        moved = true;
        const on = !latest.altKey;
        area.classList.toggle('manipulating', on);
        const { box, x, y } = adjust(raw(start, dx, dy, W, H), on ? (touch ? 10 : 6) : 0);
        vertical.hidden = x === undefined;
        horizontal.hidden = y === undefined;
        if (x !== undefined) vertical.style.left = x + 'px';
        if (y !== undefined) horizontal.style.top = y + 'px';
        position(item, box);
      }
      function finish(save: boolean) {
        cancelAnimationFrame(frame);
        node.onpointermove = node.onpointerup = node.onpointercancel = node.onlostpointercapture = null;
        cancelDrag = undefined;
        resetGuides();
        if (resize) views.get(item)!.frame.classList.remove('resizing');
        if (node.hasPointerCapture(id)) node.releasePointerCapture(id);
        if (moved && save && !blocked()) commit(shown.get(item)!, W, H);
        else position(item, start);
      }
      cancelDrag = () => finish(false);
      node.setPointerCapture(id);
      node.onpointermove = (ev) => {
        if (ev.pointerId !== id) return;
        latest = ev;
        if (!frame) frame = requestAnimationFrame(draw);
      };
      node.onpointerup = (ev) => {
        if (ev.pointerId !== id) return;
        latest = ev;
        cancelAnimationFrame(frame);
        draw();
        finish(true);
      };
      node.onpointercancel = node.onlostpointercapture = (ev) => {
        if (ev.pointerId === id) finish(false);
      };
    };
    node.onkeydown = (e) => {
      if (e.key === 'Escape') cancelDrag?.();
      if (blocked() || cancelDrag || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const step = e.shiftKey ? 1 : 16,
        W = area.clientWidth,
        H = area.clientHeight;
      const box = raw(
        shown.get(item)!,
        e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
        e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
        W,
        H,
      );
      commit(box, W, H);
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
    move.dataset.hint = 'Drag to move · Alt skips snapping';
    move.ariaDescription = 'Shift and arrow keys move one pixel. Alt ignores snapping while dragging.';
    const controls = el('div', 'inline-controls');
    controls.role = 'group';
    controls.ariaLabel = t.name + ' controls';
    const resize = sym('Resize ' + t.name + ' with arrow keys', 'resize');
    resize.classList.add('resize');
    resize.dataset.hint = 'Drag to resize · Alt skips snapping';
    resize.ariaDescription = 'Shift and arrow keys resize one pixel. Alt ignores snapping while dragging.';
    handle(move, item, false);
    handle(resize, item, true);
    const max = sizer(item, false);
    const close = sym('Remove ' + t.name, 'close', () => {
      function remove() {
        previous = undefined;
        discard(item);
      }
      if (
        (d.kind === 'picker' && d.names.length) ||
        (d.kind === 'announcement' && d.text) ||
        (d.kind === 'whiteboard' && d.strokes.length) ||
        (d.kind === 'classroom' && d.pins.length) ||
        (d.kind === 'qr' && d.entries.length) ||
        (d.kind === 'ticket' && d.parts.length)
      )
        confirmAction('Remove ' + t.name + '?', 'Its contents will be deleted from this board.', 'Remove', remove);
      else remove();
    });
    close.classList.add('remove');
    const pin = pinButton(t.name, () => {
      if (board.locked) return;
      previous = undefined;
      if (item.pinned) delete item.pinned;
      else {
        item.pinned = true;
        if (item.auto && !stacked) {
          item.box = relative(shown.get(item)!, area.clientWidth, area.clientHeight);
          delete item.auto;
        }
      }
      pin.ariaPressed = String(!!item.pinned);
      changed();
    });
    head.append(move, controls, pin, max, close);
    const open = sym('Enlarge ' + t.name, 'expand', () => expand(item));
    open.classList.add('open-tiny');
    open.hidden = true;
    frame.append(head, body, open, resize);
    // A browser may suppress the next compatibility click immediately after
    // a touch resize. Recognize a stationary transport tap on release, while
    // allowing a swipe across the same button to scroll the reading view.
    let press: Touch | undefined;
    frame.addEventListener(
      'touchstart',
      (e) => {
        press =
          e.touches.length === 1 && (e.target as Element).matches('.control--transport') ? e.touches[0] : undefined;
      },
      { passive: true },
    );
    frame.addEventListener(
      'touchmove',
      (e) => {
        const t = e.touches[0];
        if (press && t && Math.hypot(t.clientX - press.clientX, t.clientY - press.clientY) > 9) press = undefined;
      },
      { passive: true },
    );
    frame.addEventListener('touchcancel', () => {
      press = undefined;
    });
    // Touch browsers hit-test again when synthesizing a click. A tap that
    // landed on the bare frame must not activate a newly revealed control.
    frame.addEventListener(
      'touchend',
      (e) => {
        if (e.target === frame && e.cancelable) e.preventDefault();
        const t = e.changedTouches[0];
        if (
          press &&
          t &&
          press.identifier === t.identifier &&
          t.target === press.target &&
          e.cancelable &&
          e.target instanceof HTMLButtonElement
        ) {
          e.preventDefault();
          e.target.click();
        }
        press = undefined;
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
      reshaped() {
        const was = frame.querySelector('.maximize')!;
        const label = sizer(item, big === item);
        if (was.ariaLabel !== label.ariaLabel) was.replaceWith(label);
      },
      enlarge: () => expand(item),
      dispose: (fn) => cleanups.push(fn),
    };
    views.set(item, {
      frame,
      move,
      hide: () => view.onHide?.(),
      dispose: () => {
        for (const fn of cleanups) fn();
        frame.remove();
      },
    });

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
      case 'classroom':
        classroom(d, view);
        break;
      case 'qr':
        resources(d, view);
        break;
      case 'ticket':
        ticket(d, view);
        break;
      case 'picker':
        picker(d, view);
        break;
      case 'metronome':
        view.onHide = audio.stopMetronome;
        audio.metronome(d, view);
        break;
      case 'tuner':
        audio.tuner(d, view);
        break;
    }
  }
  function expose(frame: HTMLElement) {
    if (!stacked) return;
    const y = frame.offsetTop;
    if (y < area.scrollTop || y + frame.offsetHeight > area.scrollTop + area.clientHeight) area.scrollTop = y;
    settled = area.scrollTop;
  }
  function reveal(item: Item) {
    if (big) expand();
    if (item.hidden) {
      delete item.hidden;
      reflow();
      changed();
    }
    front(item);
    const { frame } = views.get(item)!;
    expose(frame);
    frame.tabIndex = -1;
    frame.focus({ preventScroll: true });
  }
  // Which copies have had their turn in view while one dock button is pressed again and again. Using a tool or
  // scrolling the board starts over.
  let turn: { kind: Kind; seen: Set<Item> } | undefined,
    settled = 0;
  area.addEventListener(
    'scroll',
    () => {
      if (Math.abs(area.scrollTop - settled) > 1) turn = undefined;
    },
    { passive: true },
  );
  const copies = (kind: Kind) => board.items.filter((item) => item.data.kind === kind);
  // Each Resources widget is its own collection, so its button adds one until the layout is locked.
  const adds = (kind: Kind) => kind === 'qr' && !board.locked;
  const over = (item: Item, others: (other: Item) => boolean = () => true) =>
    board.items.slice(board.items.indexOf(item) + 1).filter((o) => !o.hidden && others(o)).map((o) => shown.get(o)!);
  function inView(item: Item) {
    if (item.hidden || (big && item !== big)) return false;
    if (big) return true;
    // Nothing overlaps in the reading view, but a tool can be further down the page.
    if (stacked) return adds(item.data.kind) || scrolledTo(shown.get(item)!, area.scrollTop, area.clientHeight);
    return !covered(shown.get(item)!, over(item));
  }
  /** What the next press of a tool's button does. */
  function verb(kind: Kind): 'Add' | 'Show' | 'Hide' {
    const items = copies(kind);
    if (!items.length) return 'Add';
    const seen = turn?.kind === kind ? turn.seen : undefined;
    if (big?.data.kind !== kind && items.some((item) => item.hidden || !(inView(item) || seen?.has(item)))) return 'Show';
    return adds(kind) ? 'Add' : 'Hide';
  }
  function raise(items: Item[]) {
    board.items.splice(0, Infinity, ...board.items.filter((item) => !items.includes(item)), ...items);
    sync();
  }
  // Bring a covered, hidden or far away tool into view first. Put the whole family away only once every copy has been
  // seen. Mounted editors and drawing history stay intact.
  function toggleTool(kind: Kind) {
    const items = copies(kind);
    if (!items.length) return add(kind);
    const mine = big?.data.kind === kind,
      elsewhere = !!big && !mine;
    if (adds(kind) && (mine || verb(kind) === 'Add')) return add(kind);
    if (big) expand();
    // A tool the teacher shows or puts away here is no longer Undo Arrange's to bring back.
    for (const item of items) previous?.hidden.delete(item);
    if (turn?.kind !== kind) turn = { kind, seen: new Set() };
    const { seen } = turn;
    const stranger = (o: Item) => o.data.kind !== kind;
    const buried = () => !stacked && items.some((item) => covered(shown.get(item)!, over(item, stranger)));
    if (elsewhere || (!mine && items.some((item) => item.hidden))) {
      for (const item of items) delete item.hidden;
      reflow();
      if (buried()) raise(items);
      expose(views.get(items[0]!)!.frame);
    } else if (!mine && buried()) raise(items);
    else {
      const next = mine ? undefined : nextCopy(items.map((item) => ({ item, inView: inView(item) })), seen);
      if (next && stacked) expose(views.get(next)!.frame);
      else if (next) raise([next]);
      else {
        turn = undefined;
        for (const item of items) {
          views.get(item)!.hide();
          item.hidden = true;
        }
        reflow();
      }
    }
    environment();
    changed();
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
    const width = area.offsetWidth, height = area.clientHeight;
    const pins = Object.values(board.spots ?? {}).filter(s => !s.auto && !s.hidden);
    const item = place(board.items, kind, width, height, placed, (w, h) => pins.map(s => homeRect(s, w, h)));
    if (item.data.kind === 'qr') editResources(item.data, finish);
    else finish();
    function finish() {
      // If the new card would force a reading view, first try fitting only
      // the unpinned things around the pins, including the new card.
      const ids = board.cast.filter(id => !board.spots?.[id]?.hidden);
      if (width >= 600 && item.auto && (pins.length || visible().some(i => i.pinned))) {
        const result = shares([...visible(), item], ids, structuredClone(board.spots ?? {}), width, height);
        if (!result) return notice('No space beside the pins. Unpin something or make room first.');
        board.spots = result.spots;
        for (const [tool, box] of result.boxes) placeTool(tool, box, result.compact);
      }
      if (big) expand();
      previous = undefined;
      board.items.push(item);
      if (board.spots && !item.auto && visible().length > 1) {
        const W = area.offsetWidth, H = area.clientHeight;
        settleAdded(ids, board.spots, W, H, visible().map(i => fit(i, W, H)));
      }
      mount(item);
      reflow();
      expose(views.get(item)!.frame);
      changed();
      views
        .get(item)!
        .frame.querySelector<HTMLElement>(
          '.message,textarea,.widget-body button.control--transport,.widget-body button.control--primary',
        )
        ?.focus({ preventScroll: true });
    }
  }
  function clear() {
    cancelDrag?.();
    previous = undefined;
    big = visiting = turn = undefined;
    page().remove('in-yard');
    leaveDoor();
    for (const view of views.values()) view.dispose();
    views.clear();
    shown.clear();
  }
  function reload() {
    board.items.forEach(mount);
    reflow();
  }
  reload();
  return {
    add,
    toggleTool,
    verb,
    yard,
    clear,
    sync,
    reload,
    arrangeNow,
    undo,
    forgetArrange: () => (previous = undefined),
    canUndo: () => !!previous,
  };
}
