import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { signature, signatures } from '../official/shared/ui/signature.ts';
import { sneak, type Walker } from '../official/shared/ui/sneak.ts';
import type { Act } from '../shared/ui/celebration.ts';
import { community } from '../shared/brand/names.ts';
import { isPair, type Buddy } from '../shared/theme/buddy.ts';
import { friends as everyone } from './faces.ts';
import { shuffledTurns } from './turns.ts';
import { el } from './ui.ts';

// One stride, in milliseconds. In on tiptoe, and out a little brisker.
const TIPTOE = 1250,
  BRISK = 800;
// The first steps lengthen and the last ones shorten, so he starts and stops with all four feet down.
const SETTING_OFF = 350,
  PULLING_UP = 450;
const HANDOVER = 220;
/** How long he smiles after a treat. */
const SMILE = 1800;

/** The five who can earn a seat. The Squirrels are two, and keep to the yard. */
export const friends: readonly Buddy[] = everyone.filter((id) => !isPair(id));
/** A cat beside dogs. Sitting, he comes a little over halfway up Uno. */
const CAT = 0.69;
// Fill from the middle out, so nobody has to walk past a seated buddy in their row.
const seats = [0, -1, 1, -2, 2];
const BACK_SCALE = 0.78;
const FRONT_MARGIN = 0.13;

type Trip = { from: number; to: number; time: number; length: number; stride: number; walker?: Walker; leaving: boolean };
type Guest = {
  id: Buddy;
  slot: number;
  node: HTMLElement;
  pet: ReturnType<typeof animatedUno>;
  /** How far from his seat he is, in widths of his drawing. */
  away: number;
  trip?: Trip;
  timers: number[];
};

const eased = (x: number) => Math.min(1, Math.max(0, x));
/** Distance under a speed that rises smoothly from 0 to 1 over the first `x` = 1. */
const under = (x: number) => (x < 1 ? x ** 3 - x ** 4 / 2 : x - 0.5);

