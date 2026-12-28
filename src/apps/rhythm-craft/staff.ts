import { add, compare, divide, fraction, toNumber } from '../../music/fraction.ts';
import type { Fraction } from '../../music/fraction.ts';
import { meterPolicy } from '../rhythm-walk/shared/meter.ts';
import {
  BAR_GAP,
  BLUEPRINT_LEFT,
  MEASURE_SPAN,
  TOTAL_WIDTH,
  widthForFraction,
  xForMeasureFraction,
} from './blueprint.ts';
import {
  placedEventDuration,
  type CraftPuzzle,
  type PlacedEvent,
  type WorkspaceState,
} from './model.ts';
import { adjacentTiePairs } from './workspace-state.ts';

export const STAFF_HEIGHT = 100;
export const STAFF_Y = 47;
export const STEM_TOP_Y = 12;
export const STEM_DX = 6.4;
export const DYN_Y = 86;

export interface MarkRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface EventMarksGeometry {
  readonly dot?: MarkRect;
  readonly articulation?: MarkRect;
  readonly dynamic?: MarkRect;
}

export interface TieGeometry {
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
  readonly depth: number;
  readonly midX: number;
  readonly bellyY: number;
  readonly hitW: number;
  readonly hitH: number;
  readonly pathD: string;
}

const ns = 'http://www.w3.org/2000/svg';

export function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function measureLengthOf(puzzle: CraftPuzzle, measure: number): Fraction {
  const bar = puzzle.score.measures[measure];
  return bar ? fraction(bar.meter[0], bar.meter[1]) : meterPolicy(puzzle.meter).length;
}

/** Exact horizontal slot span and width in staff SVG units for a placed event. */
export function eventSpanX(
  puzzle: CraftPuzzle,
  ev: Pick<PlacedEvent, 'measure' | 'start' | 'type' | 'dots'>,
): { readonly rawX: number; readonly rawW: number } {
  const barLen = measureLengthOf(puzzle, ev.measure);
  return {
    rawX: xForMeasureFraction(ev.measure, ev.start, barLen),
    rawW: widthForFraction(placedEventDuration(ev), barLen),
  };
}

/** Align noteheads and rests near beat onset so glyphs sit under blueprint block starts. */
export function noteheadX(
  puzzle: CraftPuzzle,
  ev: Pick<PlacedEvent, 'measure' | 'start' | 'type' | 'dots'>,
): number {
  const { rawX, rawW } = eventSpanX(puzzle, ev);
  return rawX + Math.min(18, rawW * 0.48);
}

/** Compute exact SVG centers and interactive hit boxes for attached dots, articulations, and dynamics. */
export function markGeometry(
  puzzle: CraftPuzzle,
  workspace: WorkspaceState,
  ev: PlacedEvent,
): EventMarksGeometry {
  if (ev.kind !== 'note') return {};
  const nx = noteheadX(puzzle, ev);
  const isTied = workspace.ties.some(t => t.fromId === ev.id || t.toId === ev.id);

  return {
    ...(ev.dots === 1
      ? { dot: { x: nx + 14.5, y: STAFF_Y - 4.5, w: 22, h: 24 } }
      : {}),
    ...(ev.articulation === 'staccato'
      ? { articulation: { x: nx, y: isTied ? 66 : 60, w: 22, h: 18 } }
      : ev.articulation === 'accent'
        ? { articulation: { x: nx, y: isTied ? 68.5 : 63, w: 26, h: 18 } }
        : {}),
    ...(ev.dynamic
      ? { dynamic: { x: nx, y: DYN_Y, w: 32, h: 22 } }
      : {}),
  };
}

