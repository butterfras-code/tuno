import type { Of } from './model.ts';
import { fromClipboard } from './paste.ts';
import {
  bits,
  BOLD,
  breakLine,
  hasMark,
  ITALIC,
  lineAt,
  lineEnd,
  lineStart,
  maxText,
  open,
  plain,
  replace,
  save,
  setMark,
  slice,
  styleAt,
  touched,
  type LineKind,
  type Rich,
} from './rich-text.ts';
import { el } from './ui.ts';

type Range = { from: number; to: number };
type Point = { node: Node; at: number };
type Step = { doc: Rich; caret: Range; align: Of<'announcement'>['align']; size: number };
/** Typing that reaches a message while a screen is over it. */
type Held = { type: (words: string) => void; erase: () => void; settle: () => void };
const holds = new WeakMap<Element, () => Held>();
export const holdMessage = (field: Element | null) => (field ? holds.get(field)?.() : undefined);

const tags: Record<LineKind, string> = { text: 'div', heading: 'h3', bullet: 'li', number: 'li' };
/** Draw the message from its model alone. Words only ever become text nodes. */
function draw(doc: Rich, base: number) {
  const page = document.createDocumentFragment();
  let start = 0;
  let list: HTMLElement | undefined;
  doc.text.split('\n').forEach((words, i) => {
    const kind = doc.lines[i]!;
    const line = document.createElement(tags[kind]);
    if (kind === 'bullet' || kind === 'number') {
      const tag = kind === 'bullet' ? 'UL' : 'OL';
      if (list?.tagName !== tag) page.append((list = document.createElement(tag)));
      list.append(line);
    } else {
      list = undefined;
      page.append(line);
    }
    const run = (node: Node, mark: number) => {
      for (const [bit, tag] of [[ITALIC, 'i'], [BOLD, 'b']] as const) {
        if (!(mark & bit)) continue;
        const wrap = document.createElement(tag);
        wrap.append(node);
        node = wrap;
      }
      line.append(node);
    };
    // An empty line keeps its style, for the first letter typed there.
    if (!words) run(document.createElement('br'), styleAt(doc, start, base));
    for (let from = 0; from < words.length; ) {
      const mark = doc.marks[start + from]!;
      let to = from + 1;
      while (to < words.length && doc.marks[start + to] === mark) to++;
      run(document.createTextNode(words.slice(from, to)), mark);
      from = to;
    }
    start += words.length + 1;
  });
  return page;
}

/** Read the message back after the browser typed in it, with the places of some points in it. */
function read(root: HTMLElement, points: Point[] = []) {
  const doc: Rich = { text: '', marks: [], lines: [] };
  const found = points.map(() => 0);
  let waiting: number[] = [],
    due = true,
    filler = false;
  const settle = () => {
    for (const i of waiting) found[i] = doc.text.length;
    waiting = [];
  };
  function begin(kind: LineKind) {
    if (doc.lines.length) {
      doc.text += '\n';
      doc.marks.push(0);
    }
    doc.lines.push(kind);
    due = filler = false;
    settle();
  }
  function walk(parent: Node, mark: number, kind: LineKind) {
    const reach = (at: number) =>
      points.forEach((point, i) => {
        if (point.node !== parent || point.at !== at) return;
        if (due || filler) waiting.push(i);
        else found[i] = doc.text.length;
      });
    [...parent.childNodes].forEach((node, i) => {
      reach(i);
      if (node.nodeType === Node.TEXT_NODE) {
        const words = node.nodeValue!;
        if (words && (due || filler)) begin(kind);
        points.forEach((point, k) => {
          if (point.node === node) found[k] = doc.text.length + Math.min(point.at, words.length);
        });
        for (const [k, part] of words.split('\n').entries()) {
          if (k) begin(kind);
          doc.text += part;
          for (let n = 0; n < part.length; n++) doc.marks.push(mark);
        }
        return;
      }
      if (!(node instanceof HTMLElement)) return;
      const tag = node.tagName;
      if (tag === 'BR') {
        if (due || filler) begin(kind);
        filler = true;
        return;
      }
      if (/^(DIV|P|H[1-6]|LI|UL|OL)$/.test(tag)) {
        settle();
        const before = doc.lines.length;
        if (!due || before) due = true;
        filler = false;
        walk(
          node,
          mark,
          tag === 'LI' ? (node.parentElement!.tagName === 'OL' ? 'number' : 'bullet') : tag[0] === 'H' ? 'heading' : kind,
        );
        if (doc.lines.length === before && tag !== 'UL' && tag !== 'OL') begin(kind);
        settle();
        filler = false;
        due = true;
      } else walk(node, mark | (tag === 'B' || tag === 'STRONG' ? BOLD : tag === 'I' || tag === 'EM' ? ITALIC : 0), kind);
    });
    reach(parent.childNodes.length);
  }
  walk(root, 0, 'text');
  if (!doc.lines.length) begin('text');
  settle();
  return { doc, found };
}

