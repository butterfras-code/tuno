import { el } from '../../../shared/ui/components.ts';
import { squirrels, type SquirrelOptions } from '../../shared/ui/squirrels/index.js';
import { actor } from '../../shared/ui/uno/story/actor.js';
import { cueAt, type Introduction } from './cues.ts';
import './scene.css';

type Direction = Pick<SquirrelOptions, 'family' | 'still' | 'headphones' | 'construction' | 'prefix'>;
const title = 'Down with Dogs';

// The host owns time, visibility, navigation and interruption. This whole set
// can be removed between journeys without leaving a timer or a global handler.
export function makeBooth() {
  const node = el('div', 'broadcast-set');
  const set = el('div', 'broadcast-frame');
  const sign = el('div', 'broadcast-banner');
  for (const word of title.split(' ')) sign.append(el('span', '', word));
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
  const art = actor(squirrels({ act: 'broadcast', headphones: true, prefix: 'radio-' }));
  hosts.append(art.root);
  const desk = el('div', 'broadcast-desk');
  desk.append(sign);
  set.append(hosts, desk, lamp, bubble);
  node.append(set);
  let lastLine = '';

  function draw(id: Introduction, time: number, direction: Direction = {}) {
    const { speaker, line, done } = cueAt(id, time);
    if (line !== lastLine) {
      bubble.dataset.speaker = speaker;
      name.textContent = speaker === 'steph' ? 'Steph' : speaker === 'carl' ? 'Carl' : '';
      words.textContent = line;
      lastLine = line;
    }
    // Carl blurts out a cheer before he remembers the name of their show.
    const caught = id === 'relay' && time >= 3250 && time < 4130;
    const talking = speaker === 'steph' && time < 1590 || speaker === 'carl' && time < 4180;
    art.draw(squirrels({
      act: 'broadcast', headphones: true, prefix: 'radio-', ...direction,
      speaker: caught ? 'both' : talking ? speaker : 'none', time,
    }));
    return done;
  }
  return { node, draw };
}
