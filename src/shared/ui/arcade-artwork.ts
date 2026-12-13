import { getTheme, subscribeTheme } from '../theme/state.ts';
import { arcadeBadge, type Badge } from '../../official/shared/ui/arcade-badges.ts';
import { el } from './components.ts';
import { onUnmount } from './unmount.ts';
import './arcade-artwork.css';

export function createArcadeArtwork(game: Badge) {
  const image = el('img', 'arcade-artwork');
  image.dataset.game = game;
  image.alt = '';
  image.src = arcadeBadge(game, getTheme());
  onUnmount(image, subscribeTheme(theme => { image.src = arcadeBadge(game, theme); }));
  return image;
}
