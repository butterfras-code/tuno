/** What a student looks at while performing: the chosen view, the beats, and afterwards their own take, in one drawing
 * with one time scale. A narrow screen gets one measure to a line instead of a sideways scroll. */
import { el } from '../../shared/ui/components.ts';
import { BLUEPRINT_LEFT, MEASURE_SPAN, TOTAL_WIDTH, measureStartX, renderBlueprint } from './blueprint.ts';
import { renderMelodicBlueprint } from './melody-blueprint.ts';
import { gutterFor, melodicStaff } from './melody-staff.ts';
import { createEmptyWorkspace, formatBeatPosition, type CraftPuzzle, type WorkspaceState } from './model.ts';
import { inTime, targetWorkspace, type NoteOutcome, type PerformDisplay, type PerformScope, type TakeReading } from './perform.ts';
import { pieceMetadata } from './symbols.ts';
import { renderNotationStaff, svgEl } from './staff.ts';

export interface ScoreView {
  readonly puzzle: CraftPuzzle;
  readonly scope: PerformScope;
  readonly display: PerformDisplay;
  readonly workspace: WorkspaceState;
  /** The dashed first pitch still shows, as it does on the workbench. */
  readonly showStart: boolean;
  readonly labels: boolean;
  /** The rhythm is still rolled up, so a take shows only what the student did. */
  readonly hidden: boolean;
  readonly reading: TakeReading | null;
}

const RULER = 24, LANE = 32, SIGNS = 20, HEAD = 19, EDGE = 14;

function picture({ puzzle, display, workspace, showStart, labels }: ScoreView): SVGSVGElement {
  const extra = gutterFor(puzzle);
  if (display === 'blueprint') return puzzle.melody ? renderMelodicBlueprint(puzzle, null, { labels, extra }) : renderBlueprint(puzzle, null, { trim: true, described: true });
  if (display === 'rhythm') return renderBlueprint(puzzle, null, { extra, trim: true, described: true });
  const written = display === 'memory' ? createEmptyWorkspace() : display === 'mine' ? workspace : targetWorkspace(puzzle);
  return puzzle.melody ? melodicStaff(puzzle, written, new Set(), display === 'memory' || display === 'mine' && showStart).svg : renderNotationStaff(puzzle, written);
}
/** One window onto a drawing. Everything outside it is cut away. */
function pane(drawing: SVGSVGElement, at: number, from: number, width: number, height: number) {
  for (const [name, value] of Object.entries({ x: at, y: 0, width, height, viewBox: `${from} 0 ${width} ${height}` })) drawing.setAttribute(name, String(value));
  drawing.style.width = `${width}px`; drawing.style.height = `${height}px`;
  // The workbench keeps its own copy of the pattern. A copy inside a hidden page would not paint here.
  drawing.querySelector('pattern')?.setAttribute('id', 'rc-perform-hatch');
  drawing.querySelectorAll('[fill="url(#rc-rest-hatch)"]').forEach(node => node.setAttribute('fill', 'url(#rc-perform-hatch)'));
  return drawing;
}

/** A sentence for each written note or rest, for students who cannot see the staff. */
function spoken(puzzle: CraftPuzzle, workspace: WorkspaceState, scope: PerformScope): string {
  const events = workspace.events.filter(event => scope === 'all' || event.measure === scope)
    .sort((a, b) => a.measure - b.measure || a.start[0] / a.start[1] - b.start[0] / b.start[1]);
  const tied = new Set(workspace.ties.map(tie => tie.fromId));
  return events.map(event => `${formatBeatPosition(event.measure, event.start, puzzle.meter)}: ${event.dots ? 'dotted ' : ''}${pieceMetadata(`${event.kind}:${event.type}` as Parameters<typeof pieceMetadata>[0]).label.toLowerCase()}${tied.has(event.id) ? ', tied to the next' : ''}.`).join(' ');
}

const signOf = (note: NoteOutcome) => note.timing === 'early' ? '◂' : note.timing === 'late' ? '▸' : null;

