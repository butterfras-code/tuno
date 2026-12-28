/** The rolled-up blueprint of Listen First, and the gold that marks what a student found by ear. */
import { add, compare, fraction } from '../../music/fraction.ts';
import { button, el } from '../../shared/ui/components.ts';
import {
  BAR_GAP, BLUEPRINT_HEIGHT, BLUEPRINT_LEFT, MEASURE_SPAN, TOTAL_WIDTH, measureStartX, xForMeasureFraction,
} from './blueprint.ts';
import { countParts, type Disclosure, type EarPart } from './listen.ts';
import { pitchScale } from './melody-blueprint.ts';
import type { CraftPuzzle, MaterialCounts } from './model.ts';
import { materialCatalog, renderMaterialIcon } from './rewards.ts';
import { totalMaterialCount } from './sharing.ts';
import { svgEl } from './staff.ts';

/** The drafting sheet before anything is drawn on it. It holds the measures and beats, which the beat ruler shows too,
 * and nothing that depends on the puzzle's notes. */
export function renderBlankSheet(puzzle: CraftPuzzle, extra: number, roomy: boolean): SVGSVGElement {
  const top = 20;
  const bottom = puzzle.melody ? pitchScale(puzzle.melody, roomy).bottom : BLUEPRINT_HEIGHT - 18;
  const height = puzzle.melody ? bottom + 10 : BLUEPRINT_HEIGHT;
  const svg = svgEl('svg', {
    viewBox: `${-extra} 0 ${TOTAL_WIDTH + extra} ${height}`, class: 'rc-blueprint-svg rc-blank-sheet',
    role: 'img', 'aria-label': `The blueprint is rolled up. Two measures of ${puzzle.meter}. Play the target to hear them.`,
  });
  puzzle.score.measures.forEach(({ meter: [count, value] }, m) => {
    const bar = fraction(count, value);
    svg.append(svgEl('rect', { x: measureStartX(m), y: top, width: MEASURE_SPAN, height: bottom - top, rx: 4, class: 'rc-bp-measure-box' }));
    const title = svgEl('text', { x: measureStartX(m) + 4, y: 14, class: 'rc-bp-measure-label' });
    title.textContent = `Measure ${m + 1}`;
    svg.append(title);
    const beat = fraction(1, puzzle.meter === '6/8' ? 8 : 4);
    for (let at = beat; compare(at, bar) < 0; at = add(at, beat)) {
      const x = xForMeasureFraction(m, at, bar);
      svg.append(svgEl('line', { x1: x, x2: x, y1: top, y2: bottom, class: 'rc-bp-beat-line' }));
    }
  });
  const barline = BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2;
  svg.append(svgEl('line', { x1: barline, x2: barline, y1: top - 4, y2: bottom + 4, class: 'rc-bp-barline' }));
  return svg;
}

/** Keeps the panel one height at every stage, so opening a layer never moves the student's work. */
export function sheetSizer(puzzle: CraftPuzzle, extra: number, roomy: boolean): HTMLElement {
  const sizer = el('div', 'rc-sheet-sizer');
  sizer.setAttribute('aria-hidden', 'true');
  // The taller of the two: the rhythm with the roll under it, or the whole melody.
  const rhythm = el('div', 'rc-sized-rhythm');
  const melody = el('div');
  rhythm.style.setProperty('--sheet', `${TOTAL_WIDTH + extra} / 130`);
  if (puzzle.melody) melody.style.aspectRatio = `${TOTAL_WIDTH + extra} / ${pitchScale(puzzle.melody, roomy).bottom + 10}`;
  sizer.append(rhythm, melody);
  return sizer;
}

const coil = [
  '...kkkk...',
  '..kllllk..',
  '.kllmmmlk.',
  '.klmkkkmk.',
  'klmkllkmsk',
  'klmklmkmsk',
  'klmkkmkmsk',
  'klmmmmkmsk',
  'kllkkkkmsk',
  'klllmmmmsk',
  '.kllmmmsk.',
  '.kmmmmssk.',
  '..kssssk..',
  '...kkkk...',
];
function rollEnd(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 10 14', 'shape-rendering': 'crispEdges', 'aria-hidden': 'true', class: 'rc-roll-end' });
  coil.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel !== '.') svg.append(svgEl('rect', { x, y, width: 1.02, height: 1.02, 'data-tone': pixel }));
  }));
  return svg;
}

