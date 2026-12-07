import doubleWhole from '../../assets/launcher/double-whole.svg';
import tapHead from '../../assets/uno-tap-head.svg';
import tapHeadFireside from '../../assets/uno-tap-head-fireside.svg';
import memory from '../../assets/uno-happy.svg';
import memoryFireside from '../../assets/uno-happy-fireside.svg';
import hotDog from '../../assets/launcher/hot-dog.svg';
import hotDogFireside from '../../assets/launcher/hot-dog-fireside.svg';
import yardGuard from '../../assets/launcher/yard-guard.svg';
import yardGuardFireside from '../../assets/launcher/yard-guard-fireside.svg';
import rhythmCraft from '../../assets/launcher/rhythm-craft.svg';
import rhythmCraftFireside from '../../assets/launcher/rhythm-craft-fireside.svg';
import { pickAsset } from '../theme/assets.ts';
import { subscribeTheme } from '../theme/state.ts';
import { el } from './components.ts';
import { onUnmount } from './unmount.ts';
import './arcade-artwork.css';

const artwork = {
  'double-whole': { default: doubleWhole },
  'yard-sweeper': { default: tapHead, fireside: tapHeadFireside },
  memory: { default: memory, fireside: memoryFireside },
  'hot-dog': { default: hotDog, fireside: hotDogFireside },
  'yard-guard': { default: yardGuard, fireside: yardGuardFireside },
  'rhythm-craft': { default: rhythmCraft, fireside: rhythmCraftFireside },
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
