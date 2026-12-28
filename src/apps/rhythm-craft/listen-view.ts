/** The rolled-up blueprint of Listen First, and the gold that marks what a student found by ear. */
import { add, compare, fraction } from '../../music/fraction.ts';
import { button, el } from '../../shared/ui/components.ts';
import {
  BAR_GAP, BLUEPRINT_HEIGHT, BLUEPRINT_LEFT, MEASURE_SPAN, TOTAL_WIDTH, measureStartX, xForMeasureFraction,
} from './blueprint.ts';
import { noteWorth, type Disclosure, type EarPart } from './listen.ts';
import { pitchScale } from './melody-blueprint.ts';
import type { CraftPuzzle } from './model.ts';
import { renderMaterialIcon } from './rewards.ts';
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
  const times = el('strong');
  worth.append(renderMaterialIcon('structure'), times);
  const grip = el('div', 'rc-roll-grip');
  grip.append(reveal, worth);
  label.append(grip);
  const paper = el('div', 'rc-roll-paper');
  node.append(rollEnd(), paper, rollEnd(), label);
  return {
    node,
    reveal,
    update(stage: Disclosure, melodic: boolean) {
      node.dataset.stage = stage;
      reveal.textContent = !melodic ? 'Reveal blueprint' : stage === 'sound' ? 'Reveal rhythm' : 'Reveal melody';
      const amount = noteWorth(stage, melodic);
      times.textContent = `×${amount}`;
      worth.title = `A note you work out by ear is worth ${amount} Structure`;
      worth.setAttribute('role', 'img');
      worth.setAttribute('aria-label', worth.title);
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
