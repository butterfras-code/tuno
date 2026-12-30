import { el } from '../../../shared/ui/components.ts';
import { compare, type Fraction } from '../../../music/fraction.ts';
import { beatsLabel, mergeEntries, valueText, type Goal, type RestRank } from '../engine/double-whole.ts';
import { doubleWholeSymbol, tiedSymbol } from './double-whole-symbol.ts';

export const valueChip = (rank: number) => {
  const chip = el('span', 'dw-chip', valueText(rank));
  chip.dataset.rank = String(rank);
  return chip;
};
/** 1/8 + 1/8 = 1/4, each number in its note's color. */
function sum(ranks: readonly number[], result: number) {
  const math = el('strong', 'dw-math');
  ranks.forEach((rank, i) => math.append(...(i ? [' + '] : []), valueChip(rank)));
  math.append(' = ', valueChip(result));
  return math;
}
function entry(symbol: SVGSVGElement, math: HTMLElement, sentence: string) {
  const item = el('li', 'dw-entry');
  const words = el('div');
  words.append(math, ' ', el('span', 'dw-sentence', sentence));
  item.append(symbol, words);
  return item;
}

/** What the last move made. It never waits for the player, and the next move replaces it. */
export function moveLedger() {
  const node = el('div', 'dw-ledger');
  node.setAttribute('role', 'status');
  node.setAttribute('aria-label', 'Your last move');
  const list = el('ul');
  const say = (text: string, className: string) => node.replaceChildren(el('p', className, text));
  return {
    node,
    goal(goal: Goal) {
      say(goal === 'beats' ? 'Pile up as many beats as you can. New notes add beats. Merging keeps them the same.'
        : 'Swipe matching notes together to make a double whole.', 'dw-goal');
    },
    result(best: Fraction, end: Fraction) {
      say('You piled up ' + beatsLabel(best) + (compare(best, end) ? '. ' + beatsLabel(end) + ' left at the end.' : '!'), 'dw-goal');
    },
    merged(ranks: readonly number[]) {
      const entries = mergeEntries(ranks);
      if (!entries.length) { say('No merge that time.', 'dw-quiet'); return; }
      list.replaceChildren(...entries.map(({ rank, pairs, sentence }) => {
        const math = sum([rank, rank], rank + 1);
        if (pairs > 1) math.append(el('span', 'dw-times', ' ×' + pairs));
        return entry(tiedSymbol(rank), math, sentence);
      }));
      node.replaceChildren(list);
    },
    buried(notes: readonly number[], rest: RestRank, sentence: string) {
      const symbol = doubleWholeSymbol(rest, true);
      symbol.setAttribute('data-music', 'symbol');
      list.replaceChildren(entry(symbol, sum(notes, rest), sentence));
      node.replaceChildren(list);
    },
  };
}
