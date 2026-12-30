import assert from 'node:assert/strict';
import test from 'node:test';
import { add, fraction } from '../src/music/fraction.ts';
import { mergeAdapter } from '../src/apps/tunotes/arcade-sharing.ts';
import { requiredFormats } from '../src/shared/classroom/format-needs.ts';
import { asMusic, beatsLabel, boardBeats, boardStatus, buryNotes, canBury, compareFill, longestRank, mergeEntries, noteValue, restRanks, move, openingBoard, slide, valueText } from '../src/apps/tunotes/engine/double-whole.ts';

const board = (...first: number[]) => [...first, ...Array<number>(16 - first.length).fill(0)];

test('the opening pair can always merge horizontally', () => {
  for (const random of [0, 0.25, 0.5, 0.75, 0.999]) {
    const start = openingBoard(() => random);
    assert.equal(start.filter(Boolean).length, 2);
    assert.ok(slide(start, 'left').cells.includes(2));
  }
});

test('merges compact through gaps, from the leading edge, once per tile', () => {
  assert.deepEqual(slide(board(1, 1, 1, 1), 'left').cells, board(2, 2));
  assert.deepEqual(slide(board(2, 0, 2, 3), 'right').cells, board(0, 0, 3, 3));
  assert.deepEqual(slide(board(1, 1, 1), 'right').cells, board(0, 0, 1, 2));
  assert.deepEqual(slide(board(2, 0, 0, 0, 2), 'down').cells, board(...Array(12).fill(0), 3));
});

test('each value is the sum of the pair that makes it', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map(valueText), ['1/32', '1/16', '1/8', '1/4', '1/2', '1', '2', '4', '8']);
  for (let rank = 1; rank < 9; rank++) assert.deepEqual(add(noteValue(rank), noteValue(rank)), noteValue(rank + 1));
});

test('a slide reports every pair it merged', () => {
  assert.deepEqual(slide(board(1, 1, 3, 3), 'left').merged, [1, 3]);
  assert.deepEqual(slide(board(1, 2, 1, 2), 'left').merged, []);
  assert.deepEqual(slide(board(7, 7), 'left').merged, []);
});

test('the ledger combines equal merges into one true sentence, longest first', () => {
  const lines = (...merged: number[]) => mergeEntries(merged).map(entry => entry.sentence);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(rank => lines(rank)[0]), [
    'Two 32nds made a 16th.', 'Two 16ths made an eighth.', 'Two eighths made a quarter.',
    'Two quarters made a half.', 'Two halves made a whole.', 'Two wholes made a double whole.',
    'Two double wholes made a longa.', 'Two longas made a maxima.',
  ]);
  assert.deepEqual(lines(2, 2), ['Four 16ths made two eighths.']);
  assert.deepEqual(lines(7, 7), ['Four double wholes made two longas.']);
  assert.deepEqual(lines(1, 4, 1, 1), ['Two quarters made a half.', 'Six 32nds made three 16ths.']);
  assert.deepEqual(mergeEntries([1, 4, 1]).map(({ rank, pairs }) => [rank, pairs]), [[4, 1], [1, 2]]);
  assert.deepEqual(lines(), []);
});

test('only a changed non-winning slide spawns a tile', () => {
  const never = () => { throw Error('unexpected spawn'); };
  assert.equal(move(board(1), 'left', never), undefined);
  assert.deepEqual(move(board(1, 1), 'left', () => 0)?.cells, board(2, 1));
  assert.deepEqual(move(board(6, 6), 'left', never)?.cells, board(7));
  assert.equal(boardStatus(board(7)), 'won');
  assert.equal(move(board(7), 'down', never), undefined);
  const full = [1,2,1,2, 2,1,2,1, 1,2,1,2, 2,1,2,1];
  assert.equal(boardStatus(full), 'lost');
  full[15] = 2;
  assert.equal(boardStatus(full), 'playing');
});

test('Challenge uses three columns for vertical merges and ends on a breve', () => {
  const start = openingBoard(() => 0.999, 3);
  assert.equal(start.length, 9);
  assert.equal(start[8], 1);
  assert.deepEqual(slide([0,6,0, 0,0,0, 0,6,0], 'down').cells, [0,0,0, 0,0,0, 0,7,0]);
  assert.equal(boardStatus([1,2,1, 2,1,2, 1,2,1]), 'lost');
  assert.equal(boardStatus([0,0,0, 0,0,0, 0,7,0]), 'won');
});

