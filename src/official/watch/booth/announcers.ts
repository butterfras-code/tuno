import { buddyFamily } from '../../../shared/theme/buddy.ts';
import type { Announcers } from '../../../watch/interlude.ts';
import { commentator, greet, momentAt, welcome, type Break } from './commentary.ts';
import { makeBooth } from './scene.ts';
import { voices } from './voices.ts';

/** Steph and Carl welcome whoever opens Watch, look back at the last demonstration and introduce the next one, from their booth in the oak. */
export const announcers: (() => Announcers) | undefined = () => {
  const booth = makeBooth(), voice = voices(), { knows, knowsOutro, between, outro } = commentator();
  let now: Break;
  return {
    node: booth.node,
    knows,
    knowsOutro,
    announce(next, { last, opening }) { now = between(next, last, opening && greet(welcome, opening === 'locked')); return now.length; },
    outro(done) { const closing = outro(done); if (!closing) return 0; now = closing; return now.length; },
    draw(time, { still, theme, rate }) {
      const cue = now.cues.find(({ from, to }) => time >= from && time < to), { who, says } = cue?.turn ?? {};
      if (cue && who && says) voice.say(who, says, cue.spoken, time - cue.from, rate);
      return booth.draw(momentAt(now, time), time, { still, family: buddyFamily(theme) });
    },
    hush: voice.hush,
    sound: voice.sound,
  };
};