/** Compute tapered tie arc path and hit-box geometry connecting two noteheads. */
export function tieGeometry(
  puzzle: CraftPuzzle,
  from: PlacedEvent,
  to: PlacedEvent,
): TieGeometry {
  const x1 = noteheadX(puzzle, from) + 4;
  const x2 = noteheadX(puzzle, to) - 4;
  const y = STAFF_Y + 8;
  const length = Math.max(12, x2 - x1);
  const depth = Math.max(7, Math.min(13, length * 0.11));
  const c1 = x1 + length * 0.24;
  const c2 = x2 - length * 0.24;
  const outerY = y + depth;
  const innerY = y + depth - 2.3;
  const pathD = [
    `M ${x1} ${y}`,
    `C ${c1} ${outerY} ${c2} ${outerY} ${x2} ${y}`,
    `C ${c2} ${innerY} ${c1} ${innerY} ${x1} ${y}`,
    'Z',
  ].join(' ');
  return {
    x1,
    x2,
    y,
    depth,
    midX: (x1 + x2) / 2,
    bellyY: y + depth - 1,
    hitW: Math.max(28, Math.min(88, length * 0.6)),
    hitH: 20,
    pathD,
  };
}

function isShortNote(ev: PlacedEvent): boolean {
  return ev.kind === 'note' && (ev.type === 'eighth' || ev.type === '16th');
}

export function groupBeamRuns(
  events: readonly PlacedEvent[],
  pulse: Fraction,
): readonly (readonly PlacedEvent[])[] {
  const runs: PlacedEvent[][] = [];
  let current: PlacedEvent[] = [];

  for (const ev of events) {
    if (!isShortNote(ev)) {
      if (current.length) {
        runs.push(current);
        current = [];
      }
      continue;
    }
    const prev = current[current.length - 1];
    if (prev) {
      const prevPulse = Math.floor(toNumber(divide(prev.start, pulse)) + 1e-9);
      const currPulse = Math.floor(toNumber(divide(ev.start, pulse)) + 1e-9);
      const contiguous = compare(add(prev.start, placedEventDuration(prev)), ev.start) === 0;
      if (prevPulse === currPulse && contiguous) {
        current.push(ev);
      } else {
        runs.push(current);
        current = [ev];
      }
    } else {
      current = [ev];
    }
  }
  if (current.length) runs.push(current);
  return runs;
}

function appendSingleFlags(group: SVGGElement, type: 'eighth' | '16th', sx: number): void {
  const levels = type === '16th' ? 2 : 1;
  for (let level = 0; level < levels; level++) {
    const y = STEM_TOP_Y + level * 7;
    group.append(
      svgEl('path', {
        d: `M ${sx} ${y} C ${sx + 1.2} ${y + 7.5} ${sx + 13.3} ${y + 8.1} ${sx + 7.5} ${y + 20} C ${sx + 9} ${y + 12.2} ${sx + 1.8} ${y + 12.2} ${sx} ${y + 10.6} Z`,
        fill: 'currentColor',
        'data-flag': level + 1,
      }),
    );
  }
}

/** `y` is the line a whole rest hangs from or a half rest sits on, and the middle of the others. */
export function renderPlacedRest(nx: number, type: PlacedEvent['type'], y = STAFF_Y, scale = 0.62): SVGElement {
  if (type === 'whole' || type === 'half') {
    return svgEl('rect', {
      x: nx - 8,
      y: type === 'whole' ? y : y - 6.5,
      width: 16,
      height: 6.5,
      fill: 'currentColor',
      'data-rest': type,
    });
  }
  if (type === 'eighth' || type === '16th') {
    const g = svgEl('g', {
      transform: `translate(${nx} ${y}) scale(${scale})`,
    });
    if (type === '16th') {
      g.append(
        svgEl('path', {
          d: 'M -9 7 C -20 17 -24 1 -13 1 C -5 1 -5 7 -9 7 Z M -8 30 L 8 -18',
          fill: 'currentColor',
          stroke: 'currentColor',
          'stroke-width': 3,
          'data-rest': 'sixteenth',
        }),
      );
    }
    g.append(
      svgEl('path', {
        d: 'M -6 20 L 8 -18 M 6 -12 C -8 -2 -14 -18 -3 -18 C 5 -18 7 -12 6 -12 Z',
        fill: 'currentColor',
        stroke: 'currentColor',
        'stroke-width': 3,
        'data-rest': 'eighth',
      }),
    );
    return g;
  }
  return svgEl('path', {
    d: 'M -4 -26 L 9 -12 L 0 -2 L 10 12 C -7 4 -12 16 -2 24 C -22 17 -16 0 0 4 L -12 -10 L -4 -18 Z',
    transform: `translate(${nx} ${y}) scale(${scale})`,
    fill: 'currentColor',
    'data-rest': 'quarter',
  });
}

