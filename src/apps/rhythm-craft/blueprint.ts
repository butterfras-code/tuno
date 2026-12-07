import { add, compare, divide, fraction, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { deriveScore } from '../../music/score.ts';
import type { ScoreSymbol } from '../../music/score.ts';
import { el } from '../../shared/ui/components.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import type { CraftPuzzle, DynamicMark } from './model.ts';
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

/**
 * Render Uno's instructional graphical rhythm blueprint (notation-free):
 * - Unmarked note: solid construction block
 * - Rest: empty dashed-outline slot
 * - Dot: continuous unbroken block extending 1.5x across beat grid
 * - Staccato: shorter fill inside full rhythmic slot
 * - Accent: taller/emphasized gold leading attack edge
 * - Volume (Dynamics): vertical axis + height scaling across 4 tiers
 * - Tie: shared outer container grouping adjacent tied blocks
 */
export function renderBlueprint(
  puzzle: CraftPuzzle,
  validation?: ValidationResult | null,
): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: `0 0 ${TOTAL_WIDTH} ${BLUEPRINT_HEIGHT}`,
    class: 'rc-blueprint-svg',
    role: 'img',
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
      x: 1,
      y: 1,
      width: TOTAL_WIDTH - 2,
      height: BLUEPRINT_HEIGHT - 2,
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

  // Track tie groups from derived attacks so tied blocks share an outer boundary
  const attackBySymbolId = new Map<string, (typeof derived.attacks)[number]>();
  for (const attack of derived.attacks) {
    for (const s of attack.sources) attackBySymbolId.set(s.source.id, attack);
  }

  // Render individual note and rest blocks
  for (const sym of derived.symbols) {
    const barLen = fraction(puzzle.score.measures[sym.measure]!.meter[0], puzzle.score.measures[sym.measure]!.meter[1]);
    const rawX = xForMeasureFraction(sym.measure, sym.localStart, barLen);
    const rawW = widthForFraction(sym.duration, barLen);
    const leftPad = sym.tiedToPrevious ? 0 : 2;
    const rightPad = sym.source.tieNext ? 0 : 2;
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
    });

    if (isStaccato) {
      // Full rhythmic slot outline + shorter internal fill (~46%)
      group.append(
        svgEl('rect', {
          x,
          y,
          width: w,
          height: h,
          rx: 4,
          class: 'rc-bp-staccato-slot',
        }),
      );
      const fillW = Math.max(8, Math.min(w - 4, Math.round(w * 0.46)));
      group.append(
        svgEl('rect', {
          x,
          y,
          width: fillW,
          height: h,
          rx: 3,
          class: 'rc-bp-note',
        }),
        svgEl('rect', {
          x,
          y,
          width: fillW,
          height: 5,
          rx: 2,
          class: 'rc-bp-note-cap',
        }),
      );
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

  // Render shared outer boundary containers around every tied chain
  for (const attack of derived.attacks) {
    if (attack.sources.length <= 1) continue;
    const first = attack.sources[0]!;
    const last = attack.sources[attack.sources.length - 1]!;
    const firstBarLen = fraction(puzzle.score.measures[first.measure]!.meter[0], puzzle.score.measures[first.measure]!.meter[1]);
    const lastBarLen = fraction(puzzle.score.measures[last.measure]!.meter[0], puzzle.score.measures[last.measure]!.meter[1]);
    const startX = xForMeasureFraction(first.measure, first.localStart, firstBarLen);
    const endX = xForMeasureFraction(last.measure, add(last.localStart, last.duration), lastBarLen);

    const dyn = activeDynamicById.get(first.source.id);
    const blockH = blockHeightFor(dyn, dynamicsEnabled);
    const hasAccentPeak = puzzle.expressions[first.source.id]?.articulation === 'accent';
    const topY = hasAccentPeak
      ? Math.max(TRACK_TOP, TRACK_BOTTOM - blockH - 14 - 4)
      : TRACK_BOTTOM - blockH - 5;

    const tieContainer = svgEl('g', {
      'data-blueprint-tie': 'true',
      'data-cross-bar': String(first.measure !== last.measure),
    });

    // Outer container boundary showing grouped tied notes as one sustained event
    tieContainer.append(
      svgEl('rect', {
        x: startX,
        y: topY,
        width: Math.max(16, endX - startX),
        height: TRACK_BOTTOM - topY + 3,
        rx: 6,
        class: 'rc-bp-tie-container',
      }),
    );

    // Subtle vertical divider at each internal note boundary so underlying values stay visible
    for (let i = 1; i < attack.sources.length; i++) {
      const sym: ScoreSymbol = attack.sources[i]!;
      const mLen = fraction(puzzle.score.measures[sym.measure]!.meter[0], puzzle.score.measures[sym.measure]!.meter[1]);
      const seamX = xForMeasureFraction(sym.measure, sym.localStart, mLen);
      if (sym.measure === attack.sources[i - 1]!.measure) {
        tieContainer.append(
          svgEl('line', {
            x1: seamX,
            x2: seamX,
            y1: topY + 6,
            y2: TRACK_BOTTOM - 2,
            class: 'rc-bp-tie-seam',
          }),
        );
      } else {
        // Cross-bar bridge strip across the barline gap
        const prevEndX = measureStartX(attack.sources[i - 1]!.measure) + MEASURE_SPAN;
        tieContainer.append(
          svgEl('rect', {
            x: prevEndX - 1,
            y: TRACK_BOTTOM - blockH,
            width: seamX - prevEndX + 2,
            height: blockH,
            class: 'rc-bp-tie-bridge',
          }),
        );
      }
    }

    svg.append(tieContainer);
  }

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
      detail: 'Outer container binds adjacent blocks into one sound.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 8, y: 12, width: 32, height: 24, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 40, y: 12, width: 32, height: 24, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 6, y: 9, width: 68, height: 29, rx: 5, class: 'rc-bp-tie-container' }),
          svgEl('line', { x1: 40, x2: 40, y1: 13, y2: 34, class: 'rc-bp-tie-seam' }),
        );
        return s;
      },
    },
    {
      title: 'Staccato',
      detail: 'Short sound fill inside a dashed beat slot.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 8, y: 10, width: 64, height: 26, rx: 3, class: 'rc-bp-staccato-slot' }),
          svgEl('rect', { x: 8, y: 10, width: 30, height: 26, rx: 3, class: 'rc-bp-note' }),
          svgEl('rect', { x: 8, y: 10, width: 30, height: 4, rx: 2, class: 'rc-bp-note-cap' }),
        );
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
