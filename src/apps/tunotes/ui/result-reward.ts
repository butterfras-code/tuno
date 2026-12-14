import { buddyName, subscribeBuddy } from '../../../shared/theme/buddy.ts';
import { subscribeTheme } from '../../../shared/theme/state.ts';
import { onUnmount } from '../../../shared/ui/unmount.ts';
import { community } from '../../../shared/brand/names.ts';
import { el } from '../../../shared/ui/components.ts';
import { resultPortrait } from './notes-uno.ts';

/** Static results artwork stays independent of the live reward animation. */
export function resultReward() {
  const node = el('div','result-reward');
  const image = el('img','result-uno');
  const total = el('p','result-treats');
  node.append(image,total);
  let current: Parameters<typeof resultPortrait>[0] = 'rest';
  const refresh = () => {
    image.src = resultPortrait(current);
    image.alt = community ? (current === 'treat' ? 'Star earned' : '') :
      buddyName() + (current==='treat' ? ' sitting with a treat' : current==='rest' ? ' resting' : ' sitting happily');
  };
  onUnmount(node, subscribeTheme(refresh));
  onUnmount(node, subscribeBuddy(refresh));
  return {
    node,
    update(treats: number, pose: 'treat' | 'rest' | 'happy') {
      current = pose;
      image.dataset.pose = pose;
      refresh();
      total.textContent = `${treats} ${treats === 1 ? 'treat' : 'treats'} earned this session`;
    },
  };
}