/** Render authentic engraved single-line rhythm staff notation for the Student Notation Workspace. */
export function renderNotationStaff(
  puzzle: CraftPuzzle,
  workspace: WorkspaceState,
): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: `0 0 ${TOTAL_WIDTH} ${STAFF_HEIGHT}`,
    class: 'rc-notation-svg',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  const policy = meterPolicy(puzzle.meter);
  const barRightX = BLUEPRINT_LEFT + MEASURE_SPAN * 2 + BAR_GAP;
  const centerBarX = BLUEPRINT_LEFT + MEASURE_SPAN + BAR_GAP / 2;

  // Time signature in left gutter
  const meterDigits = puzzle.score.measures[0]?.meter ?? [4, 4];
  meterDigits.forEach((digit, index) => {
    const t = svgEl('text', {
      x: BLUEPRINT_LEFT / 2,
      y: index === 0 ? 37 : 57,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      class: 'rc-staff-meter',
    });
    t.textContent = String(digit);
    svg.append(t);
  });

  // Single horizontal rhythm staff line & barlines
  svg.append(
    svgEl('line', {
      x1: BLUEPRINT_LEFT,
      x2: barRightX,
      y1: STAFF_Y,
      y2: STAFF_Y,
      class: 'rc-staff-line',
    }),
    svgEl('line', {
      x1: BLUEPRINT_LEFT,
      x2: BLUEPRINT_LEFT,
      y1: STAFF_Y - 15,
      y2: STAFF_Y + 15,
      'stroke-width': 1.8,
      class: 'rc-staff-barline',
    }),
    svgEl('line', {
      x1: centerBarX,
      x2: centerBarX,
      y1: STAFF_Y - 15,
      y2: STAFF_Y + 15,
      'stroke-width': 2,
      class: 'rc-staff-barline',
    }),
    svgEl('line', {
      x1: barRightX,
      x2: barRightX,
      y1: STAFF_Y - 15,
      y2: STAFF_Y + 15,
      'stroke-width': 1.6,
      class: 'rc-staff-barline',
    }),
    svgEl('line', {
      x1: barRightX + 6,
      x2: barRightX + 6,
      y1: STAFF_Y - 15,
      y2: STAFF_Y + 15,
      'stroke-width': 4,
      class: 'rc-staff-barline rc-staff-barline-final',
    }),
  );

  // Measure notes, rests, beams, flags, dots, articulations, and dynamics
  for (let m = 0; m < 2; m++) {
    const placed = workspace.events
      .filter(ev => ev.measure === m)
      .sort((a, b) => compare(a.start, b.start));

    const runs = groupBeamRuns(placed, policy.pulse);
    const beamedIds = new Set<string>();
    for (const run of runs) {
      if (run.length < 2) continue;
      for (const ev of run) beamedIds.add(ev.id);

      const firstStemX = noteheadX(puzzle, run[0]!) + STEM_DX;
      const lastStemX = noteheadX(puzzle, run[run.length - 1]!) + STEM_DX;
      svg.append(
        svgEl('line', {
          x1: firstStemX - 0.9,
          x2: lastStemX + 0.9,
          y1: STEM_TOP_Y,
          y2: STEM_TOP_Y,
          stroke: 'currentColor',
          'stroke-width': 4.4,
          'data-beam': 'true',
        }),
      );

      for (let i = 0; i < run.length; i++) {
        const curr = run[i]!;
        if (curr.type !== '16th') continue;
        const currStemX = noteheadX(puzzle, curr) + STEM_DX;
        const prevIs16 = i > 0 && run[i - 1]!.type === '16th';
        const next = run[i + 1];
        const nextIs16 = Boolean(next && next.type === '16th');
        if (nextIs16 && next) {
          const nextStemX = noteheadX(puzzle, next) + STEM_DX;
          svg.append(
            svgEl('line', {
              x1: currStemX - 0.9,
              x2: nextStemX + 0.9,
              y1: STEM_TOP_Y + 7,
              y2: STEM_TOP_Y + 7,
              stroke: 'currentColor',
              'stroke-width': 3.6,
              'data-beam': 'secondary',
            }),
          );
        } else if (!prevIs16) {
          const pointsLeft = i === run.length - 1;
          svg.append(
            svgEl('line', {
              x1: pointsLeft ? currStemX - 11 : currStemX - 0.9,
              x2: pointsLeft ? currStemX + 0.9 : currStemX + 11,
              y1: STEM_TOP_Y + 7,
              y2: STEM_TOP_Y + 7,
              stroke: 'currentColor',
              'stroke-width': 3.6,
              'data-beam': 'partial',
            }),
          );
        }
      }
    }

    for (const ev of placed) {
      const nx = noteheadX(puzzle, ev);
      const group = svgEl('g', {
        class: 'rc-staff-event',
        'data-event-id': ev.id,
        'data-kind': ev.kind,
        'data-value': ev.type,
      });

      if (ev.kind === 'rest') {
        group.append(renderPlacedRest(nx, ev.type));
        svg.append(group);
        continue;
      }

      const whole = ev.type === 'whole';
      const hollow = whole || ev.type === 'half';
      group.append(
        svgEl('ellipse', {
          cx: nx,
          cy: STAFF_Y,
          rx: whole ? 8.8 : 7.0,
          ry: whole ? 5.4 : 4.8,
          transform: whole ? '' : `rotate(-20 ${nx} ${STAFF_Y})`,
          fill: hollow ? 'var(--music-paper)' : 'currentColor',
          stroke: 'currentColor',
          'stroke-width': whole ? 2.1 : hollow ? 1.9 : 0.6,
          class: 'rc-staff-notehead',
        }),
      );

      if (!whole) {
        const sx = nx + STEM_DX;
        group.append(
          svgEl('line', {
            x1: sx,
            x2: sx,
            y1: STAFF_Y - 1.2,
            y2: STEM_TOP_Y,
            stroke: 'currentColor',
            'stroke-width': 1.8,
            class: 'rc-staff-stem',
          }),
        );
        if (!beamedIds.has(ev.id) && (ev.type === 'eighth' || ev.type === '16th')) {
          appendSingleFlags(group, ev.type, sx);
        }
      }

      const marks = markGeometry(puzzle, workspace, ev);
      if (marks.dot) {
        group.append(
          svgEl('circle', {
            cx: marks.dot.x,
            cy: marks.dot.y,
            r: 2.5,
            fill: 'currentColor',
            class: 'rc-staff-dot',
            'data-staff-mark': 'dot',
          }),
        );
      }

      if (marks.articulation) {
        if (ev.articulation === 'staccato') {
          group.append(
            svgEl('circle', {
              cx: marks.articulation.x,
              cy: marks.articulation.y,
              r: 2.4,
              fill: 'currentColor',
              class: 'rc-staff-art',
              'data-staff-mark': 'staccato',
            }),
          );
        } else if (ev.articulation === 'accent') {
          const ax = marks.articulation.x;
          const ay = marks.articulation.y;
          group.append(
            svgEl('path', {
              d: `M ${ax - 6.5} ${ay - 3.6} L ${ax + 6.5} ${ay} L ${ax - 6.5} ${ay + 3.6}`,
              fill: 'none',
              stroke: 'currentColor',
              'stroke-width': 2.0,
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
              class: 'rc-staff-art',
              'data-staff-mark': 'accent',
            }),
          );
        }
      }

      if (marks.dynamic && ev.dynamic) {
        const dynEl = svgEl('text', {
          x: marks.dynamic.x,
          y: marks.dynamic.y,
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
          class: 'rc-staff-dyn',
          'data-staff-mark': 'dynamic',
        });
        dynEl.textContent = ev.dynamic;
        group.append(dynEl);
      }

      svg.append(group);
    }
  }

  // Tapered ties connecting adjacent noteheads
  for (const pair of adjacentTiePairs(workspace, puzzle)) {
    if (!pair.alreadyTied) continue;
    const tg = tieGeometry(puzzle, pair.from, pair.to);
    svg.append(
      svgEl('path', {
        d: tg.pathD,
        fill: 'currentColor',
        class: 'rc-staff-tie',
        'data-staff-mark': 'tie',
      }),
    );
  }

  return svg;
}