/**
 * The message box: a small editor that owns its text. The browser types within a line, so spelling help, dictation
 * and other keyboards work as usual. Everything else goes through the model, which also draws and undoes it.
 */
export function messageEditor(
  d: Of<'announcement'>,
  on: { changed: () => void; caret: () => void; restored: () => void },
) {
  const node = el('div', 'message');
  node.contentEditable = 'true';
  node.role = 'textbox';
  node.ariaMultiLine = 'true';
  node.ariaLabel = 'Announcement';
  node.ariaPlaceholder = node.dataset.placeholder = 'Write a message…';
  node.spellcheck = false;
  let doc = open(d),
    // The style of a message without words.
    base = bits(d),
    /** What a format button works on. Without it, the whole message. */
    chosen: Range | undefined,
    /** Where the caret was last. */
    caret: Range = { from: 0, to: 0 },
    /** A style chosen for the next words, before they are typed. */
    pending: number | undefined,
    composing = false,
    pointed = false;
  const past: Step[] = [],
    future: Step[] = [];
  let last = { what: '', time: 0 };

  const focused = () => document.activeElement === node;
  const step = (): Step => ({ doc, caret, align: d.align, size: d.size });
  /** Typing in one go undoes in one go. Anything else is a step of its own. */
  function remember(what = '') {
    const time = performance.now();
    if (!what || what !== last.what || time - last.time > 1000) {
      past.push(step());
      if (past.length > 100) past.shift();
    }
    last = { what, time };
    future.length = 0;
  }
  function store() {
    const saved = save(doc, base);
    base = bits(saved);
    Object.assign(d, saved);
    if (!saved.format) delete d.format;
    node.classList.toggle('blank', !doc.text && doc.lines[0] === 'text');
  }
  function render() {
    node.replaceChildren(draw(doc, base));
  }
  function place(range = caret) {
    caret = { from: Math.min(range.from, doc.text.length), to: Math.min(range.to, doc.text.length) };
    if (!focused()) return;
    chosen = caret;
    const [a, b] = [point(caret.from), point(caret.to)];
    getSelection()!.setBaseAndExtent(a.node, a.at, b.node, b.at);
  }
  /** Only for a message just drawn: one element for each line. */
  function point(at: number): Point {
    const line = node.querySelectorAll('div,h3,li')[lineAt(doc, at)]!;
    let left = at - lineStart(doc, at);
    const words = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      const length = words.currentNode.nodeValue!.length;
      if (left <= length) return { node: words.currentNode, at: left };
      left -= length;
    }
    let inner: Node = line;
    while (inner.firstChild && inner.firstChild.nodeName !== 'BR') inner = inner.firstChild;
    return { node: inner, at: 0 };
  }
  function selected(range?: StaticRange): Range | undefined {
    const now = getSelection();
    const r = range ?? (now?.rangeCount ? now.getRangeAt(0) : undefined);
    if (!r || !node.contains(r.startContainer) || !node.contains(r.endContainer)) return;
    const { found } = read(node, [
      { node: r.startContainer, at: r.startOffset },
      { node: r.endContainer, at: r.endOffset },
    ]);
    return { from: found[0]!, to: found[1]! };
  }
  function commit(next: Rich, to: Range, what = '') {
    remember(what);
    doc = next;
    pending = undefined;
    store();
    render();
    place(to);
    on.changed();
    on.caret();
  }
  function put(piece: Rich, { from, to }: Range, what = '') {
    const room = maxText - doc.text.length + (to - from);
    if (piece.text.length > room) piece = slice(piece, 0, Math.max(0, room));
    if (!piece.text && from === to) return;
    const end = from + piece.text.length;
    commit(replace(doc, from, to, piece), { from: end, to: end }, what);
  }
  /** Without any words, the message starts over as ordinary text. */
  function erase(at: Range, what = 'delete') {
    put(plain(''), at, what);
    if (doc.text || doc.lines[0] === 'text') return;
    doc = plain('');
    store();
    render();
    place();
    on.changed();
    on.caret();
  }
  const type = (words: string, at: Range) =>
    put(plain(words, pending ?? styleAt(doc, at.from, base)), at, 'type');
  /** The browser has typed. Take its words, and give the new ones the style the model has for that place. */
  function sync(what: string) {
    const was = selected() ?? caret,
      text = read(node).doc.text,
      old = doc.text;
    const same = text === old;
    if (!same) {
      let head = 0,
        tail = 0;
      const most = Math.min(text.length, old.length);
      // The new words end at the caret, so letters that repeat keep the style they had.
      while (tail < Math.min(most, text.length - was.to) && text.at(-1 - tail) === old.at(-1 - tail)) tail++;
      while (head < most - tail && text[head] === old[head]) head++;
      const piece = plain(text.slice(head, text.length - tail), pending ?? styleAt(doc, head, base));
      remember(what);
      doc = replace(doc, head, old.length - tail, piece);
      if (doc.text.length > maxText) doc = slice(doc, 0, maxText);
    }
    store();
    caret = was;
    if (focused()) chosen = caret;
    if (!composing) {
      const page = el('div');
      page.append(draw(doc, base));
      if (page.innerHTML !== node.innerHTML) {
        render();
        place();
      }
      pending = undefined;
    }
    if (!same) on.changed();
    on.caret();
  }

  node.addEventListener('beforeinput', (e) => {
    const kind = e.inputType;
    // The browser's own undo doesn't know the formatting.
    if (kind === 'historyUndo' || kind === 'historyRedo') {
      e.preventDefault();
      return kind === 'historyUndo' ? undo() : redo();
    }
    if (composing || e.isComposing || !e.cancelable) return;
    const target = e.getTargetRanges()[0];
    const now = selected() ?? caret,
      at = (target && selected(target)) || now;
    caret = now;
    if (kind.startsWith('format')) {
      e.preventDefault();
      if (kind === 'formatBold') mark(BOLD);
      if (kind === 'formatItalic') mark(ITALIC);
    } else if (/^insertFrom(Paste|Drop|Yank)/.test(kind)) {
      e.preventDefault();
      if (e.dataTransfer) insert(e.dataTransfer, now);
    } else if (kind === 'insertParagraph' || kind === 'insertLineBreak') {
      e.preventDefault();
      if (doc.text.length - (now.to - now.from) >= maxText) return;
      const next = breakLine(doc, now.from, now.to),
        style = pending ?? styleAt(doc, now.from, base),
        to = now.from + Number(next.lines.length > doc.lines.length || now.from < now.to);
      commit(next, { from: to, to });
      pending = style;
    } else if (kind.startsWith('delete')) {
      e.preventDefault();
      const line = lineAt(doc, now.from);
      // The first Backspace in a heading or a list takes the style off the line.
      if (now.from === now.to && now.from === lineStart(doc, now.from) && /Backward/.test(kind) && doc.lines[line] !== 'text')
        return lines('text');
      if (at.from < at.to) erase(at);
    } else if (kind === 'insertText' || kind === 'insertReplacementText') {
      const words = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
      const simple =
        pending === undefined &&
        lineStart(doc, at.from) < lineEnd(doc, at.from) &&
        at.to <= lineEnd(doc, at.from) &&
        !words.includes('\n') &&
        doc.text.length + words.length <= maxText;
      if (simple) return;
      e.preventDefault();
      type(words, at);
    } else if (!/Composition/.test(kind)) e.preventDefault();
  });
  node.addEventListener('input', () => sync('type'));
  node.addEventListener('compositionstart', () => {
    caret = selected() ?? caret;
    composing = true;
  });
  node.addEventListener('compositionend', () => {
    composing = false;
    sync('type');
  });
  function insert(data: DataTransfer, at: Range) {
    const piece = fromClipboard(data, pending ?? styleAt(doc, at.from, base));
    const line = lineAt(doc, at.from);
    const whole = at.from < at.to && at.from === lineStart(doc, at.from) && at.to >= lineEnd(doc, at.from);
    // Several lines pasted over a whole heading or list line don't become part of it.
    if (whole && piece.lines.length > 1 && doc.lines[line] !== 'text') {
      remember();
      doc = { ...doc, lines: doc.lines.map((k, i) => (i === line ? 'text' : k)) };
      last = { what: 'paste', time: performance.now() };
      put(piece, at, 'paste');
      last.what = '';
    } else put(piece, at);
  }
  node.addEventListener('paste', (e) => {
    e.preventDefault();
    if (e.clipboardData) insert(e.clipboardData, selected() ?? caret);
  });
  for (const kind of ['copy', 'cut'] as const)
    node.addEventListener(kind, (e) => {
      const at = selected();
      if (!at || at.from === at.to || !e.clipboardData) return;
      e.preventDefault();
      const piece = slice(doc, at.from, at.to),
        page = el('div');
      page.append(draw(piece, 0));
      e.clipboardData.setData('text/plain', piece.text);
      e.clipboardData.setData('text/html', page.innerHTML);
      if (kind === 'cut') erase(at, '');
    });
  node.addEventListener('dragstart', (e) => e.preventDefault());
  node.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!e.dataTransfer) return;
    const spot = document.caretPositionFromPoint?.(e.clientX, e.clientY);
    const range = document.createRange();
    if (spot && node.contains(spot.offsetNode)) {
      range.setStart(spot.offsetNode, spot.offset);
      node.focus({ preventScroll: true });
      insert(e.dataTransfer, selected(range) ?? caret);
    } else insert(e.dataTransfer, caret);
  });

  /** The page tells of a new selection a little late, so anything that uses it asks here first. */
  function moved() {
    if (!focused() || composing) return;
    const now = selected();
    if (!now) return;
    if (now.from !== caret.from || now.to !== caret.to) {
      pending = undefined;
      last.what = '';
    }
    caret = chosen = now;
    on.caret();
  }
  document.addEventListener('selectionchange', moved);
  node.addEventListener('pointerdown', () => (pointed = true));
  // Tab returns to where the caret was. A press puts it where the finger is.
  node.addEventListener('focus', () => {
    if (!pointed) place();
    pointed = false;
  });
  /** Bold, italic: the selected words, the next words at a caret, or a message nobody is writing in. */
  function mark(bit: number) {
    moved();
    if (chosen && chosen.from === chosen.to && doc.text) {
      pending = (pending ?? styleAt(doc, chosen.from, base)) ^ bit;
      return on.caret();
    }
    const { from, to } = chosen && doc.text ? chosen : { from: 0, to: doc.text.length };
    if (doc.text) return commit(setMark(doc, from, to, bit, !hasMark(doc, from, to, bit)), chosen ?? caret);
    base ^= bit;
    commit(doc, caret);
  }
  function lines(kind: LineKind) {
    moved();
    const { first, last: end } = touched(doc, chosen?.from ?? 0, chosen?.to ?? doc.text.length);
    const words = doc.text.split('\n');
    const reached = (i: number) => i >= first && i <= end && (first === end || !!words[i]!.trim());
    const off = doc.lines.every((k, i) => !reached(i) || k === kind);
    commit({ ...doc, lines: doc.lines.map((k, i) => (reached(i) ? (off ? 'text' : kind) : k)) }, chosen ?? caret);
  }
  function travel(from: Step[], to: Step[]) {
    moved();
    const next = from.pop();
    if (!next) return;
    to.push(step());
    last.what = '';
    doc = next.doc;
    d.align = next.align;
    d.size = next.size;
    pending = undefined;
    store();
    render();
    place(next.caret);
    on.restored();
    on.changed();
    on.caret();
  }
  const undo = () => travel(past, future),
    redo = () => travel(future, past);
  function shortcuts(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    const run =
      key === 'z' ? (e.shiftKey ? redo : undo)
      : e.shiftKey ? undefined
      : key === 'y' ? redo
      : key === 'b' ? () => mark(BOLD)
      : key === 'i' ? () => mark(ITALIC)
      : key === 'u' ? () => {}
      : undefined;
    if (!run) return;
    e.preventDefault();
    e.stopPropagation();
    run();
  }
  node.addEventListener('keydown', shortcuts);

  holds.set(node, () => {
    let at = caret;
    const after = () => (at = caret);
    return {
      type(words) {
        if (words === '\n') {
          const next = breakLine(doc, at.from, at.to);
          commit(next, { from: at.from + 1, to: at.from + 1 }, 'type');
        } else type(words, at);
        after();
      },
      erase() {
        const from = at.from === at.to ? Math.max(0, at.from - 1) : at.from;
        erase({ from, to: at.to });
        after();
      },
      settle: () => place(at),
    };
  });

  store();
  render();
  return {
    node,
    mark,
    lines,
    undo,
    redo,
    remember,
    shortcuts,
    /** The teacher has left this message, so a format button means all of it again. */
    leave() {
      chosen = pending = undefined;
      on.caret();
    },
    doc: () => doc,
    canUndo: () => !!past.length,
    state() {
      const all = chosen ?? { from: 0, to: doc.text.length };
      const style = pending ?? (all.from === all.to ? styleAt(doc, all.from, base) : 0);
      const has = (bit: number) => (all.from === all.to ? !!(style & bit) : hasMark(doc, all.from, all.to, bit));
      const { first, last: end } = touched(doc, all.from, all.to);
      const kind = doc.lines[first]!;
      return {
        bold: has(BOLD),
        italic: has(ITALIC),
        line: doc.lines.slice(first, end + 1).every((k) => k === kind) ? kind : undefined,
      };
    },
    dispose: () => document.removeEventListener('selectionchange', moved),
  };
}
