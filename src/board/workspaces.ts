import { select } from '../shared/ui/components.ts';
import {
  backupLimit,
  dock,
  docked,
  duplicate,
  entry,
  imported,
  starter,
  templates,
  titleLimit,
  uniqueName,
  type Entry,
  type Named,
} from './library.ts';
import { isClock, maxBytes, portable, tools, type Board, type Item, type Kind } from './model.ts';
import type { Storage } from './storage.ts';
import {
  actionButton,
  btn,
  confirmAction,
  dialog,
  el,
  icon,
  input,
  labeled,
  notice,
  sym,
  toggle,
} from './ui.ts';

type Host = {
  area: HTMLElement;
  menu: HTMLDialogElement;
  opener: HTMLButtonElement;
  /** Draw the dock again after its tools or the board's name change. */
  redock: () => void;
  replace: (board: Board, id: string) => void;
  offer: (time: number) => void;
  failure: (e: unknown) => string;
  reset: () => void;
  warning: HTMLElement;
};
export function workspaces(
  store: Storage,
  board: Board,
  { area, menu, opener, redock, replace, offer, failure, reset, warning }: Host,
) {
  let library = store.library,
    busy = false,
    pending = 0;
  const current = () => library.entries[0]!;
  const status = el('small', 'save-state'),
    history = el('small', 'backup-time');
  status.role = 'status';
  let generation = 0,
    dirty = false;
  function report() {
    status.textContent = warning.textContent || (dirty ? 'Saving…' : 'Saved in this browser on this device');
  }
  async function flush() {
    clearTimeout(pending);
    if (busy || !dirty) return !busy && !store.temporary;
    const version = generation;
    try {
      await store.save(current().id, board);
      if (version !== generation) return false;
      dirty = false;
      if (!store.temporary && !store.skipped && !store.damagedDraft) warning.textContent = '';
      report();
      return !store.temporary;
    } catch (error) {
      failure(error);
      report();
      return false;
    }
  }
  function changed() {
    clearTimeout(pending);
    generation++;
    dirty = true;
    report();
    pending = window.setTimeout(flush, 180);
  }
  // Keep the old board live until the destination has been validated and the
  // whole transaction commits. A failed switch must never discard edits.
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    busy = true;
    clearTimeout(pending);
    menu.inert = true;
    // During a tool preference write the menu is closed. Leave the board
    // usable but defer another workspace operation until the write settles.
    opener.disabled = true;
    try {
      await fn();
    } catch (error) {
      if ((error instanceof Error && error.message === 'conflict') || error instanceof DOMException) failure(error);
      report();
      notice(
        'Could not save or open that board. Your current board is still here. Download a copy before reloading.',
      );
    } finally {
      busy = false;
      menu.inert = false;
      opener.disabled = false;
      if (dirty) pending = window.setTimeout(flush, 180);
      if (!menu.open) opener.focus({ preventScroll: true });
    }
  }
  async function commit(entries: Entry[], writes: Map<string, Board>, remove?: string, shown = docked(library)) {
    const next = dock({ ...library, entries }, shown);
    await store.change(next, writes, remove);
    library = next;
    reflect();
  }
  function switchTo(target?: Entry, create: Named[] = [], remove = false) {
    void run(async () => {
      const others = library.entries.filter((e) => e !== target && (!remove || e !== current()));
      const writes = new Map<string, Board>();
      if (!remove) writes.set(current().id, portable(board, true));
      const additions: Entry[] = [];
      for (const item of create) {
        const metadata = entry(item.name, others.concat(additions));
        additions.push(metadata);
        writes.set(metadata.id, item.board);
      }
      seen.delete(current().id);
      const saved = target ? await store.read(target.id) : { board: create[0]!.board, time: Date.now() };
      if (target) writes.set(target.id, saved.board);
      const entries = target ? [target, ...others] : [...additions, ...others];
      await commit(entries, writes, remove ? current().id : undefined);
      menu.close();
      dirty = false;
      generation++;
      replace(saved.board, current().id);
      area.scrollTop = 0;
      offer(saved.time);
    });
  }
  function title(value: string) {
    const field = input('Board name', value, titleLimit);
    field.required = true;
    field.placeholder = 'Board name';
    return field;
  }
  function submit(d: HTMLDialogElement, field: HTMLInputElement, label: string, apply: (name: string) => void) {
    const save = actionButton('primary', label, () => {
      field.setCustomValidity(field.value.trim() ? '' : 'Give your board a name.');
      if (!field.reportValidity()) return;
      d.close();
      apply(field.value.trim());
    });
    field.oninput = () => field.setCustomValidity('');
    field.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) save.click();
    };
    d.append(save);
    // Keep the template previews above the software keyboard on touch screens.
    if (d.classList.contains('new-board') && matchMedia('(pointer: coarse)').matches)
      d.querySelector<HTMLButtonElement>('.starters button')?.focus();
    else {
      field.focus();
      field.select();
    }
  }
  function rename() {
    const field = title(current().name);
    const d = dialog('Rename board', labeled('Board name', field));
    submit(
      d,
      field,
      'Rename',
      (name) =>
        void run(async () => {
          const others = library.entries.slice(1);
          await commit(
            [{ ...current(), name: uniqueName(name, others) }, ...others],
            new Map([[current().id, board]]),
          );
          menu.close();
        }),
    );
  }
  function create() {
    const field = title(uniqueName('My board', library.entries));
    const cards = el('div', 'starters');
    let chosen: (typeof templates)[number] = templates[0];
    const d = dialog('New board', cards, labeled('Board name', field));
    d.classList.add('new-board');
    let customized = false;
    field.addEventListener('input', () => (customized = true));
    for (const template of templates) {
      const b = btn(template.name, () => {
        chosen = template;
        for (const button of cards.querySelectorAll('button')) button.ariaPressed = String(b === button);
        if (!customized)
          field.value = uniqueName(template.kinds.length ? template.name : 'My board', library.entries);
      });
      b.ariaPressed = String(template === chosen);
      const icons = el('span', 'mini-layout');
      if (!template.kinds.length) icons.append(icon('plus'));
      for (const { data, box } of starter(template, area.clientWidth, area.clientHeight).items) {
        const cell = el('i');
        Object.assign(cell.style, {
          left: box.x * 100 + '%',
          top: box.y * 100 + '%',
          width: box.w * 100 + '%',
          height: box.h * 100 + '%',
        });
        cell.append(icon(isClock({ data }) ? 'clock' : data.kind));
        icons.append(cell);
      }
      b.ariaDescription = template.kinds.map((k) => tools[k].name).join(', ') || 'Start with an empty board';
      b.append(icons);
      cards.append(b);
    }
    submit(d, field, 'Create board', (name) =>
      switchTo(undefined, [{ name, board: starter(chosen, area.clientWidth, area.clientHeight) }]),
    );
  }
  function copy() {
    const field = title(uniqueName(current().name, library.entries));
    const choice = select([
      { label: 'Without name lists or picks', value: 'anonymous' },
      { label: 'Everything, including name lists and picks', value: 'all' },
      { label: 'Clean copy for a new class', value: 'clean' },
    ]);
    const note = el('p');
    const explain = () =>
      (note.textContent =
        choice.value === 'clean'
          ? 'Clear lists, picks and drawings. Reset timers. Keep messages, links, settings and layout.'
          : 'Keep messages, links, settings, drawings and layout. Timers copy paused.');
    choice.onchange = explain;
    explain();
    const d = dialog('Duplicate board', labeled('Board name', field), labeled('Copy options', choice), note);
    submit(d, field, 'Create copy', (name) =>
      switchTo(undefined, [{ name, board: duplicate(board, choice.value as Parameters<typeof duplicate>[1]) }]),
    );
  }
  function remove() {
    confirmAction(
      'Delete this board?',
      '“' + current().name + '” and all its contents will be removed from this browser. This cannot be undone.',
      'Delete board',
      () => {
        const next = library.entries[1];
        switchTo(next, next ? [] : [{ name: 'My board', board: starter(templates[0], 0, 0) }], true);
      },
    );
  }
  const panel = el('div', 'workspaces');
  /** The board in miniature: where each tool stands. */
  function preview(items: Item[]) {
    const small = el('span', 'mini-layout');
    for (const { data, box, hidden } of items) {
      if (hidden) continue;
      const cell = el('i');
      Object.assign(cell.style, {
        left: box.x * 100 + '%',
        top: box.y * 100 + '%',
        width: box.w * 100 + '%',
        height: box.h * 100 + '%',
      });
      cell.append(icon(data.kind));
      small.append(cell);
    }
    return small;
  }
  function lastUsed(time: number) {
    const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
    const days = Math.round((day(Date.now()) - day(time)) / 86400000);
    return days <= 0
      ? 'Used today'
      : days === 1
        ? 'Used yesterday'
        : 'Used ' + new Date(time).toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  // Saved boards can be large, so read them one at a time, only while the menu is open, and once per visit.
  // A board that cannot be read keeps its plain card. Opening it explains the problem.
  const seen = new Map<string, { picture: HTMLElement; used: string }>();
  let reading = 0;
  async function illustrate(cards: Map<string, { picture: HTMLElement; note: HTMLElement }>) {
    const turn = ++reading;
    for (const [id, card] of cards) {
      if (!seen.has(id)) {
        const saved = await store.read(id).catch(() => undefined);
        if (turn !== reading || !menu.open) return;
        if (!saved) continue;
        seen.set(id, { picture: preview(saved.board.items), used: lastUsed(saved.time) });
      }
      const { picture, used } = seen.get(id)!;
      card.picture.replaceChildren(...picture.cloneNode(true).childNodes);
      card.note.textContent = used;
    }
  }
  function list() {
    const heading = el('h2', '', current().name);
    heading.ariaDescription = 'Current board';
    heading.classList.toggle('long-title', current().name.length > 32);
    const named = el('div', 'board-name');
    named.append(heading, status);
    const titleRow = el('div', 'menu-head');
    titleRow.append(
      named,
      sym('Rename board', 'edit', rename),
      sym('Close', 'close', () => menu.close()),
    );
    const here = el('div', 'board-card');
    here.ariaCurrent = 'true';
    const hereText = el('span', 'card-text', current().name);
    hereText.append(el('small', '', 'Open now'));
    here.append(preview(board.items), hereText);
    const recent = el('div', 'recent');
    recent.role = 'group';
    recent.ariaLabel = 'Recent boards';
    const search = input('Find a board', '', titleLimit);
    search.placeholder = 'Find a board';
    search.hidden = library.entries.length < 6;
    const filter = () => {
      recent.replaceChildren(here);
      const cards = new Map<string, { picture: HTMLElement; note: HTMLElement }>();
      const query = search.value.toLowerCase().trim();
      here.hidden = !!query;
      for (const item of library.entries.slice(1)) {
        if (!item.name.toLowerCase().includes(query)) continue;
        const b = el('button', 'board-card'),
          picture = el('span', 'mini-layout'),
          text = el('span', 'card-text', item.name),
          note = el('small');
        b.type = 'button';
        b.onclick = () => switchTo(item);
        b.ariaLabel = 'Switch to ' + item.name;
        text.append(note);
        b.append(picture, text);
        recent.append(b);
        cards.set(item.id, { picture, note });
      }
      if (query && !cards.size) recent.append(el('p', '', 'No matching boards'));
      void illustrate(cards);
    };
    search.oninput = filter;
    const fresh = el('button', 'board-card new-card');
    fresh.type = 'button';
    fresh.append(icon('plus'), el('span', '', 'New board'));
    fresh.onclick = create;
    panel.replaceChildren(titleRow, actionButton('primary', 'Next class', reset), search, recent, fresh);
    report();
    // The menu is still closed when it is drawn. Read the other boards once it is up.
    requestAnimationFrame(filter);
    filter();
  }
  function reflect() {
    opener.querySelector('span')!.textContent = current().name;
    opener.ariaDescription = opener.dataset.hint = 'Board menu · ' + current().name;
    redock();
  }
  const pinned = () => docked(library);
  const pin = (kinds: Kind[]) => void run(() => commit(library.entries, new Map(), undefined, kinds));

  function download(all = false) {
    let include = false;
    const d = dialog(
      'Download board',
      el('p', '', 'Files include messages, links, drawings, pinned activities and layout. Timers travel paused.'),
      toggle('Include name lists and picks', false, (v) => (include = v)),
      el(
        'p',
        '',
        'Clearing browser data or changing profiles can hide or remove boards. Leave unchecked to omit all lists and picks. Check board titles, activity names, messages and drawings for names too. Anyone with the file can read it.',
      ),
    );
    d.append(toggle('Back up all boards on this device', all, (v) => (all = v)));
    const go = actionButton('primary', 'Download', async () => {
      go.disabled = true;
      const includeLists = include,
        backup = all;
      const snapshot = portable(board, includeLists);
      const title = current().name;
      let partial = false;
      const remaining = library.entries.slice(1);
      for (const input of d.querySelectorAll('input')) input.disabled = true;
      try {
        let data: unknown = snapshot;
        if (backup) {
          const boards: Named[] = [{ name: title, board: snapshot }];
          const missing: string[] = [];
          for (const item of remaining) {
            if (!d.open) return;
            try {
              boards.push({ name: item.name, board: portable((await store.read(item.id)).board, includeLists) });
            } catch {
              missing.push(item.name);
            }
          }
          if (!d.open) return;
          if (
            missing.length &&
            !window.confirm(
              'Cannot read ' + missing.join(', ') + '. Download only the ' + boards.length + ' readable boards?',
            )
          )
            return;
          partial = !!missing.length;
          data = { format: 'tuno.boards', version: 1, boards };
        }
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        if (blob.size > (backup ? backupLimit : maxBytes)) {
          notice('File too large. Download individual boards up to 8 MB or a backup up to 64 MB.');
          return;
        }
        const a = el('a');
        a.download = backup
          ? partial
            ? 'readable-boards-only.boards.json'
            : 'rehearsals.boards.json'
          : title.replace(/[\\/:*?"<>|]/g, '-') + '.board.json';
        a.href = URL.createObjectURL(blob);
        a.click();
        if (backup && !partial) {
          history.textContent = 'Backup requested ' + new Date().toLocaleString() + '. Check Downloads.';
          try {
            localStorage.setItem('tuno.board.backup', history.textContent);
          } catch {}
        }
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        d.close();
        menu.close();
      } catch {
        notice('Could not read every board. Try downloading the current board on its own.');
      } finally {
        for (const input of d.querySelectorAll('input')) input.disabled = false;
        go.disabled = false;
      }
    });
    d.append(go);
  }
  const file = el('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      if (f.size > backupLimit) throw Error();
      const raw = JSON.parse(await f.text());
      if (f.size > maxBytes && raw?.format !== 'tuno.boards') throw Error();
      const additions = imported(raw, f.name);
      const counts = new Map<string, number>();
      let roster = 0;
      for (const b of additions)
        for (const { data } of b.board.items) {
          const name = tools[data.kind].name;
          counts.set(name, (counts.get(name) ?? 0) + 1);
          if (data.kind === 'picker') roster += data.names.length;
        }
      const summary = [...counts].map(([name, n]) => n + ' × ' + name).join(', ') || 'Empty board';
      const single = additions.length === 1;
      const d = dialog(
        single ? 'Import as a new board?' : 'Import ' + additions.length + ' boards?',
        el('p', '', summary + ' · ' + roster + ' name entries.'),
        el('p', '', 'Your saved boards will stay here. Matching names get a number.'),
      );
      if (single) {
        const field = title(uniqueName(additions[0]!.name, library.entries));
        d.append(labeled('Board name', field));
        submit(d, field, 'Import board', (name) => {
          additions[0]!.name = name;
          switchTo(undefined, additions);
        });
      } else
        d.append(
          actionButton('primary', 'Import boards', () => {
            d.close();
            switchTo(undefined, additions);
          }),
        );
    } catch {
      notice(
        'Cannot open this file. Choose a valid board up to 8 MB or backup up to 64 MB. Your boards are unchanged.',
      );
    }
  };
  try {
    history.textContent = localStorage.getItem('tuno.board.backup') ?? '';
  } catch {}
  menu.append(file);
  function files() {
    const d = dialog('Files & backup', el('p', '', 'Your boards stay in this browser on this device. Keep a copy to move or restore them.'));
    const close = (fn: () => void) => () => {
      d.close();
      fn();
    };
    d.append(
      btn('Download board', close(() => download())),
      btn('Back up all boards', close(() => download(true))),
      btn('Open file', close(() => file.click())),
      history,
    );
  }
  function depart() {
    clearTimeout(pending);
    if (dirty && store.recover)
      try {
        store.recover(current().id, board);
      } catch (error) {
        failure(error);
      }
  }
  return { depart, reflect, pinned, pin, create, copy, remove, panel, files, list, changed, flush };
}
