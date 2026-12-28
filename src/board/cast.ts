import { showCelebration } from '../shared/ui/celebration.ts';
import { signature, signatures } from '../official/shared/ui/signature.ts';
import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { community, companionNames, names } from '../shared/brand/names.ts';
import { buddies, type Buddy } from '../shared/theme/buddy.ts';
import { el, sym, toggle } from './ui.ts';
import { arm, ring } from './alarm.ts';
import { restingPlace } from './yard.ts';
import { shuffledTurns } from './turns.ts';
import type { Board, Rect } from './model.ts';

const available: readonly Buddy[] = community ? ['Uno'] : buddies;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let sequence = 0;
const actor = (id: Buddy) => animatedUno('board-' + sequence++ + '-', false, id, 'board');
let sound = false;
// How long a buddy goes on smiling after a treat before settling down.
const SMILE = 1800;
export function cast(layer: HTMLElement, board: Board, changed: () => void) {
  type Visitor = { place: (region?: Rect) => void; dispose: () => void };
  const visitors = new Map<Buddy, Visitor>();
  const spots = new Map<Buddy, Rect>();
  let occupied: Rect[] = [],
    hidden = true,
    size = 1;
  function clear() {
    for (const v of visitors.values()) v.dispose();
    visitors.clear();
    spots.clear();
    layer.replaceChildren();
  }
  /** `scale` is their size beside the usual one. */
  function settle(rects: Rect[], hide: boolean, scale = 1) {
    occupied = rects;
    hidden = hide;
    size = scale;
    const area = layer.parentElement!;
    spots.clear();
    for (const [id, v] of visitors) {
      const region = hidden
        ? undefined
        : restingPlace(id, area.clientWidth, area.clientHeight, [...occupied, ...spots.values()], undefined, size);
      if (region) spots.set(id, region);
      v.place(region);
    }
  }
  function show() {
    clear();
    for (const id of available.filter((id) => board.cast.includes(id))) {
      const pet = actor(id);
      // Buddies who live a quiet minute between visits also finish their own catch.
      const performs = () => pet.performs('minute');
      // Uno and Trooper are quick to their feet. The others may be lying down, and need time to get up before they greet anyone.
      const quick = id === 'Uno' || id === 'Trooper';
      const pace = () => (pet.live && !quick && pet.performs('sleep') ? 2.4 : 1);
      const b = el('button', 'pet');
      b.ariaLabel = companionNames[id];
      b.type = 'button';
      b.hidden = true;
      b.append(pet.node);
      layer.append(b);
      let busy = false,
        rest = 0,
        play = 0,
        idle = 0;
      let fade: Animation | undefined;
      function pause() {
        clearTimeout(idle);
        clearTimeout(play);
        clearTimeout(rest);
        fade?.cancel();
        pet.settle(true);
        busy = false;
      }
      function position(r: Rect) {
        Object.assign(b.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px' });
      }
      function visit() {
        const area = layer.parentElement!;
        const otherPets = [...spots].filter(([key]) => key !== id).map(([, r]) => r);
        const next = restingPlace(
          id,
          area.clientWidth,
          area.clientHeight,
          [...occupied, ...otherPets],
          spots.get(id),
          size,
        );
        if (!next) return;
        // His bed goes too, so change resting spots out of sight.
        fade = b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' });
        fade.onfinish = () => {
          spots.set(id, next);
          position(next);
          fade?.cancel();
          fade = b.animate([{ opacity: 0 }, { opacity: 1 }], 700);
        };
      }
      function greet(tapped: boolean) {
        if (busy || petting || document.hidden || b.hidden || !b.checkVisibility()) return;
        busy = true;
        clearTimeout(play);
        clearTimeout(rest);
        fade?.cancel();
        if (!pet.live) pet.pose('rest', true);
        const slow = pace();
        // Uno catches the biscuit, shakes it, lies down with it and finishes it. Trooper crunches an ice cube.
        // Daisy's biscuit is one snap, so she goes back to her minute sooner.
        // Another tap can start a new one as soon as he has it.
        if (tapped && performs()) {
          if (pet.node.dataset.pose === 'catch') pet.pose('beg');
          pet.pose('catch');
          play = window.setTimeout(() => (busy = false), 2650);
          rest = window.setTimeout(() => pet.settle(), reduce.matches ? 2650 : Math.min(10600, pet.lasts + SMILE));
          return;
        }
        pet.pose(tapped ? 'catch' : quick ? 'wag' : 'beg');
        play = window.setTimeout(() => pet.pose('happy'), (tapped ? 1450 : 960) * slow);
        rest = window.setTimeout(
          () => {
            pet.settle();
            busy = false;
            if (!tapped && !reduce.matches && Math.random() < 0.38) visit();
          },
          (tapped ? 2650 : 1800) * slow,
        );
      }
      function schedule() {
        clearTimeout(idle);
        if (reduce.matches || document.hidden || b.hidden) return;
        const quiet = occupied.length > 3 ? 2 : 1;
        idle = window.setTimeout(
          () => {
            if (!document.querySelector('dialog[open],.manipulating')) greet(false);
            schedule();
          },
          quiet * (18000 + Math.random() * 54000 + buddies.indexOf(id) * 2900),
        );
      }
      function awake() {
        pause();
        schedule();
      }
      // Hold or rub a buddy who likes petting while they rest and they lean into your hand. A quick tap is still a treat.
      // Only a press counts, so a passing pointer never moves them.
      let petting = false,
        petted = false,
        pressed = 0,
        from = { x: 0, y: 0 };
      function lift() {
        if (petting) pet.touch(null);
        petting = false;
      }
      if (pet.specials.includes('petting')) {
        b.dataset.pettable = '';
        b.onpointerdown = (e) => {
          petted = false;
          if (e.button || busy || !pet.touch(e, true)) return pet.touch(null);
          petting = true;
          pressed = performance.now();
          from = { x: e.clientX, y: e.clientY };
          b.setPointerCapture(e.pointerId);
        };
        b.onpointermove = (e) => {
          if (!petting) return;
          pet.touch(e);
          petted ||= Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12;
        };
        b.onpointerup = () => {
          petted ||= petting && performance.now() - pressed > 350;
          lift();
        };
        b.onpointercancel = b.onlostpointercapture = lift;
        b.oncontextmenu = (e) => e.preventDefault();
      }
      b.onclick = () => {
        if (!petted) greet(true);
        petted = false;
      };
      document.addEventListener('visibilitychange', awake);
      reduce.addEventListener('change', awake);
      visitors.set(id, {
        place(r) {
          fade?.cancel();
          const wasHidden = b.hidden;
          b.hidden = !r;
          if (!r) {
            pause();
            return;
          }
          position(r);
          // They are alive, and can be petted, from the moment they arrive.
          if (wasHidden) awake();
        },
        dispose() {
          pause();
          document.removeEventListener('visibilitychange', awake);
          reduce.removeEventListener('change', awake);
          pet.dispose();
        },
      });
    }
    settle(occupied, hidden, size);
  }
  /** Portraits to check. The board's buddies come and go as the teacher picks. */
  function choices() {
    const group = el('div', 'buddy-cards');
    group.role = 'group';
    group.ariaLabel = names.yardCast;
    for (const id of available) {
      const card = el('label', 'buddy-card'),
        check = el('input'),
        img = el('img');
      check.type = 'checkbox';
      check.checked = board.cast.includes(id);
      check.onchange = () => {
        board.cast = check.checked ? [...board.cast, id] : board.cast.filter((v) => v !== id);
        show();
        changed();
      };
      img.src = portrait(id, true);
      img.alt = '';
      card.append(check, img, companionNames[id]);
      group.append(card);
    }
    return group;
  }
  show();
  return { clear, choices, settle };
}
export const celebrationSound = () =>
  toggle('Celebration sound', sound, (on) => {
    sound = on;
    if (on) arm();
  });
// Cheer for effort and joining in as well as for playing well.
const cheers = {
  standard: [
    'You did it!',
    'Bravo!',
    'You stuck with it!',
    'What a sound!',
    'Way to jump in!',
    'Beautiful playing!',
    'That’s teamwork!',
  ],
  super: ['What an effort!', 'You kept at it!', 'Look at you go!'],
};
// Nobody should be able to guess who comes next, or what they will say.
const turns = {
  standard: { buddy: shuffledTurns(available), cheer: shuffledTurns(cheers.standard) },
  super: { buddy: shuffledTurns(signatures), cheer: shuffledTurns(cheers.super) },
};
/** Standard is one treat. Super is a longer signature performance the teacher asks for. */
export function celebrate(level: keyof typeof cheers = 'standard', name?: string) {
  if (document.querySelector('.celebration')) return;
  const id = turns[level].buddy();
  const message = turns[level].cheer();
  showCelebration(
    id,
    name ? message.slice(0, -1) + ', ' + name + '!' : message,
    sym('Dismiss celebration', 'close'),
    sound ? ring : undefined,
    level === 'super' ? { act: signature(id) } : {},
  );
  if (name) {
    const title = document.querySelector<HTMLElement>('.celebration h2')!;
    title.classList.add('named-cheer');
    if (title.textContent.length > 30) title.classList.add('long-cheer');
  }
}
