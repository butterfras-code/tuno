import { mountLandscape } from './landscape.ts';
import { arcadeActivities, type ArcadeActivity } from '../shared/classroom/activities.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import './styles.css';
import './yard.css';
import { illustrations } from './scenes.ts';
import { createArcadeArtwork } from '../shared/ui/arcade-artwork.ts';
import { el } from '../shared/ui/components.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { initTheme } from '../shared/theme/state.ts';


import { startWithClass, classEntry } from '../shared/classroom/suite.ts';
import { activeRoom } from '../shared/classroom/connection.ts';
startWithClass(() => {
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
  card.append(art, el('h2', '', name), el('p', '', subtitle), arrow);
  return card;
}
if (arcade) {
  const back = el('a', 'arcade-back', '← Practice tools'); back.href = '/';
  brand.append(back);
  brand.append(el('h1', '', 'Play Time'), el('p', '', 'Uno’s musical arcade'));
  const cardsByGame = {
    'memory': { description: 'Read, Remember, and Repeat the sequence to earn treats!', art: 'memory' },
    'hot-dog': { description: '2–8 players · Take turns reading notes before the beat runs out.', art: 'hot-dog' },
    'yard-guard': { description: 'Read notes to power up Uno’s bark and guard the yard!', art: 'yard-guard' },
    'mutt-merge': { description: 'Slide matching notes together to make a double whole.', art: 'double-whole' },
    'yard-sweeper': { description: 'Watch your step! Read musical rhythms to find hidden surprises and help Uno clear the yard.', art: 'yard-sweeper' },
    'rhythm-craft': { description: 'Read Uno’s rhythm blueprint and build the matching notation.', art: 'rhythm-craft' },
  } as const satisfies Record<ArcadeActivity, { description: string; art: Parameters<typeof createArcadeArtwork>[0] }>;
  for (const id of Object.keys(cardsByGame) as ArcadeActivity[]) {
    const { name, path } = arcadeActivities[id];
    const { description, art } = cardsByGame[id];
    const card = launcherCard(name, description, path, createArcadeArtwork(art));
    card.setAttribute('aria-label', 'Play ' + name);
    cards.append(card);
  }
} else {
  brand.append(el('h1', '', 'tUno'), el('p', '', "Uno's Practice Tools"));
  const compact=matchMedia('(max-width:700px)');
  const labels=[
    ['tUno', 'Tuner, Tone Generator & Metronome'],
    ['tuNotes', 'Note Reading Practice'],
    ['Uno234', 'Rhythm & Counting Practice'],
    ['Play Time', 'Arcade'],
  ] as const;
  illustrations.forEach((scene,i)=>{
    const image=el('img'); image.alt='';
    const update=()=>{image.src=scene.source(compact.matches)};
    update();
    compact.addEventListener('change',update);
    const [name,subtitle]=labels[i]!;
    cards.append(launcherCard(name,subtitle,'/'+scene.id+'/',image));
  });
}
if (!arcade && !activeRoom()) {
  const header = el('div', 'launcher-heading-row');
  header.append(brand, classEntry());
  main.append(header);
} else main.append(brand);
main.append(cards);
mountLandscape(brand.parentElement === main ? brand : brand.parentElement!);
const status = el('div');
const footer = createAppFooter({ status });
main.append(footer);
prepareSuiteOffline(status);

});
