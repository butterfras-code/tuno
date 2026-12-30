import { BOLD, ITALIC, plain, type LineKind, type Rich } from './rich-text.ts';

// Everything a page can bring is read into words, two marks and four kinds of line. Nothing else has a place to go:
// no element, attribute, address, color or size is carried over, so there is nothing to block.
type Line = { kind: LineKind; text: string; marks: number[] };
const headings = /^H[1-6]$/;
const blocks =
  /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|CENTER|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TFOOT|THEAD|TR|UL)$/;
// What these hold is not text on the page.
const silent = /^(AUDIO|CANVAS|HEAD|IFRAME|MATH|NOSCRIPT|OBJECT|SCRIPT|SELECT|STYLE|SVG|TEMPLATE|TEXTAREA|TITLE|VIDEO)$/;

/** Read copied page content. The parsed page is never shown, so nothing in it loads or runs. */
export function fromHtml(html: string): Rich {
  const lines: Line[] = [];
  let current: Line | undefined;
  const finish = () => (current = undefined);
  const begin = (kind: LineKind) => lines.push((current = { kind, text: '', marks: [] }));
  function add(words: string, mark: number, kind: LineKind) {
    if (!current) begin(kind);
    current!.text += words;
    for (let i = 0; i < words.length; i++) current!.marks.push(mark);
  }
  function walk(parent: Node, mark: number, kind: LineKind, pre: boolean) {
    for (const node of parent.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        const words = node.nodeValue!;
        if (pre && words.includes('\n')) {
          words.split(/\r?\n/).forEach((part, i) => {
            if (i) breakHere(mark, kind);
            if (part) add(part, mark, kind);
          });
          continue;
        }
        let run = words.replace(/[\t\n\r\f ]+/g, ' ');
        if (!current || current.text.endsWith(' ')) run = run.replace(/^ /, '');
        if (run) add(run, mark, kind);
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const element = node as HTMLElement,
        tag = element.tagName.toUpperCase(),
        style = element.style as CSSStyleDeclaration | undefined,
        css = element.getAttribute('style') ?? '';
      // Word draws its own bullets and numbers as text beside the words.
      if (silent.test(tag) || style?.display === 'none' || /mso-list:\s*ignore/i.test(css)) continue;
      if (tag === 'BR') {
        breakHere(mark, kind);
        continue;
      }
      let own = mark;
      if (tag === 'B' || tag === 'STRONG' || headings.test(tag)) own |= BOLD;
      if (tag === 'I' || tag === 'EM') own |= ITALIC;
      const weight = style?.fontWeight;
      if (weight) own = /^bold/.test(weight) || Number(weight) >= 600 ? own | BOLD : own & ~BOLD;
      if (style?.fontStyle) own = /^(italic|oblique)/.test(style.fontStyle) ? own | ITALIC : own & ~ITALIC;
      const inList = kind === 'bullet' || kind === 'number';
      let next = kind;
      if (tag === 'LI') next = element.parentElement?.tagName === 'OL' ? 'number' : 'bullet';
      else if (/mso-list:\s*l\d/i.test(css)) {
        const drawn = [...element.querySelectorAll('[style]')].find((n) => /mso-list:\s*ignore/i.test(n.getAttribute('style')!));
        next = /^\s*\(?(\d+|[a-z]{1,4})[.)]/i.test(drawn?.textContent ?? '') ? 'number' : 'bullet';
      } else if (headings.test(tag) && !inList) next = 'heading';
      const block = blocks.test(tag);
      // A list item stays one line, however many paragraphs it holds.
      const joined = block && inList && !/^(LI|OL|UL)$/.test(tag);
      if (joined) space(mark);
      else if (block) finish();
      else if (/^T[DH]$/.test(tag)) space(mark);
      walk(element, own, next, pre || tag === 'PRE' || /^(pre|break-spaces)/.test(style?.whiteSpace ?? ''));
      if (block && !joined) finish();
    }
  }
  function space(mark: number) {
    if (current && !/\s$/.test(current.text)) add(' ', mark, current.kind);
  }
  function breakHere(mark: number, kind: LineKind) {
    if (kind === 'bullet' || kind === 'number') space(mark);
    else {
      if (!current) begin(kind);
      finish();
    }
  }
  walk(new DOMParser().parseFromString(html, 'text/html').body, 0, 'text', false);
  return join(lines);
}

/** Drop the page's spacing: at most one blank line together, and none around the words. */
function join(lines: Line[]): Rich {
  const kept: Line[] = [];
  for (const { kind, text, marks } of lines) {
    const words = text.replace(/[\u00a0\t]/g, ' '),
      start = words.length - words.trimStart().length,
      end = words.trimEnd().length;
    if (end > start) kept.push({ kind, text: words.slice(start, end), marks: marks.slice(start, end) });
    else if (kept.length && kept.at(-1)!.text) kept.push({ kind: 'text', text: '', marks: [] });
  }
  while (kept.length && !kept.at(-1)!.text) kept.pop();
  if (!kept.length) return plain('');
  return {
    text: kept.map((line) => line.text).join('\n'),
    marks: kept.flatMap((line, i) => (i ? [0, ...line.marks] : line.marks)),
    lines: kept.map((line) => line.kind),
  };
}

/** What was copied, cleaned. Words with no style of their own take `mark`, the style where they land. */
export function fromClipboard(data: DataTransfer, mark: number): Rich {
  const html = data.getData('text/html'),
    words = data.getData('text/plain');
  const rich = html ? fromHtml(html) : plain('');
  const styled = rich.marks.some(Boolean) || rich.lines.some((kind) => kind !== 'text');
  if (rich.text && styled) return rich;
  return plain(words || rich.text, mark);
}
