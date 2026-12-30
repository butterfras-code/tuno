/** The words of an announcement with the few styles they can have. No page code is ever kept, only words and numbers. */
export const lineKinds = ['text', 'heading', 'bullet', 'number'] as const;
export type LineKind = (typeof lineKinds)[number];
export const BOLD = 1,
  ITALIC = 2;
/** `marks` has one entry for each character of `text`, and `lines` one for each of its lines. */
export type Rich = { text: string; marks: number[]; lines: LineKind[] };
/** How a mixed message is saved: start and end positions in its text, in pairs, and the kind of every line. */
export type Format = { bold: number[]; italic: number[]; lines: LineKind[] };
type Saved = { text: string; bold: boolean; italic: boolean; format?: Format };

export const maxText = 4000;
export const count = (text: string) => text.split('\n').length;
export const bits = ({ bold, italic }: Pick<Saved, 'bold' | 'italic'>) => (bold ? BOLD : 0) | (italic ? ITALIC : 0);
export const lineAt = ({ text }: Rich, at: number) => count(text.slice(0, at)) - 1;
export const lineStart = ({ text }: Rich, at: number) => text.lastIndexOf('\n', at - 1) + 1;
export function lineEnd({ text }: Rich, at: number) {
  const end = text.indexOf('\n', at);
  return end < 0 ? text.length : end;
}

export function plain(value: string, mark = 0): Rich {
  const text = value.replace(/\r\n?/g, '\n');
  return { text, marks: Array<number>(text.length).fill(mark), lines: Array<LineKind>(count(text)).fill('text') };
}
export function open(d: Saved): Rich {
  if (!d.format) return plain(d.text, bits(d));
  const marks = Array<number>(d.text.length).fill(0);
  for (const [bit, runs] of [[BOLD, d.format.bold], [ITALIC, d.format.italic]] as const)
    for (let i = 0; i < runs.length; i += 2) for (let at = runs[i]!; at < runs[i + 1]!; at++) marks[at]! |= bit;
  return { text: d.text, marks, lines: [...d.format.lines] };
}
/** One style throughout needs no `format`, so earlier versions open that board too. An empty message keeps `base`. */
export function save({ text, marks, lines }: Rich, base: number): Saved {
  const seen = new Set(marks.filter((_, i) => text[i]!.trim()));
  const even = seen.size < 2 && lines.every((kind) => kind === 'text');
  const mark = seen.size === 1 ? [...seen][0]! : base;
  const whole = { text, bold: !!(mark & BOLD), italic: !!(mark & ITALIC) };
  if (even) return whole;
  const runs = (bit: number) => {
    const found: number[] = [];
    marks.forEach((m, i) => {
      if (!(m & bit)) return;
      if (found.at(-1) === i) found[found.length - 1] = i + 1;
      else found.push(i, i + 1);
    });
    return found;
  };
  return { ...whole, format: { bold: runs(BOLD), italic: runs(ITALIC), lines: [...lines] } };
}
export function validFormat(format: unknown, text: string): format is Format {
  const f = format as Format;
  if (!f || typeof f !== 'object' || Object.keys(f).sort().join() !== 'bold,italic,lines') return false;
  const runs = (list: unknown) =>
    Array.isArray(list) &&
    list.length % 2 === 0 &&
    list.every((at, i) => Number.isInteger(at) && at >= 0 && at <= text.length && (!i || at > list[i - 1]));
  return (
    runs(f.bold) &&
    runs(f.italic) &&
    !text.includes('\r') &&
    Array.isArray(f.lines) &&
    f.lines.length === count(text) &&
    f.lines.every((kind) => lineKinds.includes(kind))
  );
}

/** Put a piece in place of some words. A piece that starts its line brings the kind of line it was. */
export function replace(r: Rich, from: number, to: number, piece: Rich): Rich {
  const first = lineAt(r, from),
    last = lineAt(r, to);
  const lines = [...piece.lines];
  if (from !== lineStart(r, from) || lines[0] === 'text') lines[0] = r.lines[first]!;
  return {
    text: r.text.slice(0, from) + piece.text + r.text.slice(to),
    marks: [...r.marks.slice(0, from), ...piece.marks, ...r.marks.slice(to)],
    lines: [...r.lines.slice(0, first), ...lines, ...r.lines.slice(last + 1)],
  };
}
export function slice(r: Rich, from: number, to: number): Rich {
  return {
    text: r.text.slice(from, to),
    marks: r.marks.slice(from, to),
    lines: r.lines.slice(lineAt(r, from), lineAt(r, to) + 1),
  };
}
export function setMark(r: Rich, from: number, to: number, bit: number, on: boolean): Rich {
  return { ...r, marks: r.marks.map((m, i) => (i < from || i >= to ? m : on ? m | bit : m & ~bit)) };
}
/** Whether all the words in a stretch have a style. Spaces don't count. */
export function hasMark(r: Rich, from: number, to: number, bit: number) {
  let any = false;
  for (let i = from; i < to; i++) {
    if (!r.text[i]!.trim()) continue;
    if (!(r.marks[i]! & bit)) return false;
    any = true;
  }
  return any;
}
/** The lines a selection touches. One that ends at the start of a line doesn't reach into it. */
export function touched(r: Rich, from: number, to: number) {
  const first = lineAt(r, from);
  return { first, last: Math.max(first, lineAt(r, to > from && to === lineStart(r, to) ? to - 1 : to)) };
}
/** The style that words typed here get. */
export function styleAt(r: Rich, at: number, base: number) {
  if (at > lineStart(r, at)) return r.marks[at - 1]!;
  if (at < lineEnd(r, at)) return r.marks[at]!;
  for (let i = at - 1; i >= 0; i--) if (r.text[i] !== '\n') return r.marks[i]!;
  for (let i = at; i < r.text.length; i++) if (r.text[i] !== '\n') return r.marks[i]!;
  return base;
}
/** Enter: a heading is one line, a list goes on, and an empty list line ends it. */
export function breakLine(r: Rich, from: number, to: number): Rich {
  const line = lineAt(r, from),
    kind = r.lines[line]!,
    start = lineStart(r, from),
    end = lineEnd(r, to);
  if (start === end && (kind === 'bullet' || kind === 'number'))
    return { ...r, lines: r.lines.map((k, i) => (i === line ? 'text' : k)) };
  const next = replace(r, from, to, plain('\n', styleAt(r, from, 0)));
  const heading = kind === 'heading';
  next.lines[line] = heading && from === start && to < end ? 'text' : kind;
  next.lines[line + 1] = heading && to === end ? 'text' : kind;
  return next;
}