/** The buddies on the noise meter: who is here, coming, going, and what they get up to. */
export function noiseStage() {
  const node = el('div', 'noise-stage');
  node.ariaHidden = 'true';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const deal = shuffledTurns(friends);
  const guests: Guest[] = [];
  let side = 0,
    step = 0,
    center = 0,
    front = 0,
    back = 0,
    frame = 0,
    last = 0,
    sequence = 0,
    held = false,
    show: { act: Act; holder: HTMLElement; timer: number } | undefined;

  const seat = (g: Guest) => center + g.slot * step;
  const behind = (g: Guest) => Math.abs(g.slot) === 1;
  const outside = (g: Guest, right: boolean) =>
    right ? (node.clientWidth - seat(g)) / size(g) + 1 : -seat(g) / size(g) - 1;
  const later = (g: Guest, ms: number, run: () => void) => g.timers.push(window.setTimeout(run, ms));
  function still(g: Guest) {
    g.timers.forEach(clearTimeout);
    g.timers = [];
  }
  // The drawings fill their squares differently. Normalize each silhouette before applying perspective.
  function size(g: Guest) {
    const scale = community ? 1 : Math.min(1, g.pet.seat.asleep / 1.35) * (g.id === 'Ollie' ? CAT : 1);
    return side * scale * (behind(g) ? BACK_SCALE : 1);
  }
  function place(g: Guest) {
    const w = size(g);
    // Asleep, Ollie lies higher in his square than he sits. His seat sets the floor.
    const floor = behind(g) ? back : front;
    g.node.style.left = seat(g) - w / 2 + 'px';
    g.node.style.width = w + 'px';
    g.node.style.bottom = floor - w * (1 - Math.max(0.87, g.pet.seat.ground[1]!)) + 'px';
    g.node.style.translate = g.away * w + 'px 0';
  }
  function measure() {
    const W = node.clientWidth,
      H = node.clientHeight,
      gaps = friends.length - 1;
    if (!W || !H) return;
    // Allow at least 0.29 of a drawing between rows, plus room for Uno's outstretched paws.
    side = gaps ? Math.min(H / (FRONT_MARGIN + 0.29 + BACK_SCALE), W / (1 + gaps * 0.78)) : Math.min(W, H);
    step = gaps ? Math.min(side, (W - side) / gaps) : 0;
    center = W / 2;
    // Tall panels can spread the rows farther apart. Center the group in any space left over.
    const room = H - side * (FRONT_MARGIN + BACK_SCALE);
    const rise = Math.min(room, side * 0.55);
    front = gaps ? side * FRONT_MARGIN + (room - rise) / 2 : side * 0.05;
    back = front + rise;
    for (const g of guests) place(g);
  }
  const observer = new ResizeObserver(measure);
  observer.observe(node);

  function drop(g: Guest) {
    still(g);
    g.pet.dispose();
    g.node.remove();
    guests.splice(guests.indexOf(g), 1);
  }
  function travel(g: Guest, to: number, leaving: boolean, walker = sneak(g.id)) {
    g.trip?.walker?.node.remove();
    const stride = leaving ? BRISK : TIPTOE;
    const heading = Math.sign(to - g.away) || 1;
    const speed = walker ? walker.stride / stride : 0;
    const length = walker ? Math.abs(to - g.away) / speed + (SETTING_OFF + PULLING_UP) / 2 : 0;
    g.trip = { from: g.away, to, time: 0, length, stride, walker, leaving };
    if (!walker) return;
    // He looks where he is going.
    (walker.node as SVGElement).style.scale = heading === walker.faces ? '' : '-1 1';
    walker.node.classList.add('noise-walk');
    g.node.append(walker.node);
    g.node.classList.add('walking');
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(move);
    }
  }
  function move(now: number) {
    const dt = Math.min(60, now - last);
    last = now;
    for (const g of [...guests]) {
      const { trip } = g;
      if (!trip?.walker) continue;
      // Anyone caught on the way in holds that very step until the room settles.
      if (!held || trip.leaving) trip.time += dt;
      const t = Math.min(trip.time, trip.length),
        rest = trip.length - t;
      const total = trip.length - (SETTING_OFF + PULLING_UP) / 2;
      const gone =
        rest < PULLING_UP
          ? total - PULLING_UP * under(rest / PULLING_UP)
          : t < SETTING_OFF
            ? SETTING_OFF * under(t / SETTING_OFF)
            : t - SETTING_OFF / 2;
      const s = eased(Math.min(t / SETTING_OFF, rest / PULLING_UP));
      g.away = trip.from + (trip.to - trip.from) * eased(gone / total);
      trip.walker.draw(t / trip.stride, s * s * (3 - 2 * s));
      place(g);
      if (rest > 0) continue;
      if (trip.leaving) drop(g);
      else seated(g);
    }
    frame = guests.some((g) => g.trip?.walker) ? requestAnimationFrame(move) : 0;
  }
  function seated(g: Guest) {
    const walker = g.trip?.walker;
    g.trip = undefined;
    g.away = 0;
    place(g);
    g.node.classList.remove('walking');
    if (walker) {
      const fade = walker.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: HANDOVER, fill: 'forwards' });
      fade.onfinish = () => walker.node.remove();
    }
    if (held) return;
    greet(g);
  }
  function greet(g: Guest) {
    g.pet.pose('wag');
    later(g, 1500, () => g.pet.settle());
  }

  /** The next buddy sneaks in. Returns who. */
  function arrive() {
    let id = deal();
    // Someone may leave and be dealt again before the round is over.
    for (let i = 0; i < friends.length * 2 && guests.some((g) => g.id === id && !g.trip?.leaving); i++) id = deal();
    const going = guests.find((g) => g.id === id);
    if (going) drop(going);
    const box = el('div', 'noise-buddy');
    box.dataset.id = id;
    const pet = animatedUno('noise-' + sequence++ + '-', false, id, 'board');
    pet.pose('rest', true);
    box.append(pet.node);
    const slot = seats[guests.filter((x) => !x.trip?.leaving).length]!;
    const g: Guest = { id, slot, node: box, pet, away: 0, timers: [] };
    box.classList.toggle('back-row', behind(g));
    guests.push(g);
    node.append(box);
    if (!side) measure();
    const walker = reduce.matches ? undefined : sneak(id);
    if (walker && side) {
      const right = slot ? slot > 0 : walker.faces < 0;
      g.away = outside(g, right);
      travel(g, 0, false, walker);
      place(g);
      walker.draw(0, 0);
    } else {
      place(g);
      if (!reduce.matches) box.animate([{ opacity: 0 }, { opacity: 1 }], 900);
      if (!held) greet(g);
    }
    return id;
  }
  /** The newest buddy slips away. Returns who. */
  function leave() {
    const g = guests.filter((x) => !x.trip?.leaving).at(-1);
    if (!g) return;
    still(g);
    g.node.dataset.leaving = '';
    const walker = reduce.matches || !side ? undefined : sneak(g.id);
    if (walker) {
      if (!g.node.classList.contains('walking')) g.pet.node.animate([{ opacity: 1 }, { opacity: 0 }], HANDOVER);
      travel(g, outside(g, g.slot > 0), true, walker);
      walker.node.animate([{ opacity: 0 }, { opacity: 1 }], HANDOVER);
    } else {
      g.trip = { from: 0, to: 0, time: 0, length: 0, stride: 0, leaving: true };
      if (reduce.matches) drop(g);
      else {
        const fade = g.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' });
        // He may have been called back, and his old place given up, before he had quite gone.
        fade.onfinish = () => guests.includes(g) && drop(g);
      }
    }
    return g.id;
  }
  /** Everyone looks up, or goes back to what they were doing. */
  function alert(on: boolean) {
    held = on;
    for (const g of guests) {
      if (g.trip) continue;
      still(g);
      if (on) g.pet.pose('rest');
      else later(g, 500, () => g.pet.settle());
    }
  }
  /** Someone does something small. Treats grow more likely as `lively` goes from 0 to 1. */
  function antic(lively: number) {
    const free = guests.filter((g) => !g.trip && (g.pet.node.dataset.pose === 'idle' || g.pet.node.dataset.pose === 'sleep'));
    const g = free[Math.floor(Math.random() * free.length)];
    if (!g || held || show || reduce.matches) return;
    still(g);
    const luck = Math.random();
    if (luck < 0.25 + 0.45 * lively) {
      g.pet.pose('catch');
      const lasts = g.pet.performs('catch') ? Math.min(10600, g.pet.lasts + SMILE) : 0;
      if (!lasts) later(g, 1450, () => g.pet.pose('happy'));
      later(g, lasts || 3200, () => g.pet.settle());
    } else {
      g.pet.pose(luck < 0.75 ? 'wag' : 'beg');
      later(g, 1200, () => g.pet.pose('happy'));
      later(g, 3000, () => g.pet.settle());
    }
  }
  /** One of the buddies here performs their super toast on the whole stage. Returns who and for how long. */
  function toast() {
    const able = guests.filter((g) => !g.trip && signatures.includes(g.id));
    const g = able[Math.floor(Math.random() * able.length)];
    if (!g || show) return;
    const act = signature(g.id),
      holder = el('div', 'noise-toast');
    holder.append(act.node);
    node.append(holder);
    node.classList.add('toasting');
    act.start();
    show = { act, holder, timer: window.setTimeout(endToast, act.duration) };
    return { id: g.id, duration: act.duration };
  }
  function endToast() {
    if (!show) return;
    clearTimeout(show.timer);
    show.act.dispose();
    show.holder.remove();
    show = undefined;
    node.classList.remove('toasting');
  }
  function clear() {
    endToast();
    held = false;
    for (const g of [...guests]) drop(g);
  }
  return {
    node,
    arrive,
    leave,
    alert,
    antic,
    toast,
    clear,
    get toasting() {
      return !!show;
    },
    dispose() {
      clear();
      cancelAnimationFrame(frame);
      observer.disconnect();
    },
  };
}
