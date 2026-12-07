export const yards = {
  Small: { width: 9, Easy: 10, Normal: 14, Hard: 17 },
  Medium: { width: 12, Easy: 17, Normal: 24, Hard: 30 },
  Large: { width: 16, Easy: 31, Normal: 44, Hard: 54 },
} as const;
export type Size = keyof typeof yards;
export type Difficulty = 'Easy' | 'Normal' | 'Hard';

export function neighbors(width: number, index: number) {
  const row = Math.floor(index / width), col = index % width;
  const result: number[] = [];
  for (let y = Math.max(0, row - 1); y <= Math.min(width - 1, row + 1); y++) {
    for (let x = Math.max(0, col - 1); x <= Math.min(width - 1, col + 1); x++) {
      const cell = y * width + x;
      if (cell !== index) result.push(cell);
    }
  }
  return result;
}

// -1 is a hazard. Every other entry counts its eight surrounding squares.
export function generateYard(size: Size, difficulty: Difficulty, first: number, random = Math.random, attempts = 24) {
  const width = yards[size].width, count = yards[size][difficulty];
  const clear = new Set([first, ...neighbors(width, first)]);
  const eligible = Array.from({ length: width * width }, (_, i) => i).filter(i => !clear.has(i));
  function sample(pool: number[]) {
    const cells = new Int8Array(width * width);
    for (let i = 0; i < count; i++) {
      const j = i + Math.floor(random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j]!, pool[i]!];
      cells[pool[i]!] = -1;
    }
    for (const hazard of pool.slice(0, count)) {
      for (const n of neighbors(width, hazard)) if (cells[n]! >= 0) cells[n]!++;
    }
    return cells;
  }
  for (let i = 0; i < attempts; i++) {
    const board = sample(eligible);
    if (!board.includes(5)) return board;
  }
  // Every 3x3 window intersects at most one stripe. Even the smallest
  // stripe pool has floor(width/3)*width - 3 eligible squares.
  const horizontal = random() < 0.5, offset = Math.floor(random() * 3);
  return sample(eligible.filter(i => (horizontal ? Math.floor(i / width) : i % width) % 3 === offset));
}

export class YardSweeper {
  readonly width: number;
  readonly count: number;
  readonly size: Size;
  readonly difficulty: Difficulty;
  readonly marks = new Set<number>();
  readonly revealed = new Set<number>();
  board?: Int8Array;
  phase: 'ready' | 'playing' | 'won' | 'lost' = 'ready';

  constructor(size: Size, difficulty: Difficulty) {
    this.size = size;
    this.difficulty = difficulty;
    this.width = yards[size].width;
    this.count = yards[size][difficulty];
  }
  get finished() { return this.phase === 'won' || this.phase === 'lost'; }

  mark(i: number) {
    if (this.finished || this.revealed.has(i)) return;
    if (!this.marks.delete(i)) this.marks.add(i);
  }

  reveal(i: number) {
    if (this.finished || this.marks.has(i)) return;
    this.board ??= generateYard(this.size, this.difficulty, i);
    this.phase = 'playing';
    let pending = [i];
    if (this.revealed.has(i)) {
      const around = neighbors(this.width, i);
      if (!this.board[i] || around.filter(n => this.marks.has(n)).length !== this.board[i]) return;
      pending = around;
    }
    while (pending.length) {
      const cell = pending.pop()!;
      if (this.revealed.has(cell) || this.marks.has(cell)) continue;
      this.revealed.add(cell);
      if (this.board[cell] === -1) { this.phase = 'lost'; return; }
      if (!this.board[cell]) pending.push(...neighbors(this.width, cell));
    }
    if (this.revealed.size === this.board.length - this.count) this.phase = 'won';
  }
}
