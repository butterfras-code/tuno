import { button, el } from '../../../shared/ui/components.ts';
import { digger } from '../../../official/shared/ui/dig/bury.ts';
import { compareFill, noteNames, restRanks, valueText, type RestRank } from '../engine/double-whole.ts';
import { doubleWholeSymbol } from './double-whole-symbol.ts';
import { valueChip } from './double-whole-ledger.ts';

/** Four holes, each as long as its rest. Buried notes go silent, which is what a rest is. */
export function restBed(open: (rest: RestRank | undefined) => void) {
  const node = el('div', 'dw-bed');
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', 'Rests to fill. Each works once.');
  const turf = el('div', 'dw-turf');
  const dog = el('span', 'dw-digger');
  dog.hidden = !digger;
  if (digger) dog.style.backgroundImage = 'url("' + digger + '")';
  dog.setAttribute('aria-hidden', 'true');
  const cancel = button('Put back', () => open(undefined));
  cancel.setAttribute('aria-label', 'Put back the notes');
  cancel.classList.add('dw-cancel');
  const title = el('strong');
  turf.append(title, dog, cancel);
  const holes = el('div', 'dw-holes');
  const say = el('p', 'dw-bed-say');
  say.setAttribute('role', 'status');
  // Longest first, so the holes step down by halves.
  const rows = [...restRanks].reverse().map(rest => {
    const hole = button('', () => open(hole.getAttribute('aria-expanded') === 'true' ? undefined : rest));
    hole.className = 'dw-hole';
    hole.dataset.rest = String(rest);
    const trench = el('span', 'dw-trench');
    const fill = el('span', 'dw-fill');
    trench.append(doubleWholeSymbol(rest, true), fill);
    const label = el('span', 'dw-hole-label');
    const name = el('span', 'dw-hole-name', noteNames[rest]!);
    label.append(name, valueChip(rest));
    hole.append(trench, label);
    holes.append(hole);
    return { rest, hole, fill };
  });
  node.append(turf, holes, say);
  return {
    node,
    holeAt: (x: number, y: number) => rows.find(({ hole }) => !hole.disabled && hole.contains(document.elementFromPoint(x, y)))?.rest,
    /** The stash of treats is only a score, so nothing can be dropped there. */
    contains(x: number, y: number) {
      const target = document.elementFromPoint(x, y);
      return node.contains(target) && !target!.closest('.dw-stash');
    },
    focus: (rest: RestRank) => rows.find(row => row.rest === rest)!.hole.focus({ preventScroll: true }),
    /** Light the hole a dragged note is over. */
    aim(rest: RestRank | undefined) { rows.forEach(row => row.hole.classList.toggle('dw-aimed', row.rest === rest)); },
    /** Uno digs while the dirt goes in. The next move does not wait for him. */
    dig() {
      dog.classList.remove('dw-digging');
      void dog.offsetWidth;
      dog.classList.add('dw-digging');
    },
    update(state: { available: readonly RestRank[]; opened: RestRank | undefined; notes: readonly number[]; stuck: boolean; over: boolean; beats: boolean }) {
      title.textContent = state.beats ? 'Make room' : 'Bury notes in a rest';
      node.classList.toggle('dw-open', state.opened !== undefined);
      node.classList.toggle('dw-stuck', state.stuck && state.opened === undefined);
      cancel.hidden = state.opened === undefined;
      for (const { rest, hole, fill } of rows) {
        const used = !state.available.includes(rest), on = state.opened === rest;
        hole.disabled = used || state.over;
        hole.classList.toggle('dw-buried', used);
        hole.setAttribute('aria-expanded', String(on));
        hole.setAttribute('aria-label', noteNames[rest] + ' rest, ' + valueText(rest) + (used ? ', filled' : ''));
        fill.replaceChildren(...(on ? state.notes : []).map(rank => {
          const part = el('span');
          part.dataset.rank = String(rank);
          // Drawn to scale: a note takes the same share of the hole as of the rest.
          const share = 2 ** (rank - rest);
          part.style.width = share * 100 + '%';
          if (share >= .25) part.append(doubleWholeSymbol(rank));
          return part;
        }));
      }
      if (state.opened === undefined) { say.textContent = !state.available.length ? 'Every rest is filled.' : state.beats
        ? 'Bury two or more notes in a hole to make room. You lose their beats.' : 'Drag two or more notes into a hole, or tap a hole.'; return; }
      if (!state.notes.length) { say.textContent = 'Drag or tap two or more notes that add up to ' + valueText(state.opened) + '.'; return; }
      const fit = compareFill(state.opened, state.notes);
      say.replaceChildren(el('strong', '', state.notes.map(valueText).join(' + ')),
        fit < 0 ? ' is too short. Keep adding.' : fit > 0 ? ' is too long. Tap a faded note to take it back.' :
          ' is a match! Now take it back and make it from shorter notes.');
    },
  };
}
