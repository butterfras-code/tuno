import { ledgerPositions } from '../apps/tunotes/domain/notation.ts';
import { clamp, inks, stepY, type Stamp, type Stroke, type Rect } from './model.ts';
import { outlines } from './stamp-paths.ts';

export const labels = {
  treble: 'Treble clef',
  bass: 'Bass clef',
  c: 'C clef',
  whole: 'Whole note',
  half: 'Half note',
  quarter: 'Quarter note',
  eighth: 'Eighth note',
  sharp: 'Sharp',
  flat: 'Flat',
  natural: 'Natural',
};
// Horizontal anchors in font units. Flagged notes retain the head center.
const centers: Record<Stamp, number> = {
  treble: 336, bass: 340, c: 350, whole: 230, half: 170, quarter: 166, eighth: 166,
  sharp: 124.5, flat: 113, natural: 84,
};
const paths = new Map<string, Path2D>();
export function placement(
  stamp: Stamp,
  x: number,
  y: number,
  ink: number,
  staff: boolean,
  spacing: number,
  stem: string,
): Stroke {
  // Steps run downwards from the middle line, in half-spaces.
  const raw = (y - 5000) / (spacing * 1250);
  const step = !staff
    ? null
    : stamp === 'treble'
      ? 2
      : stamp === 'bass'
        ? -2
        : stamp === 'c'
          ? clamp(Math.round(raw / 2) * 2, -4, 4)
          : clamp(Math.round(raw), -16, 16);
  return {
    stamp,
    ink,
    width: 1,
    down: stem === 'down' || (stem === 'auto' && (step ?? raw) <= 0),
    step,
    points: [Math.round(x), step === null ? Math.round(y) : stepY(step, spacing)],
  };
}
export function ledgers(s: Stroke) {
  return s.step == null || !s.stamp || !['whole', 'half', 'quarter', 'eighth'].includes(s.stamp)
    ? []
    : ledgerPositions(4 - s.step).map((p) => (4 - p - s.step!) * 125);
}
export function geometry(s: Stroke, frame: Rect, spacing: number) {
  const key = s.stamp!;
  const name =
    s.down && (key === 'half' || key === 'quarter' || key === 'eighth') ? (`${key}Down` as const) : key;
  // Bravura uses 250 units per staff space. The sheet setting spans four spaces.
  const scale = (frame.h * spacing) / 1000;
  return {
    name,
    scale,
    cx: centers[key],
    x: frame.x + (s.points[0]! * frame.w) / 10000,
    y: frame.y + (s.points[1]! * frame.h) / 10000,
  };
}
export function renderStamp(
  ctx: CanvasRenderingContext2D,
  s: Stroke,
  frame: Rect,
  spacing: number,
  hit?: number[],
) {
  const { name, scale, cx, x, y } = geometry(s, frame, spacing);
  let path = paths.get(name);
  if (!path) paths.set(name, (path = new Path2D(outlines[name])));
  if (hit && Math.abs(hit[0]! - x) > scale * 900) return false;
  const lines = ledgers(s);
  if (hit) {
    const u = (hit[0]! - x) / scale,
      v = (hit[1]! - y) / scale;
    if (
      (Math.abs(u) < cx + 35 && Math.abs(v) < 145) ||
      lines.some((l) => Math.abs(v - l) < 55 && Math.abs(u) < cx + 100)
    )
      return true;
    ctx.save();
    ctx.resetTransform();
    ctx.lineWidth = 90;
    const inside = ctx.isPointInPath(path, u + cx, -v) || ctx.isPointInStroke(path, u + cx, -v);
    ctx.restore();
    return inside;
  }
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(x, y);
  ctx.scale(scale, -scale);
  ctx.fillStyle = inks[s.ink]!;
  for (const l of lines) ctx.fillRect(-cx - 95, -l - 13, 2 * cx + 190, 26);
  ctx.translate(-cx, 0);
  ctx.fill(path);
  ctx.restore();
  return false;
}
export function stampIcon(key: Stamp) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', outlines[key]);
  path.setAttribute('transform', 'scale(1 -1)');
  svg.setAttribute(
    'viewBox',
    {
      treble: '-80 -1120 840 1800',
      bass: '-80 -330 850 1040',
      c: '-70 -540 840 1080',
      whole: '-110 -340 680 680',
      half: '-220 -920 780 1120',
      quarter: '-220 -920 780 1120',
      eighth: '-120 -920 800 1120',
      sharp: '-176 -400 600 800',
      flat: '-187 -500 600 800',
      natural: '-216 -400 600 800',
    }[key],
  );
  svg.setAttribute('aria-hidden', 'true');
  svg.append(path);
  return svg;
}
