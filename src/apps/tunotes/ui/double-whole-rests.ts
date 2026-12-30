import { button, el } from '../../../shared/ui/components.ts';
import { noteNames, restRanks, type RestRank } from '../engine/double-whole.ts';
import { doubleWholeSymbol } from './double-whole-symbol.ts';

export function restTray(board: HTMLElement, select: (rank: RestRank | undefined) => void, drop: (index: number) => void) {
  const node = el('div', 'dw-rests');
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', 'Single-use rests');
  const hint = el('span', 'dw-rest-hint');
  hint.setAttribute('role', 'status');
  let ghost: HTMLElement | undefined;
  let drag: { id: number; x: number; y: number } | undefined;
  const controls = restRanks.map(rank => {
    const name = noteNames[rank] + ' rest';
    const control = button('');
    // The swatch wears the color of the note this rest can clear.
    const swatch = el('span', 'dw-rest-swatch');
    swatch.dataset.rank = String(rank);
    swatch.append(doubleWholeSymbol(rank, true));
    control.append(swatch, el('span', '', name));
    control.addEventListener('click', event => {
      // Pointer taps are handled on release; keyboard and assistive activation use click.
      if (event.detail !== 0 || drag) return;
      const active = control.getAttribute('aria-pressed') === 'true';
      select(active ? undefined : rank);
      if (!active) board.querySelector<HTMLButtonElement>('.dw-target')?.focus();
    });
    control.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      control.setPointerCapture(event.pointerId);
    });
    control.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (!ghost) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
        select(rank);
        ghost = el('span', 'dw-rest-ghost');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.dataset.rank = String(rank);
        ghost.append(doubleWholeSymbol(rank, true));
        node.append(ghost);
      }
      ghost.style.left = event.clientX + 'px';
      ghost.style.top = event.clientY + 'px';
    });
    control.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      drag = undefined;
      if (ghost) {
        ghost.remove();
        ghost = undefined;
        const slot = document.elementFromPoint(event.clientX, event.clientY)?.closest('.dw-cell');
        if (slot && board.contains(slot)) drop(Array.from(board.children).indexOf(slot));
        select(undefined);
      } else {
        select(control.getAttribute('aria-pressed') === 'true' ? undefined : rank);
      }
    });
    control.addEventListener('lostpointercapture', event => {
      if (drag?.id !== event.pointerId) return;
      drag = undefined;
      ghost?.remove();
      ghost = undefined;
      select(undefined);
    });
    node.append(control);
    return control;
  });
  node.append(hint);
  return {
    node, hint,
    update(cells: readonly number[], available: readonly RestRank[], selected: RestRank | undefined) {
      restRanks.forEach((rank, i) => {
        const control = controls[i]!;
        const spent = !available.includes(rank);
        control.disabled = spent || !cells.includes(rank) || cells.includes(7);
        control.setAttribute('aria-pressed', String(selected === rank));
        control.classList.toggle('dw-spent', spent);
        control.lastElementChild!.textContent = spent ? noteNames[rank] + ' · used' : noteNames[rank] + ' rest';
      });
      const message = selected ? 'Choose a matching ' + noteNames[selected].toLowerCase() + ' note.' :
        'Use a matching rest to clear a square and keep playing.';
      if (hint.textContent !== message) hint.textContent = message;
    },
  };
}
