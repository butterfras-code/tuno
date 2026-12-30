import { tools, type Board, type Kind } from './model.ts';
import { kinds } from './library.ts';
import { btn, el, icon, sym } from './ui.ts';

type Host = {
  dock: HTMLElement;
  board: Board;
  toggle: (kind: Kind) => void;
  add: (kind: Kind) => void;
  /** What the next press does. A covered tool, or one further down the page, is shown before it is hidden. */
  verb: (kind: Kind) => 'Add' | 'Show' | 'Hide';
  pinned: () => Kind[];
  pin: (kinds: Kind[]) => void;
  /** Layout and display buttons at the foot of the tray. */
  actions: HTMLElement;
  opening: () => void;
};

/** Where a panel that grows out of the dock belongs, in CSS pixels of a page that may be scaled. */
export function above(dock: HTMLElement, panel: HTMLElement, anchor?: HTMLElement) {
  const box = dock.getBoundingClientRect(),
    scale = box.width / dock.offsetWidth || 1;
  panel.style.setProperty('--above', (innerHeight - box.top) / scale + 8 + 'px');
  panel.style.setProperty('--room', box.top / scale - 16 + 'px');
  if (anchor) panel.style.setProperty('--from', anchor.getBoundingClientRect().left / scale + 'px');
}

/**
 * One line of tools at every width. When space runs out the labels get shorter, then the icons stand alone,
 * and only then do tools leave for the tray, last ones first. The tray always holds every tool.
 */
export function toolDock({ dock, board, toggle, add, verb, pinned, pin, actions, opening }: Host) {
  const group = el('div', 'tools');
  const all = sym('All tools', 'plus', undefined, 'All tools');
  const tray = el('div', 'tray ui-controls');
  tray.popover = 'auto';
  tray.role = 'dialog';
  tray.ariaLabel = 'All tools';
  all.popoverTargetElement = tray;
  const buttons = new Map<Kind, HTMLButtonElement>();
  let shown: Kind[] = [];

  const copies = (kind: Kind) => board.items.filter((item) => item.data.kind === kind);

  function fit() {
    if (!dock.offsetWidth) return;
    const pins = [...buttons.values()];
    for (const button of pins) button.hidden = false;
    const fits = () => group.scrollWidth <= group.clientWidth;
    for (const labels of ['full', 'short', 'none']) {
      dock.dataset.labels = labels;
      if (fits()) break;
    }
    while (!fits() && pins.length) pins.pop()!.hidden = true;
    if (tray.matches(':popover-open')) above(dock, tray);
  }
  /** Mark the tools on the board. */
  function reflect(visible = shown) {
    shown = visible;
    for (const [kind, button] of buttons) {
      const count = copies(kind).length,
        on = visible.includes(kind);
      if (kind === 'qr' && !board.locked) button.removeAttribute('aria-pressed');
      else button.ariaPressed = String(on);
      const next = verb(kind);
      button.dataset.hint = button.ariaDescription =
        kind === 'qr' && next === 'Add'
          ? 'Add a new Resources widget'
          : next + ' ' + tools[kind].name + (count > 1 ? ' (' + count + ')' : '');
    }
  }
  function rebuild() {
    buttons.clear();
    for (const kind of pinned()) {
      const { name, short } = tools[kind];
      const button = sym(name, kind, () => toggle(kind), name);
      if (short) button.dataset.short = short;
      buttons.set(kind, button);
    }
    group.replaceChildren(...buttons.values(), all);
    reflect();
    fit();
  }

  // Scrolling and stacking change what a press does without changing which tools are out.
  for (const event of ['pointerover', 'focusin']) group.addEventListener(event, () => reflect());

  let chosen: Set<Kind> | undefined;
  const grid = el('div', 'tool-cards'),
    choose = btn('Choose dock tools', () => {
      if (chosen) settle();
      else chosen = new Set(pinned());
      paint();
    });
  const heading = el('h2', '', 'All tools');
  const head = el('div', 'tray-head');
  head.append(heading, choose);
  tray.append(head, grid, actions);
  function settle() {
    const next = kinds.filter((kind) => chosen?.has(kind));
    const changed = chosen && next.join() !== pinned().join();
    chosen = undefined;
    if (changed) pin(next);
  }
  function pinCard(kind: Kind) {
    const card = el('label', 'tool-card'),
      check = el('input');
    check.type = 'checkbox';
    check.checked = chosen!.has(kind);
    check.ariaLabel = 'Show ' + tools[kind].name + ' in dock';
    check.onchange = () => {
      if (check.checked) chosen!.add(kind);
      else chosen!.delete(kind);
    };
    card.append(check, icon(kind), el('span', '', tools[kind].name));
    return card;
  }
  function card(kind: Kind) {
    const { name, single } = tools[kind];
    const run = (action: (kind: Kind) => void) => () => {
      tray.hidePopover();
      action(kind);
    };
    const node = el('div', 'tool-card'),
      main = el('button');
    const existing = copies(kind),
      on = existing.some((item) => !item.hidden);
    main.type = 'button';
    main.ariaLabel = verb(kind) + ' ' + name;
    main.append(icon(kind), el('span', '', name));
    main.onclick = run(toggle);
    node.classList.toggle('on', on);
    node.append(main);
    if (existing.length && !single && !board.locked && verb(kind) !== 'Add') {
      const another = el('button', 'another');
      another.type = 'button';
      another.ariaLabel = 'Add another ' + name;
      another.append(icon('plus'));
      another.onclick = run(add);
      node.append(another);
    }
    return node;
  }
  function paint() {
    heading.textContent = chosen ? 'Tools in the dock' : 'All tools';
    choose.textContent = chosen ? 'Done' : 'Choose dock tools';
    actions.hidden = !!chosen;
    grid.replaceChildren(...kinds.map((kind) => (chosen ? pinCard(kind) : card(kind))));
  }
  function refresh() {
    opening();
    paint();
  }
  tray.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState === 'open') {
      refresh();
      above(dock, tray);
    } else if (chosen) settle();
  });
  return { group, tray, fit, reflect, rebuild, refresh };
}
