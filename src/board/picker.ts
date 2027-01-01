import { celebrate } from './cast.ts';
import type { Of } from './model.ts';
import { actionButton, btn, dialog, el, icon, input, row, sym, toggle, type View } from './ui.ts';

export function picker(d: Of<'picker'>, { body, controls, edit: editor, dispose, changed }: View) {
  const name = el('strong', 'picked'),
    status = el('span', 'pick-status');
  name.role = 'status';
  // Let a longer section name use multiple lines at the largest size that fits.
  function fitName() {
    if (!name.clientHeight) return;
    // Prefer whole words. An unusually long name may need to wrap within a word.
    for (const wrap of ['normal', 'anywhere']) {
      name.style.overflowWrap = wrap;
      let lo = wrap === 'normal' ? 14 : 1,
        hi = Math.min(name.clientHeight, 320);
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        name.style.fontSize = mid + 'px';
        if (name.scrollHeight > name.clientHeight || name.scrollWidth > name.clientWidth) hi = mid - 1;
        else lo = mid + 1;
      }
      if (hi >= 14 || wrap === 'anywhere') {
        name.style.fontSize = Math.max(1, hi) + 'px';
        break;
      }
    }
  }
  const observer = new ResizeObserver(fitName);
  observer.observe(name);
  void document.fonts.ready.then(fitName);
  dispose(() => observer.disconnect());
  let previous: number[] | undefined;
  function update() {
    show();
    changed();
  }
  function attendance(out: number[]) {
    if (out.length) d.out = out;
    else delete d.out;
    d.used = d.used.filter((i) => !out.includes(i));
    previous = undefined;
  }
  function options() {
    const panel = dialog('Name picker');
    const last = d.used.at(-1);
    const apply = (label: string, change: () => void) =>
      btn(label, () => {
        change();
        panel.close();
        update();
        (pick.disabled ? more : pick).focus();
      });
    if (last !== undefined) {
      panel.append(
        row(
          apply('Undo pick', () => {
            d.used = previous ?? d.used.slice(0, -1);
            previous = undefined;
          }),
          apply('Sit out', () => attendance([...(d.out ?? []), last])),
        ),
      );
    }
    const reset = apply('Reset round', () => {
      d.used = [];
      previous = undefined;
    });
    reset.disabled = !d.used.length;
    panel.append(
      row(
        reset,
        btn('Attendance', () => {
          panel.close();
          roster();
        }),
      ),
    );
    panel.append(
      toggle('Allow repeats', !d.avoid, () => {
        panel.close();
        repeat.click();
      }),
    );
    if (d.used.length) {
      const history = el('div', 'picker-roster');
      for (const i of d.used.slice().reverse()) history.append(el('div', '', d.names[i]!));
      panel.append(el('strong', '', 'Picked · newest first'), history);
    }
  }
  function roster() {
    const out = new Set(d.out);
    const search = input('Find a name', '', 100);
    search.placeholder = 'Find a name';
    const count = el('small');
    const people = el('div', 'picker-roster');
    const panel = dialog('Attendance', count, search, people);
    const summary = () => (count.textContent = d.names.length - out.size + ' in · ' + out.size + ' out');
    function filter() {
      people.replaceChildren();
      d.names.forEach((n, i) => {
        if (!n.toLowerCase().includes(search.value.trim().toLowerCase())) return;
        people.append(
          toggle(n, !out.has(i), (checked) => {
            if (checked) out.delete(i);
            else out.add(i);
            summary();
          }),
        );
      });
      if (!people.childElementCount) people.textContent = 'No matches';
      summary();
    }
    search.oninput = filter;
    panel.append(
      row(
        btn('All present', () => {
          out.clear();
          search.value = '';
          filter();
        }),
        actionButton('primary', 'Done', () => {
          attendance([...out]);
          panel.close();
          update();
        }),
      ),
    );
    filter();
    search.focus();
  }
  const more = sym('Picker options', 'more', options);
  more.title = 'Picker options';
  function show() {
    repeat.ariaPressed = String(!d.avoid);
    repeat.dataset.hint = d.avoid ? 'No repeats · Allow repeats' : 'Repeats allowed · Avoid repeats';
    const last = d.used.at(-1);
    const total = d.names.length - (d.out?.length ?? 0);
    const done = d.avoid && d.used.length === total;
    name.textContent = last === undefined ? (total ? 'Who’s next?' : 'Everyone out') : d.names[last]!;
    name.style.setProperty('--length', String(Math.max(6, name.textContent.length)));
    status.textContent = !total
      ? ''
      : done
        ? 'Everyone picked'
        : d.avoid
          ? total - d.used.length + ' left'
          : 'Repeats on';
    if (total && d.out?.length) status.textContent += ' · ' + d.out.length + ' out';
    pick.textContent = done && total ? 'New round' : 'Pick a name';
    pick.disabled = !total;
    const actions = row(pick);
    actions.classList.add('picker-actions');
    if (last !== undefined) {
      const cheer = actionButton('alternative', 'Celebrate', () => celebrate('standard', d.names[last]));
      cheer.ariaLabel = 'Celebrate ' + d.names[last];
      cheer.prepend(icon('celebrate'));
      const superCheer = actionButton('cta', 'Super', () => celebrate('super', d.names[last]));
      superCheer.ariaLabel = 'Super celebration for ' + d.names[last];
      superCheer.prepend(icon('super'));
      actions.append(cheer, superCheer);
    }
    actions.append(more);
    if (d.names.length) body.replaceChildren(name, status, actions);
    else body.replaceChildren(actionButton('primary', 'Add names', edit));
    fitName();
  }
  const pick = actionButton('primary', 'Pick a name', () => {
    previous = [...d.used];
    if (!d.avoid || d.used.length === d.names.length - (d.out?.length ?? 0)) d.used = [];
    const pool = d.names.map((_, i) => i).filter((i) => !d.used.includes(i) && !d.out?.includes(i));
    d.used.push(pool[Math.floor(Math.random() * pool.length)]!);
    update();
    pick.focus();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      name.animate(
        [
          { opacity: 0, transform: 'scale(.75)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        320,
      );
  });
  function edit() {
    const list = el('textarea', 'ui-control');
    list.ariaLabel = 'Names';
    list.spellcheck = false;
    list.rows = 7;
    list.maxLength = 51000;
    list.value = d.names.join('\n');
    list.placeholder = 'Paste a column or comma-separated list';
    const preview = el('p');

    const parse = () =>
      list.value
        .split(/[\n,\t]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const panel = editor(
      'Edit names',
      el('small', '', 'One per line · Unchanged names keep their turns'),
      list,
      preview,
    );
    const save = actionButton('primary', 'Save list', () => {
      const names = parse();
      // Match each occurrence once so two students with the same label keep separate turns.
      const matched = new Set<number>();
      const mapping = d.names.map((old) => {
        const i = names.findIndex((n, i) => n === old && !matched.has(i));
        matched.add(i);
        return i;
      });
      const remap = (indices: number[]) => indices.map((i) => mapping[i]!).filter((i) => i >= 0);
      d.used = remap(d.used);
      attendance(remap(d.out ?? []));
      d.names = names;

      show();
      changed();
      panel.close();
    });
    function check() {
      const names = parse();
      save.disabled = names.length > 500 || names.some((s) => s.length > 100);
      preview.textContent = save.disabled
        ? 'Use up to 500 entries, 100 characters each.'
        : names.length + ' entries';
      const duplicates = names.length - new Set(names).size;
      if (duplicates && !save.disabled)
        preview.textContent += ' · ' + duplicates + ' repeated (counted separately)';
    }
    list.oninput = check;
    list.onpaste = (e) => {
      const s = e.clipboardData?.getData('text/plain');
      if (!s) return;
      e.preventDefault();
      list.setRangeText(
        s.slice(0, 51000).replace(/[,\t\r\n]+/g, '\n'),
        list.selectionStart,
        list.selectionEnd,
        'end',
      );
      check();
    };
    panel.append(
      row(
        btn('Preview lines', () => {
          list.value = parse().join('\n');
          check();
        }),
        save,
      ),
    );
    check();
    list.focus();
  }
  const repeat = sym('Allow repeats', 'repeat', () => {
    previous = undefined;
    d.avoid = !d.avoid;
    d.used = [];
    show();
    changed();
  });
  const list = sym('Edit names', 'list', edit);
  controls.append(repeat, list);
  show();
}
