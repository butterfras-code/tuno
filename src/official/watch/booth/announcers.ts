import { buddyFamily } from '../../../shared/theme/buddy.ts';
import type { Announcers } from '../../../watch/interlude.ts';
import { commentator, greet, momentAt, talking, welcome, type Break, type Mood } from './commentary.ts';
import { makeBooth } from './scene.ts';
import { voices } from './voices.ts';

/** Steph and Carl welcome whoever opens Watch, look back at the last demonstration and introduce the next one, from their booth in the oak. */
export const announcers: (() => Announcers) | undefined = () => {
  const booth = makeBooth(), voice = voices(), { knows, between } = commentator();
  let now: Break;
  return {
    node: booth.node,
    knows,
    announce(next, { last, opening }) { now = between(next, last, opening && greet(welcome, opening === 'locked')); return now.length; },
    draw(time, { still, theme }) {
      const moment = momentAt(now, time), cue = now.cues.find(({ from, to }) => time >= from && time < to), { who, says } = cue?.turn ?? {};
      if (cue && who && says) voice.say(cue, who, says, time - cue.from, talking(cue), typeof moment.mood === 'object' ? moment.mood[who] as Mood | undefined : undefined);
      return booth.draw(moment, time, { still, family: buddyFamily(theme) });
    },
    sound: voice.sound,
  };
};
