import classicTap from '../official/assets/character/classic/tap.svg';
import tapHeadAsset from '../official/assets/uno-tap-head.svg';
import tapHeadWonderlandAsset from '../official/assets/uno-tap-head-wonderland.svg';
import { portrait } from '../official/shared/ui/buddies.ts';
import type { PracticeStore } from '../practice/state.ts';
import { pickAsset } from '../shared/theme/assets.ts';
import { buddyName, getBuddy, subscribeBuddy } from '../shared/theme/buddy.ts';
import { subscribeTheme } from '../shared/theme/state.ts';
import { onUnmount } from '../shared/ui/unmount.ts';
import { el, iconToggle } from './components.ts';

const unoHeads = { classic: classicTap, default: tapHeadAsset, wonderland: tapHeadWonderlandAsset } as const;

/** The chosen buddy's head, for a button. */
export function buddyHead(className: string) {
  const image = el('img', className);
  image.alt = '';
  image.draggable = false;
  const refresh = () => { image.src = getBuddy() === 'Uno' ? pickAsset(unoHeads) : portrait(getBuddy(), 'icon'); };
  refresh();
  onUnmount(image, subscribeTheme(refresh));
  onUnmount(image, subscribeBuddy(refresh));
  return image;
}

/** Shows or hides the buddy. Tune, Tone and UnoMet share the one setting. */
export function buddyToggle(store: PracticeStore) {
  const toggle = iconToggle('', buddyHead('icon-toggle-head'), () => {
    const { a4, transposition, showUno } = store.get();
    store.dispatch({ type: 'settings', value: { a4, transposition, showUno: !showUno } });
  });
  toggle.classList.add('buddy-toggle');
  const name = () => { toggle.ariaLabel = toggle.title = `Show ${buddyName()}`; };
  name();
  onUnmount(toggle, subscribeBuddy(name));
  onUnmount(toggle, store.subscribe(state => toggle.setAttribute('aria-pressed', String(state.showUno))));
  return toggle;
}
