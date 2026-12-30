import { fraction, type Fraction } from '../../../music/fraction.ts';

// Tile ranks follow successive doublings of a written 32nd note. Zero is empty.
export const noteNames = ['', '32nd', '16th', 'Eighth', 'Quarter', 'Half', 'Whole', 'Double whole'] as const;
// How two of each rank read when they merge into the next. The last rank never merges.
export const mergeSentences = ['', 'Two 32nds make a 16th.', 'Two 16ths make an eighth.', 'Two eighths make a quarter.',
  'Two quarters make a half.', 'Two halves make a whole.', 'Two wholes make a double whole.'] as const;

/** Written length as a fraction of a whole note, so it holds in every meter. */
export const noteValue = (rank: number): Fraction => rank < 6 ? fraction(1, 2 ** (6 - rank)) : fraction(2 ** (rank - 6));
export function valueText(rank: number) {
  const [top, bottom] = noteValue(rank);
  return bottom === 1 ? String(top) : top + '/' + bottom;
}

export const directions = ['left', 'up', 'down', 'right'] as const;
export type Direction = typeof directions[number];

export type BoardLayout = 3 | 4;

export function openingBoard(random = Math.random, layout: BoardLayout = 4): number[] {
  const size = layout;
  const board = Array<number>(size * size).fill(0);
  const row = Math.floor(random() * size) * size;
  const open = Array.from({ length: size }, (_, col) => row + col);
  const first = Math.floor(random() * open.length);
  const offset = 1 + Math.floor(random() * (open.length - 1));
  board[open[first]!] = 1;
  board[open[(first + offset) % open.length]!] = 1;
  return board;
}

export function slide(board: readonly number[], direction: Direction) {
  const size = Math.sqrt(board.length);
  const cells = Array<number>(board.length).fill(0);
  const travel: { from: number; to: number }[] = [];
  const merged: number[] = [];
  const horizontal = direction === 'left' || direction === 'right';
  for (let line = 0; line < size; line++) {
    const positions = Array.from({ length: size }, (_, offset) => horizontal ? line * size + offset : offset * size + line);
    if (direction === 'right' || direction === 'down') positions.reverse();
    const occupied = positions.filter(index => board[index]);
    let output = 0;
    for (let i = 0; i < occupied.length; i++) {
      const from = occupied[i]!;
      const to = positions[output++]!;
      let rank = board[from]!;
      travel.push({ from, to });
      const next = occupied[i + 1];
      if (next !== undefined && board[next] === rank && rank < 7) {
        travel.push({ from: next, to });
        merged.push(rank);
        rank++;
        i++;
      }
      cells[to] = rank;
    }
  }
  // merged lists the rank of each pair before it joined.
  return { cells, travel, merged, changed: travel.some(({ from, to }) => from !== to) };
}

export const restRanks = [4, 5, 6] as const;
export type RestRank = typeof restRanks[number];

export function deployRest(board: readonly number[], available: readonly RestRank[], rank: RestRank, target: number) {
  if (board.includes(7) || !available.includes(rank) || board[target] !== rank) return;
  const cells = [...board];
  cells[target] = 0;
  return { cells, remaining: available.filter(value => value !== rank) };
}

export function boardStatus(board: readonly number[], rests: readonly RestRank[] = []) {
  if (board.includes(7)) return 'won';
  if (board.includes(0) || directions.some(direction => slide(board, direction).changed)) return 'playing';
  return rests.some(rank => board.includes(rank)) ? 'needs-rest' : 'lost';
}

export function move(board: readonly number[], direction: Direction, random = Math.random) {
  if (boardStatus(board) !== 'playing') return;
  const result = slide(board, direction);
  if (!result.changed) return;
  if (!result.cells.includes(7)) {
    const empty = result.cells.flatMap((rank, index) => rank ? [] : [index]);
    result.cells[empty[Math.floor(random() * empty.length)]!] = random() < 0.9 ? 1 : 2;
  }
  return result;
}
