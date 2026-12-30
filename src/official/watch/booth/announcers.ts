import { buddyFamily } from '../../../shared/theme/buddy.ts';
import type { Announcers } from '../../../watch/interlude.ts';
import { commentator, momentAt, type Break } from './commentary.ts';
import { makeBooth } from './scene.ts';

/** Steph and Carl look back at the last demonstration and introduce the next one, from their booth in the oak. */
export const announcers: (() => Announcers) | undefined = () => {
  const booth = makeBooth(), { knows, between } = commentator();
  let now: Break;
  return {
    node: booth.node,
    knows,
    announce(next, last) { now = between(next, last); return now.length; },
    draw: (time, { still, theme }) => booth.draw(momentAt(now, time), time, { still, family: buddyFamily(theme) }),
  };
};
