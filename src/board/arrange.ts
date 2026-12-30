import { edgeSpots } from './edges.ts';
import { solo } from './solo.ts';
import { buddyName } from '../shared/theme/buddy.ts';
import { portrait } from '../official/shared/ui/buddies.ts';
import { friends } from './faces.ts';
import { arrange, evenGrid, tightWrap, wrap } from './geometry.ts';
import { homeRect } from './yard.ts';
import { isClock, tools, type Board, type Item, type Rect } from './model.ts';
import { btn, dialog, el, icon, row, toggle } from './ui.ts';

export type Arrangement = Pick<Board, 'cast' | 'spots'> & { boxes: Map<Item, Rect>; compact?: boolean };

/** Preview only. Hiding a tool can stop live music, so nothing changes until Apply. */
export function arrangeBoard(area: HTMLElement, board: Board, apply: (result: Arrangement) => void) {
  const items = board.items.filter(i => !i.hidden);
  const cast = friends.filter(id => board.cast.includes(id) && !board.spots?.[id]?.hidden);
  const kept = new Set(items), buddies = new Set(cast);
  const W = area.offsetWidth, H = area.clientHeight;
  const single = items.length === 1 && cast.length > 0;
  if (!single && !cast.some(id => board.spots?.[id])) {
    apply({ boxes: arrange(items, W, H), cast: board.cast, spots: board.spots });
    return;
  }
  function trial(move = false): Arrangement | undefined {
    const spots = structuredClone(board.spots ?? {});
    const selected = board.cast.filter(id => {
      if (!cast.includes(id) || buddies.has(id)) return true;
      if (!spots[id]) return false;
      spots[id].hidden = true;
      return true;
    });
    const ids = [...buddies];
    if (single && ids.length && kept.size) {
      const item = items[0]!;
      if (move) for (const id of ids) delete spots[id];
      const plan = solo(item, W, H, ids, spots);
      if (!plan) return;
      return { boxes: new Map([[item, plan.box]]), spots: plan.spots, cast: selected, compact: plan.compact };
    }
    // Try the bottom edge first. On phones share the top and bottom edges.
    if (move) {
      const widths = ids.map(id => homeRect(spots[id] ?? { x: 0, y: 0 }, W, H).w);
      const split = widths.reduce((n, w) => n + w + 5, 5) > W ? Math.ceil(ids.length / 2) : ids.length;
      for (const start of [0, split]) {
        const row = widths.slice(start, start + split);
        const gap = (W - row.reduce((n, w) => n + w, 0)) / (row.length + 1);
        if (gap < 5) return;
        let x = gap;
        row.forEach((w, i) => {
          const id = ids[start + i]!;
          spots[id] = { ...spots[id], auto: true, x: (x + w / 2) / W, y: start ? w / 2 / H : 1 - w / 2 / H };
          x += w + gap;
        });
      }
    }
    if (!move && kept.size > 1) edgeSpots(ids, spots, W, H, { count: kept.size });
    const clear = ids.flatMap(id => spots[id] ? [homeRect(spots[id], W, H)] : []);
    // Trimming a row around a buddy can swap the apparent reading order.
    // Use the stable board order when rebalancing automatic spots.
    const ordered = ids.some(id => spots[id]?.auto);
    const boxes = wrap([...kept], W, H, clear, ordered);
    if (boxes) return { boxes, spots, cast: selected };
    const tight = tightWrap([...kept], W, H, clear, ordered);
    if (tight) return { boxes: tight, spots, cast: selected, compact: true };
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
    apply({ boxes, cast: board.cast, spots, compact: true });
  });
  const go = btn(reading ? 'Keep stacked' : 'Arrange', () => commit(false));
  const move = btn('Rearrange the buddies', () => commit(true));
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
    move.hidden = !go.disabled || !buddies.size || !trial(true);
    status.textContent = (go.disabled ? 'Turn off a few to make room.' : reading ? '' : 'That fits!') +
      ' Keep everything shows all in small rows, even unchecked items.';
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
  all.ariaDescription = 'Fit all tools and buddies in small rows, including unchecked ones.';
  all.classList.add('keep-all');
  d.classList.add('busy-board');
  update();
}
