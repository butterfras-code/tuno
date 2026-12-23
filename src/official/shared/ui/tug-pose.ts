import { rig } from './percy-tug.js';

export const tugName = 'Percy';
// The pose faces left in the drawing space. The scene mirrors the whole rig.
export function tugPose(prefix: string, tension: number, tilt: number, moving: boolean) {
  const frame = rig.dog(0, tension, tilt, tension * 7, moving ? 1 : 0);
  const scoped = (s: string) => s.replaceAll('id="', 'id="' + prefix).replaceAll('url(#', 'url(#' + prefix);
  return { defs: scoped(rig.defs), body: scoped(frame.body), head: scoped(frame.head), x: frame.x, y: frame.y };
}
