import { el } from '../../../shared/ui/components.ts';
import { beatsText, boardBeats, noteNames } from '../engine/double-whole.ts';
import { doubleWholeSymbol } from './double-whole-symbol.ts';

const showFor = 7000;

/**
 * A short cheer the first time in a game that a very old, long note appears. It lies over the board sizes, Goal and
 * New Game, which nobody needs in the middle of a move, so it covers neither the board nor the rests. Play goes on.
 */
export function oldNoteToast() {
  const node = el('div', 'dw-toast');
  node.setAttribute('role', 'status');
  let seen = new Set<number>();
  let timer = 0;
  function hide() {
    clearTimeout(timer);
    node.replaceChildren();
  }
  node.addEventListener('click', hide);
  // Putting it away must not take focus from the board, or the arrow keys would stop working.
  node.addEventListener('mousedown', event => event.preventDefault());
  return {
    node, hide,
    reset() { hide(); seen = new Set(); },
    /** Give it the pairs one move merged. */
    merged(ranks: readonly number[]) {
      const made = Math.max(0, ...ranks) + 1;
      if (made < 8 || seen.has(made)) return;
      seen.add(made);
      clearTimeout(timer);
      const icon = el('span', 'dw-toast-note');
      icon.dataset.rank = String(made);
      icon.append(doubleWholeSymbol(made));
      const words = el('p');
      words.append(el('strong', '', 'Wow, you made it to ' + noteNames[made]!.toLowerCase() + '!'), ' ',
        el('span', '', 'This archaic notation is worth ' + beatsText(boardBeats([made])) + ' beats.'));
      const card = el('div', 'dw-toast-card');
      card.append(icon, words);
      node.replaceChildren(card);
      timer = window.setTimeout(hide, showFor);
    },
  };
}
