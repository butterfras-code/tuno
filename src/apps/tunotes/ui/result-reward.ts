import { community, names as brandNames } from '../../../shared/brand/names.ts';
import { el } from '../../../shared/ui/components.ts';
import { resultPortrait } from './notes-uno.ts';

/** Static results artwork stays independent of the live reward animation. */
export function resultReward() {
  const node = el('div','result-reward');
  const image = el('img','result-uno');
  const total = el('p','result-treats');
  node.append(image,total);
  return {
    node,
    update(treats: number, pose: 'treat' | 'rest' | 'happy') {
      image.dataset.pose = pose;
      image.src = resultPortrait(pose);
      image.alt = community ? (pose === 'treat' ? 'Star earned' : '') : pose === 'treat' ? `${brandNames.character} sitting with a treat` : pose === 'rest' ? `${brandNames.character} sleeping` : `${brandNames.character} sitting happily`;
      total.textContent = `${treats} ${treats === 1 ? 'treat' : 'treats'} earned this session`;
    },
  };
}
