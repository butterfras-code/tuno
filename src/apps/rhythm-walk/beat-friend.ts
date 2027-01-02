import { beatDog } from '../../official/ui/beat-dog.ts';
import { community } from '../../shared/brand/names.ts';
import { buddies, getBuddy } from '../../shared/theme/buddy.ts';
import type { Capture } from './capture.ts';

/** A second buddy beside the pad who moves with the clicks. With the metronome off that is only the count-in:
 * the student keeps the beat after that, so the buddy sits still. Decoration only; the sound owns the time. */
export function createBeatFriend() {
  // This edition has one companion, who is already at the drum.
  if (community) return null;
  const someone = () => { const others = buddies.filter(id => id !== getBuddy()); return others[Math.floor(Math.random() * others.length)]!; };
  let friend = someone();
  const dog = beatDog(() => friend === getBuddy() ? friend = someone() : friend);
  dog.node.classList.add('beat-friend');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  function rest() { cancelAnimationFrame(frame); frame = 0; dog.accent(0); dog.tail(0, false, null, 'bounce', 0); }
  rest();
  return {
    node: dog.node,
    follow(clock: (() => number) | null, capture?: Capture) {
      rest();
      if (!clock || !capture || !dog.node.offsetWidth) return;
      const { pulseSeconds } = capture.plan, heard = capture.plan.pulses.filter(pulse => pulse.countIn || capture.metronome);
      let at = -1;
      const draw = () => {
        const time = clock();
        while (at + 1 < heard.length && heard[at + 1]!.time <= time) at++;
        const pulse = heard[at], since = pulse ? time - pulse.time : 0;
        if (pulse && at === heard.length - 1 && since >= pulseSeconds) { rest(); return; }
        if (pulse) {
          // A quick lift and a soft return on the first beat of each bar.
          const lift = Math.min(1, since / Math.min(.24, pulseSeconds * .7));
          dog.accent(!pulse.downbeat ? 0 : lift < .2 ? lift / .2 : (1 - lift) / .8);
          dog.tail(0, true, at, reduced.matches ? 'edges' : 'bounce', Math.min(1, since / pulseSeconds), pulse.downbeat ? 'first' : heard[at + 1]?.downbeat ? 'last' : undefined);
        }
        frame = requestAnimationFrame(draw);
      };
      draw();
    },
  };
}
