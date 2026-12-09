import { arcadeActivities, type ArcadeActivity } from '../shared/classroom/activities.ts';
import { createAppFooter } from '../shared/ui/app-footer.ts';
import './styles.css';
import tuneArtwork from '../assets/launcher/tune.svg';
import tuneFiresideArtwork from '../assets/launcher/tune-fireside.svg';
import tuneWonderlandArtwork from '../assets/launcher/tune-wonderland.svg';
import notesArtwork from '../assets/launcher/notes.svg';
import notesFiresideArtwork from '../assets/launcher/notes-fireside.svg';
import notesWonderlandArtwork from '../assets/launcher/notes-wonderland.svg';
import rhythmArtwork from '../assets/launcher/rhythm.svg';
import rhythmFiresideArtwork from '../assets/launcher/rhythm-fireside.svg';
import rhythmWonderlandArtwork from '../assets/launcher/rhythm-wonderland.svg';
import playArtwork from '../assets/launcher/play-time.svg';
import playFiresideArtwork from '../assets/launcher/play-time-fireside.svg';
import playWonderlandArtwork from '../assets/launcher/play-time-wonderland.svg';
import { createArcadeArtwork } from '../shared/ui/arcade-artwork.ts';
import { el } from '../shared/ui/components.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { initTheme, subscribeTheme } from '../shared/theme/state.ts';
import { pickAsset, type ThemedAssetVariants } from '../shared/theme/assets.ts';

import { startWithClass, classEntry } from '../shared/classroom/suite.ts';
import { activeRoom } from '../shared/classroom/connection.ts';
startWithClass(() => {
initTheme();
const main = document.querySelector('main')!;
const arcade = main.dataset.page === 'arcade';
const brand = el('header', 'launcher-brand');
const cardImages: { image: HTMLImageElement; variants: ThemedAssetVariants }[] = [];
function artwork(variants: ThemedAssetVariants) {
  const image = el('img'); image.src = pickAsset(variants); image.alt = '';
  cardImages.push({ image, variants });
  return image;
}
const cards = el('nav', 'launcher-cards');
cards.setAttribute('aria-label', arcade ? 'Arcade games' : 'Practice tools');
function launcherCard(name: string, subtitle: string, href: string, image: HTMLImageElement) {
  const card = el('a', 'launcher-card'); card.href = href;
  const arrow = el('span', 'launcher-arrow', '→'); arrow.setAttribute('aria-hidden', 'true');
  card.append(image, el('h2', '', name), el('p', '', subtitle), arrow);
  return card;
}
if (arcade) {
  const back = el('a', 'arcade-back', '← Practice tools'); back.href = '/';
  main.append(back);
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
  cards.append(
    launcherCard('tUno', 'Tuner, Tone Generator & Metronome', '/tune/', artwork({ default: tuneArtwork, fireside: tuneFiresideArtwork, wonderland: tuneWonderlandArtwork })),
    launcherCard('tuNotes', 'Note Reading Practice', '/notes/', artwork({ default: notesArtwork, fireside: notesFiresideArtwork, wonderland: notesWonderlandArtwork })),
    launcherCard('Uno234', 'Rhythm & Counting Practice', '/rhythm/', artwork({ default: rhythmArtwork, fireside: rhythmFiresideArtwork, wonderland: rhythmWonderlandArtwork })),
    launcherCard('Play Time', 'Arcade', '/arcade/', artwork({ default: playArtwork, fireside: playFiresideArtwork, wonderland: playWonderlandArtwork })),
  );
}
if (!arcade && !activeRoom()) {
  const header = el('div', 'launcher-heading-row');
  header.append(brand, classEntry());
  main.append(header);
} else main.append(brand);
main.append(cards);
subscribeTheme(theme => {
  for (const item of cardImages) item.image.src = pickAsset(item.variants, theme);
});
const status = el('div');
const footer = createAppFooter({ status });
main.append(footer);
prepareSuiteOffline(status);

});