export function createPerformScore() {
  const node = el('div', 'rc-score');
  let beats: SVGElement[][] = [], heads: { line: SVGLineElement; measures: readonly number[]; x: (share: number) => number }[] = [];
  let measures: readonly number[] = [0, 1];

  function draw(view: ScoreView, split: boolean) {
    const { puzzle, scope, reading } = view;
    measures = scope === 'all' ? [0, 1] : [scope];
    const systems = split ? measures.map(measure => [measure]) : [measures];
    beats = []; heads = [];
    node.dataset.display = view.display;
    node.dataset.systems = String(systems.length);
    node.replaceChildren(...systems.map((own, i) => system(view, own, i > 0)));
    if (view.display === 'mine' || view.display === 'notation') {
      node.append(el('p', 'sr-only', spoken(puzzle, view.display === 'mine' ? view.workspace : targetWorkspace(puzzle), scope)));
    }
    if (reading?.judged) node.append(key(reading, view.hidden));
  }

  function system(view: ScoreView, own: readonly number[], continued: boolean): SVGSVGElement {
    const { puzzle, reading, hidden } = view, extra = gutterFor(puzzle), first = own[0]!;
    const drawing = picture(view), height = drawing.viewBox.baseVal.height || Number(drawing.getAttribute('viewBox')!.split(' ')[3]);
    const both = own.length > 1, staff = view.display !== 'blueprint' && view.display !== 'rhythm';
    // A drawing needs no room for a clef and meter, and one measure to a line has none to spare.
    const gutter = both || staff ? BLUEPRINT_LEFT + extra : 10;
    const width = both ? TOTAL_WIDTH + extra : gutter + MEASURE_SPAN + EDGE;
    const signs = reading?.judged && !hidden && (reading.notes.some(note => note.timing !== 'in-time') || reading.played.some(press => press.note === null));
    const floor = height + RULER + (reading?.judged ? LANE + (signs ? SIGNS : 0) : 0);
    const svg = svgEl('svg', { viewBox: `0 0 ${width} ${floor}`, class: 'rc-system' });
    if (continued) svg.dataset.continued = '';
    // The paper carries on under the beats, so the whole line reads as one sheet.
    if (both) svg.append(pane(drawing, 0, -extra, width, height));
    else {
      if (staff) svg.append(pane(picture(view), 0, -extra, gutter - 3, height));
      svg.append(pane(drawing, gutter - 3, measureStartX(first) - 3, MEASURE_SPAN + EDGE + 3, height));
    }

    const left = (measure: number) => both ? measureStartX(measure) + extra : gutter;
    const x = (share: number, at = placeOf(share)) => left(measures[at]!) + Math.max(-0.03, Math.min(1.01, share * measures.length - at)) * MEASURE_SPAN;

    const compound = puzzle.meter === '6/8', count = Number(puzzle.meter.split('/')[0]), pulse = compound ? 3 : 1;
    svg.append(svgEl('rect', { x: gutter - 8, y: height, width: width - gutter + 4, height: RULER - 4, rx: 5, class: 'rc-score-ruler' }));
    for (const measure of own) {
      const row: SVGElement[] = [];
      for (let beat = 0; beat < count; beat++) {
        const at = left(measure) + beat / count * MEASURE_SPAN;
        const mark = svgEl('g', { class: `rc-score-beat${beat % pulse ? ' is-between' : ''}${beat ? '' : ' is-downbeat'}` });
        mark.append(svgEl('rect', { x: at - 4, y: height + 1, width: 20, height: RULER - 6, rx: 4 }));
        const text = svgEl('text', { x: at + 6, y: height + (RULER - 4) / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
        text.textContent = String(beat + 1);
        mark.append(text);
        svg.append(mark);
        if (beat % pulse === 0) row.push(mark);
      }
      beats[measures.indexOf(measure)] = row;
    }
    if (reading?.judged) svg.append(lane(reading, hidden, height + RULER, own.map(measure => measures.indexOf(measure)), x));
    const line = svgEl('line', { y1: 3, y2: floor - 2, class: 'rc-score-playhead' });
    line.style.display = 'none';
    svg.append(line);
    heads.push({ line, measures: own, x: share => x(share) });
    return svg;
  }

  /** Which of the measures on show a moment falls in. */
  const placeOf = (share: number) => Math.max(0, Math.min(measures.length - 1, Math.floor(share * measures.length + 1e-9)));

  /** The take under the music. With the rhythm hidden this holds the student's own presses and nothing about the target. */
  function lane(reading: TakeReading, hidden: boolean, top: number, own: readonly number[], x: (share: number, at?: number) => number): SVGGElement {
    const group = svgEl('g', { class: 'rc-take' }), long = reading.style === 'hold';
    const sign = (at: number, text: string) => {
      const mark = svgEl('text', { x: at + HEAD / 2, y: top + LANE + 8, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'rc-take-sign' });
      mark.textContent = text;
      group.append(mark);
    };
    const box = (from: number, to: number, kind: string, inset = 0) =>
      group.append(svgEl('rect', { x: from + inset, y: top + 3 + inset, width: Math.max(4, to - from - 2 * inset), height: LANE - 8 - 2 * inset, class: `rc-take-${kind}` }));
    /** A length, cut where the music goes on to the next line. */
    const bar = (from: number, until: number, first: number, kind: string, inset = 0) => {
      const last = Math.max(first, placeOf(until - 1e-6)), here = own.filter(at => at >= first && at <= last);
      if (!here.length) return;
      const start = here[0]!, end = here.at(-1)!;
      box(start === first ? x(from, start) : x(start / measures.length, start), end === last ? Math.max(x(until, end) - (inset ? 0 : 3), x(from, start) + HEAD) : x((end + 1) / measures.length, end), kind, inset);
    };
    if (!hidden) for (const note of reading.notes) {
      const first = placeOf(note.at), at = x(note.at, first);
      if (long) bar(note.at, note.until, first, 'want');
      if (!own.includes(first)) continue;
      if (!long) box(at, at + HEAD, 'want');
      if (note.timing === 'missing') sign(at, '○');
    }
    for (const press of reading.played) {
      const note = press.note === null ? null : reading.notes[press.note]!, right = note !== null && inTime(note);
      // A press a hair before the barline still belongs to the note it was for.
      const first = placeOf(note ? note.at : press.at), at = x(press.at, first);
      if (long) bar(press.at, press.until, first, right && note.hold !== 'short' && note.hold !== 'long' ? 'right' : 'plain', 4);
      if (!own.includes(first)) continue;
      box(at, at + HEAD, right ? 'right' : 'plain', 4);
      if (!hidden) { const text = note ? signOf(note) : '×'; if (text) sign(at, text); }
    }
    return group;
  }

  function key(reading: TakeReading, hidden: boolean): HTMLElement {
    const list = el('ul', 'rc-take-key');
    const item = (mark: string, text: string, kind = 'sign') => {
      const row = el('li'), sample = el('span', `rc-key-${kind}`, mark);
      sample.setAttribute('aria-hidden', 'true');
      row.append(sample, el('span', '', text));
      list.append(row);
    };
    const { notes, played } = reading, any = (timing: NoteOutcome['timing']) => notes.filter(note => note.timing === timing).length;
    if (notes.some(inTime)) item('', 'right', 'right');
    if (notes.some(note => note.timing !== 'missing' && !inTime(note) || note.hold === 'short' || note.hold === 'long') || played.some(press => press.note === null)) item('', 'not yet', 'plain');
    if (!hidden) {
      item('', reading.style === 'hold' ? 'the music' : 'where it goes', 'want');
      for (const [mark, count, name] of [['◂', any('early'), 'early'], ['▸', any('late'), 'late'], ['○', any('missing'), 'missed'], ['×', played.filter(press => press.note === null).length, 'extra']] as const) {
        if (count) item(mark, `${count} ${name}`);
      }
    }
    return list;
  }

  return {
    node,
    draw,
    /** Light one beat of the ruler. `pulse` counts through the passage; null clears it. */
    beat(pulse: number | null) {
      const all = beats.flat();
      all.forEach((mark, i) => mark.classList.toggle('is-lit', i === pulse));
    },
    /** Move the playhead, or hide it with null. */
    playhead(share: number | null) {
      const measure = share === null ? null : measures[Math.min(measures.length - 1, Math.floor(share * measures.length))]!;
      for (const { line, measures: own, x } of heads) {
        const here = share !== null && measure !== null && share < 1 && own.includes(measure);
        line.style.display = here ? '' : 'none';
        if (here) for (const side of ['x1', 'x2']) line.setAttribute(side, String(x(share)));
      }
    },
  };
}
