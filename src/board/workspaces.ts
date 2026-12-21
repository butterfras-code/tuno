import { select } from '../shared/ui/components.ts';
import {
  backupLimit,
  duplicate,
  entry,
  imported,
  kinds,
  starter,
  templates,
  titleLimit,
  uniqueName,
  type Entry,
  type Library,
  type Named,
} from './library.ts';
import { maxBytes, portable, tools, type Board, type Kind } from './model.ts';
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
  row,
  sym,
  toggle,
} from './ui.ts';

type Host = {
  area: HTMLElement;
  menu: HTMLDialogElement;
  opener: HTMLButtonElement;
  group: HTMLElement;
  add: (k: Kind) => void;
  replace: (board: Board) => void;
  offer: (time: number) => void;
  failure: () => void;
};
export function workspaces(
  store: Storage,
  board: Board,
  { area, menu, opener, group, add, replace, offer, failure }: Host,
) {
  let library = store.library,
    busy = false,
    pending = 0;
  const current = () => library.entries[0]!;
  function flush() {
    clearTimeout(pending);
    if (!busy) void store.save(current().id, board).catch(failure);
  }
  function changed() {
    clearTimeout(pending);
    pending = window.setTimeout(flush, 220);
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
    } catch {
      failure();
      notice(
        'Could not save or open that board. Your current board is still here. Download a copy before reloading.',
      );
    } finally {
      busy = false;
      menu.inert = false;
      opener.disabled = false;
      changed();
    }
  }
  async function commit(entries: Entry[], writes: Map<string, Board>, remove?: string, visible = library.visible) {
    const next: Library = { ...library, entries, visible };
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
      const saved = target ? await store.read(target.id) : { board: create[0]!.board, time: Date.now() };
      const entries = target ? [target, ...others] : [...additions, ...others];
      await commit(entries, writes, remove ? current().id : undefined);
      menu.close();
      replace(saved.board);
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
    field.focus();
    field.select();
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
      const icons = el('span');
      if (!template.kinds.length) icons.append(icon('plus'));
      for (const k of template.kinds) icons.append(icon(k));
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
  function list() {
    const heading = el('h2', '', current().name);
    const titleRow = row(
      heading,
      sym('Rename board', 'whiteboard', rename),
      sym('Close', 'close', () => menu.close()),
    );
    const recent = el('div', 'recent');
    const search = input('Find a board', '', titleLimit);
    search.placeholder = 'Find a board';
    search.hidden = library.entries.length < 6;
    const filter = () => {
      recent.replaceChildren();
      for (const item of library.entries.slice(1)) {
        if (!item.name.toLowerCase().includes(search.value.toLowerCase().trim())) continue;
        const b = btn(item.name, () => switchTo(item));
        b.ariaLabel = 'Switch to ' + item.name;
        b.prepend(icon('boards'));
        recent.append(b);
      }
      if (!recent.childElementCount && search.value) recent.append(el('p', '', 'No matching boards'));
    };
    search.oninput = filter;
    filter();
    const actions = row(
      actionButton('primary', 'New board', create),
      btn('Duplicate', copy),
      sym('Delete current board', 'clear', remove),
    );
    panel.replaceChildren(titleRow, search, recent, actions);
    menu.scrollTop = 0;
  }
  function libraryTools() {
    const d = dialog('More tools', el('p', '', 'Add a tool or choose which ones stay in the dock on this device.'));
    const visible = new Set(library.visible);
    for (const k of kinds) {
      const addTool = sym(
        'Add ' + tools[k].name,
        k,
        () => {
          d.close();
          add(k);
        },
        tools[k].name,
      );
      const check = toggle('In dock', visible.has(k), (on) => {
        if (on) visible.add(k);
        else visible.delete(k);
      });
      check.querySelector('input')!.ariaLabel = 'Show ' + tools[k].name + ' in dock';
      d.append(row(addTool, check));
    }
    d.append(actionButton('primary', 'Done', () => d.close()));
    d.addEventListener('close', () => {
      const selected = kinds.filter((k) => visible.has(k));
      if (selected.join() !== library.visible.join())
        void run(() => commit(library.entries, new Map(), undefined, selected));
    });
  }
  function reflect() {
    opener.querySelector('span')!.textContent = current().name;
    opener.ariaDescription = opener.dataset.hint = 'Board menu · ' + current().name;
    group.replaceChildren();
    for (const k of library.visible) {
      const tool = tools[k];
      const button = sym(tool.name, k, () => add(k), tool.name);
      if (tool.short) button.dataset.short = tool.short;
      group.append(button);
    }
    group.append(sym('More tools', 'plus', libraryTools, 'More'));
  }
  reflect();

  function download() {
    let include = false,
      all = false;
    const d = dialog(
      'Download board',
      el('p', '', 'Files include messages, links, drawings and layout. Timers travel paused.'),
      toggle('Include name lists and picks', false, (v) => (include = v)),
      el(
        'p',
        '',
        'Leave unchecked to omit all lists and picks. Check board titles, messages and drawings for names too. Anyone with the file can read it.',
      ),
    );
    if (library.entries.length > 1) d.append(toggle('Back up all boards on this device', false, (v) => (all = v)));
    const go = actionButton('primary', 'Download', async () => {
      go.disabled = true;
      const includeLists = include,
        backup = all;
      const snapshot = portable(board, includeLists);
      const title = current().name;
      const remaining = library.entries.slice(1);
      for (const input of d.querySelectorAll('input')) input.disabled = true;
      try {
        let data: unknown = snapshot;
        if (backup) {
          const boards: Named[] = [{ name: title, board: snapshot }];
          for (const item of remaining) {
            if (!d.open) return;
            boards.push({ name: item.name, board: portable((await store.read(item.id)).board, includeLists) });
          }
          if (!d.open) return;
          data = { format: 'tuno.boards', version: 1, boards };
        }
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        if (blob.size > (backup ? backupLimit : maxBytes)) {
          notice('File too large. Download individual boards up to 8 MB or a backup up to 64 MB.');
          return;
        }
        const a = el('a');
        a.download = backup ? 'rehearsals.boards.json' : title.replace(/[\\/:*?"<>|]/g, '-') + '.board.json';
        a.href = URL.createObjectURL(blob);
        a.click();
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
  const files = row(
    btn('Download board', download),
    btn('Open file', () => file.click()),
    file,
  );
  return { panel, files, list, changed, flush };
}
