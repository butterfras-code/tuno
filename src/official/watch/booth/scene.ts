import { el } from '../../../shared/ui/components.ts';
import { squirrels, type SquirrelOptions } from '../../shared/ui/squirrels/index.js';
import { actor } from '../../shared/ui/uno/story/actor.js';
import { cueAt, type Coming, type Exchange, type Introduction } from './cues.ts';
import './scene.css';

type Direction = Pick<SquirrelOptions, 'family' | 'still' | 'headphones' | 'construction'>;
const title = 'Down with Dogs';

// The host owns time, visibility, navigation and interruption. This whole set
// can be removed between journeys without leaving a timer or a global handler.
export function makeBooth() {
  const node = el('div', 'broadcast-set');
  const set = el('div', 'broadcast-frame');
  const sign = el('div', 'broadcast-banner');
  sign.append(...title.split(' ').map(word => el('span', '', word)));
  const lamp = el('span', 'broadcast-lamp', 'On air');
  const bubble = el('div', 'broadcast-line');
  const name = el('span', 'broadcast-name');
  const words = el('span');
  bubble.append(name, words);
  bubble.setAttribute('role', 'status');
  bubble.setAttribute('aria-atomic', 'true');
  const hosts = el('div', 'broadcast-hosts');
  hosts.setAttribute('role', 'img');
  hosts.ariaLabel = 'Steph and Carl behind their microphones in the oak tree';
  // actor() replaces the uno- prefix per mount, including every local paint reference.
  const base = { act: 'broadcast', headphones: true, prefix: 'uno-radio-' } as const;
  const art = actor(squirrels(base));
  hosts.append(art.root);
  const desk = el('div', 'broadcast-desk');
  desk.append(sign);
  set.append(hosts, desk, lamp, bubble);
  // The hosts have the jokes. This tells people what they are about to see.
  const third = el('div', 'broadcast-third');
  node.append(set);
  let lastLine = '', held = '', announced: Coming | undefined;

  function draw(what: Introduction | Exchange, time: number, direction: Direction = {}) {
    const { speaker, line, done, voice, mood, banner } = cueAt(what, time);
    if (banner !== announced) {
      announced = banner;
      if (banner) { third.replaceChildren(el('small', '', 'Up next'), el('strong', '', banner.title), el('p', '', banner.about)); node.append(third); }
      else third.remove();
    }
    if (line !== lastLine) {
      bubble.dataset.speaker = speaker;
      name.textContent = speaker === 'steph' ? 'Steph' : speaker === 'carl' ? 'Carl' : '';
      words.textContent = line.replace(/…(?=\S)/g, '…\u2060'); // A word after a pause stays with it.
      lastLine = line;
    }
    const key = direction.still ? [direction.family, direction.headphones, direction.construction, speaker, mood].join('/') : '';
    if (!key || key !== held) {
      art.draw(squirrels({ ...base, ...direction, speaker: direction.still ? speaker : voice, mood, time }));
      held = key;
    }
    return done;
  }
  return { node, draw };
}
