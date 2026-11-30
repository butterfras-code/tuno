import { createAppFooter } from '../shared/ui/app-footer.ts';
import './styles.css';
import tuneArtwork from '../assets/launcher/tune.svg';
import tuneFiresideArtwork from '../assets/launcher/tune-fireside.svg';
import notesArtwork from '../assets/launcher/notes.svg';
import notesFiresideArtwork from '../assets/launcher/notes-fireside.svg';
import rhythmArtwork from '../assets/launcher/rhythm.svg';
import rhythmFiresideArtwork from '../assets/launcher/rhythm-fireside.svg';
import playArtwork from '../assets/launcher/play-time.svg';
import playFiresideArtwork from '../assets/launcher/play-time-fireside.svg';
import hotDogArtwork from '../assets/launcher/hot-dog.svg';
import hotDogFiresideArtwork from '../assets/launcher/hot-dog-fireside.svg';
import yardGuardArtwork from '../assets/launcher/yard-guard.svg';
import yardGuardFiresideArtwork from '../assets/launcher/yard-guard-fireside.svg';
import memoryArtwork from '../assets/uno-happy.svg';
import memoryFiresideArtwork from '../assets/uno-happy-fireside.svg';
import { el } from '../shared/ui/components.ts';
import { prepareSuiteOffline } from '../distribution/suite-offline.ts';
import { initTheme, subscribeTheme } from '../shared/theme/state.ts';
import { pickAsset, type ThemedAssetVariants } from '../shared/theme/assets.ts';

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
function launcherCard(name: string, subtitle: string, href: string, variants: ThemedAssetVariants) {
  const card = el('a', 'launcher-card'); card.href = href;
  const arrow = el('span', 'launcher-arrow', '→'); arrow.setAttribute('aria-hidden', 'true');
  card.append(artwork(variants), el('h2', '', name), el('p', '', subtitle), arrow);
  return card;
}
if (arcade) {
  const back = el('a', 'arcade-back', '← Practice tools'); back.href = '/';
  main.append(back);
  brand.append(el('h1', '', 'Play Time'), el('p', '', 'Uno’s musical arcade'));
  const memory = launcherCard('Uno Says', 'Read, Remember, and Repeat the sequence to earn treats!', '/notes/?game=memory',
    { default: memoryArtwork, fireside: memoryFiresideArtwork });
  memory.classList.add('memory-card');
  memory.setAttribute('aria-label', 'Play Uno Says');
  const hotDog = launcherCard('Hot Dog', '2–8 players · Take turns reading notes before the beat runs out.', '/notes/?game=hot-dog',
    { default: hotDogArtwork, fireside: hotDogFiresideArtwork });
  hotDog.classList.add('hot-dog-card');
  hotDog.setAttribute('aria-label', 'Play Hot Dog');
  const yardGuard = launcherCard('Yard Guard', 'Read notes to power up Uno’s bark and guard the yard!', '/notes/?game=yard-guard',
    { default: yardGuardArtwork, fireside: yardGuardFiresideArtwork });
  yardGuard.classList.add('yard-guard-card');
  yardGuard.setAttribute('aria-label', 'Play Yard Guard');
  cards.append(memory, hotDog, yardGuard);
} else {
  brand.append(el('h1', '', 'tUno'), el('p', '', "Uno's Practice Tools"));
  cards.append(
    launcherCard('tUno', 'Tuner, Tone Generator & Metronome', '/tune/', { default: tuneArtwork, fireside: tuneFiresideArtwork }),
    launcherCard('tuNotes', 'Note Reading Practice', '/notes/', { default: notesArtwork, fireside: notesFiresideArtwork }),
    launcherCard('Uno234', 'Rhythm & Counting Practice', '/rhythm/', { default: rhythmArtwork, fireside: rhythmFiresideArtwork }),
    launcherCard('Play Time', 'Arcade', '/arcade/', { default: playArtwork, fireside: playFiresideArtwork }),
  );
}
main.append(brand, cards);
subscribeTheme(theme => {
  for (const item of cardImages) item.image.src = pickAsset(item.variants, theme);
});
const status = el('div');
const footer = createAppFooter({ status });
main.append(footer);
prepareSuiteOffline(status);
