import type { Stroke } from './model.ts';

// 0..10000 describes the first sheet. Wider or taller margins can also
// receive ink. Expand the view symmetrically only as far as that ink goes.
export function extents(strokes: Stroke[]) {
  let extentX = 5000,
    extentY = 5000;
  for (const { points } of strokes) {
    for (let i = 0; i < points.length; i += 2) {
      extentX = Math.max(extentX, Math.abs(points[i]! - 5000));
      extentY = Math.max(extentY, Math.abs(points[i + 1]! - 5000));
    }
  }
  return { extentX, extentY };
}
export function project(
  { extentX, extentY }: ReturnType<typeof extents>,
  aspect: number,
  width: number,
  height: number,
) {
  const h = Math.min((width * 5000) / (extentX * aspect), (height * 5000) / extentY);
  const w = h * aspect;
  return { w, h, x: (width - w) / 2, y: (height - h) / 2 };
}

export function sheet(strokes: Stroke[], aspect: number, width: number, height: number) {
  return project(extents(strokes), aspect, width, height);
}
