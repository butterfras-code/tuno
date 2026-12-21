import './styles.css';
import { names } from '../shared/brand/names.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { shellBar } from '../shared/ui/shell.ts';
import { initTheme } from '../shared/theme/state.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { cast, celebrate } from './cast.ts';
import { fresh, maxBytes, nextClass, portable, tools, validate, type Board, type Kind } from './model.ts';
import { music } from './music.ts';
import { openBoard } from './storage.ts';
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
  const startClass = btn('Class', () => {
    audio.stop();
    flush();
    location.assign('/class/');
  });
  startClass.title = 'Class Mode';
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
  hint.append(el('h2', '', names.board), el('p', '', 'Choose a tool below to get started.'));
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
      listTools();
      menu.showModal();
    },
    'Board',
  );
  const lock = sym('Lock layout', 'unlock', () => {
    board.locked = !board.locked;
    updateLock();
    changed();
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
  const cheer = sym('Celebrate', 'celebrate', celebrate, 'Celebrate');
  cheer.classList.add('cheer');
  const group = el('div', 'tools');
  for (const k of Object.keys(tools) as Kind[])
    group.append(sym(tools[k].name, k, () => space.add(k), tools[k].name));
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
    right = row(full, cheer);
  dock.append(left, group, right);
  right.prepend(mic);
  main.append(header, warning, area, dock, menu);
  hints(main);
  mountLandscape(header);
  main.inert = true;
  function failure() {
    warning.textContent = 'Local saving unavailable. Download a copy before leaving.';
  }
  const store = await openBoard().catch(() => {
    failure();
    return undefined;
  });
  const board = store?.saved?.board ?? fresh();
  let pending = 0;
  function flush() {
    clearTimeout(pending);
    store?.write(board, failure);
  }
  function changed() {
    clearTimeout(pending);
    pending = window.setTimeout(flush, 220);
  }
  let friends = cast(layer, board, changed);
  const space = windows(area, board, audio, changed, (rects, hidden, canUndo) => {
    friends.settle(rects, hidden);
    tidy.hidden = board.items.length < 2;
    tidy.ariaLabel = canUndo ? 'Undo widget arrangement' : 'Arrange widgets';
    tidy.replaceChildren(icon(canUndo ? 'undo' : 'arrange'), el('span', '', canUndo ? 'Undo' : 'Arrange'));
  });
  function updateLock() {
    tidy.disabled = board.locked;
    lock.ariaLabel = board.locked ? 'Unlock layout' : 'Lock layout';
    lock.replaceChildren(icon(board.locked ? 'lock' : 'unlock'));
    lock.ariaPressed = String(board.locked);
    space.sync();
  }
  function replace(next: Board) {
    space.clear();
    friends.clear();
    Object.assign(board, next);
    friends = cast(layer, board, changed);
    space.reload();
    updateLock();
    flush();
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
      },
    );
  }
  function download() {
    let include = false;
    const d = dialog(
      'Download board',
      el('p', '', 'The file includes messages, links, drawings and layout. Timers travel paused.'),
      toggle('Include name lists and picks', false, (v) => (include = v)),
      el(
        'p',
        '',
        'Leave unchecked to remove all name lists and picks from this copy. Anyone with the file can read its contents.',
      ),
    );
    d.append(
      actionButton('primary', 'Download', () => {
        const blob = new Blob([JSON.stringify(portable(board, include))], { type: 'application/json' });
        if (blob.size > maxBytes) {
          notice('This file exceeds 8 MB. Reduce the drawing content before downloading.');
          return;
        }
        const a = el('a');
        a.download = 'rehearsal.board.json';
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        d.close();
        menu.close();
      }),
    );
  }
  const file = el('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    if (f.size > maxBytes) {
      notice('Choose a board file smaller than 8 MB.');
      return;
    }
    try {
      const next = validate(JSON.parse(await f.text()));
      const counts = new Map<string, number>();
      let roster = 0;
      for (const { data } of next.items) {
        const name = tools[data.kind].name;
        counts.set(name, (counts.get(name) ?? 0) + 1);
        if (data.kind === 'picker') roster += data.names.length;
        if (data.kind === 'timer') data.since = 0;
      }
      const summary = [...counts].map(([name, n]) => n + ' × ' + name).join(', ') || 'Empty board';
      confirmAction(
        'Replace this board?',
        summary +
          '. ' +
          roster +
          ' name entries. Replacing deletes the current board from this device. Download a copy first to keep it.',
        'Replace board',
        () => {
          menu.close();
          replace(next);
        },
      );
    } catch {
      notice('Cannot open this file. Choose a valid version 1 board. Your board is unchanged.');
    }
  };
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
    arrange.disabled = board.locked || !board.items.length;
    undo.disabled = board.locked || !space.canUndo();
    undo.hidden = !space.canUndo();
    stack.replaceChildren();
    if (board.items.length) stack.append(el('h3', '', 'Bring forward'));
    const counts = new Map<string, number>();
    for (const item of board.items) {
      const name = tools[item.data.kind].name,
        n = (counts.get(name) ?? 0) + 1;
      counts.set(name, n);
      stack.append(
        btn(name + (n > 1 ? ' ' + n : ''), () => {
          menu.close();
          space.reveal(item);
        }),
      );
    }
  }
  menu.append(
    row(
      el('h2', '', names.board),
      sym('Close', 'close', () => menu.close()),
    ),
    row(arrange, undo),
    toggle('Snap to edges and centers', true, space.setSnap),
    row(
      btn('Download board', download),
      btn('Open file', () => file.click()),
      file,
    ),
    row(
      btn('Characters', () => friends.choose()),
      btn('Next class', reset),
    ),
    stack,
    footer,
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
  if (store?.saved && Date.now() - store.saved.time > gap) offer();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      flush();
    } else if (hiddenAt && Date.now() - hiddenAt > gap) offer();
  });
  window.addEventListener('pagehide', () => {
    audio.stop();
    flush();
  });
}
void start();
