import { community, names } from '../shared/brand/names.ts';
import { displayArt, displayLink, tutorialArt } from '../shared/ui/display-link.ts';
import { createArcadeArtwork } from '../shared/ui/arcade-artwork.ts';
import { getBuddy, subscribeBuddy } from '../shared/theme/buddy.ts';
import { onUnmount } from '../shared/ui/unmount.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { resourceArt } from '../official/site/scenes.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { getTheme, subscribeTheme } from '../shared/theme/state.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import { el } from '../shared/ui/components.ts';
import './resources.css';

interface PrintableCollection {
  id: string;
  title: string;
  packet: string;
  items: {
    id: string;
    title: string;
    alt: string;
    thumbnail: string;
    preview: string;
    pdf: string;
    paper: string;
    pages: number;
    tags?: string[];
  }[];
}

function link(href: string, label: string, style: string) {
  const a = el('a', style, label);
  a.href = href;
  return a;
}

function illustration(personal = false) {
  const image = el('img', 'resource-uno');
  image.alt = '';
  const update = () => { image.src = resourceArt(getTheme(), personal ? getBuddy() : 'Uno'); };
  update();
  onUnmount(image, subscribeTheme(update));
  if (personal) onUnmount(image, subscribeBuddy(update));
  return image;
}

const destinations = [
  { badge: 'note-sheet', title: 'Note Worksheets', href: '/resources/worksheets/?type=notes',
    description: 'Create note-reading worksheets with your choice of clefs, instruments and ranges.' },
  { badge: 'rhythm-sheet', title: 'Rhythm Worksheets', href: '/resources/worksheets/?type=rhythm',
    description: 'Generate rhythm-counting exercises with matching answer keys.' },
  { badge: 'staff-sheet', title: 'Staff Paper', href: '/resources/worksheets/?type=staff',
    description: 'Print blank music paper with the clefs and spacing you need.' },
  ...(community ? [] : [{ badge: 'color-sheet', title: 'Coloring Pages', href: '/resources/coloring/',
    description: `Color ${names.character} and his friends in musical adventures.` } as const]),
] as const;

function tutorialsLink(compact: boolean) {
  // Each page says where it was, so the library can lead back there.
  const card = link(compact ? '/learn/?from=home' : '/learn/?from=resources', '', compact ? 'resource-shortcut' : 'launcher-card tutorials');
  card.append(tutorialArt(), el(compact ? 'span' : 'h2', '', names.tutorials));
  if (!compact) card.append(el('p', '', names.tutorialsLine));
  return card;
}

function destinationLinks(compact: boolean) {
  const nav = el('nav', compact ? 'resource-shortcuts' : 'launcher-cards resource-grid');
  nav.ariaLabel = 'Teaching tools and printables';
  if (compact) nav.append(displayLink('resource-shortcut'));
  else {
    const display = link('/board/', '', 'launcher-card display-card');
    const title = el('h2', '', names.board);
    title.append(el('small', '', 'Classroom Display'));
    display.append(displayArt(), title,
      el('p', '', 'Put a tuner, metronome, timers and announcements on one screen. No class code needed.'));
    nav.append(display);
  }
  nav.append(tutorialsLink(compact));
  const face = () => getBuddy() === 'Uno' ? undefined : portrait(getBuddy(), true);
  for (const { badge, title, description, href } of destinations) {
    const card = link(href, '', compact ? 'resource-shortcut' : 'launcher-card');
    card.append(createArcadeArtwork(badge, compact ? face : undefined), el(compact ? 'span' : 'h2', '', title));
    if (!compact) card.append(el('p', '', description));
    nav.append(card);
  }
  return nav;
}

export function resourceCard() {
  const row = el('section', 'resource-card');
  const home = link('/resources/', '', 'resource-home');
  const copy = el('div');
  copy.append(el('h2', '', 'Teacher Resources'), el('span', 'browse', 'Browse all →'));
  const arrow = el('span', 'resource-chevron', '›');
  arrow.ariaHidden = 'true';
  home.append(illustration(true), copy, arrow);
  row.append(home, destinationLinks(true));
  return row;
}

