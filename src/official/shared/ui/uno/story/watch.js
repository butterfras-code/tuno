// Yard Guard. He sits looking up at the tree, and the game tells him what happened:
// happy = on watch, beg = patience running low, rest = bonked, wag = the yard is safe.
import { actor, ticker } from './actor.js';
import { guard } from './guard.js';
import { GONE, leaves } from './yard.js';

const uno = { guard, leaves, GONE };
// He is already dizzy when the game sends him home, so his part starts there.
const LEAVE = 500;
// `redrawn` is told when his drawing has been replaced in place, as when Trooper stands up.
export function watchdog(stage, reduced, { guard, leaves, GONE } = uno, redrawn = () => {}) {
  const now = () => performance.now();
  const want = { tired: 0, dizzy: 0, joy: 0 },
    have = { ...want };
  let value = 'happy',
    paused = false,
    barked = -Infinity,
    bonked = -Infinity,
    left0 = -Infinity,
    cheered = -Infinity,
    last = now(),
    walk,
    mounted = false;
  const age = (since, limit) => (now() - since < limit ? now() - since : -1);
  const art = actor(draw(), () => {
    if (mounted) redrawn();
    mounted = true;
  });
  art.root.style.overflow = 'visible';
  stage.prepend(art.root);
  function draw() {
    const still = reduced.matches;
    return guard({
      ...have,
      still,
      clock: still ? 0 : now(),
      bark: still ? -1 : age(barked, 420),
      bonk: still ? -1 : age(bonked, 900),
      // How long ago the good news came, for a dog with something longer to show.
      glad: value === 'wag' ? now() - cheered : -1,
    });
  }
  function away() {
    const ms = now() - left0 + LEAVE;
    if (ms >= GONE) {
      art.root.style.opacity = walk.root.style.opacity = 0;
      return true;
    }
    const { seated, moving, over, under } = leaves(ms, now());
    art.draw(seated);
    walk.draw(moving);
    art.root.style.opacity = over;
    walk.root.style.opacity = under;
    return true;
  }
  const clock = ticker(
    stage,
    (t) => {
      if (paused) return false;
      if (walk) return away();
      const k = 1 - Math.exp(-(t - last) / 180);
      last = t;
      for (const key in want) have[key] += (want[key] - have[key]) * k;
      art.draw(draw());
      return !reduced.matches;
    },
    30,
  );
  clock.request();
  function back() {
    walk?.root.remove();
    walk = undefined;
    art.root.style.opacity = '';
  }
  return {
    root: art.root,
    get head() {
      return art.part('head');
    },
    get tail() {
      return art.part('tail');
    },
    pose(next) {
      if (walk && next === 'rest') return;
      if (walk) back();
      else if (next === value) return;
      if (next === 'rest' && value !== 'rest') bonked = now();
      if (next === 'wag') cheered = now();
      value = next;
      Object.assign(want, { tired: +(next === 'beg'), dizzy: +(next === 'rest'), joy: +(next === 'wag') });
      if (reduced.matches) {
        Object.assign(have, want);
        art.draw(draw());
      }
      last = now();
      clock.request();
    },
    bark() {
      barked = now();
      clock.request();
    },
    // Where his mouth is on the page, for the sound wave that leaves it.
    muzzle() {
      const matrix = art.part('bite-point').getScreenCTM();
      return matrix && new DOMPoint().matrixTransform(matrix);
    },
    // Shakes it off and goes home. Returns how long the yard should keep his place.
    leave() {
      // Without a walk of his own he slides away with his place, as the page does it.
      if (reduced.matches || !leaves) return 0;
      left0 = now();
      walk = actor(leaves(LEAVE).moving);
      walk.root.style.overflow = 'visible';
      walk.root.style.opacity = 0;
      walk.root.classList.add(...art.root.classList);
      art.root.after(walk.root);
      clock.request();
      return GONE - LEAVE;
    },
    setPaused(flag) {
      if (paused === Boolean(flag)) return;
      paused = Boolean(flag);
      if (!paused) {
        last = now();
        clock.request();
      }
    },
    redraw() {
      if (reduced.matches) Object.assign(have, want);
      art.draw(draw());
      clock.request();
    },
    dispose() {
      clock.dispose();
      back();
      art.root.remove();
    },
  };
}
