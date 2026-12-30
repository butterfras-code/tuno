// UnoMet and the board metronome. The audio clock hands over a beat, a fraction and an accent;
// this keeps the small things that belong to the dog: a nod for each tap, a glance at the dial, blinks.
import { actor, blinks, ticker } from './actor.js';
import { beat as uno } from './beat.js';

const TAP = 260,
  GLANCE = 220;
export function metronome(beat = uno) {
  const now = () => performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pulse = { playing: false, index: 0, fraction: 0, mode: 'edges', accent: 0 };
  let tapped = -Infinity,
    looking = false,
    turned = -Infinity,
    dial = 0,
    drawn = -Infinity,
    nods = 0;
  const glance = (t) => {
    const x = reduced.matches ? 1 : Math.min(1, (t - turned) / GLANCE);
    return looking ? x : 1 - x;
  };
  const pose = (t) => {
    const x = (t - tapped) / TAP;
    return {
      ...pulse,
      // He still wags if asked to, but he keeps his head quiet.
      still: reduced.matches,
      look: glance(t),
      dial,
      tap: x > 0 && x < 1 ? Math.sin(Math.PI * x) : 0,
      blink: reduced.matches ? 0 : lids.value(t),
    };
  };
  const lids = blinks(() => clock.request());
  const art = actor(beat(pose(now())), ({ part }) => {
    const head = part('head');
    head.classList.add('uno-head');
    // The figure places his head on every frame, so nothing may ease it a second time.
    head.style.transition = 'none';
    // The page turns `uno-head` about Uno's old neck. A Classic head carries its own pivot in its transform.
    if (head.hasAttribute('data-part') || head.ownerSVGElement.dataset.drawing.endsWith('/classic-beat')) head.style.transformOrigin = '0 0';
  });
  function draw(t = now()) {
    drawn = t;
    art.draw(beat(pose(t)));
  }
  // The pulse draws while the beat runs. This clock covers taps, glances and blinks around it.
  const clock = ticker(
    art.root,
    (t) => {
      const moving = !reduced.matches && (t - tapped < TAP || t - turned < GLANCE || lids.moving(t));
      // Always draw the last frame, however soon it comes, or he stops just short of his resting place.
      if (!moving || t - drawn > (beat.frameGap ?? 14)) draw(t);
      return moving;
    },
    beat.frameGap ?? 15,
  );
  return {
    root: art.root,
    tap() {
      tapped = now();
      // One nod for each touch. The browser checks count them.
      art.root.dataset.nods = ++nods;
      clock.request();
    },
    accent(amount) {
      pulse.accent = amount;
    },
    look(active, angle = 0) {
      if (looking !== active) {
        const t = now(),
          left = 1 - Math.min(1, (t - turned) / GLANCE);
        looking = active;
        turned = t - left * GLANCE;
      }
      dial = Math.max(-60, Math.min(60, angle));
      if (reduced.matches) draw();
      else clock.request();
    },
    pulse(_angle, playing, index, mode, fraction, barEdge) {
      const changed = pulse.index !== index || pulse.mode !== mode || pulse.playing !== playing;
      Object.assign(pulse, { playing, index: index ?? 0, mode, fraction, barEdge });
      const t = now();
      if (!playing || (beat.frameGap && changed) || t - drawn > (beat.frameGap ?? 7)) draw(t);
    },
    reset() {
      looking = false;
      tapped = turned = -Infinity;
      pulse.accent = dial = 0;
      draw();
    },
    dispose() {
      lids.dispose();
      clock.dispose();
    },
  };
}