export function mountHub(main: HTMLElement) {
  const hero = el('header', 'launcher-brand resource-hero');
  hero.append(illustration(), el('h1', '', 'Teacher Resources'),
    el('p', '', 'A classroom display, tutorials and printable activities.'));
  main.append(hero, destinationLinks(false), createAppFooter());
  mountLandscape(hero);
}

function download(url: string, label: string, name: string) {
  const a = link(url, label, 'resource-action');
  a.download = name;
  return a;
}

type Sheet = PrintableCollection['items'][number];

let importAttempt = 0;
async function downloadPacket(urls: string[]) {
  // A variable URL keeps the PDF library out of the launcher bundle.
  const moduleUrl = '/resources/packet.js' + (importAttempt ? '?retry=' + importAttempt : '');
  const { assemble }: { assemble: (urls: string[]) => Promise<Blob> } = await import(moduleUrl).catch(error => {
    // A browser may remember a failed module fetch for the life of this tab.
    importAttempt++;
    throw error;
  });
  const url = URL.createObjectURL(await assemble(urls));
  const a = download(url, '', `tUno-Coloring-Pages-${urls.length}.pdf`);
  a.click();
  // Allow time for the browser's download process to take ownership of the blob.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Both print paths use the same lossless Letter renders, without PDF viewer plug-ins.
async function printSheets(urls: string[]) {
  const pages = el('div', 'print-pages');
  for (const url of urls) {
    const image = el('img', 'print-sheet');
    image.alt = '';
    image.src = url;
    await image.decode();
    pages.append(image);
  }
  document.querySelector('.print-pages')?.remove();
  document.body.append(pages);
  const cleanup = () => pages.remove();
  window.addEventListener('afterprint', cleanup, { once: true });
  try {
    window.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}

function packetControls(base: string) {
  const entries = new Map<HTMLInputElement, Sheet>();
  const bar = el('div', 'selection-bar');
  bar.setAttribute('role', 'group');
  bar.ariaLabel = 'Selected pages';
  const status = el('span', 'selection-count');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  const actions = el('div', 'selection-actions');
  const all = el('button', '', 'Select all');
  const clear = el('button', '', 'Clear');
  const print = el('button', 'resource-action print-selected', 'Print selected');
  const save = el('button', 'resource-action', 'Download selected');
  actions.append(all, clear, print, save);
  bar.append(status, actions);

  let lastChanged: HTMLInputElement | undefined;
  const selected = () => [...entries].filter(([input]) => input.checked).map(([, item]) => item);
  function update() {
    const count = selected().length;
    actions.hidden = !count;
    bar.classList.toggle('active', count > 0);
    status.textContent = `${count} ${count === 1 ? 'page' : 'pages'} selected`;
  }
  actions.hidden = true;
  all.onclick = () => {
    for (const input of entries.keys()) input.checked = true;
    update();
  };
  clear.onclick = () => {
    const visible = [...entries.keys()].find(input => {
      const rect = input.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= bar.getBoundingClientRect().top;
    });
    const first = visible ?? lastChanged;
    for (const input of entries.keys()) input.checked = false;
    update();
    first?.focus();
  };
  async function run(printing: boolean) {
    const items = selected();
    const trigger = printing ? print : save;
    const controls = [...actions.querySelectorAll('button'), ...entries.keys()];
    for (const control of controls) control.disabled = true;
    status.textContent = printing ? 'Preparing print…' : 'Building PDF…';
    try {
      if (printing && typeof window.print === 'function') await printSheets(items.map(item => base + item.preview));
      else await downloadPacket(items.map(item => base + item.pdf));
      update();
    } catch {
      status.textContent = printing ? 'Print failed. Try Download selected.' : 'PDF unavailable. Check your connection and retry.';
    } finally {
      for (const control of controls) control.disabled = false;
      if (document.activeElement === document.body) trigger.focus({ preventScroll: true });
    }
  }
  print.onclick = () => void run(true);
  save.onclick = () => void run(false);
  function checkbox(item: Sheet) {
    const label = el('label', 'select-sheet');
    const jump = el('button', 'jump-to-packet resource-action', 'Go to selected pages');
    jump.onclick = () => all.focus();
    const input = el('input');
    input.type = 'checkbox';
    input.ariaLabel = 'Select ' + item.title;
    input.autocomplete = 'off';
    input.onchange = () => {
      lastChanged = input;
      update();
      // Keep the newly checked corner visible as the toolbar takes its space.
      label.scrollIntoView({ block: 'nearest' });
    };
    entries.set(input, item);
    label.append(input);
    const controls = document.createDocumentFragment();
    controls.append(label, jump);
    return controls;
  }
  return { bar, checkbox };
}

function collectionView(collection: PrintableCollection) {
  const section = el('section', 'printables');
  const base = '/resources/' + collection.id + '/';
  const selection = packetControls(base);
  const summary = el('header', 'collection-header');
  const copy = el('div');
  const count = collection.items.reduce((sum, item) => sum + item.pages, 0);
  copy.append(el('h2', '', 'Choose your pages'),
    el('p', '', `${count} pages · ${collection.items[0]!.paper} · Black and white`));
  summary.append(illustration(), copy, download(base + collection.packet, 'Download all pages', collection.packet));
  const gallery = el('div', 'sheet-gallery');
  const dialog = el('dialog', 'sheet-dialog');
  dialog.setAttribute('aria-label', 'Page preview');
  const close = el('button', 'resource-action', 'Close');
  close.onclick = () => dialog.close();
  const image = el('img');
  const open = link('', 'Open PDF ↗', 'resource-action');
  open.target = '_blank';
  open.rel = 'noopener';
  const toolbar = el('div', 'sheet-actions');
  toolbar.append(open, close);
  dialog.append(toolbar, image);
  for (const item of collection.items) {
    const card = el('article', 'sheet-card');
    const preview = el('button', 'sheet-preview');
    preview.ariaLabel = 'Preview ' + item.title;
    preview.setAttribute('aria-haspopup', 'dialog');
    const thumbnail = el('img');
    thumbnail.alt = item.alt;
    thumbnail.loading = 'lazy';
    thumbnail.src = base + item.thumbnail;
    preview.append(thumbnail);
    preview.onclick = () => {
      image.src = base + item.preview;
      image.alt = item.alt;
      open.href = base + item.pdf;
      dialog.showModal();
      dialog.scrollTop = 0;
    };
    const title = el('h3');
    const pdf = link(base + item.pdf, item.title, 'open-pdf');
    pdf.target = '_blank';
    pdf.rel = 'noopener';
    pdf.ariaLabel = item.title + ' — Open PDF in a new tab';
    title.append(pdf);
    const actions = el('div', 'sheet-actions');
    const print = el('button', 'resource-action', 'Print');
    print.ariaLabel = 'Print ' + item.title;
    print.onclick = async () => {
      if (!window.print) return pdf.click();
      print.disabled = true;
      print.textContent = 'Loading…';
      try {
        await printSheets([base + item.preview]);
      } catch {
        pdf.textContent = 'Open PDF to print';
        pdf.focus();
      } finally {
        print.disabled = false;
        print.textContent = 'Print';
      }
    };
    const save = download(pdf.href, 'PDF ↓', item.id + '.pdf');
    save.ariaLabel = 'Download PDF — ' + item.title;
    actions.append(print, save);
    card.append(selection.checkbox(item), preview, title, actions);
    gallery.append(card);
  }
  section.append(summary, gallery, dialog);
  document.body.append(selection.bar);
  return section;
}

export function mountColoring(main: HTMLElement, collections: PrintableCollection[]) {
  const heading = el('header', 'launcher-brand');
  heading.append(el('h1', '', 'Coloring Pages'));
  main.append(heading, ...collections.map(collectionView), createAppFooter());
  mountLandscape(heading);
}