test('notes from any squares can fill a rest they add up to, once', () => {
  const jammed = [1,2,1, 2,4,3, 3,5,4];
  assert.equal(boardStatus(jammed), 'lost');
  assert.equal(boardStatus(jammed, restRanks), 'needs-rest');
  assert.deepEqual([[3], [3, 4], [3, 3]].map(notes => compareFill(4, notes)), [-1, 1, 0]);

  const quarter = buryNotes(jammed, restRanks, 4, [5, 6])!;
  assert.deepEqual(quarter.cells, [1,2,1, 2,4,0, 0,5,4], 'only the buried notes leave, and nothing spawns');
  assert.equal(quarter.sentence, 'Two eighths fill a quarter rest.');
  assert.deepEqual(quarter.remaining, [3, 5, 6]);
  assert.equal(boardStatus(quarter.cells, quarter.remaining), 'playing');
  assert.equal(buryNotes(jammed, quarter.remaining, 4, [5, 6]), undefined, 'each rest works once');

  const whole = buryNotes(jammed, restRanks, 6, [5, 7, 8, 6])!;
  assert.deepEqual(whole.notes, [5, 4, 3, 3]);
  assert.equal(whole.sentence, 'A half, a quarter and two eighths fill a whole rest.');
});

test('a rest refuses notes that do not add up', () => {
  const cells = [1,2,1, 2,4,3, 3,5,0];
  assert.equal(buryNotes(cells, restRanks, 4, []), undefined);
  assert.equal(buryNotes(cells, restRanks, 4, [4]), undefined, 'one note is matching, not adding');
  assert.equal(buryNotes(cells, restRanks, 4, [5]), undefined, 'too short');
  assert.equal(buryNotes(cells, restRanks, 4, [5, 4]), undefined, 'too long');
  assert.equal(buryNotes(cells, restRanks, 4, [5, 5]), undefined, 'one note cannot count twice');
  assert.equal(buryNotes(cells, restRanks, 4, [4, 8]), undefined, 'an empty square is not a note');
  assert.equal(buryNotes([7, ...cells.slice(1)], restRanks, 4, [5, 6]), undefined, 'the game is won');
});

test('a jammed board is lost only when no rest left can be filled', () => {
  const jammed = [4,5,4, 5,4,5, 4,5,4];
  assert.equal(boardStatus(jammed, restRanks), 'needs-rest');
  assert.equal(boardStatus(jammed, [3]), 'lost');
  assert.equal(boardStatus(jammed, [6]), 'needs-rest');
  assert.equal(boardStatus(jammed, [4, 5]), 'needs-rest', 'two quarters fill the half');
  assert.equal(boardStatus(jammed, [4]), 'lost', 'a quarter alone does not fill a quarter rest');
});

test('the jam check agrees with trying every pair or larger group, on both boards', () => {
  let seed = 7;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const seen = new Set<string>();
  for (let game = 0; game < 400; game++) {
    const size = game % 8 ? 9 : 16;
    const cells = Array.from({ length: size }, () => 1 + Math.floor(random() * 6));
    const rest = restRanks[game % 4]!;
    let fits = false;
    for (let group = 1; group < 2 ** size && !fits; group++) {
      const picked = cells.flatMap((_, i) => group >> i & 1 ? [i] : []);
      fits = picked.length > 1 && picked.reduce((sum, i) => sum + 2 ** (cells[i]! - 1), 0) === 2 ** (rest - 1);
    }
    assert.equal(canBury(cells, [rest]), fits, cells.join() + ' into ' + rest);
    seen.add(rest + String(fits));
  }
  assert.ok(seen.size >= 6);
});

test('burying the last notes starts the board again with an opening pair', () => {
  const result = buryNotes([0,0,0, 0,3,3, 0,0,0], restRanks, 4, [4, 5], () => 0)!;
  assert.deepEqual(result.cells, openingBoard(() => 0, 3));
  assert.equal(boardStatus(result.cells, result.remaining), 'playing');
});

test('beats count quarter notes, and only merging keeps them the same', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map(rank => beatsLabel(boardBeats([rank]))),
    ['⅛ beat', '¼ beat', '½ beat', '1 beat', '2 beats', '4 beats', '8 beats', '16 beats', '32 beats']);
  assert.deepEqual(boardBeats([2, 2, 0]), boardBeats([3, 0, 0]));
  assert.equal(beatsLabel(boardBeats([5, 4, 3, 1])), '3⅝ beats');
  const start = [1,1,3, 3,4,4, 0,0,2];
  assert.deepEqual(boardBeats(slide(start, 'left').cells), boardBeats(start));
  assert.deepEqual(boardBeats(move(start, 'left', () => 0, 'beats')!.cells), add(boardBeats(start), fraction(1, 8)));
  const buried = buryNotes(start, restRanks, 4, [2, 3], Math.random, 'beats')!;
  assert.deepEqual(add(boardBeats(buried.cells), fraction(1)), boardBeats(start), 'a quarter rest costs one beat');
});

