/** The melodic blueprint. Length stays rhythm. Height becomes pitch, by real distance in half steps:
 * a half step is one unit and every block is two units tall, so half steps overlap by half, whole steps meet edge to
 * edge, and wider intervals leave a gap. Loudness moves from height to shade plus a small meter. */
import { add, compare, divide, fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import { el } from '../../shared/ui/components.ts';
import { chromatic, pitchLabel, spelling, spokenPitch, type SpelledPitch } from '../tunotes/domain/notation.ts';
import {
  BAR_GAP,
  BLUEPRINT_LEFT,
  MEASURE_SPAN,
  TOTAL_WIDTH,
  drawStaccato,
  measureStartX,
  renderBlueprintKey,
  tieFastener,
  widthForFraction,
  xForMeasureFraction,
} from './blueprint.ts';
import { isHome, isTonic, type CraftMelody } from './melody.ts';
import { dynamicLevels, formatBeatPosition, type CraftPuzzle, type DynamicMark } from './model.ts';
import { startHead } from './melody-staff.ts';
import { svgEl } from './staff.ts';
import type { ValidationResult } from './validator.ts';

const TRACK_TOP = 20;
/** Clear space above the highest block and below the lowest. */
const TRACK_PAD = 5;
const IDEAL_TRACK = 128;
const MIN_UNIT = 5.2;
const MAX_UNIT = 10.5;
/** A large display has height to spare, so every interval grows by the same amount. */
const ROOMY = 1.35;
export const BLOCK_SEMITONES = 2;

export interface PitchScale {
  /** Drawing units for one half step. */
  readonly unit: number;
  readonly top: number;
  readonly bottom: number;
  /** Middle of the block for a written chromatic number. */
  readonly center: (sound: number) => number;
}

/** One scale for the whole range, so the same interval looks the same in every measure and every puzzle.
 * A wide range makes a taller blueprint once a half step would drop below MIN_UNIT. It never compresses unevenly. */
export function pitchScale(melody: Pick<CraftMelody, 'pool'>, roomy = false): PitchScale {
  const sounds = melody.pool.map(chromatic);
  const low = Math.min(...sounds), span = Math.max(...sounds) - low;
  const unit = Math.max(MIN_UNIT, Math.min(MAX_UNIT, IDEAL_TRACK / (span + BLOCK_SEMITONES))) * (roomy ? ROOMY : 1);
  const used = (span + BLOCK_SEMITONES) * unit;
  const height = Math.max(64, used + TRACK_PAD * 2);
  const bottom = TRACK_TOP + height;
  const base = bottom - (height - used) / 2 - (BLOCK_SEMITONES / 2) * unit;
  return { unit, top: TRACK_TOP, bottom, center: sound => base - (sound - low) * unit };
}

/** Letter names are enough while height tells octaves apart. A wider range adds the octave. */
export function blockLabel(melody: Pick<CraftMelody, 'pool'>, pitch: SpelledPitch): string {
  const sounds = melody.pool.map(chromatic);
  return Math.max(...sounds) - Math.min(...sounds) <= 12 ? spelling(pitch) : pitchLabel(pitch);
}

/** Four rising bars, filled to the written level. It appears only where the blueprint marks a change. */
function volumeMeter(x: number, middle: number, mark: DynamicMark): SVGGElement {
  const level = dynamicLevels.indexOf(mark) + 1;
  const meter = svgEl('g', { class: 'rc-bp-volume', 'data-volume': mark });
  meter.append(svgEl('rect', { x, y: middle - 6.5, width: 18, height: 13, rx: 2.5, class: 'rc-bp-volume-plate' }));
  for (let bar = 0; bar < 4; bar++) {
    const height = 3 + bar * 2.4;
    meter.append(svgEl('rect', {
      x: x + 2.4 + bar * 3.5, y: middle + 4.9 - height, width: 2.5, height,
      class: bar < level ? 'rc-bp-volume-on' : 'rc-bp-volume-off',
    }));
  }
  return meter;
}

/** The accent mark itself, in gold, pressed into the front of the block. */
function accentWedge(x: number, y: number, width: number, height: number): SVGPathElement {
  const depth = Math.min(15, width * 0.42);
  return svgEl('path', { d: `M ${x + 1} ${y + 1} L ${x + depth} ${y + height / 2} L ${x + 1} ${y + height - 1} Z`, class: 'rc-bp-accent-wedge' });
}

export interface MelodicBlueprintOptions {
  readonly labels: boolean;
  /** Extra width at the left, shared with the staff. */
  readonly extra: number;
  readonly roomy?: boolean;
}

export function renderMelodicBlueprint(
  puzzle: CraftPuzzle,
  validation: ValidationResult | null | undefined,
  { labels, extra, roomy }: MelodicBlueprintOptions,
): SVGSVGElement {
  const melody = puzzle.melody!;
  const scale = pitchScale(melody, roomy);
  const { unit, top, bottom } = scale;
  const blockHeight = unit * BLOCK_SEMITONES;
  const totalHeight = bottom + 10;
  const right = BLUEPRINT_LEFT + MEASURE_SPAN * 2 + BAR_GAP;
  const svg = svgEl('svg', {
    viewBox: `${-extra} 0 ${TOTAL_WIDTH + extra} ${totalHeight}`,
    class: 'rc-blueprint-svg rc-melody-blueprint',
    role: 'group',
    'aria-label': `Target ${puzzle.meter} melody blueprint across two measures. Higher blocks sound higher.`,
    'data-unit': unit,
  });
  const defs = svgEl('defs', {});
  const hatch = svgEl('pattern', { id: 'rc-rest-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  hatch.append(svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: 'currentColor', 'stroke-width': 1.5, opacity: '0.16' }));
  defs.append(hatch);
  svg.append(defs, svgEl('rect', { x: 1 - extra, y: 1, width: TOTAL_WIDTH + extra - 2, height: totalHeight - 2, rx: 10, class: 'rc-bp-paper' }));

  // A height pole in place of the volume axis. Its notches are the notes in the student's set.
  const poleX = BLUEPRINT_LEFT - 14, labelX = 24, labelY = (top + bottom) / 2;
  const axis = svgEl('text', { x: labelX, y: labelY, transform: `rotate(-90 ${labelX} ${labelY})`, class: 'rc-bp-axis-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
  axis.textContent = 'PITCH';
  svg.append(
    axis,
    svgEl('line', { x1: poleX, x2: poleX, y1: top + 4, y2: bottom, class: 'rc-bp-axis-line' }),
    svgEl('path', { d: `M ${poleX - 4} ${top + 10} L ${poleX} ${top + 4} L ${poleX + 4} ${top + 10}`, fill: 'none', class: 'rc-bp-axis-arrow' }),
  );

  for (let m = 0; m < puzzle.score.measures.length; m++) {
    const [count, value] = puzzle.score.measures[m]!.meter;
    const barLen = fraction(count, value);
    const startX = measureStartX(m);
    svg.append(svgEl('rect', { x: startX, y: top, width: MEASURE_SPAN, height: bottom - top, rx: 4, class: 'rc-bp-measure-box' }));
    const title = svgEl('text', { x: startX + 4, y: 14, class: 'rc-bp-measure-label' });
    title.textContent = `Measure ${m + 1}`;
    svg.append(title);
    for (let pos = puzzle.snapStep; compare(pos, barLen) < 0; pos = add(pos, puzzle.snapStep)) {
      const x = xForMeasureFraction(m, pos, barLen);
      const beat = divide(pos, puzzle.meter === '6/8' ? fraction(1, 8) : fraction(1, 4))[1] === 1;
      svg.append(svgEl('line', { x1: x, x2: x, y1: top, y2: bottom, class: beat ? 'rc-bp-beat-line' : 'rc-bp-sub-line' }));
    }
  }

  // Height guides at the key's own notes, so a student can count up from the lowest one.
  const span = Math.max(...melody.pool.map(chromatic)) - Math.min(...melody.pool.map(chromatic));
  const guided = new Set<number>();
  for (const pitch of melody.pool) {
    const sound = chromatic(pitch), home = isTonic(melody.range, pitch), inKey = isHome(melody.range, pitch);
    const y = scale.center(sound);
    svg.append(svgEl('line', { x1: poleX - (home ? 6 : inKey ? 4 : 2), x2: poleX + (home ? 6 : inKey ? 4 : 2), y1: y, y2: y, class: 'rc-bp-axis-tick rc-bp-pitch-notch' }));
    if (!(home || inKey && span <= 24) || guided.has(sound)) continue;
    guided.add(sound);
    svg.append(svgEl('line', { x1: BLUEPRINT_LEFT, x2: right, y1: y, y2: y, class: `rc-bp-pitch-guide${home ? ' is-home' : ''}` }));
  }

  const derived = deriveScore(puzzle.score);
  const volumes = puzzle.config.elements.dynamics;
  let dynamic: DynamicMark | undefined;
  let previousSound: number | undefined;
  let noteCount = 0;
  const fasteners: SVGElement[] = [], names: SVGElement[] = [];
  for (const [i, symbol] of derived.symbols.entries()) {
    const previous = derived.symbols[i - 1], next = derived.symbols[i + 1];
    const [count, value] = puzzle.score.measures[symbol.measure]!.meter;
    const barLen = fraction(count, value);
    const rawX = xForMeasureFraction(symbol.measure, symbol.localStart, barLen);
    const rawW = widthForFraction(symbol.duration, barLen);
    const leftPad = symbol.tiedToPrevious && previous?.measure !== symbol.measure ? -BAR_GAP / 2 : symbol.tiedToPrevious ? 0 : 2;
    const rightPad = symbol.source.tieNext && next?.measure !== symbol.measure ? -BAR_GAP / 2 : symbol.source.tieNext ? 0 : 2;
    const x = rawX + leftPad, w = Math.max(8, rawW - leftPad - rightPad);
    const at = formatBeatPosition(symbol.measure, symbol.localStart, puzzle.meter);

    if (symbol.source.kind === 'rest') {
      // Silence has no height, so a rest fills its whole column with empty hatching.
      const group = svgEl('g', { 'data-bp-kind': 'rest', 'data-bp-measure': symbol.measure, 'data-bp-x': x, 'data-bp-w': w, role: 'img', 'aria-label': `${at}: silence` });
      group.append(svgEl('rect', { x, y: top + 3, width: w, height: bottom - top - 6, rx: 4, fill: 'url(#rc-rest-hatch)', class: 'rc-bp-rest rc-bp-rest-open' }));
      svg.append(group);
      continue;
    }

    const pitch = melody.pitches[symbol.source.id]!;
    const sound = chromatic(pitch);
    const expression = puzzle.expressions[symbol.source.id];
    const change = expression?.dynamic;
    dynamic = change ?? dynamic;
    const middle = scale.center(sound), y = middle - blockHeight / 2, h = blockHeight;
    const staccato = expression?.articulation === 'staccato', accent = expression?.articulation === 'accent';
    const distance = previousSound === undefined ? undefined : sound - previousSound;
    const relation = symbol.tiedToPrevious ? 'tied to the block before'
      : distance === undefined ? 'first block'
      : distance === 0 ? 'same height as the block before'
      : `${Math.abs(distance)} half ${Math.abs(distance) === 1 ? 'step' : 'steps'} ${distance > 0 ? 'higher' : 'lower'}`;
    const group = svgEl('g', {
      class: 'rc-bp-block',
      'data-bp-kind': 'note', 'data-bp-measure': symbol.measure, 'data-bp-x': x, 'data-bp-w': w,
      'data-bp-dotted': String(symbol.source.dots > 0),
      'data-bp-id': symbol.source.id, 'data-bp-y': middle, 'data-bp-h': h,
      ...(expression?.articulation ? { 'data-bp-articulation': expression.articulation } : {}),
      ...(dynamic ? { 'data-bp-dynamic': dynamic } : {}),
      ...(change ? { 'data-bp-dynamic-change': change } : {}),
      role: 'button', tabindex: noteCount === 0 ? 0 : -1,
      'aria-label': `${at}: ${labels || noteCount === 0 ? `${spokenPitch(pitch)}, ` : ''}${relation}. Play this note.`,
    });
    if (staccato) group.append(drawStaccato(x, y, w, h));
    else {
      group.append(
        svgEl('rect', { x, y, width: w, height: h, rx: 3, class: 'rc-bp-note' }),
        svgEl('rect', { x: x + 1, y: y + 1, width: w - 2, height: Math.min(3.5, h / 4), rx: 1.5, class: 'rc-bp-note-cap' }),
      );
    }
    if (accent) group.append(accentWedge(x, y, w, h));
    // A quiet seam marks the middle, where the pitch is.
    if (w > 34 && !labels) {
      const from = x + (accent ? 19 : change && volumes ? 25 : 6), to = x + (staccato ? w * 0.46 : w) - 6;
      if (to - from > 6) group.append(svgEl('line', { x1: from, x2: to, y1: middle, y2: middle, class: 'rc-bp-seam' }));
    }
    const meterX = x + (accent ? Math.min(17, w * 0.45) : 3);
    const meterFits = h >= 14;
    if (change && volumes) {
      group.append(volumeMeter(meterFits ? meterX : x, meterFits ? middle : y - 8 < top + 7 ? y + h + 8 : y - 8, change));
    }
    svg.append(group);
    if (symbol.tiedToPrevious) fasteners.push(tieFastener(x, y + h, h));

    if (labels && !symbol.tiedToPrevious) {
      const text = blockLabel(melody, pitch);
      const wide = text.length * 7.2 + 4;
      const free = w - (change && volumes && meterFits ? meterX - x + 20 : accent ? 16 : 0);
      const inside = h >= 13 && !staccato && free >= wide;
      const meterAbove = Boolean(change && volumes && !meterFits);
      const above = y - 13 >= top && !meterAbove;
      const name = svgEl('text', {
        x: inside ? x + w - free / 2 : x + w / 2,
        y: inside ? middle + 0.5 : above ? y - 6 : y + h + 7.5,
        'text-anchor': 'middle', 'dominant-baseline': 'central',
        class: `rc-bp-name ${inside ? 'is-inside' : 'is-outside'}`,
        ...(dynamic && volumes ? { 'data-bp-dynamic': dynamic } : {}),
        'aria-hidden': 'true',
      });
      name.textContent = text;
      names.push(name);
    }
    previousSound = sound;
    noteCount++;
  }

  const barX = BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2;
  svg.append(svgEl('line', { x1: barX, x2: barX, y1: top - 4, y2: bottom + 4, class: 'rc-bp-barline' }), ...fasteners, ...names);

  for (const item of validation && !validation.ok ? validation.mismatches : []) {
    const [count, value] = puzzle.score.measures[item.measure]!.meter;
    const barLen = fraction(count, value);
    const width = Math.max(14, widthForFraction(add(item.end, [-item.start[0], item.start[1]]), barLen));
    svg.append(svgEl('rect', {
      x: xForMeasureFraction(item.measure, item.start, barLen) + 1, y: top + 2, width: width - 2, height: bottom - top - 4, rx: 5,
      'data-mismatch': 'true', 'data-mismatch-kind': item.kind, class: 'rc-bp-mismatch',
    }));
  }
  return svg;
}

function startMarkSwatch(): SVGElement {
  const group = svgEl('g', { class: 'rc-staff-start' });
  group.append(startHead(40, 25));
  return group;
}

/** The key for a melodic blueprint: pitch and volume are drawn differently here, and the rest is the same. */
export function renderMelodicBlueprintKey(): HTMLElement {
  const wrap = el('div', 'rc-key-grid');
  const swatch = (...parts: SVGElement[]) => {
    const svg = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch rc-melody-blueprint', 'aria-hidden': 'true' });
    svg.append(...parts);
    return svg;
  };
  const block = (x: number, y: number, width: number, height: number, dynamic?: DynamicMark) => {
    const group = svgEl('g', dynamic ? { 'data-bp-dynamic': dynamic } : {});
    group.append(svgEl('rect', { x, y, width, height, rx: 2.5, class: 'rc-bp-note' }));
    return group;
  };
  const accented = block(8, 12, 64, 18);
  accented.append(accentWedge(8, 12, 64, 18));
  const rows: readonly [string, string, SVGElement][] = [
    ['Note', 'Length shows how long it lasts. Height shows how high it sounds.', swatch(block(4, 26, 22, 12), block(29, 15, 22, 12), block(54, 4, 22, 12))],
    ['Same note', 'Two blocks at one height are the same note, played again.', swatch(block(4, 15, 34, 14), block(42, 15, 34, 14))],
    ['Half step', 'The smallest move. The next block climbs halfway up this one.', swatch(block(4, 18, 34, 14), block(42, 11, 34, 14))],
    ['Whole step', 'Edges line up: one block starts where the other stops.', swatch(block(4, 22, 34, 14), block(42, 8, 34, 14))],
    ['Skip', 'A gap between blocks. A bigger gap is a bigger skip.', swatch(block(4, 27, 34, 12), block(42, 4, 34, 12))],
    ['Volume', 'A bolder block is louder. The bars count up from p (one) to f (four).',
      swatch(...dynamicLevels.map((mark, i) => { const g = block(2 + i * 19.5, 12, 17.5, 18, mark); g.append(volumeMeter(2 + i * 19.5, 21, mark)); return g; }))],
    ['First pitch', 'On the staff, a dashed notehead marks where the melody starts. Its length is yours to find.',
      swatch(...[9, 17, 25, 33].map(y => svgEl('line', { x1: 6, x2: 74, y1: y, y2: y, class: 'rc-staff-line' })),
        startMarkSwatch())],
    ['Accent', 'A gold point at the front shows a stronger start.', swatch(accented)],
  ];
  for (const [title, detail, art] of rows) {
    const row = el('div', 'rc-key-item');
    row.append(art, el('strong', 'rc-key-title', title), el('p', 'rc-key-detail', detail));
    wrap.append(row);
  }
  // Rests, dots, ties and staccato keep their rhythm-only entries.
  const shared = [...renderBlueprintKey().children].filter(row => /^(Rest|Dot|Tie|Staccato)/.test(row.querySelector('.rc-key-title')?.textContent ?? ''));
  wrap.append(...shared);
  return wrap;
}
