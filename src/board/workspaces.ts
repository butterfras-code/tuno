import { select } from '../shared/ui/components.ts';
import {
  backupLimit,
  copyName,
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
  type Icon,
} from './ui.ts';

type CopyMode = Parameters<typeof duplicate>[1];
/** What one press of Copy leaves out. */
const usualCopy: CopyMode = 'anonymous';
const copyModes: { label: string; value: CopyMode }[] = [
  { label: 'Without name lists or picks', value: 'anonymous' },
  { label: 'Everything, names and picks too', value: 'all' },
  { label: 'Clean copy for a new class', value: 'clean' },
];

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
    kept = 0,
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
    keep();
    pending = window.setTimeout(flush, 180);
  }
  /** Write the recovery copy with each edit. Firefox can end a closing tab's script before it writes one. */
  function keep() {
    const version = generation;
    try {
      // A copy that could not be written leaves the save to report the problem.
      store.recover?.(current().id, board).then(() => (kept = version), () => {});
    } catch {}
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
  // One card at a time has its name open for typing. A new copy starts that way.
  // The snapshot it was copied from can hold names, so it goes when the menu closes or that board is deleted.
  type Draft = { id: string; copy?: { from: string; source: Board; mode: CopyMode } };
  let draft: Draft | undefined;
  /** Change the library without leaving the menu, then draw it again as it now stands, saved or not. */
  async function manage(fn: () => Promise<void>, after?: () => void) {
    if (busy) return;
    await run(fn);
    if (!menu.open) return;
    filter();
    after?.();
  }
  const card = (id: string) => panel.querySelector<HTMLElement>('[data-board="' + id + '"]');
  // A search can leave a card out once it is renamed. The keyboard waits in the search then.
  const focusCard = (id: string, control: string) =>
    (card(id)?.querySelector<HTMLElement>(control) ?? search).focus();
  function edit(item: Entry, copy?: Draft['copy']) {
    draft = { id: item.id, ...(copy ? { copy } : {}) };
    filter();
    const field = card(item.id)?.querySelector('input');
    field?.focus({ preventScroll: true });
    field?.select();
    card(item.id)?.scrollIntoView({ block: 'nearest' });
  }
  function finish(id: string) {
    draft = undefined;
    filter();
    focusCard(id, '.rename');
  }
  function rename(item: Entry, value: string) {
    if (value === item.name) return finish(item.id);
    void manage(
      async () => {
        const name = uniqueName(value, library.entries.filter((e) => e.id !== item.id));
        await commit(library.entries.map((e) => (e.id === item.id ? { ...e, name } : e)), new Map());
        draft = undefined;
      },
      () => (draft ? card(item.id)?.querySelector('input')?.focus() : focusCard(item.id, '.rename')),
    );
  }
  // The new card can arrive under a finger that is already pressing Copy again. That press belongs to the old list.
  let copiedAt = -Infinity,
    pressed = { x: 0, y: 0 };
  const again = (e: MouseEvent) => {
    const { clientX: x, clientY: y, detail } = e;
    if (!draft?.copy) pressed = { x, y };
    if (!draft?.copy || !detail || performance.now() - copiedAt > 500 || Math.hypot(x - pressed.x, y - pressed.y) > 24)
      return;
    e.preventDefault();
    e.stopPropagation();
  };
  /** One press leaves out names and picks. The other choices wait on the new card while it is being named. */
  function copy(item: Entry) {
    let made: Entry | undefined, source: Board;
    void manage(
      async () => {
        source = structuredClone(item.id === current().id ? board : (await store.read(item.id)).board);
        const next = { id: crypto.randomUUID(), name: copyName(item.name, library.entries) };
        const entries = library.entries.slice();
        entries.splice(entries.findIndex((e) => e.id === item.id) + 1, 0, next);
        await commit(entries, new Map([[next.id, duplicate(source, usualCopy)]]));
        made = next;
      },
      () => {
        if (!made) return focusCard(item.id, '.copy');
        copiedAt = performance.now();
        edit(made, { from: item.id, source, mode: usualCopy });
      },
    );
  }
  function recopy(item: Entry, chosen: NonNullable<Draft['copy']>, mode: CopyMode) {
    void manage(
      async () => {
        await commit(library.entries, new Map([[item.id, duplicate(chosen.source, mode)]]));
        chosen.mode = mode;
        seen.delete(item.id);
      },
      () => focusCard(item.id, 'select'),
    );
  }
  function remove(item: Entry) {
    confirmAction(
      'Delete “' + item.name + '”?',
      'This board and everything on it will be removed from this browser. This cannot be undone.',
      'Delete board',
      () => {
        if (item.id === current().id) {
          const next = library.entries[1];
          switchTo(next, next ? [] : [{ name: 'My board', board: starter(templates[0], 0, 0) }], true);
          return;
        }
        const at = library.entries.findIndex((e) => e.id === item.id);
        void manage(
          async () => {
            let entries = library.entries.filter((e) => e.id !== item.id);
            const copied = draft?.copy?.from === item.id ? draft : undefined;
            if (copied) {
              // Its other choices went with the board. Keep the name as far as it was typed.
              const name = card(copied.id)?.querySelector('input')?.value.trim();
              const others = entries.filter((e) => e.id !== copied.id);
              if (name) entries = entries.map((e) => (e.id === copied.id ? { ...e, name: uniqueName(name, others) } : e));
            }
            await commit(entries, new Map(), item.id);
            if (copied) draft = undefined;
            seen.delete(item.id);
          },
          // Never leave the keyboard on another board's delete button.
          () => focusCard((library.entries[at] ?? library.entries.at(-1)!).id, '.card-open, .rename'),
        );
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
  /** The name, with a check to save it and an X to leave it as it was. */
  function editor(item: Entry, { copy: chosen }: Draft) {
    const field = title(item.name);
    const save = sym('Save name', 'check', () => {
      field.setCustomValidity(field.value.trim() ? '' : 'Give your board a name.');
      if (field.reportValidity()) rename(item, field.value.trim());
    });
    const cancel = sym('Cancel name', 'close', () => finish(item.id));
    save.classList.add('save-name');
    field.oninput = () => field.setCustomValidity('');
    const line = el('div', 'name-editor');
    line.append(field, save, cancel);
    line.onkeydown = (e) => {
      if (e.isComposing) return;
      // Escape belongs to the name first. The menu stays open.
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish(item.id);
      } else if (e.key === 'Enter' && e.target === field) {
        e.preventDefault();
        save.click();
      }
    };
    if (!chosen) return [line];
    const choice = select(copyModes);
    choice.value = chosen.mode;
    choice.onchange = () => recopy(item, chosen, choice.value as CopyMode);
    const options = labeled('Copy options', choice);
    options.classList.add('copy-options');
    return [line, options];
  }
  function boardCard(item: Entry, cards: Map<string, { picture: HTMLElement; note: HTMLElement }>) {
    const open = item.id === current().id,
      node = el('div', 'board-card'),
      picture = open ? preview(board.items) : el('span', 'mini-layout'),
      text = el('div', 'card-text'),
      note = el('small', '', open ? 'Open now' : '');
    node.dataset.board = item.id;
    node.role = 'group';
    node.ariaLabel = item.name;
    if (open) node.ariaCurrent = 'true';
    else cards.set(item.id, { picture, note });
    if (draft?.id === item.id) {
      node.classList.add('editing');
      node.append(...editor(item, draft));
      return node;
    }
    const name = el('span', 'card-name', item.name);
    if (!open) {
      // The button covers the whole card, under the controls that sit on it.
      const go = el('button', 'card-open');
      go.type = 'button';
      go.ariaLabel = 'Switch to ' + item.name;
      go.onclick = () => switchTo(item);
      node.append(go);
    }
    const control = (verb: string, key: Icon, run: () => void) => {
      const b = sym(verb + ' ' + item.name, key, run);
      b.classList.add(verb.toLowerCase());
      b.title = verb;
      return b;
    };
    text.append(name, control('Rename', 'edit', () => edit(item)), note);
    node.append(
      picture,
      text,
      control('Copy', 'copy', () => copy(item)),
      control('Delete', 'clear', () => remove(item)),
    );
    return node;
  }
  const recent = el('div', 'recent');
  recent.role = 'group';
  recent.ariaLabel = 'Recent boards';
  for (const event of ['mousedown', 'click'] as const) menu.addEventListener(event, again, true);
  recent.addEventListener('input', () => (copiedAt = -Infinity));
  let search = input('Find a board', '', titleLimit);
  function filter() {
    const cards = new Map<string, { picture: HTMLElement; note: HTMLElement }>();
    const query = search.value.toLowerCase().trim();
    const top = recent.scrollTop;
    // Drawing the cards again must not lose what the teacher has typed.
    const typed = draft && card(draft.id)?.querySelector('input')?.value;
    // A card being named stays, whatever the search says.
    const found = library.entries.filter((e) => e.id === draft?.id || e.name.toLowerCase().includes(query));
    recent.replaceChildren(...found.map((item) => boardCard(item, cards)));
    if (!found.length) recent.append(el('p', '', 'No matching boards'));
    const field = draft && card(draft.id)?.querySelector('input');
    if (field && typed !== undefined) field.value = typed;
    recent.scrollTop = top;
    search.hidden = library.entries.length < 6 && !query;
    void illustrate(cards);
  }
  menu.addEventListener('close', () => {
    if (menu.open) return;
    draft = undefined;
    recent.replaceChildren();
  });
  function list() {
    draft = undefined;
    const named = el('div', 'board-name');
    named.append(el('h2', '', 'My boards'), status);
    const titleRow = el('div', 'menu-head');
    titleRow.append(
      named,
      sym('Close', 'close', () => menu.close()),
    );
    search = input('Find a board', '', titleLimit);
    search.placeholder = 'Find a board';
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
    // Another tab may already have recovered the copy of these edits. Writing it again would recover it twice.
    if (dirty && kept !== generation) keep();
  }
  return { depart, reflect, pinned, pin, create, panel, files, list, changed, flush };
}
