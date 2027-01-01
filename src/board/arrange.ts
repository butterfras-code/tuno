import { shares } from './edges.ts';
import { buddyName } from '../shared/theme/buddy.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { friends } from './faces.ts';
import { arrange, evenGrid, layout } from './geometry.ts';
import { homeRect } from './yard.ts';
import { isClock, tools, type Board, type Item, type Rect } from './model.ts';
import { btn, dialog, doublePress, el, icon, row, toggle } from './ui.ts';

export type Arrangement = Pick<Board, 'cast' | 'spots'> & { boxes: Map<Item, Rect>; compact?: boolean; unpin?: boolean };

/** Preview only. Hiding a tool can stop live music, so nothing changes until Apply. */
export function arrangeBoard(area: HTMLElement, board: Board, apply: (result: Arrangement) => void) {
  const items = board.items.filter(i => !i.hidden);
  const cast = friends.filter(id => board.cast.includes(id) && !board.spots?.[id]?.hidden);
  const kept = new Set(items), buddies = new Set(cast);
  const W = area.offsetWidth, H = area.clientHeight;
  const pinned = items.some(i => i.pinned) || cast.some(id => board.spots?.[id] && !board.spots[id]?.auto);
  function trial(unpin = false): Arrangement | undefined {
    const spots = structuredClone(board.spots ?? {});
    const selected = board.cast.filter(id => {
      if (!cast.includes(id) || buddies.has(id)) return true;
      if (!spots[id]) return false;
      spots[id].hidden = true;
      return true;
    });
    const ids = [...buddies];
    if (unpin) for (const id of ids) delete spots[id];
    const active = [...kept];
    const movable = unpin || !active.some(i => i.pinned);
    const canStack = W < 600 && active.length > 1 && movable;
    if (active.length && !ids.length && movable) {
      return { boxes: arrange(active, W, H), cast: selected, spots, unpin };
    }
    const reading = area.classList.contains('stacked') && ids.some(id => spots[id] && !spots[id]?.auto);
    const result = canStack && (active.length > 2 || reading)
      ? undefined : shares(active, ids, spots, W, H, unpin);
    // A pinned desktop tool keeps its original minimum size even in a compact plan.
    // Compare what would actually be shown before accepting a scrolling fallback.
    if (!unpin && pinned && W < 600 && area.classList.contains('stacked') && ids.length) {
      const fits = (plan?: Pick<Arrangement, 'boxes' | 'compact'>, release = false) => plan &&
        !layout(active.map<Item>(i => i.pinned && !release ? i : {
          data: i.data, box: plan.boxes.get(i)!, compact: plan.compact || undefined,
        }), W, H, ids.length).stacked;
      if (!fits(result) && fits(trial(true), true)) return;
    }
    if (!result && canStack) return { boxes: arrange(active, W, H), cast: selected, spots, unpin };
    if (result) return { ...result, cast: selected, unpin };
  }
  const result = trial();
  // Long phone boards can opt into an overview without losing the ordinary reading view.
  const reading = area.classList.contains('stacked') && W < 555 && items.length > 4;
  if (result && !reading) return apply(result);

  const choices = el('div', 'keep-list'), status = el('strong');
  status.role = 'status';
  const cancel = btn('Cancel', () => d.close());
  const all = btn('Keep everything', () => {
    const width = area.offsetWidth, height = area.clientHeight;
    const { boxes, size, seats } = evenGrid(items, width, height, cast.length);
    const normal = homeRect({ x: 0, y: 0 }, width, height).w;
    const spots = structuredClone(board.spots ?? {});
    cast.forEach((id, i) => {
      spots[id] = { ...seats[i]!, auto: true, scale: Math.max(0.5, size / normal) };
    });
    d.close();
    apply({ boxes, cast: board.cast, spots, compact: true, unpin: true });
  });
  const go = btn(reading ? 'Keep stacked' : 'Arrange', () => commit(false));
  const move = btn('Unpin everything and arrange', () => commit(true));
  function commit(relocate: boolean) {
    if (area.offsetWidth !== W || area.clientHeight !== H) {
      d.close();
      arrangeBoard(area, board, apply);
      return;
    }
    const result = trial(relocate);
    if (!result) return;
    d.close();
    apply(result);
  }
  function update() {
    go.disabled = !trial();
    move.hidden = !go.disabled || !pinned || !trial(true);
    const release = area.classList.contains('stacked')
      ? 'Use a wider screen to change individual pins.'
      : doublePress() + ' a pin to release it.';
    const message = !move.hidden ? 'Pins leave too little room. ' + release
      : go.disabled ? 'Turn off a few to make room.' : reading ? '' : 'That fits!';
    status.textContent = message + ' Keep everything unpins and fits all, even unchecked items.';
  }
  function choice<T>(set: Set<T>, key: T, label: string, image: Element) {
    const option = toggle(label, true, on => {
      if (on) set.add(key);
      else set.delete(key);
      update();
    });
    option.firstElementChild!.after(image);
    choices.append(option);
  }
  for (const item of items) {
    const k = item.data.kind;
    const copies = items.filter(other => other.data.kind === k);
    const suffix = copies.length > 1 ? ' ' + (copies.indexOf(item) + 1) : '';
    choice(kept, item, (isClock(item) ? 'Clock & alarm' : tools[k].name) + suffix, icon(isClock(item) ? 'clock' : k));
  }
  for (const id of cast) {
    const img = el('img');
    img.src = portrait(id, true);
    img.alt = '';
    choice(buddies, id, buddyName(id), img);
  }
  const d = dialog(reading ? 'Stack the tools or fit everything on screen?' : 'That’s a little busy. Choose what to keep.',
    el('p', '', 'Hidden tools keep their contents. Hiding a timer, metronome or mic stops it.'),
    choices, status, row(move, all), row(cancel, go));
  all.ariaDescription = 'Unpin and fit all tools and buddies, including unchecked ones.';
  all.classList.add('keep-all');
  d.classList.add('busy-board');
  update();
}
