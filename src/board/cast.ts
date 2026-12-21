import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { community, companionNames } from '../shared/brand/names.ts';
import { buddies, type Buddy } from '../shared/theme/buddy.ts';
import { dialog, el, sym, toggle } from './ui.ts';
import { arm, ring } from './widgets.ts';
import type { Board } from './model.ts';

const available: readonly Buddy[] = community ? ['Uno'] : buddies;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let sequence = 0;
const actor = (id: Buddy) => animatedUno('board-' + sequence++ + '-', false, id);
let sound = false;
export function cast(layer: HTMLElement, board: Board, changed: () => void) {
  const cleanups: (() => void)[] = [];
  function clear() {
    for (const stop of cleanups.splice(0)) stop();
    layer.replaceChildren();
  }
  function show() {
    clear();
    layer.style.setProperty('--count', String(Math.max(1, board.cast.length)));
    const selected = available.filter((id) => board.cast.includes(id));
    selected.forEach((id, i) => {
      const pet = actor(id),
        b = el('button', 'pet');
      b.ariaLabel = companionNames[id];
      b.type = 'button';
      b.append(pet.node);
      layer.append(b);
      const home = selected.length === 1 ? 76 : [7, 83, 43, 25, 64][i]!;
      b.style.setProperty('--home', String(home / 100));
      b.style.bottom = [2, 4, 1, 10, 7][i] + '%';
      let busy = false,
        rest = 0,
        play = 0,
        idle = 0;
      function greet(tapped: boolean) {
        if (busy || document.hidden || !b.checkVisibility()) return;
        busy = true;
        pet.pose('rest', true);
        // The rig maps anticipation to each buddy's own paw, gaze or ears.
        pet.pose(tapped ? 'catch' : (id === 'Uno' || id === 'Trooper') ? 'wag' : 'beg');
        play = window.setTimeout(() => pet.pose('happy'), tapped ? 1450 : 960);
        rest = window.setTimeout(
          () => {
            pet.pose('sleep');
            busy = false;
          },
          tapped ? 2650 : 1800,
        );
      }
      function schedule() {
        clearTimeout(idle);
        if (reduce.matches || document.hidden) return;
        idle = window.setTimeout(
          () => {
            const r = b.getBoundingClientRect();
            if (!busy && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height * 0.55))) {
              b.style.setProperty('--home', String((home + Math.random() * 12 - 6) / 100));
              greet(false);
            }
            schedule();
          },
          30000 + Math.random() * 82000,
        );
      }
      b.onclick = () => greet(true);
      schedule();
      document.addEventListener('visibilitychange', schedule);
      reduce.addEventListener('change', schedule);
      cleanups.push(() => {
        clearTimeout(idle);
        clearTimeout(rest);
        clearTimeout(play);
        document.removeEventListener('visibilitychange', schedule);
        reduce.removeEventListener('change', schedule);
        pet.dispose();
      });
    });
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
  return { clear, choose };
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
    fleck.style.left = (i * 37) % 100 + '%';
    fleck.style.top = (i * 57) % 100 + '%';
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
