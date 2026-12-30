// The live foreman. Rhythm Craft names the mood; he turns to it from wherever he is.
import { actor, blinks, ticker } from './actor.js';
import * as uno from './foreman.js';
import { smooth } from './figure.js';

const TURN = 260;
const BOUNCE = 1676; // two full sways, unless he has something longer to show
const mix = (a, b, t) => (Array.isArray(b) ? b.map((v, i) => a[i] + (v - a[i]) * t) : a + (b - a) * t);
const between = (a, b, t) => Object.fromEntries(Object.keys(b).map((key) => [key, mix(a[key], b[key], t)]));

export function onSite(tool, helmet, { attitude, foreman, lively, lasts = () => BOUNCE, frameGap } = uno) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let from = attitude('idle'),
    to = from,
    mood = 'idle',
    began = -Infinity;
  const pose = (time) => {
    const now = between(from, to, smooth(Math.min(1, time / TURN)));
    // A celebration ends with his eyes open again.
    if (mood !== 'celebrate') return now;
    return between(now, attitude('happy'), smooth(Math.max(0, Math.min(1, (time - lasts(mood)) / TURN))));
  };
  // Rhythm Craft finds his parts by these labels. Standing up to celebrate is a new drawing, which needs them again.
  const art = actor(foreman({ tool, helmet }), ({ part }) => {
    for (const name of ['head', 'eyes', 'eyeset-near', 'eyeset-far', 'eye-near', 'eye-far']) part(name)?.classList.add('rcb-' + name.replace(/^(?:eyeset|eye)-.*/, 'eyes'));
    for (const name of ['hat', 'tool']) part(name).classList.add('rcb-' + name + '-mount');
  });
  function draw(now) {
    const time = reduced.matches ? Infinity : now - began;
    const bouncing = lively(mood) && time < lasts(mood);
    art.draw(
      foreman({
        tool,
        helmet,
        mood,
        pose: pose(time),
        bounce: bouncing ? lively(mood) : 0,
        time: bouncing ? time : 0,
        blink: reduced.matches ? 0 : lids.value(now),
      }),
    );
    return time < TURN || bouncing || (mood === 'celebrate' && time < lasts(mood) + TURN) || lids.moving(now);
  }
  const clock = ticker(art.root, draw, frameGap);
  const lids = blinks(() => {
    if (!reduced.matches) clock.request();
  });
  const redraw = () => draw(performance.now());
  reduced.addEventListener('change', redraw);
  return {
    root: art.root,
    mood(next) {
      if (next === mood) return;
      from = pose(performance.now() - began);
      to = attitude(next);
      mood = next;
      began = performance.now();
      if (reduced.matches) redraw();
      else clock.request();
    },
    dispose() {
      reduced.removeEventListener('change', redraw);
      lids.dispose();
      clock.dispose();
    },
  };
}
