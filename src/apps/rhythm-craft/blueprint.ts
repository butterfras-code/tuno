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
const MAX_BLOCK_HEIGHT = 82;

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
  p: 0.34,
  mp: 0.54,
  mf: 0.76,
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

/**
 * Render Uno's instructional graphical rhythm blueprint:
 * - Unmarked note: filled construction block
 * - Rest: empty dashed-outline slot
 * - Dot: original-value block + lighter +½ extension seam
 * - Staccato: shorter fill inside full rhythmic slot
 * - Accent: taller/emphasized leading attack edge + chevron
 * - Dynamics: height scaling (p, mp, mf, f)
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
  const dotHatch = svgEl('pattern', {
    id: 'rc-dot-hatch',
    width: 6,
    height: 6,
    patternUnits: 'userSpaceOnUse',
    patternTransform: 'rotate(-45)',
  });
  dotHatch.append(
    svgEl('line', {
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 6,
      stroke: '#ffffff',
      'stroke-width': 2,
      opacity: '0.26',
    }),
  );
  defs.append(hatch, dotHatch);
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

  // Left gutter time signature
  const [num, den] = puzzle.score.measures[0]!.meter;
  const meterTop = svgEl('text', {
    x: 22,
    y: 66,
    class: 'rc-bp-meter',
    'text-anchor': 'middle',
  });
  meterTop.textContent = String(num);
  const meterBottom = svgEl('text', {
    x: 22,
    y: 96,
    class: 'rc-bp-meter',
    'text-anchor': 'middle',
  });
  meterBottom.textContent = String(den);
  svg.append(meterTop, meterBottom);

  // Dynamic level guide lanes when dynamics are active
  if (dynamicsEnabled) {
    for (const mark of ['f', 'mf', 'mp', 'p'] as const) {
      const y = TRACK_BOTTOM - blockHeightFor(mark, true);
      const label = svgEl('text', {
        x: BLUEPRINT_LEFT - 10,
        y: y + 4,
        class: 'rc-bp-dyn-guide-label',
        'text-anchor': 'end',
      });
      label.textContent = mark;
      svg.append(
        label,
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
      if (w >= 34) {
        const restTag = svgEl('text', {
          x: x + w / 2,
          y: restY + 23,
          'text-anchor': 'middle',
          class: 'rc-bp-rest-label',
        });
        restTag.textContent = 'REST';
        group.append(restTag);
      }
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
      'data-bp-dotted': String(isDotted),
      ...(expr?.articulation ? { 'data-bp-articulation': expr.articulation } : {}),
      ...(dyn ? { 'data-bp-dynamic': dyn } : {}),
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
        svgEl('circle', {
          cx: x + Math.min(fillW / 2, 16),
          cy: Math.max(TRACK_TOP + 6, y - 8),
          r: 3.5,
          class: 'rc-bp-articulation-mark',
        }),
      );
    } else if (isDotted) {
      // Base 2/3 original value + 1/3 extended dotted half segment
      const baseW = Math.max(6, Math.round(w * (2 / 3)));
      const extW = Math.max(4, w - baseW);
      group.append(
        svgEl('rect', {
          x,
          y,
          width: baseW,
          height: h,
          rx: 3,
          class: 'rc-bp-note',
        }),
        svgEl('rect', {
          x: x + baseW,
          y,
          width: extW,
          height: h,
          rx: 2,
          class: 'rc-bp-note-dot-ext',
        }),
        svgEl('rect', {
          x: x + baseW,
          y,
          width: extW,
          height: h,
          rx: 2,
          fill: 'url(#rc-dot-hatch)',
          'pointer-events': 'none',
        }),
        svgEl('rect', {
          x,
          y,
          width: w,
          height: 5,
          rx: 2,
          class: 'rc-bp-note-cap',
        }),
        svgEl('line', {
          x1: x + baseW,
          x2: x + baseW,
          y1: y + 3,
          y2: TRACK_BOTTOM - 2,
          class: 'rc-bp-dot-seam',
        }),
      );
      if (extW >= 12) {
        group.append(
          svgEl('circle', {
            cx: x + baseW + extW / 2,
            cy: y + Math.min(22, h / 2),
            r: 3.5,
            class: 'rc-bp-dot-pip',
          }),
        );
      }
    } else {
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

    if (isAccent) {
      const prowTop = Math.max(TRACK_TOP + 2, y - 10);
      const prowW = Math.min(9, Math.max(5, w * 0.22));
      group.append(
        svgEl('rect', {
          x,
          y: prowTop,
          width: prowW,
          height: TRACK_BOTTOM - prowTop,
          rx: 2,
          class: 'rc-bp-accent-prow',
        }),
        svgEl('path', {
          d: `M ${x + 1} ${Math.max(TRACK_TOP + 1, prowTop - 10)} L ${x + 11} ${Math.max(TRACK_TOP + 5, prowTop - 6)} L ${x + 1} ${Math.max(TRACK_TOP + 9, prowTop - 2)}`,
          fill: 'none',
          class: 'rc-bp-accent-chevron',
        }),
      );
    }

    if (dynamicsEnabled && explicitDyn) {
      const badgeW = 24;
      const badgeX = x + 4;
      const badgeY = Math.max(TRACK_TOP + 2, y - (isAccent ? 24 : 18));
      group.append(
        svgEl('rect', {
          x: badgeX,
          y: badgeY - 11,
          width: badgeW,
          height: 14,
          rx: 4,
          class: 'rc-bp-dyn-pill',
        }),
      );
      const label = svgEl('text', {
        x: badgeX + badgeW / 2,
        y: badgeY,
        'text-anchor': 'middle',
        class: 'rc-bp-dyn-pill-text',
      });
      label.textContent = explicitDyn;
      group.append(label);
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
    const topY = TRACK_BOTTOM - blockH - 5;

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
        height: blockH + 8,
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

    // Small pixel tie arch badge centered at top of the container
    const midX = (startX + endX) / 2;
    tieContainer.append(
      svgEl('path', {
        d: `M ${midX - 14} ${topY + 2} Q ${midX} ${topY - 9} ${midX + 14} ${topY + 2}`,
        fill: 'none',
        class: 'rc-bp-tie-arch',
      }),
    );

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
      detail: 'Extends the block by half its original width.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 6, y: 8, width: 44, height: 28, rx: 3, class: 'rc-bp-note' }),
          svgEl('rect', { x: 50, y: 8, width: 22, height: 28, rx: 2, class: 'rc-bp-note-dot-ext' }),
          svgEl('line', { x1: 50, x2: 50, y1: 10, y2: 34, class: 'rc-bp-dot-seam' }),
          svgEl('circle', { cx: 61, cy: 22, r: 3, class: 'rc-bp-dot-pip' }),
        );
        return s;
      },
    },
    {
      title: 'Tie',
      detail: 'Outer container binds adjacent notes into one sound.',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 8, y: 12, width: 32, height: 24, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 40, y: 12, width: 32, height: 24, rx: 2, class: 'rc-bp-note' }),
          svgEl('rect', { x: 6, y: 9, width: 68, height: 29, rx: 5, class: 'rc-bp-tie-container' }),
          svgEl('line', { x1: 40, x2: 40, y1: 13, y2: 34, class: 'rc-bp-tie-seam' }),
          svgEl('path', { d: 'M 28 10 Q 40 2 52 10', fill: 'none', class: 'rc-bp-tie-arch' }),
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
          svgEl('circle', { cx: 23, cy: 5, r: 3, class: 'rc-bp-articulation-mark' }),
        );
        return s;
      },
    },
    {
      title: 'Accent',
      detail: 'Tall gold leading attack edge with chevron (>).',
      swatch: () => {
        const s = svgEl('svg', { viewBox: '0 0 80 42', class: 'rc-key-swatch', 'aria-hidden': 'true' });
        s.append(
          svgEl('rect', { x: 10, y: 14, width: 60, height: 22, rx: 3, class: 'rc-bp-note' }),
          svgEl('rect', { x: 10, y: 7, width: 8, height: 29, rx: 2, class: 'rc-bp-accent-prow' }),
          svgEl('path', { d: 'M 10 2 L 19 5 L 10 8', fill: 'none', class: 'rc-bp-accent-chevron' }),
        );
        return s;
      },
    },
    {
      title: 'Dynamics (p–f)',
      detail: 'Block height scales from soft (p) to loud (f).',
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
