import { directions, longestRank, noteNames, slide, type Direction } from '../../apps/tunotes/engine/double-whole.ts';
import { until, type Script, type Stage } from './stage.ts';

const longest = longestRank('double-whole');
/** A snake through the board. Long notes settle at its head, each beside the next one down. */
const path = [0, 1, 2, 5, 4, 3, 6, 7, 8];
const worth = (board: readonly number[]) => path.reduce((sum, cell, place) => sum + (board[cell] ? 3 ** board[cell] * 2 ** -place : .4), 0);

/** Where a careful player slides next. It knows the rules and the board, and nothing about the note that comes after. */
export function choose(board: readonly number[], depth = 2): { direction?: Direction; score: number } {
  let best: { direction?: Direction; score: number } = { score: 0 };
  for (const direction of directions) {
    const { cells, changed } = slide(board, direction);
    if (!changed) continue;
    let score = 1e6;
    if (!cells.includes(longest)) {
      const empty = cells.flatMap((rank, cell) => rank ? [] : [cell]);
      score = worth(cells);
      if (depth) {
        score = 0;
        for (const cell of empty) for (const [rank, chance] of [[1, .9], [2, .1]] as const) {
          const after = [...cells];
          after[cell] = rank;
          score += chance * choose(after, depth - 1).score / empty.length;
        }
      }
    }
    if (score > best.score) best = { direction, score };
  }
  return best;
}

/** The board as the page describes it, one cell at a time. */
const read = async (stage: Stage) => (await stage.see('.dw-cell')).map(cell => Math.max(0, noteNames.findIndex(name => name && cell.label.endsWith(', ' + name))));

/** Play the early game behind the curtain, then the last moves, where one merge sets up the next. */
export const merge: Script = async stage => {
  await until(stage, 'the board', async () => (await stage.see('.dw-cell')).length, 7000);
  await stage.press('New Game');
  const behind = Number(stage.setting('behind'));
  // The game leaves a short gap between moves, so the opening goes by quickly.
  await stage.rush(8);
  const side = await until(stage, 'the size of the board', async () => (await stage.see('.dw-board')).find(item => item.shown));
  let chained = false;
  for (let move = 1; ; move++) {
    const board = await read(stage);
    const { direction } = choose(board, 1);
    if (!direction) throw Error('No moves left');
    const { travel, cells } = slide(board, direction);
    const longestMade = Math.max(0, ...travel.map(({ to }) => cells[to]!).filter((rank, index) => rank > board[travel[index]!.from]!));
    const slid = () => until(stage, 'the slide ' + direction, async () => (await read(stage)).some((rank, cell) => rank !== board[cell]));
    if (move <= behind) {
      await stage.press('Slide ' + direction, { quiet: true });
      // A move that comes too soon waits its turn. Looking before it is made would choose it twice.
      await slid();
      continue;
    }
    if (move === behind + 1) await stage.open();
    // A person looks for a moment, then sees the whole chain and runs it.
    await stage.linger(longestMade >= 4 ? 60 : 560);
    const reach = Math.min(110, side.width * .3);
    const hand = await stage.grab('.dw-board', { quick: move > behind + 1 });
    await hand.move(direction === 'left' ? -reach : direction === 'right' ? reach : 0, direction === 'up' ? -reach : direction === 'down' ? reach : 0, 190);
    await hand.drop();
    await slid();
    await stage.pass(330); // A tie joins the two notes, then they slide together and grow.
    if (move === behind + 1) await stage.reach('merged');
    if (longestMade === 5 && !chained) { chained = true; await stage.reach('chain'); }
    if (longestMade === longest) break;
  }
  await until(stage, 'the double whole', async () => (await stage.see('.dw-feedback h2')).some(item => item.text === 'You made a double whole!'));
  await stage.reach('won');
  await stage.linger(1500);
};
