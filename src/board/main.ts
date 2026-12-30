import './styles.css';
import './dock.css';
import './menu.css';
import './clock.css';
import { displayArt } from '../shared/ui/display-link.ts';
import { names } from '../shared/brand/names.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { shellBar } from '../shared/ui/shell.ts';
import { initTheme } from '../shared/theme/state.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { cast, celebrate, celebrationSound } from './cast.ts';
import { above, toolDock } from './dock.ts';
import { fadeWhenIdle, keepAwake } from './idle.ts';
import { nextClass, tools, type Board } from './model.ts';
import { music } from './music.ts';
import { workspaces } from './workspaces.ts';
import { openBoard, temporary } from './storage.ts';
import { actionButton, btn, confirmAction, dialog, el, hints, icon, notice, row, sym, toggle } from './ui.ts';
import { windows } from './windows.ts';

async function start() {
  const main = document.querySelector('main')!;
  main.className = 'board ui-controls';
  const audio = music();
  // The dock needs the board, which opens below.
  let tray: ReturnType<typeof toolDock> | undefined;
  const mic = btn('Mic on · stop', audio.stopMic);
  mic.classList.add('mic-active');
  audio.watchMic((on) => {
    mic.hidden = !on;
    tray?.fit();
  });
  const classActions = el('div');
  const startClass = btn('Class', async () => {
    audio.stop();
    // Navigation can detach the document before IndexedDB checks the revision.
    startClass.disabled = true;
    const saved = await flush();
    startClass.disabled = false;
    const leave = () => location.assign('/class/');
    if (saved) leave();
    else confirmAction('Leave this board?', 'Your latest work may be lost. Cancel to download a copy first.', 'Leave for Class', leave);
  });
  startClass.title = 'Class Mode';
  startClass.dataset.classSetup = '';
  classActions.append(startClass);
  initTheme();
  const status = el('div');
  prepareSuiteOffline(status);
  const header = el('header', 'suite-header app-header');
  const identity = el('div', 'brand');
  identity.append(el('h1', 'wordmark', names.board));
  header.append(shellBar(identity, classActions));
  const area = el('div', 'board-area'),
    layer = el('div', 'cast'),
    hint = el('div', 'welcome');
  const heading = el('h2', '', names.board);
  heading.append(el('small', '', 'Classroom Display'));
  hint.append(displayArt(), heading, el('p', '', 'Choose a tool below to get started.'));
  area.append(layer, hint);
  const warning = el('div', 'storage-warning');
  warning.role = 'alert';
  const dock = el('nav', 'dock');
  dock.ariaLabel = 'Board controls';
  const menu = el('dialog', 'board-dialog board-menu ui-controls');
  menu.ariaLabel = 'Board menu';
  const settings = el('dialog', 'board-dialog ui-controls');
  settings.ariaLabel = 'Board options';
  const footer = createAppFooter({ status });
  const opener = sym(
    'Board menu',
    'menu',
    () => {
      workspace.list();
      characters.replaceChildren(el('h3', '', names.yardCast), friends.choices());
      above(dock, menu, opener);
      menu.showModal();
      menu.scrollTop = 0;
    },
    'Board',
  );
  const lock = sym('Lock layout', 'unlock', () => {
    board.locked = !board.locked;
    changed();
    updateLock();
  }, 'Lock layout');
  const full = sym('Full screen', 'expand', async () => {
    tray?.tray.hidePopover();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notice('Full screen is unavailable here. Try the full screen command in your browser menu.');
    }
  }, 'Full screen');
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement;
    full.ariaLabel = active ? 'Exit full screen' : 'Full screen';
    full.replaceChildren(icon(active ? 'shrink' : 'expand'), el('span', '', full.ariaLabel));
  });
  const cheer = sym('Celebrate', 'celebrate', () => celebrate(), 'Celebrate');
  cheer.classList.add('cheer');
  const superCheer = sym('Super celebration', 'super', () => celebrate('super'), 'Super');
  superCheer.classList.add('cheer', 'super');
  const arrange = sym('Arrange', 'arrange', () => {
    tray!.tray.hidePopover();
    space.arrangeNow();
  }, 'Arrange');
  const undo = sym('Undo Arrange', 'undo', () => {
    tray!.tray.hidePopover();
    space.undo();
  }, 'Undo Arrange');
  const yard = sym(names.yardView, 'clock', () => {
    tray!.tray.hidePopover();
    space.yard();
  }, names.yardView);
  yard.ariaDescription = 'A large clock with the buddies. The controls fade until you move.';
  main.append(header, warning, area, dock, menu, settings);
  hints(main);
  mountLandscape(header);
  main.inert = true;
  function failure(error: unknown) {
    warning.textContent =
      error instanceof Error && error.message === 'conflict'
        ? 'Another tab changed your boards. Download this copy before reloading.'
        : error instanceof DOMException && error.name === 'QuotaExceededError'
          ? 'Storage is full. Download your work before leaving.'
          : 'Save interrupted. Download your work before leaving.';
    return warning.textContent;
  }
  const store = await openBoard().catch((error) => {
    warning.textContent =
      error instanceof Error && error.message === 'No readable board'
        ? 'Saved boards unreadable. Originals kept. Temporary session only. Download before leaving.'
        : error instanceof DOMException && error.name === 'QuotaExceededError'
          ? 'Storage is full. Temporary session only. Download before leaving.'
          : 'Local saving unavailable. Temporary session only. Download before leaving.';
    return temporary();
  });
  if (store.damagedDraft)
    warning.textContent = 'An interrupted edit could not be read. Its original data was kept.';
  if (store.recovered) notice('Your edits were recovered as a separate board. Open the board menu to review them.');
  if (store.skipped)
    warning.textContent = '“' + store.skipped + '” could not be opened. Its saved data is unchanged.';
  const board = store.saved.board;
  const workspace = workspaces(store, board, {
    area,
    menu,
    opener,
    redock: () => tray?.rebuild(),
    replace,
    offer: (time) => {
      if (Date.now() - time > gap) offer();
    },
    failure,
    reset,
    warning,
  });
  const { flush, changed } = workspace;
  tray = toolDock({
    dock,
    board,
    toggle: (k) => space.toggleTool(k),
    add: (k) => space.add(k),
    pinned: workspace.pinned,
    pin: workspace.pin,
    actions: row(yard, arrange, undo, lock, full),
    opening: () => {
      const any = board.items.some((item) => !item.hidden);
      arrange.disabled = board.locked || !any;
      undo.disabled = board.locked;
      undo.hidden = !space.canUndo();
      arrange.ariaDescription = undo.ariaDescription = board.locked
        ? 'Unlock the layout first'
        : any
          ? ''
          : 'Add a tool first';
    },
  });
  const { reflect } = tray;
  dock.append(row(opener), tray.group, row(mic, cheer, superCheer), tray.tray);
  const starter = btn('Choose a starter', workspace.create);
  starter.style.pointerEvents = 'auto';
  hint.append(starter);
  function buddyChanged() {
    space.forgetArrange();
    changed();
  }
  let friends = cast(layer, board, buddyChanged);
  const awake = keepAwake(() => !!document.fullscreenElement || main.classList.contains('in-yard'));
  let inYard = false;
  const space = windows(area, board, audio, changed, (rects, hidden, enlarged) => {
    reflect((enlarged ? [enlarged] : board.items.filter((item) => !item.hidden)).map((item) => item.data.kind));
    if (!board.items.length) {
      // Leave the starter and its illustration clear of resting visitors.
      const w = hint.offsetWidth, h = hint.offsetHeight;
      rects.push({ x: hint.offsetLeft - w / 2, y: hint.offsetTop - h / 2, w, h });
    }
    const yardNow = main.classList.contains('in-yard');
    friends.settle(rects, hidden, yardNow ? 1.5 : 1);
    if (yardNow === inYard) return;
    inYard = yardNow;
    stir();
    void awake();
  }, (W, H) => friends.homes(W, H));
  // Nothing fades while it is needed: an empty board, an open dialog or tray, a live microphone, a warning to read,
  // or a keyboard resting on the controls.
  const stir = fadeWhenIdle(
    main,
    () =>
      !mic.hidden ||
      !board.items.length ||
      !!warning.textContent ||
      !!document.querySelector('dialog[open],[popover=auto]:popover-open') ||
      (!inYard && !!document.querySelector('.app-header :focus-visible,.dock :focus-visible')),
  );
  function updateLock() {
    lock.ariaLabel = board.locked ? 'Unlock layout' : 'Lock layout';
    lock.replaceChildren(icon(board.locked ? 'lock' : 'unlock'), el('span', '', lock.ariaLabel));
    lock.ariaPressed = String(board.locked);
    space.sync();
    reflect();
    if (tray!.tray.matches(':popover-open')) tray!.refresh();
  }
  function replace(next: Board) {
    audio.stop();
    space.clear();
    friends.clear();
    delete board.spots;
    Object.assign(board, next);
    friends = cast(layer, board, buddyChanged);
    space.reload();
    updateLock();
  }
  function reset() {
    confirmAction(
      'Prepare for the next class?',
      'Clear drawings, reset timers and start fresh name rounds. Keep names, messages, links, settings and layout. Music and microphone will stop.',
      'Reset for next class',
      () => {
        menu.close();
        const next = structuredClone(board);
        nextClass(next);
        replace(next);
        changed();
      },
    );
  }
  const characters = el('section', 'yard-cast');
  const stack = el('div', 'stack'),
    layers = el('section', 'layers');
  layers.append(el('h3', '', 'Bring forward'), stack);
  function options() {
    const counts = new Map<string, number>();
    stack.replaceChildren(
      ...board.items.map((item) => {
        const name = tools[item.data.kind].name,
          n = (counts.get(name) ?? 0) + 1;
        counts.set(name, n);
        return btn(name + (n > 1 ? ' ' + n : '') + (item.hidden ? ' · hidden' : ''), () => {
          settings.close();
          menu.close();
          space.reveal(item);
        });
      }),
    );
    layers.hidden = !board.items.length;
    settings.showModal();
  }
  const forget = btn('Delete this board', () => {
    settings.close();
    workspace.remove();
  });
  forget.classList.add('control--destructive');
  settings.append(
    row(
      el('h2', '', 'Options'),
      sym('Close', 'close', () => settings.close()),
    ),
    toggle('Snap to edges and centers', true, space.setSnap),
    celebrationSound(),
    layers,
    footer,
    forget,
  );
  // A press outside either panel puts it away.
  for (const panel of [menu, settings])
    panel.addEventListener('pointerdown', (e) => {
      const { left, right, top, bottom } = panel.getBoundingClientRect();
      if (e.target === panel && (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom))
        panel.close();
    });
  const more = row(btn('Duplicate', workspace.copy), btn('Files & backup', workspace.files), btn('Options', options));
  more.classList.add('menu-foot');
  menu.append(workspace.panel, characters, more);
  workspace.reflect();
  // The board fills the page and never depends on the dock, so watching it cannot start a loop.
  new ResizeObserver(tray.fit).observe(main);
  void document.fonts.ready.then(tray.fit);
  updateLock();
  main.inert = false;
  let hiddenAt = 0;
  function offer() {
    if (!board.items.length || document.querySelector('dialog[open]')) return;
    const d = dialog(
      'Welcome back',
      el('p', '', 'Continue this board or prepare for the next class. You can review what will be cleared first.'),
    );
    d.append(
      row(
        actionButton('primary', 'Continue', () => d.close()),
        btn('Next class', () => {
          d.close();
          reset();
        }),
      ),
    );
  }
  const gap = 50 * 60000;
  if (Date.now() - store.saved.time > gap) offer();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      window.setTimeout(flush, 100);
    } else if (hiddenAt && Date.now() - hiddenAt > gap) offer();
  });
  window.addEventListener('pagehide', () => {
    audio.stop();
    workspace.depart();
  });
}
void start();
