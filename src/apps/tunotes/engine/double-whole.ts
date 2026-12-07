// Tile ranks follow successive doublings of a written 32nd note. Zero is empty.
export const noteNames = ['', '32nd', '16th', 'Eighth', 'Quarter', 'Half', 'Whole', 'Double whole'] as const;
export const directions = ['left', 'up', 'down', 'right'] as const;
export type Direction = typeof directions[number];

export const fixedRest = -1;
export type BoardLayout = 3 | 4 | 'corner-rests' | 'deployable-rests';

export function openingBoard(random = Math.random, layout: BoardLayout = 4): number[] {
  const size = layout === 3 || layout === 'deployable-rests' ? 3 : 4;
  const board = Array<number>(size * size).fill(0);
  const row = Math.floor(random() * size) * size;
  if (layout === 'corner-rests') {
    board[0] = fixedRest;
    board[board.length - 1] = fixedRest;
  }
  const open = Array.from({ length: size }, (_, col) => row + col).filter(index => board[index] === 0);
  const first = Math.floor(random() * open.length);
  const offset = 1 + Math.floor(random() * (open.length - 1));
  board[open[first]!] = 1;
  board[open[(first + offset) % open.length]!] = 1;
  return board;
}

export function slide(board: readonly number[], direction: Direction) {
  const size = Math.sqrt(board.length);
  const cells = board.map<number>(rank => rank === fixedRest ? fixedRest : 0);
  const travel: { from: number; to: number }[] = [];
  const horizontal = direction === 'left' || direction === 'right';
  for (let line = 0; line < size; line++) {
    const positions = Array.from({ length: size }, (_, offset) => horizontal ? line * size + offset : offset * size + line);
    if (direction === 'right' || direction === 'down') positions.reverse();
    // Fixed rests only occupy corners, so each line has one contiguous playable span.
    const playable = positions.filter(index => board[index] !== fixedRest);
    const occupied = playable.filter(index => board[index]);
    let output = 0;
    for (let i = 0; i < occupied.length; i++) {
      const from = occupied[i]!;
      const to = playable[output++]!;
      let rank = board[from]!;
      travel.push({ from, to });
      const next = occupied[i + 1];
      if (next !== undefined && board[next] === rank && rank < 7) {
        travel.push({ from: next, to });
        rank++;
        i++;
      }
      cells[to] = rank;
    }
  }
  return { cells, travel, changed: travel.some(({ from, to }) => from !== to) };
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
