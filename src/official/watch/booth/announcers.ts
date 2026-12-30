import { buddyFamily } from '../../../shared/theme/buddy.ts';
import type { Announcers } from '../../../watch/interlude.ts';
import { calls, slates } from './calls.ts';
import type { Exchange } from './cues.ts';
import { makeBooth } from './scene.ts';

/** Steph and Carl introduce the next demonstration from their booth in the oak. */
export const announcers: (() => Announcers) | undefined = () => {
  const booth = makeBooth();
  let call: Exchange | undefined;
  return {
    node: booth.node,
    knows: id => Boolean(calls[id]),
    announce(id, title, round) { const all = calls[id]!; call = { ...all[round % all.length]!, next: { title, about: slates[id]! } }; },
    draw: (time, { still, theme }) => booth.draw(call!, time, { still, family: buddyFamily(theme) }),
  };
};
