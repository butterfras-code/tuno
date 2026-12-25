import { printedAccidentals } from '../../../music/accidentals.ts';
import { chromatic, pitchLabel, spokenPitch, type SpelledPitch } from '../domain/notation.ts';
import { clefForPitch, type Preset } from '../domain/presets.ts';
import { aboutNote, plain, type RoundTally } from '../engine/round-outro.ts';
import { el } from '../../../shared/ui/components.ts';
import { accidentalGlyph, appendNote, clefGlyph, printedSignature, signRoom, staffGeometry } from './staff.ts';
import { lines, signature, svg } from './tug-score.ts';

/** A small lasso, drawn with the rope's own colors. It marks a note that slipped. */
function loop(x: number, y: number, size: number) {
  const g = svg('g', { class: 'outro-loop', transform: `translate(${x} ${y}) scale(${size})`, 'aria-hidden': 'true' });
  const ring = (attrs: Record<string, string | number>) => svg('ellipse', { rx: 25, ry: 22, fill: 'none', ...attrs });
  const end = (color: string, width: number) => svg('path', { d: 'M17 17q9 5 7 15', fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round' });
  const drawing = svg('g', {});
  drawing.append(ring({ fill: '#ffe9b0', 'fill-opacity': .55, stroke: '#5d301c', 'stroke-width': 8 }), end('#5d301c', 7),
    ring({ stroke: '#f0a044', 'stroke-width': 5 }), end('#f0a044', 4), ring({ stroke: '#ffe3a0', 'stroke-width': 5, 'stroke-dasharray': '4 6' }));
  g.append(drawing);
  return g;
}

export interface ScoreView {
  /** Every note to show, lowest first. New ones are marked. */
  readonly pool: readonly SpelledPitch[];
  /** The round just finished. */
  readonly practiced: ReadonlySet<string>;
  /** Labels of the notes the next round asks. Others fade. */
  readonly next: ReadonlySet<string>;
  readonly preset: Preset;
  readonly tally: RoundTally;
  readonly signature: boolean;
}
const nameSize = 14, band = 38;
/** The round's notes on one staff. A tap plays a note and explains it. */
export function outroScore(tap: (pitch: SpelledPitch) => void) {
  const node = el('div', 'outro-score');
  let current = '', drawn = '', known = new Set<string>();
  function select(label: string) {
    current = label;
    for (const note of node.querySelectorAll<SVGElement>('.outro-note')) note.classList.toggle('is-told', note.dataset.pitch === label);
  }
  /** Which notes fit. The ends and the notes that slipped come first, then the edges of what is new. */
  function choose({ pool, practiced, tally }: ScoreView, room: number) {
    if (pool.length <= room) return { shown: pool, hidden: 0 };
    const keep = new Set<SpelledPitch>([pool[0]!, pool.at(-1)!]);
    const slipped = pool.filter(pitch => tally.missed(pitch) && !keep.has(pitch)).sort((a, b) => tally.missed(b) - tally.missed(a));
    const fits = slipped.slice(0, Math.max(0, room - 2));
    for (const pitch of fits) keep.add(pitch);
    const edges = pool.filter((pitch, i) => [i - 1, i + 1].some(j => pool[j] && practiced.has(pitchLabel(pool[j]!)) !== practiced.has(pitchLabel(pitch))));
    if (keep.size + edges.length <= room) for (const pitch of edges) keep.add(pitch);
    return { shown: pool.filter(pitch => keep.has(pitch)), hidden: slipped.length - fits.length };
  }
  /** Returns how many slipped notes a narrow staff left out. */
  function update(view: ScoreView) {
    const { pool, practiced, next, preset, tally } = view;
    const width = node.clientWidth, height = node.clientHeight;
    if (!width || !height || !pool.length) return 0;
    const show = view.signature && !preset.keyless, fifths = show ? preset.key.fifths : 0;
    const signs = new Map(printedAccidentals(pool, fifths, 'measure').map((sign, i) => [pool[i]!, sign]));
    const clef = clefForPitch(preset, pool[0]!);
    const { shown, hidden } = choose(view, Math.floor((width - 92 - Math.abs(fifths) * 11) / ([...signs.values()].some(sign => sign !== undefined) ? 42 : 32)));
    const places = shown.map(pitch => ({ pitch, clef: clefForPitch(preset, pitch), ...staffGeometry(pitch, clefForPitch(preset, pitch)) }));
    const top = Math.min(24, ...places.map(({ noteY }) => noteY - 30)), bottom = Math.max(172, ...places.map(({ noteY }) => noteY + 32));
    // Names keep their size in pixels at every zoom, in a band of their own below the notes.
    const zoom = (height - band) / (bottom - top), w = width / zoom, px = 1 / zoom;
    const key = printedSignature(preset.key, clef, show, 20).width;
    const wide = (pitch: SpelledPitch) => signs.get(pitch) === undefined ? 0 : 14 + signRoom(signs.get(pitch));
    const left = 128 + key + wide(shown[0]!), right = w - Math.max(26, 30 * px), step = (right - left) / Math.max(1, shown.length - 1);
    const root = svg('svg', { viewBox: `0 ${top} ${w} ${bottom - top + band * px}`, role: 'group', 'aria-label': 'Your notes. Arrow keys move between them.', 'data-music': 'staff' });
    lines(root, w);
    root.append(clefGlyph(clef, 'translate(-28 0)'));
    if (show) signature(root, clef, preset.key);
    const order = pool.indexOf.bind(pool);
    const size = Math.min(1, step / 54);
    places.forEach(({ pitch, noteY, ledgers, position, clef: own }, i) => {
      const label = pitchLabel(pitch), x = shown.length === 1 ? (left + right) / 2 : left + step * i, fresh = !practiced.has(label), missed = tally.missed(pitch);
      const before = places[i - 1];
      if (before && order(pitch) - order(before.pitch) > 1) root.append(svg('line', { class: 'outro-dots',
        x1: x - step + 30 * size, y1: before.noteY, x2: x - 30 * size - wide(pitch), y2: noteY, 'stroke-width': 3 * px, 'stroke-dasharray': `${.1 * px} ${7 * px}`, 'stroke-linecap': 'round' }));
      if (before && before.clef !== own) root.append(clefGlyph(own, `translate(${x - 68} 47) scale(.5)`));
      const about = fresh ? 'New.' : plain(aboutNote(pitch, tally)).replace(label, '').trim();
      const g = svg('g', { class: 'outro-note', role: 'button', tabindex: label === (current || pitchLabel(shown[0]!)) ? 0 : -1, 'data-pitch': label, 'data-midi': chromatic(pitch), 'aria-label': `${spokenPitch(pitch)}. ${about}` });
      g.classList.toggle('is-new', fresh); g.classList.toggle('is-away', !next.has(label)); g.classList.toggle('is-told', label === current);
      g.classList.toggle('is-arriving', fresh && !known.has(label));
      g.append(svg('rect', { class: 'outro-hit', x: x - Math.min(32 * px, step / 2), y: top, width: Math.min(64 * px, shown.length === 1 ? 64 * px : step), height: bottom - top + band * px, rx: 10 * px }));
      const body = svg('g', { class: 'outro-body' });
      if (missed && !fresh) body.append(loop(x, noteY, Math.max(.55, Math.min(1, step / 62))));
      const sign = signs.get(pitch);
      if (sign !== undefined) body.append(accidentalGlyph(sign, x - (missed && !fresh ? 42 : 33), noteY, 'note-accidental'));
      for (const ledger of ledgers) body.append(svg('line', { class: 'ledger', x1: x - 22, x2: x + 22, y1: ledger.y, y2: ledger.y, stroke: 'currentColor', 'stroke-width': 2 }));
      appendNote(body, x, noteY, position, { type: 'quarter', dots: 0 });
      body.querySelector('.note-stem')?.remove();
      g.append(body);
      const write = (text: string, line: number, name: string) => {
        const node = svg('text', { class: name, x, y: bottom + line * px, 'text-anchor': 'middle', 'font-size': (name === 'outro-name' ? nameSize : 13) * px });
        node.textContent = text; g.append(node);
      };
      write(label, 15, 'outro-name');
      if (fresh) write('new', 31, 'outro-mark'); else if (missed) write(step * zoom < 62 ? `×${missed}` : `missed ${missed}`, 31, 'outro-mark is-slip');
      g.addEventListener('click', () => { focus(label, false); tap(pitch); });
      root.append(g);
    });
    // A redraw keeps the note that the keyboard is on.
    const held = node.contains(document.activeElement) ? (document.activeElement as SVGElement).dataset.pitch : undefined;
    const identity = root.innerHTML.replaceAll(' is-arriving', '');
    if (identity + zoom !== drawn) {
      root.classList.toggle('is-first', !drawn);
      drawn = identity + zoom;
      node.replaceChildren(root);
      if (!root.querySelector('[tabindex="0"]')) root.querySelector('.outro-note')!.setAttribute('tabindex', '0');
      if (held) focus(held);
    }
    known = new Set(pool.map(pitchLabel));
    return hidden;
  }
  function focus(label: string, move = true) {
    const notes = [...node.querySelectorAll<SVGElement>('.outro-note')];
    const target = notes.find(note => note.dataset.pitch === label) ?? notes[0];
    for (const note of notes) note.setAttribute('tabindex', note === target ? '0' : '-1');
    if (move) target?.focus({ preventScroll: true });
  }
  node.addEventListener('keydown', event => {
    const note = (event.target as Element).closest<SVGElement>('.outro-note');
    if (!note) return;
    const notes = [...node.querySelectorAll<SVGElement>('.outro-note')], i = notes.indexOf(note);
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: notes.length - 1 }[event.key];
    if (to !== undefined) { event.preventDefault(); focus(notes[Math.max(0, Math.min(notes.length - 1, to))]!.dataset.pitch!); }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!event.repeat) note.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  return { node, update, select, clear() { node.replaceChildren(); current = drawn = ''; known = new Set(); } };
}
