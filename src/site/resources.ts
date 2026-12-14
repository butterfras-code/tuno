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
  packets?: { title: string; pages: number; pdf: string }[];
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

function illustration() {
  const image = el('img', 'resource-uno');
  image.alt = '';
  image.src = resourceArt(getTheme());
  subscribeTheme(theme => { image.src = resourceArt(theme); });
  return image;
}

export function resourceCard() {
  const card = link('/resources/', '', 'resource-card');
  const copy = el('div');
  copy.append(el('h2', '', 'Teacher Resources'), el('p', '', 'Free printable activities for your classroom.'));
  const arrow = el('span', 'resource-chevron', '›');
  arrow.ariaHidden = 'true';
  card.append(illustration(), copy, el('span', 'browse', 'Browse resources'), arrow);
  return card;
}

function download(url: string, label: string, name: string) {
  const a = link(url, label, 'resource-action');
  a.download = name;
  return a;
}

// Printing a single lossless page avoids PDF plug-in and cross-frame print restrictions.
async function printSheet(url: string, fallback: HTMLAnchorElement, button: HTMLButtonElement) {
  if (!window.print) {
    fallback.click();
    return;
  }
  const sheet = el('img', 'print-sheet');
  sheet.alt = '';
  sheet.src = url;
  button.disabled = true;
  button.textContent = 'Loading…';
  try {
    await sheet.decode();
    // Some browsers return from print() before capturing the document.
    document.querySelector('.print-sheet')?.remove();
    document.body.append(sheet);
    window.addEventListener('afterprint', () => sheet.remove(), { once: true });
    window.print();
  } catch {
    sheet.remove();
    fallback.textContent = 'Open PDF to print';
    fallback.focus();
  } finally {
    button.disabled = false;
    button.textContent = 'Print';
  }
}

function collectionView(collection: PrintableCollection) {
  const section = el('section', 'printables');
  const base = '/resources/' + collection.id + '/';
  const summary = el('header', 'collection-header');
  const copy = el('div');
  const count = collection.items.reduce((sum, item) => sum + item.pages, 0);
  copy.append(el('h2', '', collection.title),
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
    print.onclick = () => void printSheet(base + item.preview, pdf, print);
    const save = download(pdf.href, 'PDF ↓', item.id + '.pdf');
    save.ariaLabel = 'Download PDF — ' + item.title;
    actions.append(print, save);
    card.append(preview, title, actions);
    gallery.append(card);
  }
  section.append(summary, gallery, dialog);
  if (collection.packets?.length) {
    const packets = el('div', 'packet-downloads');
    packets.append(el('h3', '', 'Download smaller sets'));
    for (const packet of collection.packets) {
      packets.append(download(base + packet.pdf, `${packet.title} · ${packet.pages} pages ↓`, packet.pdf));
    }
    section.append(packets);
  }
  return section;
}

export function mountResources(main: HTMLElement, collections: PrintableCollection[]) {
  const heading = el('header', 'launcher-brand');
  heading.append(link('/', '← Home', 'arcade-back'), el('h1', '', 'Teacher Resources'));
  main.append(heading, ...collections.map(collectionView), createAppFooter());
  mountLandscape(heading);
}