/** A roll of blueprint paper held shut by a paper label. The label is the button that opens the next layer. */
export function createBlueprintRoll(onReveal: () => void) {
  const node = el('div', 'rc-roll');
  const label = el('div', 'rc-roll-label');
  const reveal = button('Reveal rhythm', onReveal);
  reveal.classList.replace('control', 'rc-reveal');
  const worth = el('span', 'rc-roll-worth');
  const grip = el('div', 'rc-roll-grip');
  grip.append(reveal, worth);
  label.append(grip);
  const paper = el('div', 'rc-roll-paper');
  node.append(rollEnd(), paper, rollEnd(), label);
  return {
    node,
    reveal,
    /** `rewarding` is false once this layer has been open: rolling it back up is for practice. */
    update(stage: Disclosure, melodic: boolean, rewarding: boolean) {
      node.dataset.stage = stage;
      reveal.textContent = !melodic ? 'Reveal blueprint' : stage === 'sound' ? 'Reveal rhythm' : 'Reveal melody';
      worth.textContent = rewarding ? 'Earn extra by ear' : 'Practice by ear';
    },
  };
}

/** Rays with an open middle, so the notehead stays in sight. */
const spark = ['....o....', '....o....', '.o.....o.', '.........', 'oo.....oo', '.........', '.o.....o.', '....o....', '....o....'];
function pixelSpark(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 9 9', 'shape-rendering': 'crispEdges', class: 'rc-found-spark' });
  spark.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel !== '.') svg.append(svgEl('rect', { x, y, width: 1.02, height: 1.02 }));
  }));
  return svg;
}

export interface FoundMark { readonly kinds: ReadonlySet<EarPart['kind']>; readonly order: number }
/** Which of the student's pieces to light, left to right in the order they are heard. */
export function foundMarks(parts: readonly EarPart[], inOrder: readonly string[]): ReadonlyMap<string, FoundMark> {
  const marks = new Map<string, FoundMark>();
  const lit = inOrder.filter(id => parts.some(part => part.eventIds.includes(id)));
  lit.forEach((id, order) => {
    const mine = parts.filter(part => part.eventIds.includes(id));
    marks.set(id, { kinds: new Set(mine.map(part => part.kind)), order });
  });
  return marks;
}

/** A gold line under a rhythm, a spark around a pitch and a gem by a mark, so a half-right note is never shown as finished.
 * `head` is the notehead's place in the piece, from 0 to 1. `age` keeps the motion going when the staff is redrawn. */
export function renderFound(mark: FoundMark, head: { readonly x: number; readonly y: number }, age: number): HTMLElement {
  const node = el('div', 'rc-found');
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--at', `${mark.order * 70 - age}ms`);
  node.style.setProperty('--head-x', `${head.x * 100}%`);
  node.style.setProperty('--head-y', `${head.y * 100}%`);
  if (mark.kinds.has('rhythm')) node.append(el('i', 'rc-found-line'));
  if (mark.kinds.has('pitch')) node.append(pixelSpark());
  if (mark.kinds.has('mark')) {
    const gem = renderMaterialIcon('decor');
    gem.classList.add('rc-found-gem');
    node.append(gem);
  }
  return node;
}

/** What is known to be right about one of the student's pieces. */
export interface RightMark { readonly rhythm: boolean; readonly pitch: boolean; readonly given: boolean; readonly dynamic: boolean; readonly articulation: boolean;
  /** Part of one longer sound or silence with the piece before or after it. */
  readonly fromBefore: boolean; readonly intoNext: boolean }
export function rightMarks(parts: readonly EarPart[]): ReadonlyMap<string, RightMark> {
  const marks = new Map<string, RightMark>();
  for (const part of parts) part.eventIds.forEach((id, i) => {
    const now = marks.get(id) ?? { rhythm: false, pitch: false, given: false, dynamic: false, articulation: false, fromBefore: i > 0, intoNext: i < part.eventIds.length - 1 };
    marks.set(id, {
      ...now,
      ...(part.kind === 'rhythm' ? { rhythm: true } : part.kind === 'pitch' ? (part.given ? { given: true } : { pitch: true })
        : part.key.startsWith('dynamic') ? { dynamic: true } : { articulation: true }),
    });
  });
  return marks;
}
export function describeMark(mark: RightMark | undefined): string {
  if (!mark) return '';
  const said = [mark.rhythm && 'rhythm is right', mark.pitch && 'pitch is right', mark.given && 'pitch is given',
    mark.dynamic && 'dynamic is right', mark.articulation && 'articulation is right'].filter(Boolean);
  return said.length ? `, ${said.join(', ')}` : '';
}

interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** The quiet gold that stays: a bar as long as the rhythm, a diamond under the pitch and a frame around a mark. They sit
 * below and beside the notation, never on it, and each has its own shape, so color is not needed to read them. */
