import { el } from '../../../shared/ui/components.ts';
import { sample, squirrels, type SquirrelFrame, type SquirrelMood, type SquirrelOptions } from '../../shared/ui/squirrels/index.js';
import { actor } from '../../shared/ui/uno/story/actor.js';
import './scene.css';

type Direction = Pick<SquirrelOptions, 'family' | 'still' | 'headphones' | 'construction'>;
export type Speaker = 'steph' | 'carl';
/** One instant of a program. cues.ts and commentary.ts each work theirs out from the time. */
export interface Moment {
  /** Whose bubble is up, and whose mouth moves. */
  speaker: Speaker | 'none';
  voice: Speaker | 'none';
  /** How far that mouth is open, from 0 to 1. Without it the mouth moves on its own. */
  mouth?: number;
  line: string;
  mood?: SquirrelOptions['mood'];
  /** What comes next, in its own name and in plain words. Another label can say that it is something else. */
  banner?: { label?: string; title: string; about: string };
  done: boolean;
}
const title = 'Down with Dogs';
/** How long they take to change what they are doing, in milliseconds. */
const EASE = 380, JOLT = 150, NOD = 900;
/** A longer step than this is a jump to another moment, not movement. */
const STEP = 400;
const moodOf = (mood: Moment['mood'], who: Speaker) => (typeof mood === 'string' ? mood : mood?.[who]) || '';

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
  let lastLine = '', held = '', announced: Moment['banner'];
  // From the pose they were in when something changed, to whatever they do now.
  let doing: readonly string[] = [], drawn = -Infinity, change: { from: SquirrelFrame; at: number; takes: number } | undefined, options: SquirrelOptions = base;

  function draw({ speaker, line, done, voice, mouth, mood, banner }: Moment, time: number, direction: Direction = {}) {
    if (banner !== announced) {
      announced = banner;
      if (banner) { third.replaceChildren(el('small', '', banner.label ?? 'Up next'), el('strong', '', banner.title), el('p', '', banner.about)); node.append(third); /* Again too, so a new one slides in. */ }
      else third.remove();
    }
    if (line !== lastLine) {
      bubble.dataset.speaker = speaker;
      name.textContent = speaker === 'steph' ? 'Steph' : speaker === 'carl' ? 'Carl' : '';
      words.textContent = line.replace(/[…-](?=\S)/g, '$&\u2060'); // A word after a pause stays with it, and so do the parts of Do-Re-Mi.
      lastLine = line;
    }
    const looks = [moodOf(mood, 'steph'), moodOf(mood, 'carl')] as const, now = [direction.still ? speaker : voice, ...looks];
    const key = direction.still ? [direction.family, direction.headphones, direction.construction, ...now].join('/') : '';
    if (!key || key !== held) {
      const different = now.some((item, index) => item !== doing[index]), begins = (look: SquirrelMood) => looks.some((item, index) => item === look && item !== doing[index + 1]);
      if (direction.still || time < drawn || time > drawn + STEP || different && time === drawn) change = undefined;
      else if (different) change = { from: sample(options), at: drawn, takes: begins('startled') ? JOLT : begins('asleep') ? NOD : EASE };
      const progress = change ? (time - change.at) / change.takes : 1;
      if (progress >= 1) change = undefined;
      options = { ...base, ...direction, speaker: now[0] as Moment['speaker'], mood: { steph: looks[0], carl: looks[1] }, time, ...mouth === undefined || direction.still ? {} : { mouth }, ...change ? { transition: { from: change.from, progress } } : {} };
      art.draw(squirrels(options));
      doing = now; drawn = time; held = key;
    }
    return done;
  }
  return { node, draw };
}
