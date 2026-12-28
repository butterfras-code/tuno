/** The five-line workbench of melodic mode. It shares the blueprint's time axis and uses the suite's clef, signature
 * and accidental drawings. One layout decides every position, so the marks, hit areas and engraving always agree. */
import { compare } from '../../music/fraction.ts';
import { accidentalGlyph, clefGlyph, printedSignature, signRoom } from '../tunotes/ui/staff.ts';
import { ledgerPositions, staffPosition, type Alteration, type SpelledPitch } from '../tunotes/domain/notation.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import { BAR_GAP, BLUEPRINT_LEFT, MEASURE_SPAN, TOTAL_WIDTH } from './blueprint.ts';
import { firstAttack, placedSigns } from './melody.ts';
import type { CraftPuzzle, PlacedEvent, WorkspaceState } from './model.ts';
import {
  eventSpanX,
  groupBeamRuns,
  noteheadX,
  renderPlacedRest,
  svgEl,
  type EventMarksGeometry,
  type TieGeometry,
} from './staff.ts';
import { adjacentTiePairs } from './workspace-state.ts';

/** One staff step. A staff space is two. */
export const STEP = 7;
/** The suite draws ten units to a step, with the bottom line at 140. */
const GLYPH = STEP / 10;
const SIGN_STEP = 14;
const STEM = 47;
const SHORT_STEM = 36;
const HEAD_X = 7.4;
const BEAM = 6.4;

/** Extra width left of the shared time axis, for a key signature. The blueprint and beat ruler add the same amount. */
export function gutterFor(puzzle: CraftPuzzle): number {
  const melody = puzzle.melody;
  if (!melody) return 0;
  const { width } = printedSignature(melody.range.key, melody.clef, melody.range.showSignature, SIGN_STEP);
  return width ? Math.ceil(width * GLYPH) + 6 : 0;
}

/** Room for every enabled note with its stem and marks, so the staff never jumps while notes move. */
export function staffFrame(puzzle: CraftPuzzle): { readonly height: number; readonly bottomLine: number; readonly dynamicY: number } {
  const { pool, clef } = puzzle.melody!;
  const places = pool.map(pitch => staffPosition(pitch, clef));
  const low = Math.min(...places), high = Math.max(...places);
  const top = Math.max(10, high + 2.5, Math.min(high, 4 + Math.max(0, 4 - low)) + 6.2);
  const bottom = Math.min(-2.5, low - 3, Math.max(low, 4 - Math.max(0, high - 4)) - 6.2);
  const bottomLine = 4 + top * STEP;
  const floor = bottomLine - bottom * STEP;
  const dynamics = puzzle.config.elements.dynamics;
  return { height: Math.ceil(floor + (dynamics ? 22 : 4)), bottomLine, dynamicY: floor + 9 };
}

interface PlacedNoteLayout {
  readonly event: PlacedEvent;
  readonly x: number;
  readonly y: number;
  readonly position: number;
  readonly sign?: Alteration;
  up: boolean;
  tip: number;
  beamed: boolean;
}
interface Beam { readonly notes: readonly PlacedNoteLayout[]; readonly up: boolean; readonly at: (x: number) => number }

export interface MelodicStaff {
  readonly height: number;
  readonly noteheadX: (event: PlacedEvent) => number;
  readonly markGeometry: (event: PlacedEvent) => EventMarksGeometry;
  readonly tieGeometry: (from: PlacedEvent, to: PlacedEvent) => TieGeometry;
  /** Center of a notehead, for the selection ring and the focus outline. */
  readonly noteCenter: (id: string) => { readonly x: number; readonly y: number } | undefined;
  readonly svg: SVGSVGElement;
}

const stemX = (note: PlacedNoteLayout) => note.x + (note.up ? HEAD_X - 0.8 : 0.8 - HEAD_X);

