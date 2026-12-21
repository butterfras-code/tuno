import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { community, companionNames } from '../shared/brand/names.ts';
import { buddies, type Buddy } from '../shared/theme/buddy.ts';
import { dialog, el, sym, toggle } from './ui.ts';
import { arm, ring } from './widgets.ts';
import { restingPlace } from './yard.ts';
import type { Board, Rect } from './model.ts';

const available: readonly Buddy[] = community ? ['Uno'] : buddies;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let sequence = 0;
const actor = (id: Buddy) => animatedUno('board-' + sequence++ + '-', false, id);
let sound = false;
export function cast(layer: HTMLElement, board: Board, changed: () => void) {
  type Visitor = { place: (region?: Rect) => void; dispose: () => void };
  const visitors = new Map<Buddy, Visitor>();
  const spots = new Map<Buddy, Rect>();
  let occupied: Rect[] = [],
    hidden = true;
  function clear() {
    for (const v of visitors.values()) v.dispose();
    visitors.clear();
    spots.clear();
    layer.replaceChildren();
  }
  function settle(rects: Rect[], hide: boolean) {
    occupied = rects;
    hidden = hide;
    const area = layer.parentElement!;
    spots.clear();
    for (const [id, v] of visitors) {
      const region = hidden
        ? undefined
        : restingPlace(id, area.clientWidth, area.clientHeight, [...occupied, ...spots.values()]);
      if (region) spots.set(id, region);
      v.place(region);
    }
  }
  function show() {
    clear();
    for (const id of available.filter((id) => board.cast.includes(id))) {
      const pet = actor(id),
        b = el('button', 'pet');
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
        pet.pose('sleep', true);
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
        );
        if (!next) return;
        // The current rigs have no gait. Change resting spots out of sight.
        fade = b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' });
        fade.onfinish = () => {
          spots.set(id, next);
          position(next);
          fade?.cancel();
          fade = b.animate([{ opacity: 0 }, { opacity: 1 }], 700);
        };
      }
      function greet(tapped: boolean) {
        if (busy || document.hidden || b.hidden || !b.checkVisibility()) return;
        busy = true;
        fade?.cancel();
        pet.pose('rest', true);
        pet.pose(tapped ? 'catch' : id === 'Uno' || id === 'Trooper' ? 'wag' : 'beg');
        play = window.setTimeout(() => pet.pose('happy'), tapped ? 1450 : 960);
        rest = window.setTimeout(
          () => {
            pet.pose('sleep');
            busy = false;
            if (!tapped && !reduce.matches && Math.random() < 0.38) visit();
          },
          tapped ? 2650 : 1800,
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
      b.onclick = () => greet(true);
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
          if (wasHidden) schedule();
        },
        dispose() {
          pause();
          document.removeEventListener('visibilitychange', awake);
          reduce.removeEventListener('change', awake);
          pet.dispose();
        },
      });
    }
    settle(occupied, hidden);
  }
  function choose() {
    const d = dialog('Characters');
    for (const id of available) {
      const check = toggle(companionNames[id], board.cast.includes(id), (on) => {
        board.cast = on ? [...board.cast, id] : board.cast.filter((v) => v !== id);
        show();
        changed();
      });
      const img = el('img');
      img.src = portrait(id, true);
      img.alt = '';
      img.width = 48;
      img.height = 48;
      check.prepend(img);
      d.append(check);
    }
    d.append(
      toggle('Celebration sound', sound, (on) => {
        sound = on;
        if (on) arm();
      }),
    );
  }
  show();
  return { clear, choose, settle };
}
const messages = ['You did it!', 'Bravo!', 'What a sound!', 'Beautiful playing!', 'That’s teamwork!'];
let turn = 0;
export function celebrate() {
  const id = available[(turn + 1) % available.length]!,
    hero = actor(id);
  const stage = el('dialog', 'celebration'),
    title = el('h2', '', messages[turn++ % messages.length]);
  stage.ariaLabel = title.textContent;
  stage.append(
    title,
    hero.node,
    sym('Dismiss celebration', 'close', () => stage.close()),
  );
  for (let i = 0; i < 30; i++) {
    const fleck = el('i', '', i % 4 ? '' : '♪');
    fleck.ariaHidden = 'true';
    fleck.style.left = ((i * 37) % 100) + '%';
    fleck.style.top = ((i * 57) % 100) + '%';
    fleck.style.setProperty('--tilt', ((i * 47) % 100) - 50 + 'deg');
    fleck.style.animationDelay = (i % 7) * 0.06 + 's';
    stage.append(fleck);
  }
  document.body.append(stage);
  stage.showModal();
  stage.onclick = () => stage.close();
  hero.pose('rest', true);
  hero.pose('catch');
  if (sound) ring();
  const grin = setTimeout(() => hero.pose('happy'), 1650);
  const exit = setTimeout(() => stage.classList.add('leaving'), 3300);
  const end = setTimeout(() => stage.close(), 3600);
  stage.onclose = () => {
    clearTimeout(grin);
    clearTimeout(exit);
    clearTimeout(end);
    hero.dispose();
    stage.remove();
  };
}
