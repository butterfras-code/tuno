import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, portable, tools, validate } from '../src/board/model.ts';
import {
  BOLD, breakLine, hasMark, ITALIC, open, plain, replace, save, setMark, slice, styleAt, touched, validFormat, type Format,
} from '../src/board/rich-text.ts';

const words = 'Get ready\nPage 42';
const initial = tools.announcement.initial();
const holding = (extra: object) =>
  ({ ...fresh(), items: [{ box: { x: 0, y: 0, w: 0.5, h: 0.5 }, data: { ...initial, text: words, ...extra } }] });

test('a message with one style is saved as it always was', () => {
  for (const [bold, italic] of [[true, false], [false, true], [true, true], [false, false]] as const) {
    const d = { text: words, bold, italic };
    assert.deepEqual(save(open(d), 0), d);
    assert(!('format' in validate(holding(d)).items[0]!.data));
  }
  // Spaces have no style of their own, and taking the difference away again removes the field.
  const mixed = setMark(plain(words, BOLD), 10, words.length, BOLD, false);
  assert.deepEqual(save(mixed, BOLD).format, { bold: [0, 10], italic: [], lines: ['text', 'text'] });
  assert(!save(setMark(mixed, 10, words.length, BOLD, true), 0).format);
  assert(!save(setMark(plain(words, BOLD), 3, 4, BOLD, false), 0).format);
});
test('a formatted message keeps its plain words and opens the same', () => {
  let rich = setMark(plain(words), 0, 9, BOLD, true);
  rich = setMark(rich, 4, 14, ITALIC, true);
  rich.lines = ['heading', 'bullet'];
  const d = save(rich, 0);
  assert.equal(d.text, words);
  assert.deepEqual(save(open(d), 0), d);
  assert.deepEqual(validate(portable(holding(d) as never, false)), holding(d));
});
test('a board file edited by hand is refused unless its formatting fits its words', () => {
  const good: Format = { bold: [0, 3], italic: [], lines: ['heading', 'number'] };
  assert(validFormat(good, words));
  for (const change of [
    { bold: [3, 0] }, { bold: [0] }, { bold: [0, 99] }, { bold: [-1, 2] }, { bold: [0, 3, 3, 5] }, { bold: ['0', 3] },
    { bold: '<b>' }, { lines: ['text'] }, { lines: ['text', 'script'] }, { lines: ['text', '__proto__'] },
    { html: '<img src=x onerror=alert()>' },
  ])
    assert.throws(() => validate(holding({ format: { ...good, ...change } })), JSON.stringify(change));
  for (const format of [null, [], 'bold', {}]) assert.throws(() => validate(holding({ format })));
});
test('typing, replacing and Enter keep lines and styles together', () => {
  const list = { ...plain('One\nTwo', BOLD), lines: ['heading', 'bullet'] as const } as ReturnType<typeof plain>;
  assert.deepEqual(replace(list, 1, 5, plain('')).lines, ['heading']);
  assert.deepEqual(replace(list, 7, 7, { ...plain('!\nAnd'), lines: ['number', 'number'] }).lines, ['heading', 'bullet', 'number']);
  assert.deepEqual(breakLine(list, 3, 3).lines, ['heading', 'text', 'bullet'], 'a heading is one line');
  assert.deepEqual(breakLine(list, 7, 7).lines, ['heading', 'bullet', 'bullet'], 'a list goes on');
  const ended = breakLine(breakLine(list, 7, 7), 8, 8);
  assert.deepEqual([ended.text, ended.lines], ['One\nTwo\n', ['heading', 'bullet', 'text']], 'an empty line ends it');
  assert.deepEqual(slice(list, 4, 7), { text: 'Two', marks: [1, 1, 1], lines: ['bullet'] });
  assert.equal(styleAt(plain('', 0), 0, ITALIC), ITALIC);
  assert.equal(styleAt(ended, 8, 0), BOLD, 'an empty line follows the words before it');
  assert.deepEqual(touched(list, 0, 4), { first: 0, last: 0 });
  assert(!hasMark(plain('  ', BOLD), 0, 2, BOLD), 'spaces alone have no style');
});