function layoutNotes(puzzle: CraftPuzzle, workspace: WorkspaceState, bottomLine: number) {
  const clef = puzzle.melody!.clef;
  const signs = placedSigns(puzzle, workspace);
  const y = (position: number) => bottomLine - position * STEP;
  const notes = new Map<string, PlacedNoteLayout>();
  for (const event of workspace.events) {
    if (event.kind !== 'note' || !event.pitch) continue;
    const position = staffPosition(event.pitch, clef);
    const sign = signs.get(event.id);
    const { rawX } = eventSpanX(puzzle, event);
    const up = position < 4;
    // A sign needs clear room after the note before it, so a short note with one sits a little later in its slot.
    const x = Math.max(noteheadX(puzzle, event), sign === undefined ? 0 : rawX + 17 + signRoom(sign) * GLYPH);
    const reach = up ? Math.max(position + STEM / STEP, 4) : Math.min(position - STEM / STEP, 4);
    notes.set(event.id, { event, x, y: y(position), position, ...(sign === undefined ? {} : { sign }), up, tip: y(reach), beamed: false });
  }
  const beams: Beam[] = [];
  for (let measure = 0; measure < puzzle.score.measures.length; measure++) {
    const placed = workspace.events.filter(e => e.measure === measure).sort((a, b) => compare(a.start, b.start));
    for (const run of groupBeamRuns(placed, meterPolicy(puzzle.meter).pulse)) {
      const members = run.map(event => notes.get(event.id)).filter(note => note !== undefined);
      if (members.length < 2) continue;
      const lowest = Math.min(...members.map(n => n.position)), highest = Math.max(...members.map(n => n.position));
      const up = highest - 4 < 4 - lowest;
      for (const note of members) { note.up = up; note.beamed = true; }
      const first = members[0]!, last = members.at(-1)!;
      const x1 = stemX(first), x2 = stemX(last);
      const slope = Math.max(-STEP * 1.5, Math.min(STEP * 1.5, (last.y - first.y) * 0.45)) / (x2 - x1);
      const toward = up ? -1 : 1;
      const need = members.some(n => n.event.type === '16th') ? SHORT_STEM + 7 : SHORT_STEM;
      // Slide the beam out until the closest notehead has a full stem.
      const offsets = members.map(n => n.y + toward * need - slope * (stemX(n) - x1));
      const base = up ? Math.min(...offsets, y(4)) : Math.max(...offsets, y(4));
      const at = (x: number) => base + slope * (x - x1);
      for (const note of members) note.tip = at(stemX(note));
      beams.push({ notes: members, up, at });
    }
  }
  return { notes, beams, y };
}

function appendHead(group: SVGGElement, note: PlacedNoteLayout): void {
  const whole = note.event.type === 'whole', hollow = whole || note.event.type === 'half';
  group.append(svgEl('ellipse', {
    cx: note.x, cy: note.y,
    rx: whole ? 9.6 : hollow ? 7 : 7.8, ry: whole ? 6 : hollow ? 4.9 : 5.8,
    ...(whole ? {} : { transform: `rotate(-20 ${note.x} ${note.y})` }),
    fill: hollow ? 'var(--music-paper)' : 'currentColor',
    stroke: 'currentColor', 'stroke-width': whole ? 2.8 : hollow ? 2.3 : 0.6,
    class: 'rc-staff-notehead',
  }));
}

function appendFlags(group: SVGGElement, note: PlacedNoteLayout): void {
  const sx = stemX(note), way = note.up ? 1 : -1;
  for (let level = 0; level < (note.event.type === '16th' ? 2 : 1); level++) {
    const y = note.tip + way * level * 9;
    group.append(svgEl('path', {
      d: `M ${sx} ${y} c 1.4 ${way * 9} 15 ${way * 10} 8.6 ${way * 24} c 1.8 ${way * -9} -6.4 ${way * -9.4} -8.6 ${way * -11.4} Z`,
      fill: 'currentColor', 'data-flag': level + 1,
    }));
  }
}

