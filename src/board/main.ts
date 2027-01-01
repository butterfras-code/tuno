import './styles.css';
import './dock.css';
import './menu.css';
import './foot.css';
import './clock.css';
import './noise.css';
import { displayArt } from '../shared/ui/display-link.ts';
import { names } from '../shared/brand/names.ts';
import { shellBar } from '../shared/ui/shell.ts';
import { initTheme } from '../shared/theme/state.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { cast, celebrate, celebrationSound } from './cast.ts';
import { above, toolDock } from './dock.ts';
import { dockFoot } from './foot.ts';
import { fadeWhenIdle, keepAwake } from './idle.ts';
import { muteButton, watchMute, isMuted, setPlaying } from './mute.ts';
import { nextClass, type Board } from './model.ts';
import { music } from './music.ts';
import { workspaces } from './workspaces.ts';
import { openBoard, temporary } from './storage.ts';
import { actionButton, btn, confirmAction, dialog, doublePress, el, hints, icon, notice, row, sym } from './ui.ts';
import { windows } from './windows.ts';
import { welcome } from './welcome.ts';

async function start() {
  const main = document.querySelector('main')!;
  main.className = 'board ui-controls';
  const audio = music();
  // The dock needs the board, which opens below.
  let tray: ReturnType<typeof toolDock> | undefined;
  let press: ReturnType<typeof windows>['verb'] | undefined;
  const mic = btn('Mic on · stop', audio.stopMic);
  mic.classList.add('mic-active');
  audio.watchMic((on) => {
    mic.hidden = !on;
    tray?.fit();
  });
  audio.watchSound(setPlaying);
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
  const status = el('div', 'dock-status');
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
  const mute = muteButton();
  const speaker = celebrationSound();
  const foot = dockFoot(dock, mute.node, status, speaker);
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
  // The dock can fade or make way for Yard view. A quiet room still says why.
  const quiet = el('p', 'muted-note');
  quiet.ariaHidden = 'true';
  quiet.append(icon('quiet'), 'Muted');
  watchMute(() => main.classList.toggle('muted', isMuted()));
  main.append(header, warning, area, dock, menu, quiet);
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
    verb: (k) => press?.(k) ?? 'Show',
    pinned: workspace.pinned,
    pin: workspace.pin,
    actions: row(yard, arrange, undo, lock, full),
    opening: () => {
      const any = board.items.some(item => !item.hidden) || board.cast.some(id => !board.spots?.[id]?.hidden);
      arrange.disabled = board.locked || !any;
      undo.disabled = board.locked;
      undo.hidden = !space.canUndo();
      arrange.ariaDescription = undo.ariaDescription = board.locked
        ? 'Unlock the layout first'
        : any
          ? ''
          : 'Add a tool or buddy first';
      if (!arrange.disabled) {
        arrange.dataset.hint = arrange.ariaDescription = area.classList.contains('stacked')
          ? 'Use a wider screen to pin individual tools.'
          : 'Arrange leaves pinned items in place. ' + doublePress() + ' the move handle to pin or unpin.';
      }
    },
  });
  const { reflect } = tray;
  dock.append(row(opener), tray.group, row(mic, cheer, superCheer, speaker), foot.node, tray.tray);
  const starter = btn('Choose a starter', workspace.create);
  starter.style.pointerEvents = 'auto';
  hint.append(starter);
  const invitation = welcome(hint, board, starter, opener);
  invitation.open(store.library.entries[0]!.id);
  function buddyChanged() {
    space.forgetArrange();
    changed();
  }
  let friends = cast(layer, board, buddyChanged, invitation.restingSpace);
  const awake = keepAwake(() => !!document.fullscreenElement || main.classList.contains('in-yard'));
  let inYard = false;
  const space = windows(area, board, audio, changed, (rects, hidden, enlarged) => {
    reflect((enlarged ? [enlarged] : board.items.filter((item) => !item.hidden)).map((item) => item.data.kind));
    const yardNow = main.classList.contains('in-yard');
    friends.settle(rects, hidden, yardNow ? 1.5 : 1);
    if (yardNow === inYard) return;
    inYard = yardNow;
    stir();
    void awake();
  }, (W, H) => friends.homes(W, H));
  press = space.verb;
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
  function replace(next: Board, id?: string) {
    audio.stop();
    space.clear();
    friends.clear();
    delete board.spots;
    Object.assign(board, next);
    invitation.open(id);
    friends = cast(layer, board, buddyChanged, invitation.restingSpace);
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
  // A press outside the menu puts it away.
  menu.addEventListener('pointerdown', (e) => {
    const { left, right, top, bottom } = menu.getBoundingClientRect();
    if (e.target === menu && (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom))
      menu.close();
  });
  const more = row(btn('Files & backup', workspace.files));
  more.classList.add('menu-foot');
  menu.append(workspace.panel, characters, more);
  workspace.reflect();
  // At once, so that nothing measures the board beside a dock without its foot. The browser reports sizes only when it paints.
  foot.fit(main.getBoundingClientRect());
  // The board fills the page and never depends on the dock, so watching it cannot start a loop.
  new ResizeObserver(([entry]) => {
    foot.fit(entry!.contentRect);
    tray!.fit();
  }).observe(main);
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
