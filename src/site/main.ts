import { names as brandNames } from '../shared/brand/names.ts';
import { mountLandscape } from '../official/site/landscape.ts';
import { arcadeActivities, type ArcadeActivity } from '../shared/classroom/activities.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import './styles.css';
import './yard.css';
import './classic.css';
import './learn.css';
import { mountColoring, mountHub, resourceCard } from './resources.ts';
import { tutorialArt } from '../shared/ui/display-link.ts';
import { getBuddy, subscribeBuddy } from '../shared/theme/buddy.ts';
import { homeDisplay, illustrations } from '../official/site/scenes.ts';
import { createArcadeArtwork } from '../shared/ui/arcade-artwork.ts';
import { el } from '../shared/ui/components.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { initTheme, getTheme, subscribeTheme } from '../shared/theme/state.ts';


import { classEntry, needsRefresh } from '../shared/classroom/suite.ts';
import { startWithClass } from '../shared/classroom/suite-start.ts';
import { activeRoom } from '../shared/classroom/connection.ts';
import { shellBar } from '../shared/ui/shell.ts';
import { onUnmount } from '../shared/ui/unmount.ts';

function lobbyNotesArt() {
  const scene = illustrations.find(item => item.id === 'notes')!;
  const image = el('img');
  image.alt = '';
  image.src = scene.source(false, getTheme());
  onUnmount(image, subscribeTheme(theme => { image.src = scene.source(false, theme); }));
  return image;
}

declare const COMMUNITY_BUILD: boolean;
const collections = document.querySelector('#collections');
const resources = document.querySelector<HTMLElement>('main[data-page="resources"]');
const learn = document.querySelector<HTMLElement>('main[data-page="learn"]');
startWithClass(() => {
if (resources) {
  if (!activeRoom()) resources.before(shellBar(collections ? 'Coloring Pages' : 'Teacher Resources', classEntry()));
  initTheme();
  if (!COMMUNITY_BUILD && collections) mountColoring(resources, JSON.parse(collections.textContent!));
  else mountHub(resources);
  return;
}
if (learn) {
  if (!activeRoom()) learn.before(shellBar(brandNames.tutorials, classEntry()));
  initTheme();
  // Its lists come from Watch, which nobody needs for choosing a tool or a game.
  void import('./learn.ts').then(({ mountLibrary }) => mountLibrary(learn)).catch(error => {
    console.error(error);
    needsRefresh(learn, 'This page didn’t open. Refresh to try again.');
  });
  return;
}
initTheme();
const main = document.querySelector('main')!;
const arcade = main.dataset.page === 'arcade';
const brand = el('header', 'launcher-brand');
const cards = el('nav', 'launcher-cards');
cards.setAttribute('aria-label', arcade ? 'Arcade games' : 'Practice tools');
function launcherCard(name: string, subtitle: string, href: string, image: HTMLImageElement) {
  const card = el('a', 'launcher-card'); card.href = href;
  const arrow = el('span', 'launcher-arrow', '→'); arrow.setAttribute('aria-hidden', 'true');
  const art = el('div','art'); art.append(image);
  if(!arcade) card.classList.add('story');
  const title = el('h2', '', name);
  if (!arcade) {
    const cue = el('span', 'classic-arrow');
    cue.setAttribute('aria-hidden', 'true');
    cue.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 12H20M13 5l7 7-7 7" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" fill="none"/></svg>';
    title.append(cue);
  }
  card.append(art, title, el('p', '', subtitle), arrow);
  return card;
}
if (arcade) {
  brand.append(el('h1', '', brandNames.arcade), el('p', '', `${brandNames.character}’s musical arcade`));
  const cardsByGame = {
    'memory': { description: 'Read, remember, and repeat the notes in order!', art: 'memory' },
    'hot-dog': { description: '2–8 players · Read your note in four beats!', art: 'hot-dog' },
    'yard-guard': { description: `Read notes to power up ${brandNames.character}’s bark and protect the yard!`, art: 'yard-guard' },
    'mutt-merge': { description: 'Slide matching notes together to make a double whole.', art: 'double-whole' },
    'yard-sweeper': { description: 'Read rhythms to find hidden surprises and clear the yard.', art: 'yard-sweeper' },
    'rhythm-craft': { description: `Read ${brandNames.character}’s blueprint and build the matching rhythm.`, art: 'rhythm-craft' },
    zoomies: { description: 'Race three buddies in a minute of note reading!', art: 'zoomies' },
    'fingering-explorer': { description: 'Explore strings and brass. Try a fingering and hear the note.', art: 'fingering-explorer' },
  } as const satisfies Record<ArcadeActivity, { description: string; art: Parameters<typeof createArcadeArtwork>[0] }>;
  for (const id of Object.keys(cardsByGame) as ArcadeActivity[]) {
    const { name, path, kind } = arcadeActivities[id];
    const { description, art } = cardsByGame[id];
    const card = launcherCard(name, description, path, createArcadeArtwork(art));
    if (kind === 'sandbox') card.classList.add('sandbox');
    card.setAttribute('aria-label', 'Play ' + name);
    cards.append(card);
  }
  const lessons = launcherCard(brandNames.tutorials, brandNames.tutorialsLine, '/learn/?from=arcade', tutorialArt());
  lessons.classList.add('sandbox', 'tutorials');
  cards.append(lessons);
} else {
  brand.append(el('h1', '', brandNames.tuno), el('p', '', brandNames.suite));
  const compact=matchMedia('(max-width:700px)');
  const labels=[
    [brandNames.tuno, 'Tuner, Tone Generator & Metronome'],
    [brandNames.tunotes, 'Note Reading Practice'],
    [brandNames.rhythm, 'Rhythm & Counting Practice'],
    [brandNames.arcade, 'Arcade'],
  ] as const;
  illustrations.forEach((scene,i)=>{
    const image=el('img'); image.alt='';
    const update=()=>{image.src=scene.source(compact.matches, getTheme(), getBuddy())};
    update();
    compact.addEventListener('change',update);
    onUnmount(image, subscribeTheme(update));
    onUnmount(image, subscribeBuddy(update));
    onUnmount(image, () => compact.removeEventListener('change',update));
    const [name,subtitle]=labels[i]!;
    cards.append(launcherCard(name,subtitle,'/'+scene.id+'/',image));
  });
}
if (!activeRoom()) main.before(shellBar(arcade ? brandNames.arcade : brandNames.tuno, classEntry()));
if (!arcade) {
  const header = el('div', 'launcher-heading-row');
  header.append(brand);
  main.append(header);
} else main.append(brand);
main.append(cards);
if (!arcade) {
  main.append(resourceCard());
  // Show & Tail appears both in Class and beside the printable shortcuts.
  if (location.pathname === '/') {
    for (const image of document.querySelectorAll<HTMLImageElement>('.display-link .display-art')) {
      const original = image.src;
      const update = () => { image.src = homeDisplay(getBuddy(), original); };
      update();
      onUnmount(image, subscribeTheme(update));
      onUnmount(image, subscribeBuddy(update));
    }
  }
}
mountLandscape(brand.parentElement === main ? brand : brand.parentElement!);
const status = el('div');
const footer = createAppFooter({ status });
main.append(footer);
if (/^\/(class|join)\/?$/.test(location.pathname)) {
  status.classList.add('class-connectivity');
  status.append(el('p', '', 'Class requires internet. For offline solo practice, open each tool online first and wait for “Offline ready”.'));
  prepareSuiteOffline();
} else prepareSuiteOffline(status);

}, lobbyNotesArt);
