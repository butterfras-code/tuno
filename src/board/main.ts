import './styles.css';
import { displayArt } from '../shared/ui/display-link.ts';
import { names } from '../shared/brand/names.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { shellBar } from '../shared/ui/shell.ts';
import { initTheme } from '../shared/theme/state.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { cast, celebrate } from './cast.ts';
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
  const mic = btn('Mic on · stop', audio.stopMic);
  mic.classList.add('mic-active');
  audio.watchMic((on) => (mic.hidden = !on));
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
  const menu = el('dialog', 'board-dialog ui-controls');
  menu.ariaLabel = 'Board menu';
  const footer = createAppFooter({ status });
  const opener = sym(
    'Board menu',
    'menu',
    () => {
      workspace.list();
      listTools();
      menu.showModal();
      menu.scrollTop = 0;
    },
    'Board',
  );
  const lock = sym('Lock layout', 'unlock', () => {
    board.locked = !board.locked;
    changed();
    updateLock();
  });
  const full = sym('Full screen', 'expand', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notice('Full screen is unavailable here. Try the full screen command in your browser menu.');
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement;
    full.ariaLabel = active ? 'Exit full screen' : 'Full screen';
    full.replaceChildren(icon(active ? 'shrink' : 'expand'));
    if (active) full.append('Exit');
  });
  const cheer = sym('Celebrate', 'celebrate', () => celebrate(), 'Celebrate');
  cheer.classList.add('cheer');
  const superCheer = sym('Super celebration', 'super', () => celebrate('super'), 'Super');
  superCheer.classList.add('cheer', 'super');
  const group = el('div', 'tools');
  group.id = 'board-tools';
  const fold = sym(
    'Collapse tools',
    'down',
    () => {
      group.hidden = !group.hidden;
      dock.classList.toggle('collapsed', group.hidden);
      fold.ariaExpanded = String(!group.hidden);
      fold.ariaLabel = group.hidden ? 'Show tools' : 'Collapse tools';
      fold.replaceChildren(icon(group.hidden ? 'up' : 'down'), el('span', '', 'Tools'));
      hint.querySelector('p')!.textContent = group.hidden
        ? 'Open Tools to get started.'
        : 'Choose a tool below to get started.';
    },
    'Tools',
  );
  fold.ariaExpanded = 'true';
  fold.setAttribute('aria-controls', group.id);
  fold.classList.add('fold-tools');
  const tidy = sym(
    'Arrange widgets',
    'arrange',
    () => (space.canUndo() ? space.undo() : space.arrangeNow()),
    'Arrange',
  );
  tidy.classList.add('tidy');
  const left = row(opener, tidy, lock, fold),
    right = row(full, cheer, superCheer);
  dock.append(left, group, right);
  right.prepend(mic);
  main.append(header, warning, area, dock, menu);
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
    group,
    add: (k) => space.add(k),
    toggleTool: (k) => space.toggleTool(k),
    replace,
    offer: (time) => {
      if (Date.now() - time > gap) offer();
    },
    failure,
    reset,
    warning,
  });
  const { flush, changed } = workspace;
  const starter = btn('Choose a starter', workspace.create);
  starter.style.pointerEvents = 'auto';
  hint.append(starter);
  let friends = cast(layer, board, changed);
  const space = windows(area, board, audio, changed, (rects, hidden, canUndo, enlarged) => {
    const visible = board.items.filter((item) => !item.hidden);
    workspace.reflectTools((enlarged ? [enlarged] : visible).map((item) => item.data.kind));
    if (!board.items.length) {
      // Leave the starter and its illustration clear of resting visitors.
      const w = hint.offsetWidth, h = hint.offsetHeight;
      rects.push({ x: hint.offsetLeft - w / 2, y: hint.offsetTop - h / 2, w, h });
    }
    friends.settle(rects, hidden);
    tidy.hidden = visible.length < 2 && !canUndo;
    tidy.ariaLabel = canUndo ? 'Undo widget arrangement' : 'Arrange widgets';
    tidy.replaceChildren(icon(canUndo ? 'undo' : 'arrange'), el('span', '', canUndo ? 'Undo' : 'Arrange'));
  });
  function updateLock() {
    tidy.disabled = board.locked;
    tidy.ariaDescription = board.locked ? 'Unlock to change the arrangement' : '';
    lock.ariaLabel = board.locked ? 'Unlock layout' : 'Lock layout';
    lock.replaceChildren(icon(board.locked ? 'lock' : 'unlock'));
    lock.ariaPressed = String(board.locked);
    space.sync();
    workspace.reflectTools();
  }
  function replace(next: Board) {
    audio.stop();
    space.clear();
    friends.clear();
    Object.assign(board, next);
    friends = cast(layer, board, changed);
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
  const stack = el('div', 'stack');
  const arrange = actionButton('primary', 'Arrange', () => {
    menu.close();
    space.arrangeNow();
  });
  const undo = btn('Undo Arrange', () => {
    menu.close();
    space.undo();
  });
  function listTools() {
    const anyVisible = board.items.some((item) => !item.hidden);
    arrange.disabled = board.locked || !anyVisible;
    undo.disabled = board.locked || !space.canUndo();
    undo.hidden = !space.canUndo();
    arrange.ariaDescription = undo.ariaDescription = board.locked
      ? 'Unlock the layout first'
      : !anyVisible
        ? 'Add a tool first'
        : '';

    stack.replaceChildren();
    layers.hidden = !board.items.length;
    layers.open = settings.open = false;
    const counts = new Map<string, number>();
    for (const item of board.items) {
      const name = tools[item.data.kind].name,
        n = (counts.get(name) ?? 0) + 1;
      counts.set(name, n);
      stack.append(
        btn(name + (n > 1 ? ' ' + n : '') + (item.hidden ? ' · hidden' : ''), () => {
          menu.close();
          space.reveal(item);
        }),
      );
    }
  }
  const layers = el('details'),
    settings = el('details');
  layers.append(el('summary', '', 'Bring forward'), stack);
  settings.append(
    el('summary', '', 'Board options'),
    toggle('Snap to edges and centers', true, space.setSnap),
    footer,
  );
  menu.append(
    workspace.panel,
    row(
      arrange,
      undo,
      btn('Characters', () => friends.choose()),
    ),
    layers,
    settings,
    workspace.files,
  );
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
