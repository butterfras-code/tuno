import './tempo-badge.css';
import { el } from './components.ts';
import { tempoDog, tempoDogs } from '../../music/tempo-dogs.ts';
import labrador from '../../official/assets/tempo-dogs/labrador.svg';
import leonberger from '../../official/assets/tempo-dogs/leonberger.svg';
import akita from '../../official/assets/tempo-dogs/akita.svg';
import airedale from '../../official/assets/tempo-dogs/airedale.svg';
import mutt from '../../official/assets/tempo-dogs/mutt.svg';
import aussie from '../../official/assets/tempo-dogs/aussie.svg';
import vizsla from '../../official/assets/tempo-dogs/vizsla.svg';
import poodle from '../../official/assets/tempo-dogs/poodle.svg';
import pug from '../../official/assets/tempo-dogs/pug.svg';

const portraits = { labrador, leonberger, akita, airedale, mutt, aussie, vizsla, poodle, pug };
export function tempoBadge() {
  const node = el('div', 'tempo-badge');
  const portrait = el('img'); portrait.alt = ''; portrait.width = portrait.height = 52;
  const label = el('strong');
  node.append(portrait, label);
  let previous = '';
  return { node, update(bpm: number) {
    const dog = tempoDog(bpm);
    if (previous === dog.breed) return false;
    portrait.src = portraits[dog.breed]; label.textContent = dog.name;
    const next = tempoDogs[tempoDogs.indexOf(dog) + 1];
    node.title = dog.name + ' · ' + (next ? Math.max(1, dog.min) + '–' + (next.min - 1) : dog.min + '+') + ' BPM';
    if (previous && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      node.animate([{transform:'scale(1.08)'},{transform:'scale(1)'}], {duration:450});
    previous = dog.breed;
    return true;
  }};
}
