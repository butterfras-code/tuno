// Yard Guard. He sits looking up at the tree, and the game tells him what happened:
// happy = on watch, beg = patience running low, rest = bonked, wag = the yard is safe.
import { actor, ticker } from './actor.js';
import { guard, GUARD } from './guard.js';
import { trot } from './trot.js';
import { getsUp, GONE } from './yard.js';

const [left, top, size] = GUARD.split(' ').map(Number);
// He is already dizzy when the game sends him home, so his part starts there.
const LEAVE = 500;
export function watchdog(stage, reduced) {
  const now = () => performance.now();
  const want = { tired: 0, dizzy: 0, joy: 0 },
    have = { ...want };
  let value = 'happy',
    barked = -Infinity,
    bonked = -Infinity,
    left0 = -Infinity,
    last = now(),
    walk;
  const age = (since, limit) => (now() - since < limit ? now() - since : -1);
  const art = actor(draw());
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
    });
  }
  function away() {
    const ms = now() - left0 + LEAVE;
    if (ms >= GONE) {
      art.root.style.opacity = walk.root.style.opacity = 0;
      return true;
    }
    const { seated, moving, x, over, under } = getsUp(ms, now());
    art.draw(seated);
    walk.draw(moving.replace(/viewBox="[^"]*"/, `viewBox="${left - 18 + x} ${top + 35} ${size} ${size}"`));
    art.root.style.opacity = over;
    walk.root.style.opacity = under;
    return true;
  }
  const clock = ticker(
    stage,
    (t) => {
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
    head: art.part('head'),
    tail: art.part('tail'),
    pose(next) {
      if (walk && next === 'rest') return;
      if (walk) back();
      else if (next === value) return;
      if (next === 'rest' && value !== 'rest') bonked = now();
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
    // Shakes it off and trots home. Returns how long the yard should keep his place.
    leave() {
      if (reduced.matches) return 0;
      left0 = now();
      walk = actor(trot(0, { run: 0, sit: 1 }));
      walk.root.style.overflow = 'visible';
      walk.root.style.opacity = 0;
      walk.root.classList.add(...art.root.classList);
      art.root.after(walk.root);
      clock.request();
      return GONE - LEAVE;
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
