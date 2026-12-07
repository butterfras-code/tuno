// Tile ranks follow successive doublings of a written 32nd note. Zero is empty.
export const noteNames = ['', '32nd', '16th', 'Eighth', 'Quarter', 'Half', 'Whole', 'Double whole'] as const;
export const directions = ['left', 'up', 'down', 'right'] as const;
export type Direction = typeof directions[number];

export function openingBoard(random = Math.random, size: 3 | 4 = 4): number[] {
  const board = Array<number>(size * size).fill(0);
  const row = Math.floor(random() * size) * size;
  const first = Math.floor(random() * size);
  board[row + first] = 1;
  board[row + (first + 1 + Math.floor(random() * (size - 1))) % size] = 1;
  return board;
}

export function slide(board: readonly number[], direction: Direction) {
  const size = Math.sqrt(board.length);
  const cells = Array<number>(board.length).fill(0);
  const travel: { from: number; to: number }[] = [];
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
        rank++;
        i++;
      }
      cells[to] = rank;
    }
  }
  return { cells, travel, changed: travel.some(({ from, to }) => from !== to) };
}

export function boardStatus(board: readonly number[]) {
  if (board.includes(7)) return 'won';
  if (board.includes(0) || directions.some(direction => slide(board, direction).changed)) return 'playing';
  return 'lost';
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
