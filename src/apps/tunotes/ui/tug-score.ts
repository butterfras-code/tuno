import { printedAccidentals } from '../../../music/accidentals.ts';
import { accidentalGlyph, appendNote, clefGlyph, printedSignature, signRoom, staffGeometry, staffY, type StaffKey, type StaffPitch, type StaffRange } from './staff.ts';
import { label, pitchLabel, signatureAccidental, spokenPitch } from '../../../music/spelling.ts';
import {
  chromatic,
  diatonic,
  parsePitch,
  staffPosition,
  type Clef,
} from '../domain/notation.ts';
import { clefForPitch, type PresetSource } from '../domain/presets.ts';
import { el } from '../../../shared/ui/components.ts';

export function svg<T extends keyof SVGElementTagNameMap>(name: T, attrs: Record<string, string | number>) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}
export function lines(root: SVGElement, width: number) {
  for (let i = 0; i < 9; i += 2)
    root.append(
      svg('line', {
        x1: 0,
        x2: width,
        y1: staffY(i),
        y2: staffY(i),
        stroke: 'var(--music-staff)',
        'stroke-width': 1.5,
      }),
    );
}
export function signature(root: SVGElement, clef: Clef, key: StaffKey) {
  for (const { value, name, position, x } of printedSignature(key, clef, true, 20).signs) {
    const mark = accidentalGlyph(value, 82 + x, staffY(position), 'key-accidental');
    mark.dataset.symbol = name;
    root.append(mark);
  }
}
export function miniature(clef: Clef, key: StaffKey) {
  const s = svg('svg', { viewBox: '0 10 238 185', 'aria-hidden': 'true' });
  lines(s, 238);
  s.append(clefGlyph(clef, 'translate(-30 0)'));
  signature(s, clef, key);
  return s;
}
/** The range on the paper. Every `Preset` is one. */
type ScoreRange = StaffRange & Pick<PresetSource, 'collection' | 'range'>;
export function tugScore() {
  const node = el('div', 'tug-score');
  let previous: StaffPitch[] = [],
    lastSwap = -Infinity,
    size = { width: 800, height: 0 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function update(p: ScoreRange, show: boolean, labels: boolean, span: number, effect?: 'swap' | 'alias' | 'pitch' | 'key' | 'notes') {
    // Changing modes redraws while the page is hidden. It comes back at the size it had, so nothing would redraw it.
    if (node.clientWidth) size = { width: node.clientWidth, height: node.clientHeight };
    const pool = [...p.pool],
      { width, height } = size;
    const key = p.key;
    const first = pool[0]!,
      high = pool.at(-1)!;
    const sig = printedSignature(key, clefForPitch(p, first), show && !p.keyless, 20).width;
    const signs = printedAccidentals(pool, show && !p.keyless ? key.fifths : 0, 'measure');
    const explicit = new Set(pool.filter((_, i) => signs[i] !== undefined));
    const needs = (n: StaffPitch) => explicit.has(n);
    const room = (n: StaffPitch) => explicit.has(n) ? signRoom(n.accidental) : 0;
    const compact = span > 15 || pool.reduce((sum, n) => sum + (needs(n) ? 47 : 36) + room(n), 65 + sig / 2) > width;
    // A densely edited octave can itself overflow a phone. Keep the endpoint
    // and continuation visible while the accessible name describes every note.
    const capacity = Math.max(4, Math.floor((width - 74 - sig / 2) / 30));
    const octave = pool.filter((n) => diatonic(n) <= diatonic(first) + 7).slice(0, capacity - 1);
    const start = p.collection ? pitchLabel(parsePitch(p.range[0])) : pitchLabel(first);
    const gap = compact && octave.length + 1 < pool.length;
    const shown = gap ? [...octave, high] : pool;
    const entries = shown.map((n) => ({ n, clef: clefForPitch(p, n) }));
    const pos = entries.map((e) => staffPosition(e.n, e.clef));
    const top = Math.min(0, staffY(Math.max(...pos)) - 42),
      bottom = Math.max(195, staffY(Math.min(...pos)) + 36);
    // Extra space goes before each note with a wide sign. The other notes keep even steps.
    const rooms = shown.map((_, i) => shown.slice(0, i + 1).reduce((sum, n) => sum + room(n), 0)), wide = rooms.at(-1)!;
    const contentWidth = 125 + sig + shown.length * 58 + wide + (gap ? 48 : 0),
      labelH = labels ? 35 : 0,
      h = bottom - top + labelH,
      scale = Math.min(height / h, width / contentWidth);
    const minZoom = 0.37,
      zoom = Math.max(minZoom, scale),
      w = Math.max(width / zoom, contentWidth);
    const s = svg('svg', {
      viewBox: `0 ${top} ${w} ${h}`,
      role: 'img',
      'aria-label': pool.map(spokenPitch).join(', '),
      class: 'staff',
      'data-music': 'staff',
    });
    // CSS fills the available width. Only enforce the minimum readable scale:
    // feeding rounded clientWidth back as a minimum can toggle a scrollbar
    // and repeatedly resize the score at fractional display scales.
    s.style.minWidth = Math.floor(contentWidth * minZoom) + 'px';
    lines(s, w);
    const clef = entries[0]!.clef;
    s.append(clefGlyph(clef, 'translate(-28 0)'));
    if (sig) signature(s, clef, key);
    const left = 118 + sig + (needs(first) ? 15 : 0),
      right = w - 36;
    const step = (right - left - wide) / Math.max(1, shown.length - 1 + (gap ? 0.85 : 0));
    let lastX = 0,
      lastY = 0;
    entries.forEach(({ n, clef: c }, i) => {
      const x = i === shown.length - 1 && i ? right : left + step * i + rooms[i]!;
      const { noteY: y, ledgers, position } = staffGeometry(n, c);
      if (i && entries[i - 1]!.clef !== c) s.append(clefGlyph(c, `translate(${x - 68} 47) scale(.5)`));
      if (gap && i === shown.length - 1)
        s.append(
          svg('line', {
            class: 'continuation',
            x1: lastX + 23,
            y1: lastY,
            x2: x - (needs(n) ? 48 + room(n) : 23),
            y2: y,
            stroke: 'var(--music-correct)',
            'stroke-width': 5,
            'stroke-dasharray': '1 12',
            'stroke-linecap': 'round',
          }),
        );
      lastX = x;
      lastY = y;
      const g = svg('g', { class: 'queue-note', 'data-pitch': pitchLabel(n), 'data-midi': chromatic(n) });
      if (i === shown.length - 1 && i) g.dataset.wheel = 'size';
      if (!i && !shown.some((pitch) => pitchLabel(pitch) === start)) g.dataset.wheel = 'pitch';
      if (pitchLabel(n) === start) {
        g.dataset.wheel = 'pitch';
        g.append(svg('circle', {
          cx: x, cy: y, r: 25, fill: 'var(--tug-start)', stroke: 'var(--tug-ring)', 'stroke-width': 3,
        }));
      }
      if (needs(n)) {
        const mark = accidentalGlyph(n.accidental, x - 31, y, 'note-accidental');
        if (n.accidental === signatureAccidental(n.letter, key.fifths)) mark.dataset.symbol = label(n);
        g.append(mark);
      }
      for (const l of ledgers)
        g.append(
          svg('line', {
            class: 'ledger',
            x1: x - 24,
            x2: x + 24,
            y1: l.y,
            y2: l.y,
            stroke: 'currentColor',
            'stroke-width': 2,
          }),
        );
      appendNote(g, x, y, position, { type: 'quarter', dots: 0 });
      g.querySelector('.note-stem')?.remove();
      if (labels) {
        const t = svg('text', {
          x,
          y: bottom + 25,
          'text-anchor': 'middle',
          'font-size': Math.min(31, Math.max(18, 14 / zoom), step / 2.15),
          'font-weight': 700,
          fill: 'currentColor',
        });
        t.textContent = pitchLabel(n);
        g.append(t);
      }
      g.append(svg('rect', { x: x - 30, y: top, width: 60, height: h, fill: 'transparent' }));
      s.append(g);
    });
    const old = node.querySelector('svg');
    const canAnimate = old && !reduced.matches && effect;
    const from = canAnimate ? marks(old) : [];
    node.replaceChildren(s);
    if (canAnimate && effect === 'swap') {
      const now = performance.now(),
        speed = now - lastSwap < 1600 ? 0.46 : 1;
      lastSwap = now;
      const to = marks(s);
      const notes = show ? from : to,
        signs = show ? to : from;
      for (const note of notes.filter((m) => m.note)) {
        const mark = signs.find((m) => !m.note && m.id === note.id);
        if (!mark) continue;
        const [a, b] = show ? [note, mark] : [mark, note];
        const copy = b.node.cloneNode(true) as SVGElement;
        copy.setAttribute('class', 'tug-flight');
        copy.removeAttribute('data-symbol');
        copy.setAttribute('transform', '');
        s.append(copy);
        const start = `translate(${a.x}px,${a.y}px)`,
          end = `translate(${b.x}px,${b.y}px)`;
        const mid = `translate(${(a.x + b.x) / 2}px,${(a.y + b.y) / 2 - 45}px)`;
        const travel = copy.animate(
          [
            { transform: start, stroke: 'var(--music-pending)' },
            { transform: start + ' scale(1.45)', offset: 0.25 },
            { transform: mid + ' scale(1.25)', offset: 0.51 },
            { transform: end + ' scale(1.4)', stroke: 'var(--music-correct)', offset: 0.79 },
            { transform: end },
          ],
          { duration: 1280 * speed, easing: 'ease-in-out' },
        );
        b.node.animate([{ opacity: 0 }, { opacity: 0, offset: 0.84 }, { opacity: 1 }], 1280 * speed);
        travel.onfinish = () => copy.remove();
      }
    } else if (
      canAnimate &&
      effect === 'alias' &&
      pool.length === previous.length &&
      pool.every((n, i) => chromatic(n) === chromatic(previous[i]!))
    ) {
      const before = from.filter((a) => a.head);
      for (const next of marks(s).filter((m) => m.head)) {
        const idx = before.findIndex((m) => m.id === next.id);
        if (idx < 0) continue;
        const a = before.splice(idx, 1)[0]!;
        next.node.animate(
          [
            { translate: `${a.x - next.x}px ${a.y - next.y}px`, fill: 'var(--music-pending)' },
            { translate: '0 0', fill: 'var(--music-correct)' },
            { translate: '0 0' },
          ],
          { duration: 800, easing: 'ease-in-out' },
        );
      }
      s.querySelectorAll('text,.key-accidental,.note-accidental').forEach((n) =>
        n.animate([{ opacity: 0 }, { opacity: 1 }], 650),
      );
    }
    // Movement follows staff position. Only a true respelling uses the longer same-sound flight.
    if (canAnimate && effect === 'pitch') {
      const heads = from.filter(m => m.head);
      marks(s).filter(m => m.head).forEach((m, i) => {
        const prior = heads[i];
        if (prior) m.node.animate([{ translate: '0 ' + (prior.y - m.y) + 'px' }, { translate: '0 0' }], 180);
      });
    } else if (canAnimate && effect === 'key') {
      s.querySelectorAll('.key-accidental,.note-accidental').forEach(mark =>
        mark.animate([{ opacity: 0 }, { opacity: 1 }], 300));
    } else if (canAnimate && effect === 'notes') {
      const known = new Set(previous.map(pitchLabel));
      s.querySelectorAll<SVGGElement>('.queue-note').forEach(note => {
        if (!known.has(note.dataset.pitch!)) note.animate([{ opacity: 0 }, { opacity: 1 }], 220);
      });
    }
    previous = pool;
    return gap;
  }
  function marks(s: SVGSVGElement) {
    const root = s.getBoundingClientRect();
    return Array.from(s.querySelectorAll<SVGGraphicsElement>('[data-symbol],.notehead'), (n) => {
      const rect = n.getBoundingClientRect(),
        x = rect.left + rect.width / 2 - root.x,
        y = rect.top + rect.height / 2 - root.y;
      const pt = new DOMPoint(root.x + x, root.y + y).matrixTransform(s.getScreenCTM()!.inverse());
      return {
        node: n,
        x: pt.x,
        y: pt.y,
        head: n.classList.contains('notehead'),
        note: n.classList.contains('note-accidental'),
        id: n.dataset.symbol ?? n.parentElement?.dataset.midi,
      };
    });
  }
  return {
    node,
    update,
    clear() {
      node.replaceChildren();
      previous = [];
    },
  };
}