function beamPath(x1: number, x2: number, at: (x: number) => number, inward: number, thickness: number): string {
  return `M ${x1} ${at(x1)} L ${x2} ${at(x2)} v ${inward * thickness} L ${x1} ${at(x1) + inward * thickness} Z`;
}

export function startHead(x: number, y: number): SVGElement {
  return svgEl('ellipse', { cx: x, cy: y, rx: 7.8, ry: 5.8, transform: `rotate(-20 ${x} ${y})`, class: 'rc-staff-start-head' });
}
/** Where the melody starts: a dashed notehead on the first pitch. It is the same for every note value, with no stem,
 * flag or fill, so the length stays the student's to find. */
function startMark(puzzle: CraftPuzzle, y: (position: number) => number): SVGGElement | undefined {
  const melody = puzzle.melody!, first = firstAttack(puzzle);
  if (!first) return;
  const pitch = melody.pitches[first.source.id]!, position = staffPosition(pitch, melody.clef);
  const event: PlacedEvent = { id: 'start', measure: first.measure, start: first.localStart, kind: 'note', type: 'quarter', dots: 0, pitch };
  const x = noteheadX(puzzle, event), sign = placedSigns(puzzle, { events: [event], ties: [], nextId: 1 }).get('start');
  const group = svgEl('g', { class: 'rc-staff-start', 'data-position': position });
  for (const ledger of ledgerPositions(position)) {
    group.append(svgEl('line', { x1: x - 14, x2: x + 14, y1: y(ledger), y2: y(ledger), class: 'rc-staff-ledger' }));
  }
  if (sign !== undefined) {
    const glyph = accidentalGlyph(sign, 0, 0, 'rc-staff-accidental');
    glyph.setAttribute('transform', `translate(${x - 16.5} ${y(position)}) scale(${GLYPH})`);
    group.append(glyph);
  }
  group.append(startHead(x, y(position)));
  return group;
}

