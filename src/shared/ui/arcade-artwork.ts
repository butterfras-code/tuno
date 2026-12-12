import doubleWhole from '../../assets/launcher/double-whole.svg';
import tapHead from '../../assets/uno-tap-head.svg';
import tapHeadWonderland from '../../assets/uno-tap-head-wonderland.svg';
import memory from '../../assets/uno-happy.svg';
import memoryWonderland from '../../assets/uno-happy-wonderland.svg';
import hotDog from '../../assets/launcher/hot-dog.svg';
import hotDogWonderland from '../../assets/launcher/hot-dog-wonderland.svg';
import yardGuard from '../../assets/launcher/yard-guard.svg';
import yardGuardWonderland from '../../assets/launcher/yard-guard-wonderland.svg';
import rhythmCraft from '../../assets/launcher/rhythm-craft.svg';
import rhythmCraftFireside from '../../assets/launcher/rhythm-craft-fireside.svg';
import { pickAsset } from '../theme/assets.ts';
import { subscribeTheme } from '../theme/state.ts';
import { el } from './components.ts';
import { onUnmount } from './unmount.ts';
import './arcade-artwork.css';

const artwork = {
  'rhythm-craft': { default: rhythmCraft, wonderland: rhythmCraftFireside },
  'double-whole': { default: doubleWhole },
  'yard-sweeper': { default: tapHead, wonderland: tapHeadWonderland },
  memory: { default: memory, wonderland: memoryWonderland },
  'hot-dog': { default: hotDog, wonderland: hotDogWonderland },
  'yard-guard': { default: yardGuard, wonderland: yardGuardWonderland },
};

export function createArcadeArtwork(game: keyof typeof artwork) {
  const image = el('img', 'arcade-artwork');
  const variants = artwork[game];
  image.dataset.game = game;
  image.alt = '';
  image.src = pickAsset(variants);
  onUnmount(image, subscribeTheme(theme => { image.src = pickAsset(variants, theme); }));
  return image;
}
