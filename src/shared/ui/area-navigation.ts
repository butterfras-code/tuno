import playClassic from '../../official/assets/character/classic/play.svg';
import playWinter from '../../official/assets/launcher/play-time-wonderland.svg';
import rhythmClassic from '../../official/assets/character/classic/drum.svg';
import notesClassic from '../../official/assets/character/classic/reach.svg';
import tuneClassic from '../../official/assets/character/classic/listen.svg';
import { names as brandNames } from '../brand/names.ts';
import notesWonderlandArtwork from '../../official/assets/launcher/notes-wonderland.svg';
import rhythmWonderlandArtwork from '../../official/assets/launcher/rhythm-wonderland.svg';
import { el } from './components.ts';
import { onUnmount } from './unmount.ts';
import { pickAsset, type ThemedAssetVariants } from '../theme/assets.ts';
import { subscribeTheme, type ThemeId } from '../theme/state.ts';
import { focusForPath } from './tuno-routes.ts';

const areaArt: Record<'tuno' | 'tunotes' | 'rhythm' | 'arcade', ThemedAssetVariants> = {
  arcade: { default: playClassic, wonderland: playWinter },
  tuno: { default: tuneClassic },
  tunotes: { default: notesClassic, wonderland: notesWonderlandArtwork },
  rhythm: { default: rhythmClassic, wonderland: rhythmWonderlandArtwork },
};

export function createAreaNavigation(includeBoard = true) {
  const game = new URLSearchParams(location.search).has('game');
  const current = game ? '/arcade/' : focusForPath(location.pathname) ? '/tune/' : location.pathname;
  const navigation = el('nav', 'area-navigation');
  navigation.setAttribute('aria-label', 'Other practice areas');
  const images: { image: HTMLImageElement; variants: ThemedAssetVariants }[] = [];
  for (const area of [
    { id: 'tuno' as const, name: brandNames.tuno, href: '/tune/' },
    { id: 'tunotes' as const, name: brandNames.tunotes, href: '/notes/' },
    { id: 'rhythm' as const, name: brandNames.rhythm, href: '/rhythm/' },
    { id: 'arcade' as const, name: brandNames.arcade, href: '/arcade/' },
  ]) {
    const link = el('a', 'shell-area');
    link.href = area.href;
    if (current === area.href) link.ariaCurrent = location.pathname === current ? 'page' : 'location';
    const graphic = el('img');
    const variants = areaArt[area.id];
    Object.assign(graphic, { src: pickAsset(variants), alt: '', width: 48, height: 48 });
    images.push({ image: graphic, variants });
    link.append(graphic, el('span', '', area.name));
    navigation.append(link);
  }
  if (includeBoard) {
    const board = el('a', 'shell-area', brandNames.board);
    board.href = '/board/';
    if (current === '/board/') board.ariaCurrent = 'page';
    navigation.append(board);
  }
  const unsubscribe = subscribeTheme((theme: ThemeId) => {
    for (const item of images) item.image.src = pickAsset(item.variants, theme);
  });
  onUnmount(navigation, unsubscribe);
  return navigation;
}
