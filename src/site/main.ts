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
  const memory = launcherCard('Uno Says', 'Read, Remember, and Repeat the sequence to earn treats!', '/notes/?game=memory',
    createArcadeArtwork('memory'));
  memory.setAttribute('aria-label', 'Play Uno Says');
  const hotDog = launcherCard('Hot Dog', '2–8 players · Take turns reading notes before the beat runs out.', '/notes/?game=hot-dog',
    createArcadeArtwork('hot-dog'));
  hotDog.setAttribute('aria-label', 'Play Hot Dog');
  const yardGuard = launcherCard('Yard Guard', 'Read notes to power up Uno’s bark and guard the yard!', '/notes/?game=yard-guard',
    createArcadeArtwork('yard-guard'));
  yardGuard.setAttribute('aria-label', 'Play Yard Guard');
  const doubleWhole = launcherCard('Mutt Merge', 'Slide matching notes together to make a double whole.', '/notes/?game=mutt-merge',
    createArcadeArtwork('double-whole'));
  doubleWhole.setAttribute('aria-label', 'Play Mutt Merge');
  const sweeper = launcherCard('Yard Sweeper', 'Watch your step! Read musical rhythms to find hidden surprises and help Uno clear the yard.', '/notes/?game=yard-sweeper',
    createArcadeArtwork('yard-sweeper'));
  sweeper.setAttribute('aria-label', 'Play Yard Sweeper');
  cards.append(memory, hotDog, yardGuard, doubleWhole, sweeper);
} else {
  brand.append(el('h1', '', 'tUno'), el('p', '', "Uno's Practice Tools"));
  cards.append(
    launcherCard('tUno', 'Tuner, Tone Generator & Metronome', '/tune/', artwork({ default: tuneArtwork, fireside: tuneFiresideArtwork, wonderland: tuneWonderlandArtwork })),
    launcherCard('tuNotes', 'Note Reading Practice', '/notes/', artwork({ default: notesArtwork, fireside: notesFiresideArtwork, wonderland: notesWonderlandArtwork })),
    launcherCard('Uno234', 'Rhythm & Counting Practice', '/rhythm/', artwork({ default: rhythmArtwork, fireside: rhythmFiresideArtwork, wonderland: rhythmWonderlandArtwork })),
    launcherCard('Play Time', 'Arcade', '/arcade/', artwork({ default: playArtwork, fireside: playFiresideArtwork, wonderland: playWonderlandArtwork })),
  );
}
main.append(brand);
if (!arcade && !activeRoom()) main.append(classEntry());
main.append(cards);
subscribeTheme(theme => {
  for (const item of cardImages) item.image.src = pickAsset(item.variants, theme);
});
const status = el('div');
const footer = createAppFooter({ status });
main.append(footer);
prepareSuiteOffline(status);

});
