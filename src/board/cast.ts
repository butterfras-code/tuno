import { showCelebration } from '../shared/ui/celebration.ts';
import { signature, signatures } from '../official/shared/ui/signature.ts';
import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { community, companionNames, names } from '../shared/brand/names.ts';
import { intersects } from './geometry.ts';
import { buddies, type Buddy } from '../shared/theme/buddy.ts';
import { el, icon, sym } from './ui.ts';
import { isPlaying, muteButton } from './mute.ts';
import { arm, ring } from './alarm.ts';
import { GAP, homeRect, middle, nearestPlace, restingPlace } from './yard.ts';
import { shuffledTurns } from './turns.ts';
import { clamp, type Board, type Rect } from './model.ts';

const available: readonly Buddy[] = community ? ['Uno'] : buddies;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let sequence = 0;
const actor = (id: Buddy) => animatedUno('board-' + sequence++ + '-', false, id, 'board');
let sound = false;
// How long a buddy goes on smiling after a treat before settling down.
const SMILE = 1800;
// A press this long is a hand, not a tap.
const HOLD = 350;
// Move this far to carry a buddy. After a hold they are being petted, and it takes a longer pull, in shares of their
// width, so rubbing does not move them.
const PULL = 10;
const PULL_AWAY = 0.3;
export function cast(layer: HTMLElement, board: Board, changed: () => void) {
  type Visitor = { place: (region?: Rect, glide?: boolean) => void; fadeTo: (region: Rect) => void; dispose: () => void };
  const visitors = new Map<Buddy, Visitor>();
  const spots = new Map<Buddy, Rect>();
  let occupied: Rect[] = [],
    hidden = true,
    size = 1,
    // Puts back a buddy who is being carried.
    letGo: (() => void) | undefined;
  const home = (id: Buddy) => board.spots?.[id];
  /** The buddies the teacher has placed, the latest first. */
  const placed = () => (Object.keys(board.spots ?? {}) as Buddy[]).filter((id) => visitors.has(id));
  function clear() {
    letGo?.();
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
    const { clientWidth: W, clientHeight: H } = layer.parentElement!;
    letGo?.();
    spots.clear();
    // Those the teacher has placed come first, and the others find room around them. A tool in the way moves
    // a buddy only while it is there.
    for (const id of new Set([...placed(), ...visitors.keys()])) {
      const taken = [...occupied, ...spots.values()],
        own = home(id);
      const region = hidden
        ? undefined
        : own
          ? nearestPlace(homeRect(own, W, H, size), W, H, taken)
          : restingPlace(id, W, H, taken, undefined, size);
      if (region) spots.set(id, region);
      visitors.get(id)!.place(region);
    }
  }
  /** Put a buddy as near `want` as the tools allow. Any buddy already there makes room. */
  function put(id: Buddy, want: Rect, suits?: (r: Rect) => boolean) {
    const { clientWidth: W, clientHeight: H } = layer.parentElement!;
    const at = (r: Rect) => homeRect(middle(r, W, H), W, H, size);
    let region = nearestPlace(at(want), W, H, occupied, suits);
    if (!region) return false;
    const spot = middle(region, W, H);
    // Settle where the next layout will put them.
    region = nearestPlace(homeRect(spot, W, H, size), W, H, occupied) ?? region;
    const others = { ...board.spots };
    delete others[id];
    board.spots = { [id]: spot, ...others };
    spots.set(id, region);
    visitors.get(id)!.place(region, true);
    for (const [key, r] of [...spots]) {
      if (key === id || !intersects(r, region, GAP)) continue;
      spots.delete(key);
      const other = visitors.get(key)!,
        taken = [...occupied, ...spots.values()];
      if (home(key)) {
        // Someone placed here before steps aside, and stays there.
        const next = nearestPlace(at(r), W, H, taken);
        if (next) {
          spots.set(key, next);
          board.spots[key] = middle(next, W, H);
        }
        other.place(next, true);
        continue;
      }
      const next = restingPlace(key, W, H, taken, undefined, size);
      if (next) other.fadeTo(next);
      else other.place();
    }
    changed();
    return true;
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
      b.ariaDescription = 'Press for a treat. Drag or use arrow keys to move. Shift and arrow keys move one pixel.';
      b.append(pet.node);
      layer.append(b);
      let busy = false,
        rest = 0,
        play = 0,
        idle = 0;
      let fade: Animation | undefined;
      // Finish a change of place at once.
      function arrive() {
        fade?.cancel();
        const r = spots.get(id);
        if (r) position(r);
      }
      function pause() {
        clearTimeout(idle);
        clearTimeout(play);
        clearTimeout(rest);
        arrive();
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
        if (next) fadeTo(next);
      }
      function fadeTo(next: Rect) {
        // His bed goes too, so change resting spots out of sight.
        fade?.cancel();
        spots.set(id, next);
        fade = b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' });
        fade.onfinish = () => {
          position(next);
          fade?.cancel();
          fade = b.animate([{ opacity: 0 }, { opacity: 1 }], 700);
        };
      }
      function greet(tapped: boolean) {
        if (busy || held || document.hidden || b.hidden || !b.checkVisibility()) return;
        busy = true;
        clearTimeout(play);
        clearTimeout(rest);
        arrive();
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
            if (!tapped && !held && !home(id) && !reduce.matches && Math.random() < 0.38) visit();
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
      // Move any buddy straight away to carry them. Hold one who likes petting, then rub, and they lean into your hand.
      // A quick tap is still a treat. Only a press counts, so a passing pointer never moves them.
      type Hold = { from: PointerEvent; at: PointerEvent; start: Rect; timer: number; long: boolean; petting: boolean; carrying: boolean; frame: number };
      let held: Hold | undefined,
        handled = false;
      const likesPetting = () => !reduce.matches && pet.performs('petting');
      const glide = (dx: number, dy: number) => {
        if (!reduce.matches) b.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' });
      };
      function stroke(h: Hold) {
        h.petting = pet.touch(h.at, true);
        if (h.petting) clearTimeout(rest);
      }
      // A buddy with a treat in the air catches it first, then feels the hand that is still there.
      function lean(h: Hold) {
        if (h.petting || h.carrying) return;
        if (busy) {
          h.timer = window.setTimeout(() => lean(h), 100);
          return;
        }
        clearTimeout(play);
        pet.settle();
        stroke(h);
        handled ||= h.petting;
      }
      function carry(h: Hold) {
        h.frame = 0;
        const { clientWidth: W, clientHeight: H, offsetWidth } = layer.parentElement!;
        const scale = layer.parentElement!.getBoundingClientRect().width / offsetWidth;
        const dx = (h.at.clientX - h.from.clientX) / scale,
          dy = (h.at.clientY - h.from.clientY) / scale;
        if (!h.carrying) {
          if (board.locked || Math.hypot(dx, dy) < (h.long ? h.start.w * PULL_AWAY : PULL)) return;
          h.carrying = handled = true;
          clearTimeout(h.timer);
          if (h.petting) pet.touch(null);
          h.petting = false;
          b.classList.add('carried');
          glide(-dx, -dy);
        }
        position({ ...h.start, x: clamp(h.start.x + dx, 0, W - h.start.w), y: clamp(h.start.y + dy, 0, H - h.start.h) });
      }
      function lift(save: boolean) {
        const h = held;
        if (!h) return;
        held = letGo = undefined;
        clearTimeout(h.timer);
        cancelAnimationFrame(h.frame);
        if (h.petting) pet.touch(null);
        b.classList.remove('carried');
        if (b.hasPointerCapture(h.from.pointerId)) b.releasePointerCapture(h.from.pointerId);
        if (!h.carrying) return;
        const there = { ...h.start, x: parseFloat(b.style.left), y: parseFloat(b.style.top) };
        if (!save || board.locked || !put(id, there)) place(h.start, true);
      }
      b.onpointerdown = (e) => {
        if (e.button || !e.isPrimary || held) return;
        handled = false;
        letGo?.();
        arrive();
        const h: Hold = { from: e, at: e, start: spots.get(id)!, timer: 0, long: false, petting: false, carrying: false, frame: 0 };
        held = h;
        letGo = () => lift(false);
        b.setPointerCapture(e.pointerId);
        if (!likesPetting()) return;
        if (!busy) stroke(h);
        h.timer = window.setTimeout(() => {
          h.long = true;
          if (h.petting) handled = true;
          else lean(h);
        }, HOLD);
      };
      b.onpointermove = (e) => {
        if (!held || e.pointerId !== held.from.pointerId) return;
        held.at = e;
        if (held.petting) pet.touch(e);
        held.frame ||= requestAnimationFrame(() => held && carry(held));
      };
      b.onpointerup = (e) => {
        if (!held || e.pointerId !== held.from.pointerId) return;
        held.at = e;
        cancelAnimationFrame(held.frame);
        carry(held);
        lift(true);
      };
      b.onpointercancel = () => {
        lift(false);
        handled = false;
      };
      b.onlostpointercapture = () => lift(false);
      b.oncontextmenu = (e) => e.preventDefault();
      b.onclick = () => {
        if (!handled) greet(true);
        handled = false;
      };
      b.onkeydown = (e) => {
        handled = false;
        if (e.key === 'Escape' && held?.carrying) {
          e.stopPropagation();
          lift(false);
        }
        const x = { ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0,
          y = { ArrowUp: -1, ArrowDown: 1 }[e.key] ?? 0;
        if (!(x || y) || board.locked || held) return;
        e.preventDefault();
        const now = spots.get(id)!,
          step = e.shiftKey ? 1 : 16;
        const { clientWidth: W, clientHeight: H } = layer.parentElement!;
        const want = { ...now, x: clamp(now.x + x * step, 0, W - now.w), y: clamp(now.y + y * step, 0, H - now.h) };
        // Something in the way is stepped over, never bounced back from.
        const c = middle(now, W, H);
        put(id, want, (r) => {
          const n = middle(r, W, H);
          return (n.x - c.x) * x * W + (n.y - c.y) * y * H > 0.5;
        });
      };
      function place(r: Rect | undefined, gently = false) {
        fade?.cancel();
        const wasHidden = b.hidden;
        b.hidden = !r;
        if (!r) {
          pause();
          return;
        }
        const dx = parseFloat(b.style.left) - r.x,
          dy = parseFloat(b.style.top) - r.y;
        position(r);
        if (gently && !wasHidden && Math.hypot(dx, dy) > 20) glide(dx, dy);
        // They are alive, and can be petted, from the moment they arrive.
        if (wasHidden) awake();
      }
      document.addEventListener('visibilitychange', awake);
      reduce.addEventListener('change', awake);
      visitors.set(id, {
        place,
        fadeTo,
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
        // A buddy who comes back later chooses for themselves again.
        if (!check.checked && board.spots) {
          delete board.spots[id];
          if (!Object.keys(board.spots).length) delete board.spots;
        }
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
  /** Where the buddies the teacher has placed belong on a board of this size. */
  const homes = (W: number, H: number) => placed().map((id) => homeRect(home(id)!, W, H));
  show();
  return { clear, choices, settle, homes };
}
/** A small speaker beside the two celebration buttons, because it affects nothing else. */
export function celebrationSound() {
  const node = sym('Celebration sound', 'quiet', () => {
    sound = !sound;
    if (sound) arm();
    sync();
  });
  node.classList.add('cheer-sound');
  function sync() {
    node.ariaPressed = String(sound);
    node.dataset.hint = 'Celebration sound is ' + (sound ? 'on' : 'off');
    node.replaceChildren(icon(sound ? 'sound' : 'quiet'), el('span', '', 'Celebration sound'));
  }
  sync();
  return node;
}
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
  if (sound || isPlaying()) {
    // The celebration covers the dock. Pressing this quiets the room and lets the buddy finish.
    const stage = document.querySelector<HTMLDialogElement>('.celebration')!,
      mute = muteButton();
    mute.node.addEventListener('click', (e) => e.stopPropagation());
    stage.append(mute.node);
    stage.addEventListener('close', mute.dispose, { once: true });
  }
  if (name) {
    const title = document.querySelector<HTMLElement>('.celebration h2')!;
    title.classList.add('named-cheer');
    if (title.textContent.length > 30) title.classList.add('long-cheer');
  }
}
