import { select } from '../shared/ui/components.ts';
import {
  actions,
  destination,
  embedUrl,
  maxResources,
  modes,
  resource,
  types,
  type Resources,
} from './resource.ts';
import { actionButton, btn, dialog, el, input, labeled, row, sym, toggle } from './ui.ts';

function choice<T extends string>(options: readonly T[], current: T, update: (value: T) => void) {
  const field = select(
    options.map((value) => ({ value, label: value })),
    (value) => update(value as T),
  );
  field.value = current;
  return field;
}

export function editResources(data: Resources, save: () => void) {
  const draft = structuredClone(data);
  const entries = draft.entries;
  if (!entries.length) entries.push(resource());
  const mode = choice(modes, draft.mode, (value) => {
    draft.mode = value;
    refresh();
  });
  const heading = input('Collection title', draft.heading, 80);
  const headingField = labeled('Collection title', heading);
  const list = el('div', 'resource-fields');
  const panel = dialog('Resources', labeled('Presentation', mode), headingField, list);
  panel.classList.add('resource-editor');
  const note = el('small', '', 'Single views use the first resource. Switch to Collection to see the rest.');
  const add = btn('Add resource', () => {
    entries.push(resource());
    refresh(entries.length - 1);
  });
  const submit = actionButton('primary', 'Save resources', () => {
    if (draft.mode !== 'Collection' && entries.slice(1).some((r) => !destination(r.url))) {
      mode.value = draft.mode = 'Collection';
      refresh();
    }
    for (const field of list.querySelectorAll('input[type=url]')) {
      const url = field as HTMLInputElement;
      if (!url.validity.valid) {
        const details = url.closest('details');
        if (details) details.open = true;
        url.reportValidity();
        return;
      }
    }
    draft.heading = heading.value.trim();
    for (const r of entries) r.url = destination(r.url.trim());
    Object.assign(data, draft);
    panel.close();
    save();
  });
  submit.classList.add('resource-save');
  panel.append(
    note,
    add,
    el('small', '', 'Use share links without passwords or access tokens. Exports include the full address.'),
    submit,
  );
  function refresh(focus?: number) {
    const many = draft.mode === 'Collection';
    headingField.hidden = add.hidden = !many;
    note.hidden = many || entries.length < 2;
    add.disabled = entries.length >= maxResources;
    list.replaceChildren();
    entries.forEach((r, i) => {
      if (!many && i > 0) return;
      const card = el('div', 'resource-fields');
      const title = input('Title', r.title, 80),
        url = input('HTTPS link', r.url, 512),
        description = input('Description', r.description, 160),
        display = input('Short text', r.display, 80);
      url.type = 'url';
      url.placeholder = 'https://…';
      const summary = el('summary');
      function updateTitle() {
        r.title = title.value;
        summary.textContent = i + 1 + '. ' + (r.title || 'Untitled resource');
      }
      title.oninput = updateTitle;
      updateTitle();
      description.oninput = () => (r.description = description.value);
      display.oninput = () => (r.display = display.value);
      const hint = el('small');
      function check() {
        r.url = url.value.trim();
        url.setCustomValidity(
          destination(r.url) ? '' : 'Enter an HTTPS address without a username or password.',
        );
        hint.textContent =
          (many ? r.action === 'Embed' : draft.mode === 'Embed') && !embedUrl(r.url)
            ? 'Use a YouTube, Google Slides, Docs, Sheets or Drive share link. Other sites open in a new tab.'
            : '';
      }
      url.oninput = check;
      check();
      if (many) {
        const move = (to: number) => {
          entries.splice(i, 1);
          entries.splice(to, 0, r);
          refresh(to);
        };
        const up = sym('Move up', 'up', () => move(i - 1)),
          down = sym('Move down', 'down', () => move(i + 1));
        up.disabled = !i;
        down.disabled = i === entries.length - 1;
        const copy = btn('Duplicate', () => {
          entries.splice(i + 1, 0, { ...r });
          refresh(i + 1);
        });
        copy.disabled = add.disabled;
        const remove = btn('Remove', () => {
          entries.splice(i, 1);
          refresh(Math.min(i, entries.length - 1));
        });
        const tools = row(up, down, copy, remove);
        tools.classList.add('resource-tools');
        const group = el('div', 'resource-group');
        const details = el('details');
        details.open = i === focus || entries.length === 1 || !r.url;
        details.append(summary, card);
        group.append(details, tools);
        list.append(group);
      }
      card.append(
        labeled('Title', title),
        labeled('HTTPS link', url),
        hint,
        labeled('Description', description),
        labeled(
          'Type',
          choice(types, r.type, (v) => (r.type = v)),
        ),
      );
      if (many)
        card.append(
          labeled(
            'Open with',
            choice(actions, r.action, (v) => {
              r.action = v;
              check();
            }),
          ),
        );
      const short = labeled('Short text', display);
      short.hidden = !r.showUrl;
      card.append(
        toggle('Show URL or short text', r.showUrl, (v) => {
          r.showUrl = v;
          short.hidden = !v;
        }),
        short,
      );
      if (!many && i === 0) list.append(card);
      if (i === focus) title.focus();
    });
  }
  refresh();
  mode.focus();
}