test('the beats goal goes on to a longa and a maxima, and two maximas stay put', () => {
  assert.deepEqual([longestRank('double-whole'), longestRank('beats')], [7, 9]);
  const cells = [7,7,0, 1,0,0, 0,0,0];
  assert.equal(boardStatus(cells), 'won');
  assert.equal(boardStatus(cells, restRanks, 'beats'), 'playing');
  assert.equal(move(cells, 'down'), undefined);
  const longa = move(cells, 'left', () => 0, 'beats')!;
  assert.deepEqual([longa.cells, longa.merged], [[8,1,0, 1,0,0, 0,0,0], [7]], 'a new note still arrives');
  const maxima = move([8,8,0, 7,7,0, 0,0,0], 'left', () => 0, 'beats')!;
  assert.deepEqual([maxima.cells, maxima.merged], [[9,1,0, 8,0,0, 0,0,0], [8, 7]]);
  assert.deepEqual(boardBeats(slide([8,8,7, 7,0,0, 0,0,0], 'left', 'beats').cells), boardBeats([8,8,7, 7,0,0, 0,0,0]));
  assert.deepEqual(slide([9,9,0, 0,0,0, 0,0,0], 'right', 'beats').cells, [0,9,9, 0,0,0, 0,0,0]);
  assert.deepEqual(slide([7,7,0, 0,0,0, 0,0,0], 'left').cells, [7,7,0, 0,0,0, 0,0,0], 'the first goal ends at the double whole');
  const jammed = [9,9,9, 9,3,9, 3,9,9];
  assert.equal(boardStatus(jammed, [4], 'beats'), 'needs-rest');
  assert.equal(boardStatus(jammed, [5], 'beats'), 'lost');
  assert.ok(buryNotes(jammed, [4], 4, [4, 6], Math.random, 'beats'));
  assert.equal(boardStatus([9,7,7, 9,3,9, 3,9,9], [], 'beats'), 'playing', 'two double wholes can still merge');
  assert.equal(beatsLabel(boardBeats(Array(16).fill(9))), '512 beats', 'the most a board could hold');
});

test('a total reads as measures of 4/4 and playing time', () => {
  const read = (top: number, bottom = 1) => Object.values(asMusic(fraction(top, bottom)));
  assert.deepEqual(read(200), ['50 measures of 4/4', 'About 2 minutes 30 seconds of music at 80 BPM']);
  assert.deepEqual(read(1, 4), ['Not a full measure of 4/4 yet', 'Less than a second of music at 80 BPM']);
  assert.deepEqual(read(7, 2), ['Not a full measure of 4/4 yet', 'About 3 seconds of music at 80 BPM']);
  assert.deepEqual(read(4), ['1 measure of 4/4', 'About 3 seconds of music at 80 BPM']);
  assert.deepEqual(read(39, 8), ['1 measure of 4/4 and ⅞ beat', 'About 4 seconds of music at 80 BPM']);
  assert.deepEqual(read(29, 2), ['3 measures of 4/4 and 2½ beats', 'About 11 seconds of music at 80 BPM']);
  assert.deepEqual(read(3, 2)[1], 'About 1 second of music at 80 BPM');
  assert.deepEqual([79, 80, 84, 88].map(beats => read(beats)[1]!.split(' of ')[0]),
    ['About 59 seconds', 'About 1 minute', 'About 1 minute 5 seconds', 'About 1 minute 5 seconds']);
});

test('links and classes from before the beats goal still open the same game', () => {
  assert.deepEqual(mergeAdapter.validate({ layout: 4 }), { layout: 4 });
  assert.deepEqual(requiredFormats({ layout: 4 }), []);
  assert.deepEqual(mergeAdapter.validate({ layout: 3, goal: 'beats' }), { layout: 3, goal: 'beats' });
  assert.deepEqual(requiredFormats({ layout: 3, goal: 'beats' }), ['merge-beats-1']);
  assert.deepEqual(requiredFormats({ goal: 'timed' }, { goal: 'target' }), [], 'Challenge goals are not news');
  assert.throws(() => mergeAdapter.validate({ layout: 3, goal: 'forever' }));
});
