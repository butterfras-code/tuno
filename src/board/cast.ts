import { showCelebration } from '../shared/ui/celebration.ts';
import { signature, signatures } from '../official/shared/ui/signature.ts';
import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { community, names } from '../shared/brand/names.ts';
import { settleAdded } from './edges.ts';
import { intersects } from './geometry.ts';
import { covered } from './layers.ts';
import { buddies, buddyName, isPair, type Buddy } from '../shared/theme/buddy.ts';
import { el, icon, isDoublePress, pinGrip, showPin, sym } from './ui.ts';
import { isPlaying, muteButton } from './mute.ts';
import { arm, ring } from './alarm.ts';
import { GAP, homeRect, middle, nearestPlace, restingPlace } from './yard.ts';
import { shuffledTurns } from './turns.ts';
import { clamp, maxBuddyScale, type Board, type Rect } from './model.ts';

const available: readonly Buddy[] = community ? ['Uno'] : buddies;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let sequence = 0;
const actor = (id: Buddy) => animatedUno('board-' + sequence++ + '-', false, id, 'board');
let sound = false;
// How long a buddy goes on smiling after a treat before settling down.
const SMILE = 1800;
// A press this long is a hand, not a tap.
const HOLD = 350;
export function cast(layer: HTMLElement, board: Board, changed: () => void, restingSpace: () => Rect[]) {
  type Visitor = { place: (region?: Rect, glide?: boolean) => void; fadeTo: (region: Rect) => void; dispose: () => void };
  const visitors = new Map<Buddy, Visitor>();
  const spots = new Map<Buddy, Rect>();
  let lastTap: PointerEvent | undefined;
  let occupied: Rect[] = [],
    hidden = true,
    size = 1,
    // Puts back a buddy who is being carried.
    letGo: (() => void) | undefined;
  const home = (id: Buddy) => board.spots?.[id];
  /** The buddies the teacher has placed, the latest first. */
  const placed = () => (Object.keys(board.spots ?? {}) as Buddy[]).filter(id => visitors.has(id))
    .sort((a, b) => Number(!!home(a)?.auto) - Number(!!home(b)?.auto));
  function clear() {
    letGo?.();
    lastTap = undefined;
    for (const v of visitors.values()) v.dispose();
    visitors.clear();
    spots.clear();
    layer.replaceChildren();
  }
  /** `scale` is their size beside the usual one. */
  const active = () => available.filter(id => board.cast.includes(id) && !home(id)?.hidden);
  function settle(rects: Rect[], hide: boolean, scale = 1): void {
    occupied = rects;
    hidden = hide;
    size = scale;
    const ids = active();
    if (ids.length !== visitors.size || ids.some(id => !visitors.has(id))) return show();
    const { clientWidth: W, clientHeight: H } = layer.parentElement!;
    letGo?.();
    spots.clear();
    // A tool can cover several large buddies. Find seats for the group
    // on this projection only, so hiding the tool restores every home.
    const projected = { ...board.spots };
    if (!hidden && size === 1 && ids.some(id => {
      const s = projected[id];
      return s?.auto && occupied.some(r => intersects(r, homeRect(s, W, H), GAP));
    })) settleAdded(ids, projected, W, H, [...occupied]);
    // On a wide board only unpinned visitors yield their place to a card.
    for (const id of new Set([...placed(), ...visitors.keys()])) {
      const taken = [...occupied, ...spots.values()],
        own = projected[id];
      const home = own && homeRect(own, W, H, size);
      const fixed = W >= 600 && size === 1 && own && !own.auto;
      let region = hidden ? undefined : fixed ? home : home
        ? nearestPlace(home, W, H, taken)
        : restingPlace(id, W, H, [...taken, ...restingSpace()], undefined, size);
      if (!region && !hidden && size === 1 && W >= 600) {
        region = nearestPlace({ x: W / 2 - 30, y: H - 60, w: 60, h: 60 }, W, H, [...taken, ...restingSpace()]);
      }
      if (region) spots.set(id, region);
      visitors.get(id)!.place(region);
    }
  }
  /** Put a buddy as near `want` as the tools allow. Any buddy already there makes room. */
  function put(id: Buddy, want: Rect, suits?: (r: Rect) => boolean, scale = home(id)?.scale) {
    const { clientWidth: W, clientHeight: H } = layer.parentElement!;
    const at = (r: Rect, factor = scale) => homeRect({ ...middle(r, W, H), scale: factor }, W, H, size);
    let region = nearestPlace(at(want), W, H, occupied, suits);
    if (!region) return false;
    const spot = middle(region, W, H);
    if (scale !== undefined) spot.scale = scale;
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
        const next = nearestPlace(at(r, home(key)?.scale ?? 1), W, H, taken);
        if (next) {
          spots.set(key, next);
          board.spots[key] = { ...home(key), ...middle(next, W, H) };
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
    for (const id of active()) {
      const pet = actor(id);
      // Buddies who live a quiet minute between visits also finish their own catch.
      const performs = () => pet.performs('minute');
      // Uno and Trooper are quick to their feet. The others may be lying down, and need time to get up before they greet anyone.
      const quick = id === 'Uno' || id === 'Trooper';
      const pace = () => (pet.live && !quick && pet.performs('sleep') ? 2.4 : 1);
      const b = el('button', 'pet');
      b.ariaLabel = buddyName(id);
      b.type = 'button';
      b.hidden = true;
      b.ariaDescription = 'Tap for a treat. Double-tap or press Shift+Enter for Super. Use arrows to move. Tab for actions.';
      b.setAttribute('aria-keyshortcuts', 'Shift+Enter');
      // A separate action also works with touch screen readers, which use double-tap to activate.
      const playSuper = () => {
        lastTap = undefined;
        if (!held) celebrate('super', undefined, id);
      };
      const solo = sym('Super celebration with ' + buddyName(id), 'super', playSuper);
      solo.classList.add('pet-super');
      const group = el('div', 'visitor'),
        move = sym('Move ' + buddyName(id), 'drag'),
        resize = sym('Resize ' + buddyName(id), 'buddySize'),
        dismiss = sym('Dismiss ' + buddyName(id), 'close');
      resize.classList.add('pet-size');
      dismiss.classList.add('pet-dismiss');
      // A touchscreen can send the click to the button that just appeared under the finger.
      let pressed: EventTarget | null = null;
      group.onpointerdown = e => {
        pressed = e.target;
        if (pressed !== b || lastTap?.target !== b) lastTap = undefined;
      };
      dismiss.onclick = e => {
        if (e.detail && pressed !== dismiss) {
          if (pressed === b) activate(e);
          return;
        }
        if (board.locked || held) return;
        const spot = home(id);
        if (spot) spot.hidden = true;
        else board.cast = board.cast.filter(v => v !== id);
        show();
        changed();
      };
      const pinned = () => !!home(id) && !home(id)?.auto;
      const tap = pinGrip(move, () => {
        if (board.locked || held) return;
        const r = spots.get(id)!;
        const { clientWidth: W, clientHeight: H } = layer.parentElement!;
        const scale = r.w / homeRect({ x: 0, y: 0 }, W, H, size).w;
        (board.spots ??= {})[id] = pinned() ? { ...home(id)!, auto: true }
          : { ...middle(r, W, H), scale: clamp(scale, 0.5, maxBuddyScale) };
        showPin(move, pinned());
        reveal();
        changed();
      });
      for (const handle of [move, resize, dismiss]) {
        handle.classList.add('pet-handle');
        const mark = handle.querySelector('path')!;
        mark.before(mark.cloneNode());
        if (handle === resize) handle.ariaDescription = 'Drag or use arrow keys. Hold Shift for one pixel.';
      }
      let timeout = 0;
      function reveal() {
        group.classList.add('reveal');
        clearTimeout(timeout);
        timeout = window.setTimeout(() => group.classList.remove('reveal'), 3200);
      }
      // Take the top of the visible head when the handles appear. Keep the button still
      // while the buddy looks up, catches a treat or turns to follow a hand.
      let crown = 0.12;
      function frameDismiss() {
        const r = spots.get(id);
        if (!r || board.locked || held || group.classList.contains('reveal')) return;
        const box = b.getBoundingClientRect(), head = pet.head?.getBoundingClientRect();
        crown = isPair(id) ? 0.21
          : head?.height && box.height ? clamp((head.top - box.top) / box.height, 0.04, 0.46)
          : pet.node.dataset.pose === 'sleep' ? 0.28 : 0.12;
        position(r);
      }
      // Hybrid screens can report no hover even when a mouse is attached.
      group.onpointerenter = e => {
        frameDismiss();
        group.classList.toggle('pointing', e.pointerType === 'mouse');
      };
      b.onfocus = frameDismiss;
      group.onpointerleave = () => group.classList.remove('pointing');
      b.append(pet.node);
      group.append(b, move, resize, dismiss, solo);
      layer.append(group);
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
        const { clientWidth: W, clientHeight: H } = layer.parentElement!;
        // Leave the center available for another tap, even on the smallest footprint.
        // The pair stand higher in their drawing than a buddy on a bed.
        const lift = isPair(id) ? r.w * 0.25 : Math.min(32, r.w * 0.22);
        const bottom = Math.min(H - 44, r.y + r.h - lift);
        const inset = r.w < 90 ? 28 : 12;
        const left = clamp(r.x - inset, 0, W - 88);
        showPin(move, pinned());
        group.classList.toggle('over-card', pinned() && !held && size === 1 && W >= 600 && covered(r, occupied, 0.5));
        move.style.top = resize.style.top = bottom + 'px';
        move.style.left = left + 'px';
        solo.style.left = r.x + 'px';
        solo.style.top = r.y + 'px';
        resize.style.left = clamp(r.x + r.w + inset - 44, left + 44, W - 44) + 'px';
        // Keep the full target inside the width of the board, clear of the resize handle.
        const wide = isPair(id) || id === 'Daisy' || id === 'Ollie';
        // Leave the middle 40% of the drawing free for a rub, even on a small head.
        const right = r.w < 90 ? r.w - 4 : Math.max(r.w * (wide ? 0.92 : 0.83), r.w * 0.7 + 24);
        dismiss.style.left = Math.min(W - 44, r.x + right - 22) + 'px';
        dismiss.style.top = clamp(r.y + (r.w < 90 ? 4 : r.w * crown) - 22, -6, bottom - 44) + 'px';
        dismiss.classList.toggle('small', r.w < 90);
        Object.assign(b.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px' });
      }
      function visit() {
        const area = layer.parentElement!;
        const otherPets = [...spots].filter(([key]) => key !== id).map(([, r]) => r);
        const next = restingPlace(
          id,
          area.clientWidth,
          area.clientHeight,
          [...occupied, ...otherPets, ...restingSpace()],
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
      const glide = (dx: number, dy: number) => {
        if (!reduce.matches) b.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' });
      };
      function resized(start: Rect, delta: number) {
        const { clientWidth: W, clientHeight: H } = layer.parentElement!;
        const normal = homeRect({ x: 0, y: 0 }, W, H, size).w;
        const scale = clamp((start.w + delta) / normal, 0.5, Math.min(maxBuddyScale, W / normal, H / normal));
        const w = homeRect({ x: 0, y: 0, scale }, W, H, size).w;
        return { rect: { x: Math.min(start.x, W - w), y: Math.min(start.y, H - w), w, h: w }, scale };
      }
      // Only the two handles can edit a spot. Pointer capture keeps a rub on the body even outside its bounds.
      let held: { from: PointerEvent; target: HTMLButtonElement; start: Rect; timer: number } | undefined;
      let handled = false, twice = false;
      function lean(rubbing = false) {
        if (!held || held.target !== b) return;
        const canPet = !reduce.matches && pet.performs('petting');
        handled = rubbing || canPet;
        if (!canPet) return;
        // A rub can interrupt a catch. A second quick tap still lets the catch finish.
        awake();
        pet.touch(held.from, true);
      }
      function drag(e: PointerEvent, save = false) {
        if (!held || held.from.pointerId !== e.pointerId) return;
        const { start, from, target } = held;
        const area = layer.parentElement!;
        const zoom = area.getBoundingClientRect().width / area.offsetWidth;
        const dx = (e.clientX - from.clientX) / zoom, dy = (e.clientY - from.clientY) / zoom;
        if (target === b) {
          if (!handled && Math.hypot(dx, dy) >= (from.pointerType === 'touch' ? 12 : 10)) {
            clearTimeout(held.timer);
            lean(true);
          }
          if (handled && !reduce.matches) pet.touch(e);
          return;
        }
        if (board.locked || (!handled && Math.hypot(dx, dy) < (from.pointerType === 'touch' ? 6 : 2))) return;
        handled = true;
        const change = target === resize ? resized(start, Math.abs(dx) > Math.abs(dy) ? dx : dy) : {
          rect: { ...start, x: clamp(start.x + dx, 0, area.clientWidth - start.w), y: clamp(start.y + dy, 0, area.clientHeight - start.h) },
          scale: home(id)?.scale,
        };
        if (save) {
          if (!put(id, change.rect, undefined, change.scale)) position(start);
        } else position(change.rect);
      }
      function lift() {
        if (!held) return;
        const { from, target, timer } = held;
        held = letGo = undefined;
        clearTimeout(timer);
        if (target === b && handled) pet.touch(null);
        if (target.hasPointerCapture(from.pointerId)) target.releasePointerCapture(from.pointerId);
        group.classList.remove('holding');
        arrive();
      }
      for (const target of [b, move, resize]) {
        target.onpointerdown = (e) => {
          if (e.button || !e.isPrimary || held || (target !== b && board.locked)) return;
          letGo?.();
          arrive();
          reveal();
          handled = twice = false;
          held = { from: e, start: spots.get(id)!, target, timer: target === b ? window.setTimeout(lean, HOLD) : 0 };
          letGo = lift;
          group.classList.add('holding');
          target.setPointerCapture(e.pointerId);
        };
        target.onpointermove = (e) => drag(e);
        target.onpointerup = (e) => {
          if (held?.from.pointerId !== e.pointerId) return;
          drag(e, true);
          lift();
          if (target === move) tap(handled ? undefined : e);
          if (target === b) {
            twice = !handled && !!lastTap && isDoublePress(lastTap, e);
            lastTap = handled || twice ? undefined : e;
          }
          reveal();
        };
        target.onpointercancel = target.onlostpointercapture = lift;
        target.oncontextmenu = (e) => e.preventDefault();
      }
      // Wait for the click so the second release cannot dismiss the dialog it just opened.
      function activate(e: MouseEvent) {
        if (twice && e.detail) playSuper();
        else if (!handled || !e.detail) greet(true);
        handled = twice = false;
      }
      b.onclick = activate;
      group.onkeydown = (e) => {
        if (e.target === solo) return;
        if (e.target === b && e.shiftKey && e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) playSuper();
          return;
        }
        if (e.key === 'Escape' && held) {
          e.stopPropagation();
          lift();
        }
        const x = { ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0,
          y = { ArrowUp: -1, ArrowDown: 1 }[e.key] ?? 0;
        if (!(x || y) || board.locked || held || e.target === dismiss) return;
        e.preventDefault();
        const now = spots.get(id)!,
          step = e.shiftKey ? 1 : 16;
        if (e.target === resize) {
          const { rect, scale } = resized(now, (x || y) * step);
          put(id, rect, undefined, scale);
          return;
        }
        const { clientWidth: W, clientHeight: H } = layer.parentElement!;
        const want = { ...now, x: clamp(now.x + x * step, 0, W - now.w), y: clamp(now.y + y * step, 0, H - now.h) };
        const c = middle(now, W, H);
        reveal();
        put(id, want, (r) => {
          const n = middle(r, W, H);
          return (n.x - c.x) * x * W + (n.y - c.y) * y * H > 0.5;
        });
      };
      function place(r: Rect | undefined, gently = false) {
        fade?.cancel();
        const wasHidden = b.hidden;
        group.hidden = b.hidden = !r;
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
          clearTimeout(timeout);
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
      check.checked = active().includes(id);
      check.onchange = () => {
        if (check.checked && home(id)?.hidden) delete home(id)!.hidden;
        else board.cast = check.checked ? [...board.cast, id] : board.cast.filter((v) => v !== id);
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
      card.append(check, img, buddyName(id));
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
export function celebrate(level: keyof typeof cheers = 'standard', name?: string, chosen?: Buddy) {
  if (document.querySelector('.celebration')) return;
  const id = chosen ?? turns[level].buddy();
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
