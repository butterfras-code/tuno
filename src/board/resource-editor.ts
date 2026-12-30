import { select } from '../shared/ui/components.ts';
import {
  completeLink,
  destination,
  embedUrl,
  maxResources,
  presentation,
  resource,
  suggestResource,
  types,
  type Resource,
  type Resources,
} from './resource.ts';
import { actionButton, btn, dialog, el, input, labeled, row, sym, toggle } from './ui.ts';

export function editResources(data: Resources, save: () => void, index = 0) {
  const entries = structuredClone(data.entries);
  const append = index === entries.length;
  if (append) entries.push(resource());
  const first = entries[0]!;
  // Older single views stored presentation separately from the collection action.
  if (data.mode !== 'Collection') first.action = data.mode === 'Link' ? 'New tab' : data.mode;
  const chosen = new Set(entries.filter((r) => r.url));
  const customIcon = new Set(entries.filter((r) => r.url && r.type !== suggestResource(r.url).type));
  const heading = input('Collection title', data.heading, 80);
  heading.placeholder = 'Collection title (optional)';
  const list = el('div', 'resource-fields');
  const title = !data.entries.length ? 'New resource' : append ? 'Add to this widget' : 'Edit resources';
  const content = el('div', 'resource-content');
  content.append(heading, list);
  const panel = dialog(title, content);
  panel.classList.add('resource-editor');
  function valid() {
    const invalid = entries.findIndex((r) => !destination(r.url));
    if (invalid < 0) return true;
    if (invalid !== index) refresh(invalid);
    list.querySelector('input')?.reportValidity();
    return false;
  }
  const add = btn('Add link', () => {
    if (!valid()) return;
    entries.push(resource());
    refresh(entries.length - 1);
  });
  const submit = actionButton('primary', 'Done', () => {
    if (!valid()) return;
    for (const r of entries) r.url = destination(r.url);
    Object.assign(data, { entries, heading: heading.value.trim(), mode: presentation(entries) });
    panel.close();
    save();
  });
  panel.append(row(add, submit));

  function refresh(active: number) {
    index = active;
    const many = entries.length > 1;
    heading.hidden = !many;
    add.disabled = entries.length >= maxResources;
    list.replaceChildren();
    const r = entries[index]!;
    if (!many && r.action === 'Present') r.action = 'New tab';
    const url = input('Link', r.url, 512);
    url.inputMode = 'url';
    url.autocapitalize = 'none';
    url.placeholder = 'Paste one or more links';
    const title = input('Title', r.title, 80);
    title.oninput = () => (r.title = title.value);
    const card = el('div', 'resource-fields');
    const options = el('details');
    const description = input('Description', r.description, 160);
    description.oninput = () => (r.description = description.value);
    const display = input('Short text', r.display, 80);
    display.oninput = () => (r.display = display.value);
    const short = labeled('Short text', display);
    short.hidden = !r.showUrl;
    const icon = select(
      types.map((value) => ({ value, label: value })),
      (value) => {
        customIcon.add(r);
        r.type = value as Resource['type'];
      },
    );
    const choices = row();
    choices.classList.add('resource-choices');
    choices.role = 'group';
    choices.ariaLabel = 'Presentation';
    function choice(label: string, action: Resource['action']) {
      const control = btn(label, () => {
        chosen.add(r);
        r.action = action;
        sync();
      });
      control.value = action;
      choices.append(control);
      return control;
    }
    choice('Link', 'New tab');
    choice('QR code', 'QR code');
    const embed = choice('Embed', 'Embed');
    if (many) choice('Present', 'Present');
    function sync() {
      url.setCustomValidity(
        destination(r.url) ? '' : 'That doesn’t look like a web address. Try something like google.com.',
      );
      title.placeholder = destination(r.url) ? new URL(r.url).hostname : 'Optional';
      icon.value = r.type;
      embed.disabled = !embedUrl(r.url);
      embed.title = embed.disabled
        ? 'Use a YouTube, Google Slides, Docs, Sheets or Drive share link'
        : 'Show a player on request';
      for (const control of choices.querySelectorAll('button'))
        control.ariaPressed = String(r.action === control.value);
    }
    url.oninput = () => {
      r.url = completeLink(url.value) || url.value.trim();
      const suggestion = suggestResource(r.url);
      if (!customIcon.has(r)) r.type = suggestion.type;
      if (r.action === 'Embed' && !embedUrl(r.url)) chosen.delete(r);
      if (!chosen.has(r)) r.action = suggestion.action;
      sync();
    };
    url.onblur = () => {
      if (destination(r.url)) url.value = r.url;
    };
    url.onpaste = (event) => {
      const text = event.clipboardData?.getData('text/plain').trim();
      if (!text) return;
      const links = text.split(/\s+/).map(completeLink);
      if (links.length === 1 && text.length <= 512) return;
      event.preventDefault();
      if (links.includes('') || entries.length + links.length - 1 > maxResources) {
        url.setCustomValidity(
          'Check each link, like google.com. Use up to 24 links of 512 characters each.',
        );
        url.reportValidity();
        return;
      }
      url.value = links[0]!;
      url.dispatchEvent(new Event('input'));
      entries.splice(
        index + 1,
        0,
        ...links.slice(1).map((v) => ({ ...resource('', v), ...suggestResource(v) })),
      );
      refresh(index);
    };
    sync();
    options.append(
      el('summary', '', 'Options'),
      labeled('Description', description),
      labeled('Icon', icon),
      toggle('Show URL or short text', r.showUrl, (v) => {
        r.showUrl = v;
        short.hidden = !v;
      }),
      short,
      el('small', '', 'Exports include the full link. Use share links without passwords or access tokens.'),
    );
    card.append(labeled('Link', url), choices, labeled('Title', title), options);
    if (many) {
      function move(to: number) {
        entries.splice(index, 1);
        entries.splice(to, 0, r);
        refresh(to);
      }
      const up = sym('Move up', 'up', () => move(index - 1));
      const down = sym('Move down', 'down', () => move(index + 1));
      up.disabled = !index;
      down.disabled = index === entries.length - 1;
      const copy = btn('Duplicate', () => {
        entries.splice(index + 1, 0, { ...r });
        refresh(index + 1);
      });
      copy.disabled = add.disabled;
      const remove = btn('Remove', () => {
        entries.splice(index, 1);
        refresh(Math.min(index, entries.length - 1));
      });
      card.append(row(up, down, copy, remove));
    }
    entries.forEach((entry, i) => {
      const label =
        entry.title.trim() || (destination(entry.url) ? new URL(entry.url).hostname : 'New resource');
      list.append(i === index ? card : btn(i + 1 + '. ' + label, () => refresh(i)));
    });
    url.focus();
    if (!index) content.scrollTop = 0;
    else card.scrollIntoView({ block: 'nearest' });
    url.select();
  }
  refresh(index);
}
