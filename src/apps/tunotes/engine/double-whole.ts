import { add, compare, fraction, type Fraction } from '../../../music/fraction.ts';

// Tile ranks follow successive doublings of a written 32nd note. Zero is empty.
export const noteNames = ['', '32nd', '16th', 'Eighth', 'Quarter', 'Half', 'Whole', 'Double whole', 'Longa', 'Maxima'] as const;
const plurals = ['', '32nds', '16ths', 'eighths', 'quarters', 'halves', 'wholes', 'double wholes', 'longas', 'maximas'] as const;
const counts = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'] as const;
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** “a quarter”, “an eighth”, “two halves”. */
const several = (count: number, rank: number) => count === 1
  ? (rank === 3 ? 'an ' : 'a ') + noteNames[rank]!.toLowerCase() : counts[count] + ' ' + plurals[rank];

/** Written length as a fraction of a whole note, so it holds in every meter. */
export const noteValue = (rank: number): Fraction => rank < 6 ? fraction(1, 2 ** (6 - rank)) : fraction(2 ** (rank - 6));
export function valueText(rank: number) {
  const [top, bottom] = noteValue(rank);
  return bottom === 1 ? String(top) : top + '/' + bottom;
}

/** Merge up to one double whole, or keep as many beats on the board as possible until it jams for good. */
export type Goal = 'double-whole' | 'beats';
/** Two notes of this rank never merge. The beats goal goes on to the longa and maxima, the longest notes ever in use. */
export const longestRank = (goal: Goal) => goal === 'beats' ? 9 : 7;
/** Every note on the board, counted in quarter-note beats. Merging never changes it. */
export const boardBeats = (board: readonly number[]): Fraction =>
  board.reduce((sum, rank) => rank ? add(sum, fraction(2 ** (rank - 1), 8)) : sum, fraction(0));
const eighths = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'] as const;
/** “6½”. The shortest note is an eighth of a beat, so eighths always suffice. */
export function beatsText([top, bottom]: Fraction) {
  const whole = Math.floor(top / bottom);
  const part = eighths[(top % bottom) * 8 / bottom]!;
  return whole || !part ? whole + part : part;
}
/** “½ beat”, “1 beat”, “6½ beats”. */
export const beatsLabel = (beats: Fraction) => beatsText(beats) + (compare(beats, fraction(1)) > 0 || !beats[0] ? ' beats' : ' beat');

const count = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's');
/** Playing time is for a sense of scale, so it is rounded: to a second, then to five seconds from a minute on. */
function playingTime(seconds: number) {
  if (seconds < 1) return 'Less than a second';
  const near = seconds < 59.5 ? Math.round(seconds) : Math.round(seconds / 5) * 5;
  const minutes = Math.floor(near / 60), rest = near % 60;
  return 'About ' + [...(minutes ? [count(minutes, 'minute')] : []), ...(rest ? [count(rest, 'second')] : [])].join(' ');
}
export const musicTempo = 80;
/** What a total means as music in 4/4, where a quarter is one beat: “3 measures of 4/4 and 2½ beats”. */
export function asMusic(beats: Fraction) {
  const measures = Math.floor(beats[0] / beats[1] / 4), extra = add(beats, fraction(-4 * measures));
  return {
    measures: !measures ? 'Not a full measure of 4/4 yet'
      : count(measures, 'measure') + ' of 4/4' + (extra[0] ? ' and ' + beatsLabel(extra) : ''),
    time: playingTime(beats[0] / beats[1] * 60 / musicTempo) + ' of music at ' + musicTempo + ' BPM',
  };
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

export function slide(board: readonly number[], direction: Direction, goal: Goal = 'double-whole') {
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
      if (next !== undefined && board[next] === rank && rank < longestRank(goal)) {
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

export interface Merge { rank: number; pairs: number; sentence: string }
/** What one slide made, longest first. Equal pairs share one sentence: “Four 16ths made two eighths.” */
export function mergeEntries(merged: readonly number[]): Merge[] {
  return [...new Set(merged)].sort((a, b) => b - a).map(rank => {
    const pairs = merged.filter(value => value === rank).length;
    return { rank, pairs, sentence: capital(several(2 * pairs, rank)) + ' made ' + several(pairs, rank + 1) + '.' };
  });
}

/** Rests from an eighth through a whole. Each can be filled once per game. */
export const restRanks = [3, 4, 5, 6] as const;
export type RestRank = typeof restRanks[number];

const total = (ranks: readonly number[]) => ranks.reduce((sum, rank) => add(sum, noteValue(rank)), fraction(0));
/** Compare notes with a rest: -1 is too short, 0 fills it exactly, 1 is too long. */
export const compareFill = (rest: RestRank, ranks: readonly number[]) => compare(total(ranks), noteValue(rest));

const finished = (board: readonly number[], goal: Goal) => goal === 'double-whole' && board.includes(7);

/** Bury two or more notes that add up to an unused rest. They leave the board and can come from any squares. */
export function buryNotes(board: readonly number[], available: readonly RestRank[], rest: RestRank, picked: readonly number[], random = Math.random, goal: Goal = 'double-whole') {
  if (finished(board, goal) || !available.includes(rest) || picked.length < 2 || new Set(picked).size !== picked.length || picked.some(index => !board[index])) return;
  const notes = picked.map(index => board[index]!).sort((a, b) => b - a);
  if (compareFill(rest, notes) !== 0) return;
  const groups = [...new Set(notes)].map(rank => several(notes.filter(value => value === rank).length, rank));
  const list = groups.length > 1 ? groups.slice(0, -1).join(', ') + ' and ' + groups.at(-1) : groups[0]!;
  let cells = board.map((rank, index) => picked.includes(index) ? 0 : rank);
  // An empty board could never move again.
  if (!cells.some(Boolean)) cells = openingBoard(random, Math.sqrt(board.length) as BoardLayout);
  return { cells, notes, remaining: available.filter(value => value !== rest),
    sentence: capital(list) + ' fill ' + several(1, rest) + ' rest.' };
}

/**
 * Whether two or more notes on the board add up to one of these rests. Only notes shorter than the rest can.
 * Each is half, a quarter and so on of it, so adding them longest first always lands on it exactly
 * once they are long enough together.
 */
export function canBury(board: readonly number[], rests: readonly RestRank[]) {
  return rests.some(rest => compareFill(rest, board.filter(rank => rank && rank < rest)) >= 0);
}

export function boardStatus(board: readonly number[], rests: readonly RestRank[] = [], goal: Goal = 'double-whole') {
  if (finished(board, goal)) return 'won';
  if (board.includes(0) || directions.some(direction => slide(board, direction, goal).changed)) return 'playing';
  return canBury(board, rests) ? 'needs-rest' : 'lost';
}

export function move(board: readonly number[], direction: Direction, random = Math.random, goal: Goal = 'double-whole') {
  if (boardStatus(board, [], goal) !== 'playing') return;
  const result = slide(board, direction, goal);
  if (!result.changed) return;
  if (!finished(result.cells, goal)) {
    const empty = result.cells.flatMap((rank, index) => rank ? [] : [index]);
    result.cells[empty[Math.floor(random() * empty.length)]!] = random() < 0.9 ? 1 : 2;
  }
  return result;
}
