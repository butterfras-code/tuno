// Input decides when the buddy plays. Each call is one stroke, starting on the viewer's left.
import { actor, blinks, ticker } from './actor.js';
import { drummer as uno, STROKE, stroke } from './drum.js';

const HANDS = ['left', 'right'];
export function drumming(drummer = uno) {
  const now = () => performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hits = [-Infinity, -Infinity];
  let index = 0,
    pressed = 0,
    held = false,
    last = now();
  const art = actor(drummer());
  const clock = ticker(art.root, (t) => {
    // A frame can see the new preference before the change listener runs.
    if (reduced.matches) {
      cancel();
      return false;
    }
    // Both sticks rest on the drum while a rhythm in the palette is held down.
    pressed += (Number(held) - pressed) * (1 - Math.exp(-(t - last) / 40));
    if (Math.abs(held - pressed) < 0.01) pressed = Number(held);
    last = t;
    draw(t);
    return t - Math.max(...hits) < STROKE || pressed !== Number(held) || lids.moving(t);
  }, drummer.frameGap);
  const lids = blinks(() => {
    if (!reduced.matches) wake();
  });
  function draw(t) {
    const [left, right] = hits.map((hit) => stroke(t - hit) * (1 - pressed));
    art.draw(drummer({ left, right, blink: reduced.matches ? 0 : lids.value(t) }));
  }
  function wake() {
    last = now();
    clock.request();
  }
  function cancel() {
    hits.fill(-Infinity);
    index = pressed = 0;
    held = false;
    delete art.root.dataset.stroke;
    draw(now());
  }
  // Asking for less motion stops a stroke that has already begun.
  const calm = () => reduced.matches && cancel();
  reduced.addEventListener('change', calm);
  return {
    root: art.root,
    strike() {
      if (reduced.matches) return;
      art.root.dataset.stroke = HANDS[index];
      hits[index] = now();
      index = 1 - index;
      wake();
    },
    hold(on) {
      if (held === on || reduced.matches) return;
      held = on;
      wake();
    },
    cancel,
    dispose() {
      reduced.removeEventListener('change', calm);
      lids.dispose();
      clock.dispose();
      art.root.remove();
    },
  };
}
