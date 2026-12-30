import { getBuddy, subscribeBuddy } from '../theme/buddy.ts';
import { getTheme, subscribeTheme } from '../theme/state.ts';
import { arcadeBadge, type Badge } from '../../official/shared/ui/arcade-badges.ts';
import { el } from './components.ts';
import { onUnmount } from './unmount.ts';
import './arcade-artwork.css';

export function createArcadeArtwork(game: Badge, personal = false) {
  const image = el('img', 'arcade-artwork');
  image.dataset.game = game;
  image.alt = '';
  const update = () => { image.src = arcadeBadge(game, getTheme(), personal ? getBuddy() : 'Uno'); };
  update();
  onUnmount(image, subscribeTheme(update));
  if (personal) onUnmount(image, subscribeBuddy(update));
  return image;
}