export function renderRight(mark: RightMark, headX: number, boxes: { readonly dynamic?: Box | undefined; readonly articulation?: Box | undefined }): HTMLElement {
  const node = el('div', 'rc-right');
  node.setAttribute('aria-hidden', 'true');
  node.style.setProperty('--head-x', `${headX * 100}%`);
  if (mark.rhythm) node.append(el('i', `rc-right-bar${mark.fromBefore ? ' from-before' : ''}${mark.intoNext ? ' into-next' : ''}`));
  if ((mark.pitch || mark.given) && !mark.fromBefore) node.append(el('i', `rc-right-gem${mark.pitch ? '' : ' is-given'}`));
  for (const kind of ['dynamic', 'articulation'] as const) {
    const box = mark[kind] && boxes[kind];
    if (!box) continue;
    const frame = el('i', 'rc-right-frame');
    Object.assign(frame.style, { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` });
    node.append(frame);
  }
  return node;
}

const glyph = (name: string) => { const node = el('i', `rc-right-glyph ${name}`); node.setAttribute('aria-hidden', 'true'); return node; };
/** What the gold means, for the Blueprint Key. */
export function renderGoldKey(melodic: boolean): HTMLElement {
  const section = el('section', 'rc-gold-key');
  const row = (name: string, title: string, text: string) => {
    const item = el('div', 'rc-gold-key-row');
    const words = el('p');
    words.append(el('strong', '', title), ` ${text}`);
    item.append(glyph(name), words);
    return item;
  };
  section.append(el('h3', '', 'Gold marks'), el('p', '', 'After you Submit, gold shows what is right. Change a note and its gold goes away until the next Submit.'),
    row('rc-right-bar', 'Bar', 'The note or rest starts in the right place and lasts the right time.'));
  if (melodic) {
    section.append(row('rc-right-gem', 'Diamond', 'The pitch is right.'), row('rc-right-gem is-given', 'Open diamond', 'This pitch was given to you at the start.'));
  }
  section.append(row('rc-right-frame', 'Frame', 'The dynamic or articulation is right.'));
  return section;
}

export interface ListenReport {
  /** Right in the construction that was checked, without the given pitch. */
  readonly right: readonly EarPart[];
  /** Paid by this check, and how much of it was for listening. */
  readonly gained: MaterialCounts;
  readonly gainedByEar: number;
  /** Paid by this puzzle so far. */
  readonly total: number;
  readonly next: string;
  readonly help?: string | undefined;
}
/** One steady row under the staff that answers three questions: what is right, what it earned and what to try. It stays
 * until the next check, whatever is selected or played in the meantime. */
export function createListenReport(compare: HTMLElement) {
  const node = el('section', 'rc-report');
  node.setAttribute('aria-label', 'Your last Submit');
  const cells = el('div', 'rc-report-cells');
  node.append(cells, compare);
  const cell = (name: string, title: string, ...content: (Node | string)[]) => {
    const item = el('div', `rc-report-cell rc-report-${name}`), body = el('p', 'rc-report-body');
    body.append(...content);
    item.append(el('h3', '', title), body);
    return item;
  };
  const counted = (name: string, count: number, one: string, many: string) => {
    if (!count) return [];
    const item = el('span', 'rc-report-count');
    item.append(glyph(name), `${count} ${count === 1 ? one : many}`);
    return [item];
  };
  return {
    node,
    update(report: ListenReport | null, melodic: boolean) {
      node.dataset.state = report ? 'checked' : 'ready';
      if (!report) {
        const legend = (name: string, text: string) => { const item = el('span', 'rc-report-count'); item.append(glyph(name), text); return item; };
        cells.replaceChildren(cell('ready', 'Submit anytime. Gold means right:', legend('rc-right-bar', 'rhythm'), ...(melodic ? [legend('rc-right-gem', 'pitch')] : [])));
        return;
      }
      const { right, gained, gainedByEar, total, next, help } = report, fresh = totalMaterialCount(gained);
      const counts = [
        ...counted('rc-right-bar', countParts(right, 'rhythm'), 'rhythm', 'rhythms'),
        ...counted('rc-right-gem', countParts(right, 'pitch'), 'pitch', 'pitches'),
        ...counted('rc-right-frame', countParts(right, 'mark'), 'mark', 'marks'),
      ];
      const items: HTMLElement[] = [];
      if (counts.length) items.push(cell('right', 'You got right', ...counts));
      if (total) {
        const each = materialCatalog.filter(({ id }) => gained[id]).map(({ id, label }) => {
          const item = el('span', 'rc-report-count');
          const amount = el('span', '', `+${gained[id]}`);
          item.title = label;
          item.append(renderMaterialIcon(id), amount, el('span', 'sr-only', label));
          return item;
        });
        const line = gainedByEar ? `${gainedByEar} extra by ear` : '';
        const earned = cell('earned', fresh ? 'You earned' : 'Earned so far', ...(fresh ? each : [el('span', 'rc-report-count', `${total} materials`)]));
        const sum = fresh && total > fresh ? `${total} so far` : '';
        if (line || sum) earned.append(el('p', 'rc-report-note', [line, sum].filter(Boolean).join(' · ')));
        items.push(earned);
      }
      const step = cell('next', 'Try next', next);
      if (help) step.append(el('p', 'rc-report-note', help));
      items.push(step);
      cells.replaceChildren(...items);
    },
  };
}
