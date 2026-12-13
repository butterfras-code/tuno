import rhythmClassic from '../../official/assets/character/classic/drum.svg';
import notesClassic from '../../official/assets/character/classic/reach.svg';
import tuneClassic from '../../official/assets/character/classic/listen.svg';
import { names as brandNames } from '../brand/names.ts';
import tuneArtwork from '../../official/assets/launcher/tune.svg';
import tuneWonderlandArtwork from '../../official/assets/launcher/tune-wonderland.svg';
import notesArtwork from '../../official/assets/launcher/notes.svg';
import notesWonderlandArtwork from '../../official/assets/launcher/notes-wonderland.svg';
import rhythmArtwork from '../../official/assets/launcher/rhythm.svg';
import rhythmWonderlandArtwork from '../../official/assets/launcher/rhythm-wonderland.svg';
import { el } from './components.ts';
import { onUnmount } from './unmount.ts';
import { pickAsset, type ThemedAssetVariants } from '../theme/assets.ts';
import { subscribeTheme, type ThemeId } from '../theme/state.ts';
import './area-navigation.css';

const areaArt: Record<'tuno' | 'tunotes' | 'rhythm', ThemedAssetVariants> = {
  tuno: { classic: tuneClassic, default: tuneArtwork, wonderland: tuneWonderlandArtwork },
  tunotes: { classic: notesClassic, default: notesArtwork, wonderland: notesWonderlandArtwork },
  rhythm: { classic: rhythmClassic, default: rhythmArtwork, wonderland: rhythmWonderlandArtwork },
};

export function createAreaNavigation(current?: 'tuno' | 'tunotes' | 'rhythm') {
  const navigation = el('nav', 'area-navigation');
  navigation.setAttribute('aria-label', 'Other practice areas');
  const images: { image: HTMLImageElement; variants: ThemedAssetVariants }[] = [];
  for (const area of [
    { id: 'tuno' as const, name: brandNames.tuno, href: '/tune/' },
    { id: 'tunotes' as const, name: brandNames.tunotes, href: '/notes/' },
    { id: 'rhythm' as const, name: brandNames.rhythm, href: '/rhythm/' },
  ]) {
    if (area.id === current) continue;
    const link = el('a', 'area-link');
    link.href = area.href;
    if (!current && location.pathname === area.href) link.setAttribute('aria-current', 'page');
    const graphic = el('img');
    const variants = areaArt[area.id];
    Object.assign(graphic, { src: pickAsset(variants), alt: '', width: 48, height: 48 });
    images.push({ image: graphic, variants });
    link.append(graphic, el('span', '', area.name));
    navigation.append(link);
  }
  const unsubscribe = subscribeTheme((theme: ThemeId) => {
    for (const item of images) item.image.src = pickAsset(item.variants, theme);
  });
  onUnmount(navigation, unsubscribe);
  return navigation;
}
