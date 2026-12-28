import { add, compare, divide, fraction, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import { el } from '../../shared/ui/components.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import { formatBeatPosition, type CraftPuzzle, type DynamicMark } from './model.ts';
import type { ValidationResult } from './validator.ts';

export const BLUEPRINT_LEFT = 64;
export const MEASURE_SPAN = 420;
export const BAR_GAP = 16;
export const RIGHT_PAD = 16;
export const TOTAL_WIDTH = BLUEPRINT_LEFT + MEASURE_SPAN * 2 + BAR_GAP + RIGHT_PAD;
export const BLUEPRINT_HEIGHT = 142;

const TRACK_TOP = 20;
const TRACK_BOTTOM = 124;
const TRACK_HEIGHT = TRACK_BOTTOM - TRACK_TOP;
const MAX_BLOCK_HEIGHT = 88;

export function measureStartX(measure: number): number {
  return BLUEPRINT_LEFT + measure * (MEASURE_SPAN + BAR_GAP);
}

export function xForMeasureFraction(
  measure: number,
  localPos: Fraction,
  measureLength: Fraction,
): number {
  return measureStartX(measure) + toNumber(divide(localPos, measureLength)) * MEASURE_SPAN;
}

export function widthForFraction(duration: Fraction, measureLength: Fraction): number {
  return toNumber(divide(duration, measureLength)) * MEASURE_SPAN;
}

const dynamicScale: Record<DynamicMark, number> = {
  p: 0.28,
  mp: 0.50,
  mf: 0.74,
  f: 0.96,
};

const defaultHeightRatio = 0.7;

const ns = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function blockHeightFor(dynamic: DynamicMark | undefined, dynamicsEnabled: boolean): number {
  const ratio = dynamicsEnabled && dynamic ? dynamicScale[dynamic] : defaultHeightRatio;
  return Math.round(MAX_BLOCK_HEIGHT * ratio);
}

export function tieFastener(x: number, bottom: number, blockHeight: number): SVGGElement {
  const width = 22;
  const height = blockHeight * 0.4;
  const left = x - width / 2;
  const top = bottom - (blockHeight + height) / 2;
  const inset = Math.min(3.5, height / 4);
  const strap = svgEl('g', { class: 'rc-bp-tie-fastener' });
  strap.append(svgEl('rect', { x: left, y: top, width, height, rx: 2, class: 'rc-bp-tie-plate' }));
  for (const cx of [left + inset, left + width - inset]) {
    for (const cy of [top + inset, top + height - inset]) {
      strap.append(svgEl('circle', { cx, cy, r: inset / 2, class: 'rc-bp-tie-rivet' }));
    }
  }
  return strap;
}

export function drawStaccato(x: number, y: number, width: number, height: number): SVGGElement {
  const block = svgEl('g', {});
  const radius = 4;
  const endOfSound = x + width * 0.46;
  const bottom = y + height;
  // Only the outside corners are rounded. The sound ends at a straight fill edge.
  const sounding = [
    `M ${endOfSound} ${y} V ${bottom} H ${x + radius}`,
    `Q ${x} ${bottom} ${x} ${bottom - radius} V ${y + radius}`,
    `Q ${x} ${y} ${x + radius} ${y} Z`,
  ].join(' ');
  block.append(
    svgEl('path', { d: sounding, class: 'rc-bp-staccato-fill' }),
    svgEl('rect', { x, y, width, height, rx: radius, class: 'rc-bp-staccato-slot' }),
  );
  return block;
}

function accentBlockPaths(
  x: number,
  y: number,
  w: number,
  bottom: number,
  peakY: number,
): { bodyD: string; capD: string } {
  const r = Math.min(3, w / 4);
  const taperSpan = Math.min(w - r - 1, Math.min(96, Math.max(20, Math.round(w * 0.55))));
  const taperEndX = x + Math.max(r + 2, taperSpan);
  const ctrlX = x + (taperEndX - x) * 0.35;
  const plateauRight = x + w - r;
  const bodyD = [
    `M ${x} ${peakY + r}`,
    `Q ${x} ${peakY} ${x + r} ${peakY}`,
    `Q ${ctrlX} ${y} ${taperEndX} ${y}`,
    ...(taperEndX < plateauRight ? [`L ${plateauRight} ${y}`] : []),
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `L ${x + w} ${bottom - r}`,
    `Q ${x + w} ${bottom} ${x + w - r} ${bottom}`,
    `L ${x + r} ${bottom}`,
    `Q ${x} ${bottom} ${x} ${bottom - r}`,
    'Z',
  ].join(' ');
  const capEnd = Math.max(taperEndX, x + w - 3);
  const capD = [
    `M ${x + 2.5} ${peakY + 2.2}`,
    `Q ${ctrlX} ${y + 2.2} ${taperEndX} ${y + 2.2}`,
    ...(taperEndX < capEnd ? [`L ${capEnd} ${y + 2.2}`] : []),
  ].join(' ');
  return { bodyD, capD };
}

/** "1½ beats", counted the way the beat ruler counts: eighths in 6/8, otherwise quarters. */
function lengthInBeats(duration: Fraction, meter: CraftPuzzle['meter']): string {
  const beats = toNumber(divide(duration, fraction(1, meter === '6/8' ? 8 : 4)));
  const whole = Math.floor(beats), part = ({ 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' } as Record<number, string>)[beats - whole];
  if (part === undefined) return `${beats} beats`;
  return `${whole || !part ? whole : ''}${part} ${beats > 1 ? 'beats' : 'beat'}`;
}

export interface BlueprintOptions {
  /** Extra width at the left, shared with a melodic staff. */
  readonly extra?: number;
  /** Leave out the space below the blocks. */
  readonly trim?: boolean;
  /** Give each block a spoken description of what it shows. */
  readonly described?: boolean;
  /** Let each block be played. A melodic puzzle can sound its hidden pitch without showing it. */
  readonly playable?: boolean;
}

/**
 * Render Uno's instructional graphical rhythm blueprint (notation-free):
 * - Unmarked note: solid construction block
 * - Rest: empty dashed-outline slot
 * - Dot: continuous unbroken block extending 1.5x across beat grid
 * - Staccato: shorter fill inside full rhythmic slot
 * - Accent: taller/emphasized gold leading attack edge
 * - Volume (Dynamics): vertical axis + height scaling across 4 tiers
 * - Tie: one gold fastener at each shared boundary
 */
export function renderBlueprint(
  puzzle: CraftPuzzle,
  validation?: ValidationResult | null,
  { extra = 0, trim = false, described = false, playable = false }: BlueprintOptions = {},
): SVGSVGElement {
  const height = trim ? 130 : BLUEPRINT_HEIGHT;
  const svg = svgEl('svg', {
    viewBox: `${-extra} 0 ${TOTAL_WIDTH + extra} ${height}`,
    class: 'rc-blueprint-svg',
    role: described ? 'group' : 'img',
    'aria-label': `Target ${puzzle.meter} rhythm blueprint across two measures`,
  });

  const policy = meterPolicy(puzzle.meter);
  const derived = deriveScore(puzzle.score);
  const dynamicsEnabled = puzzle.config.elements.dynamics;

  const defs = svgEl('defs', {});
  const hatch = svgEl('pattern', {
    id: 'rc-rest-hatch',
    width: 8,
    height: 8,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(45)',
  });
  hatch.append(
    svgEl('line', {
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 8,
      stroke: 'currentColor',
      'stroke-width': 1.5,
      opacity: '0.16',
    }),
  );
  defs.append(hatch);
  svg.append(defs);

  // Blueprint sheet backing
  svg.append(
    svgEl('rect', {
      x: 1 - extra,
      y: 1,
      width: TOTAL_WIDTH + extra - 2,
      height: height - 2,
      rx: 10,
      class: 'rc-bp-paper',
    }),
  );

  // Vertical VOLUME axis and unmarked height guide lines when dynamics are active
  if (dynamicsEnabled) {
    const axisX = BLUEPRINT_LEFT - 14;
    const axisTop = TRACK_TOP + 6;
    const labelX = 24;
    const labelY = Math.round((TRACK_TOP + TRACK_BOTTOM) / 2);
    const axisLabel = svgEl('text', {
      x: labelX,
      y: labelY,
      transform: `rotate(-90 ${labelX} ${labelY})`,
      class: 'rc-bp-axis-label',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    axisLabel.textContent = 'VOLUME';
    svg.append(
      axisLabel,
      svgEl('line', {
        x1: axisX,
        x2: axisX,
        y1: axisTop,
        y2: TRACK_BOTTOM,
        class: 'rc-bp-axis-line',
      }),
      svgEl('path', {
        d: `M ${axisX - 4} ${axisTop + 6} L ${axisX} ${axisTop} L ${axisX + 4} ${axisTop + 6}`,
        fill: 'none',
        class: 'rc-bp-axis-arrow',
      }),
    );

    for (const mark of ['f', 'mf', 'mp', 'p'] as const) {
      const y = TRACK_BOTTOM - blockHeightFor(mark, true);
      svg.append(
        svgEl('line', {
          x1: axisX - 4,
          x2: axisX + 4,
          y1: y,
          y2: y,
          class: 'rc-bp-axis-tick',
        }),
        svgEl('line', {
          x1: BLUEPRINT_LEFT,
          x2: BLUEPRINT_LEFT + MEASURE_SPAN * 2 + BAR_GAP,
          y1: y,
          y2: y,
          class: 'rc-bp-dyn-guide-line',
        }),
      );
    }
  }

  // Measure backgrounds, beat numbers, and grid lines
  for (let m = 0; m < 2; m++) {
    const startX = measureStartX(m);
    const barLen = fraction(puzzle.score.measures[m]!.meter[0], puzzle.score.measures[m]!.meter[1]);
    svg.append(
      svgEl('rect', {
        x: startX,
        y: TRACK_TOP,
        width: MEASURE_SPAN,
        height: TRACK_HEIGHT,
        rx: 4,
        class: 'rc-bp-measure-box',
      }),
    );

    const mTitle = svgEl('text', {
      x: startX + 4,
      y: 14,
      class: 'rc-bp-measure-label',
    });
    mTitle.textContent = `Measure ${m + 1}`;
    svg.append(mTitle);

    // Subdivision grid lines
    for (let pos = fraction(0); compare(pos, barLen) < 0; pos = add(pos, puzzle.snapStep)) {
      const gx = xForMeasureFraction(m, pos, barLen);
      const isBeat = puzzle.meter === '6/8'
        ? divide(pos, fraction(1, 8))[1] === 1
        : divide(pos, fraction(1, 4))[1] === 1;
      if (compare(pos, fraction(0)) > 0) {
        svg.append(
          svgEl('line', {
            x1: gx,
            x2: gx,
            y1: TRACK_TOP,
            y2: TRACK_BOTTOM,
            class: isBeat ? 'rc-bp-beat-line' : 'rc-bp-sub-line',
          }),
        );
      }
      if (isBeat) {
        const beatLabel = svgEl('text', {
          x: gx + 5,
          y: 136,
          class: 'rc-bp-beat-num',
        });
        const idx = puzzle.meter === '6/8'
          ? divide(pos, fraction(1, 8))[0] + 1
          : divide(pos, fraction(1, 4))[0] + 1;
        beatLabel.textContent = String(idx);
        svg.append(beatLabel);
      }
    }
  }

  // Track active inherited dynamic across attacks
  let currentDynamic: DynamicMark | undefined;
  const activeDynamicById = new Map<string, DynamicMark | undefined>();
  const explicitDynamicById = new Map<string, DynamicMark>();
  for (const sym of derived.symbols) {
    const expr = puzzle.expressions[sym.source.id];
    if (expr?.dynamic) {
      currentDynamic = expr.dynamic;
      explicitDynamicById.set(sym.source.id, expr.dynamic);
    }
    activeDynamicById.set(sym.source.id, currentDynamic);
  }

  const fasteners: SVGGElement[] = [];
  for (const [i, sym] of derived.symbols.entries()) {
    const previous = derived.symbols[i - 1];
    const next = derived.symbols[i + 1];
    const barLen = fraction(puzzle.score.measures[sym.measure]!.meter[0], puzzle.score.measures[sym.measure]!.meter[1]);
    const rawX = xForMeasureFraction(sym.measure, sym.localStart, barLen);
    const rawW = widthForFraction(sym.duration, barLen);
    // A cross-bar pair meets at the barline, halfway through the measure gutter.
    const leftPad = sym.tiedToPrevious && previous?.measure !== sym.measure ? -BAR_GAP / 2
      : sym.tiedToPrevious ? 0 : 2;
    const rightPad = sym.source.tieNext && next?.measure !== sym.measure ? -BAR_GAP / 2
      : sym.source.tieNext ? 0 : 2;
    const x = rawX + leftPad;
    const w = Math.max(8, rawW - leftPad - rightPad);

    if (sym.source.kind === 'rest') {
      const restH = 38;
      const restY = TRACK_BOTTOM - restH;
      const group = svgEl('g', {
        'data-bp-kind': 'rest',
        'data-bp-measure': sym.measure,
        'data-bp-x': x,
        'data-bp-w': w,
        ...(described ? { role: 'img', 'aria-label': `${formatBeatPosition(sym.measure, sym.localStart, puzzle.meter)}: silence, ${lengthInBeats(sym.duration, puzzle.meter)}` } : {}),
      });
      group.append(
        svgEl('rect', {
          x,
          y: restY,
          width: w,
          height: restH,
          rx: 4,
          fill: 'url(#rc-rest-hatch)',
          class: 'rc-bp-rest',
        }),
      );
      svg.append(group);
      continue;
    }

    const dyn = activeDynamicById.get(sym.source.id);
    const explicitDyn = explicitDynamicById.get(sym.source.id);
    const expr = puzzle.expressions[sym.source.id];
    const h = blockHeightFor(dyn, dynamicsEnabled);
    const y = TRACK_BOTTOM - h;
    if (sym.tiedToPrevious && previous) {
      const previousH = blockHeightFor(activeDynamicById.get(previous.source.id), dynamicsEnabled);
      fasteners.push(tieFastener(x, TRACK_BOTTOM, Math.min(previousH, h)));
    }
    const isStaccato = expr?.articulation === 'staccato';
    const isAccent = expr?.articulation === 'accent';
    const isDotted = sym.source.dots > 0;

    const group = svgEl('g', {
      'data-bp-kind': 'note',
      'data-bp-measure': sym.measure,
      'data-bp-x': x,
      'data-bp-w': w,
      'data-bp-dotted': String(isDotted),
      ...(expr?.articulation ? { 'data-bp-articulation': expr.articulation } : {}),
      ...(dyn ? { 'data-bp-dynamic': dyn } : {}),
      ...(explicitDyn ? { 'data-bp-dynamic-change': explicitDyn } : {}),
      ...(described ? {
        role: playable ? 'button' : 'img',
        'aria-label': [
          `${formatBeatPosition(sym.measure, sym.localStart, puzzle.meter)}: ${lengthInBeats(sym.duration, puzzle.meter)}`,
          sym.tiedToPrevious && 'tied to the block before', explicitDyn, expr?.articulation,
        ].filter(Boolean).join(', ') + (playable ? '. Play this note.' : ''),
      } : {}),
      ...(playable ? { class: 'rc-bp-block', 'data-bp-id': sym.source.id, tabindex: svg.querySelector('[data-bp-id]') ? -1 : 0 } : {}),
    });

    if (isStaccato) {
      group.append(drawStaccato(x, y, w, h));
    } else if (isAccent) {
      const peakY = Math.max(TRACK_TOP + 2, y - 14);
      const { bodyD, capD } = accentBlockPaths(x, y, w, TRACK_BOTTOM, peakY);
      group.append(
        svgEl('path', { d: bodyD, class: 'rc-bp-note' }),
        svgEl('path', { d: capD, class: 'rc-bp-note-cap-stroke' }),
      );
    } else {
      // Unmarked and dotted notes render as one continuous unbroken solid block
      group.append(
        svgEl('rect', {
          x,
          y,
          width: w,
          height: h,
          rx: 3,
          class: 'rc-bp-note',
        }),
        svgEl('rect', {
          x,
          y,
          width: w,
          height: 5,
          rx: 2,
          class: 'rc-bp-note-cap',
        }),
      );
    }

    svg.append(group);
  }

  // Center barline divider
  const barlineX = BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2;
  svg.append(
    svgEl('line', {
      x1: barlineX,
      x2: barlineX,
      y1: TRACK_TOP - 4,
      y2: TRACK_BOTTOM + 4,
      class: 'rc-bp-barline',
    }),
  );

  svg.append(...fasteners);

  // Highlight mismatched sections after submission
  if (validation && !validation.ok && validation.mismatches.length > 0) {
    for (const m of validation.mismatches) {
      const mLen = fraction(puzzle.score.measures[m.measure]!.meter[0], puzzle.score.measures[m.measure]!.meter[1]);
      const mx = xForMeasureFraction(m.measure, m.start, mLen);
      const mw = Math.max(14, widthForFraction(add(m.end, [-m.start[0], m.start[1]]), mLen));
      svg.append(
        svgEl('rect', {
          x: mx + 1,
          y: TRACK_TOP + 2,
          width: mw - 2,
          height: TRACK_HEIGHT - 4,
          rx: 5,
          'data-mismatch': 'true',
          'data-mismatch-kind': m.kind,
          class: 'rc-bp-mismatch',
        }),
      );
    }
  }

  void policy;
  return svg;
}

/** Concise visual guide explaining every Rhythm Craft blueprint cue. */
export function renderBlueprintKey(): HTMLElement {
  const wrap = el('div', 'rc-key-grid');
  const entries: readonly { title: string; detail: string; swatch: () => SVGSVGElement }[] = [
    {
      title: 'Note',
      detail: 'Solid filled block matching the rhythmic length.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 8, y: 8, width: 64, height: 28, rx: 3, class: 'rc-bp-note' }),
          svgEl('rect', { x: 8, y: 8, width: 64, height: 4, rx: 2, class: 'rc-bp-note-cap' }),
        );
        return s;
      },
    },
    {
      title: 'Rest',
      detail: 'Empty dashed cutout showing silence.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(svgEl('rect', { x: 8, y: 12, width: 64, height: 24, rx: 3, class: 'rc-bp-rest' }));
        return s;
      },
    },
    {
      title: 'Dot (+½)',
      detail: 'Unbroken block extending half again past a beat line.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('line', { x1: 52, x2: 52, y1: 2, y2: 40, class: 'rc-bp-beat-line' }),
          svgEl('rect', { x: 6, y: 8, width: 68, height: 28, rx: 3, class: 'rc-bp-note' }),
          svgEl('rect', { x: 6, y: 8, width: 68, height: 4, rx: 2, class: 'rc-bp-note-cap' }),
        );
        return s;
      },
    },
    {
      title: 'Tie',
      detail: 'Each gold strap joins two notes. Hold the sound through every joined block.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 8, y: 12, width: 32, height: 24, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 40, y: 12, width: 32, height: 24, rx: 2, class: 'rc-bp-note' }),
          tieFastener(40, 36, 24),
        );
        return s;
      },
    },
    {
      title: 'Staccato',
      detail: 'The outline spans the whole note. The filled part shows how long it sounds.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(drawStaccato(8, 10, 64, 26));
        return s;
      },
    },
    {
      title: 'Accent',
      detail: 'Tapered front peak showing a stronger attack.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        const { bodyD, capD } = accentBlockPaths(8, 18, 64, 36, 6);
        s.append(
          svgEl('path', { d: bodyD, class: 'rc-bp-note' }),
          svgEl('path', { d: capD, class: 'rc-bp-note-cap-stroke' }),
        );
        return s;
      },
    },
    {
      title: 'Volume (Dynamics)',
      detail: 'Block height scales across 4 volume levels (p to f).',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 6, y: 26, width: 14, height: 11, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 24, y: 20, width: 14, height: 17, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 42, y: 12, width: 14, height: 25, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 60, y: 5, width: 14, height: 32, rx: 2, class: 'rc-bp-note' }),
        );
        return s;
      },
    },
  ];

  for (const item of entries) {
    const row = el('div', 'rc-key-item');
    row.append(item.swatch(), el('strong', 'rc-key-title', item.title), el('p', 'rc-key-detail', item.detail));
    wrap.append(row);
  }
  return wrap;
}