export function melodicStaff(
  puzzle: CraftPuzzle, workspace: WorkspaceState, activeIds: ReadonlySet<string> = new Set(), showStart = false,
): MelodicStaff {
  const { clef, range } = puzzle.melody!;
  const { height, bottomLine, dynamicY } = staffFrame(puzzle);
  const extra = gutterFor(puzzle);
  const { notes, beams, y } = layoutNotes(puzzle, workspace, bottomLine);
  const tied = new Set(workspace.ties.flatMap(tie => [tie.fromId, tie.toId]));

  const headX = (event: PlacedEvent) => notes.get(event.id)?.x ?? noteheadX(puzzle, event);

  function markGeometry(event: PlacedEvent): EventMarksGeometry {
    const note = notes.get(event.id);
    if (!note) return {};
    const away = note.up ? 1 : -1;
    // Staccato takes the next free space; an accent and any mark on a tied note clear the tie.
    const onLine = note.position % 2 === 0;
    const clear = tied.has(event.id) ? 10 : 0;
    const articulationY = event.articulation === 'accent'
      ? note.y + away * (17 + clear)
      : note.y + away * ((onLine ? 1.5 : 2) * STEP + 2 + clear);
    return {
      ...(event.dots ? { dot: { x: note.x + 14.5, y: note.y - (onLine ? STEP : 0), w: 20, h: 22 } } : {}),
      ...(event.articulation ? { articulation: { x: note.x, y: articulationY, w: event.articulation === 'accent' ? 26 : 22, h: 18 } } : {}),
      ...(event.dynamic ? { dynamic: { x: note.x, y: dynamicY, w: 32, h: 20 } } : {}),
    };
  }

  function tieGeometry(from: PlacedEvent, to: PlacedEvent): TieGeometry {
    const start = notes.get(from.id), away = start?.up === false ? -1 : 1;
    const x1 = headX(from) + 4, x2 = headX(to) - 4;
    const lineY = (start?.y ?? y(4)) + away * 9;
    const length = Math.max(12, x2 - x1);
    const depth = Math.max(7, Math.min(12, length * 0.11));
    const c1 = x1 + length * 0.24, c2 = x2 - length * 0.24;
    const outer = lineY + away * depth, inner = lineY + away * (depth - 2.5);
    return {
      x1, x2, y: lineY, depth, midX: (x1 + x2) / 2, bellyY: lineY + away * (depth - 1),
      hitW: Math.max(28, Math.min(88, length * 0.6)), hitH: 18,
      pathD: `M ${x1} ${lineY} C ${c1} ${outer} ${c2} ${outer} ${x2} ${lineY} C ${c2} ${inner} ${c1} ${inner} ${x1} ${lineY} Z`,
    };
  }

  const svg = svgEl('svg', {
    viewBox: `${-extra} 0 ${TOTAL_WIDTH + extra} ${height}`,
    class: 'rc-notation-svg rc-melody-staff',
    'aria-hidden': 'true',
    focusable: 'false',
    'data-music': 'staff',
  });
  const right = BLUEPRINT_LEFT + MEASURE_SPAN * 2 + BAR_GAP;
  const left = 2 - extra;
  for (let line = 0; line <= 8; line += 2) {
    svg.append(svgEl('line', { x1: left, x2: right + 8, y1: y(line), y2: y(line), class: 'rc-staff-line' }));
  }
  // Clef, signature and meter, then music from the first beat.
  svg.append(clefGlyph(clef, `translate(${left - 27} ${bottomLine - 140 * GLYPH}) scale(${GLYPH})`));
  const signature = printedSignature(range.key, clef, range.showSignature, SIGN_STEP);
  for (const sign of signature.signs) {
    const at = left + 41 + sign.x * GLYPH;
    const glyph = accidentalGlyph(sign.value, 0, 0, 'key-accidental');
    glyph.setAttribute('transform', `translate(${at} ${y(sign.position)}) scale(${GLYPH})`);
    svg.append(glyph);
  }
  (puzzle.score.measures[0]?.meter ?? [4, 4]).forEach((digit, i) => {
    const text = svgEl('text', { x: BLUEPRINT_LEFT - 13, y: y(i === 0 ? 4 : 0), 'text-anchor': 'middle', class: 'rc-melody-meter' });
    text.textContent = String(digit);
    svg.append(text);
  });
  const barline = (x: number, width: number) =>
    svgEl('line', { x1: x, x2: x, y1: y(8) - 0.8, y2: y(0) + 0.8, 'stroke-width': width, class: 'rc-staff-barline' });
  svg.append(barline(BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2, 2), barline(right, 1.6), barline(right + 6, 4));

  const start = showStart ? startMark(puzzle, y) : undefined;
  if (start) svg.append(start);

  for (const event of workspace.events) {
    if (event.kind !== 'rest') continue;
    const group = svgEl('g', { class: `rc-staff-event${activeIds.has(event.id) ? ' is-active' : ''}`, 'data-event-id': event.id, 'data-kind': 'rest', 'data-value': event.type });
    group.append(renderPlacedRest(noteheadX(puzzle, event), event.type, y(event.type === 'whole' ? 6 : 4), event.type === 'quarter' ? 0.8 : 0.74));
    svg.append(group);
  }

  for (const note of notes.values()) {
    const { event, x } = note;
    const group = svgEl('g', {
      class: `rc-staff-event${activeIds.has(event.id) ? ' is-active' : ''}`,
      'data-event-id': event.id, 'data-kind': 'note', 'data-value': event.type, 'data-position': note.position,
      ...(note.sign === undefined ? {} : { 'data-sign': note.sign }),
    });
    for (const ledger of ledgerPositions(note.position)) {
      group.append(svgEl('line', { x1: x - 14, x2: x + 14, y1: y(ledger), y2: y(ledger), class: 'rc-staff-ledger' }));
    }
    if (note.sign !== undefined) {
      const glyph = accidentalGlyph(note.sign, 0, 0, 'rc-staff-accidental');
      glyph.setAttribute('transform', `translate(${x - 16.5} ${note.y}) scale(${GLYPH})`);
      group.append(glyph);
    }
    if (event.type !== 'whole') {
      group.append(svgEl('line', {
        x1: stemX(note), x2: stemX(note), y1: note.y + (note.up ? -2 : 2), y2: note.tip,
        stroke: 'currentColor', 'stroke-width': 1.9, class: 'rc-staff-stem',
      }));
      if (!note.beamed && (event.type === 'eighth' || event.type === '16th')) appendFlags(group, note);
    }
    appendHead(group, note);
    const marks = markGeometry(event);
    if (marks.dot) group.append(svgEl('circle', { cx: marks.dot.x, cy: marks.dot.y, r: 2.6, fill: 'currentColor', class: 'rc-staff-dot', 'data-staff-mark': 'dot' }));
    if (marks.articulation) {
      const { x: ax, y: ay } = marks.articulation;
      group.append(event.articulation === 'accent'
        ? svgEl('path', { d: `M ${ax - 7} ${ay - 4} L ${ax + 7} ${ay} L ${ax - 7} ${ay + 4}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'rc-staff-art', 'data-staff-mark': 'accent' })
        : svgEl('circle', { cx: ax, cy: ay, r: 2.5, fill: 'currentColor', class: 'rc-staff-art', 'data-staff-mark': 'staccato' }));
    }
    if (marks.dynamic && event.dynamic) {
      const text = svgEl('text', { x: marks.dynamic.x, y: marks.dynamic.y, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'rc-staff-dyn', 'data-staff-mark': 'dynamic' });
      text.textContent = event.dynamic;
      group.append(text);
    }
    svg.append(group);
  }

  for (const { notes: members, up, at } of beams) {
    const inward = up ? 1 : -1;
    const draw = (x1: number, x2: number, level: number, kind: string) => svg.append(svgEl('path', {
      d: beamPath(x1, x2, x => at(x) + inward * level * 9.4, inward, BEAM), fill: 'currentColor', 'data-beam': kind,
    }));
    draw(stemX(members[0]!) - 0.9, stemX(members.at(-1)!) + 0.9, 0, 'true');
    members.forEach((note, i) => {
      if (note.event.type !== '16th') return;
      const next = members[i + 1];
      if (next?.event.type === '16th') draw(stemX(note) - 0.9, stemX(next) + 0.9, 1, 'secondary');
      else if (members[i - 1]?.event.type !== '16th') {
        const back = i === members.length - 1;
        draw(stemX(note) + (back ? -12 : -0.9), stemX(note) + (back ? 0.9 : 12), 1, 'partial');
      }
    });
  }

  for (const pair of adjacentTiePairs(workspace, puzzle)) {
    if (!pair.alreadyTied) continue;
    svg.append(svgEl('path', { d: tieGeometry(pair.from, pair.to).pathD, fill: 'currentColor', class: 'rc-staff-tie', 'data-staff-mark': 'tie' }));
  }

  return {
    height, noteheadX: headX, markGeometry, tieGeometry, svg,
    noteCenter: id => { const note = notes.get(id); return note && { x: note.x, y: note.y }; },
  };
}

/** Height on the staff, in staff steps from the bottom line, for a y position in the drawing's own units. */
export function positionAt(puzzle: CraftPuzzle, y: number): number {
  return (staffFrame(puzzle).bottomLine - y) / STEP;
}
export function pitchY(puzzle: CraftPuzzle, pitch: SpelledPitch): number {
  return staffFrame(puzzle).bottomLine - staffPosition(pitch, puzzle.melody!.clef) * STEP;
}
