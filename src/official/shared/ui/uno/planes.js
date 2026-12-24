// Surface changes from the owner's D study. These points define filled areas,
// not new coat marks. The center of the face turns before the ear roots.
// Weights are ordered C, D, B, A in the Practice coordinate system.
import { g, p } from './anatomy.js';
const M = (...v) => 'M' + v.flat(),
  C = (...v) => 'C' + v.flat(),
  Q = (...v) => 'Q' + v.flat();
const paint = (id, d, c, a) => g(id, p(d, c), '', 'opacity="' + a + '"');
const gradient = (id, x, y, stops) =>
  '<linearGradient id="fp-' +
  id +
  '" x1="0" y1="0" x2="' +
  x +
  '" y2="' +
  y +
  '">' +
  stops
    .map(([t, c, a]) => '<stop offset="' + t + '" stop-color="' + c + '" stop-opacity="' + a + '"/>')
    .join('') +
  '</linearGradient>';
export const faceColors =
  gradient('ridge', 0.04, 0.965, [
    [0, '#726472', 0],
    [0.28, '#756473', 0.13],
    [0.72, '#837373', 0.69],
    [1, '#705953', 0.2],
  ]) +
  gradient('slope', 0.64, 0.93, [
    [0, '#4f4249', 0.2],
    [0.4, '#42363c', 0.89],
    [1, '#282025', 0.95],
  ]) +
  gradient('socket', 0.15, 1, [
    [0, '#261c21', 0.02],
    [0.55, '#171319', 0.79],
    [1, '#1f1a1e', 0.31],
  ]) +
  gradient('bounce', 0.05, 1, [
    [0, '#937970', 0.04],
    [0.44, '#967b73', 0.55],
    [1, '#735f5e', 0],
  ]);
export function surfaces(l) {
  const {
    h,
    f,
    tip: [nx, ny],
    far,
    near,
    right,
    lip,
    z,
    u,
  } = l;
  const light = 0.71,
    depth = 0.71;
  // Stop between the orbits. Slide with the projected eye sockets, not the chin.
  const ax = far[0] + (near[0] - far[0]) * h(0.58, 0.53, 0.43, 0.46) + 2 * u;
  const ay = far[1] + (near[1] - far[1]) * 0.55 + h(8, 5, 4, 6) + 0.7 * z;
  const top = [ax, ay];

  const cheek = [h(712, 722, 750, 767) + 12 * u - 2, h(594, 585, 581, 570) + 3 * z];
  const [cx, cy] = cheek;
  const [sx, sy] = near;
  const [fx, fy] = far;
  const farStop = [h(667, 662, 660, 672) + 13 * u, h(534, 545, 554, 569) + 3 * z];
  const [lx, ly] = farStop;
  const mid = [ax + h(-5, 0, 11, 17), ay + h(15, 18, 16, 13) + z];
  const start = [ax + h(-12, -11, -7, -5), ay - 15];
  const end = [nx + h(1, -2, -11, -15), ny - 6];
  const side = [nx + h(27, 25, 21, 17), ny + h(17, 8, 1, -2)];
  const main =
    M(start) +
    Q(ax - 5, ay - 3, top) +
    C(mid[0], mid[1], cx - 8, cy - 12, cx, cy) +
    Q(right[0] - 4, right[1] + 3, lip) +
    Q(nx - 17, ny + 4, end) +
    C(nx - 17, ny - 16, ax - 16, ay + 1, start) +
    'Z';
  const cheekSide =
    M(top) +
    C(mid[0] - 3 * f, mid[1] + 3, cx - 5, cy - 12, cx, cy) +
    C(cx + 10, cy - 7, sx + 31, sy + 23, sx + 27, sy - 2) +
    Q(sx + 4, sy + 9, sx - 4, sy + 5) +
    Q(sx - 13, sy + 4, top) +
    'Z';
  // The nasal table narrows at its root and widens into the leather.
  const table =
    M(ax - 10, ay - 18) +
    C(ax - 2, ay + 3, nx - 12, ny - 19, end) +
    Q(nx + 4, ny - 12, nx + 19, ny - 3) +
    C(nx + 10, ny - 22, ax + 3, ay + 9, ax + 12, ay - 13) +
    Q(ax, ay - 23, ax - 10, ay - 18) +
    'Z';
  const nearReflect =
    M(sx - 15, sy + 5) +
    C(sx - 6, sy + 8, sx + 9, sy + 14, sx + 25, sy + 2) +
    C(sx + 18, sy + 13, sx + 14, sy + 17, sx + 1, sy + 19) +
    C(sx - 5, sy + 19, sx - 13, sy + 12, sx - 15, sy + 5);
  const farShadow =
    M(fx - 25, fy + 1) +
    Q(fx - 1, fy + 9, top) +
    C(ax - 11, ay + 11, lx + 11, ly - 10, lx, ly) +
    Q(fx - 27, fy + 21, fx - 25, fy + 1);
  const farGlint =
    M(fx - 20, fy + 5) + Q(fx - 2, fy + 14, fx + 10, fy + 5) + Q(fx - 8, fy + 25, fx - 20, fy + 5);
  const lower =
    M(side[0] - 7, side[1] - 5) +
    C(side[0] + 4, side[1] + 1, right[0] - 11, right[1] - 9, right[0] + 5, right[1] - 4) +
    Q(right[0] - 1, right[1], right[0] - 2, right[1] + 2) +
    Q(side[0] - 4, side[1] + 3, side[0] - 7, side[1] - 5);
  const sideLight =
    M(sx + 26, sy + 8) +
    Q(sx + 26, sy + 27, right[0] + 1, right[1] - 1) +
    Q(sx + 29, sy + 32, sx + 26, sy + 8);
  const crest =
    M(ax - 1, ay - 6) +
    C(ax - 7, ay + 5, nx - 11, ny - 17, nx - 15, ny - 9) +
    Q(nx - 8, ny - 14, nx - 1, ny - 14) +
    C(nx + 1, ny - 20, ax + 3, ay + 5, ax - 1, ay - 6);
  return g(
    'facial-depth',
    paint('cheek-away', farShadow, 'url(#fp-socket)', depth * (0.86 - 0.27 * f)) +
      paint('far-reflection', farGlint, 'url(#fp-bounce)', light * 0.42) +
      paint('bridge-side', main, 'url(#fp-slope)', depth) +
      paint('malar-plane', cheekSide, 'url(#fp-socket)', depth * (0.92 - 0.26 * f)) +
      paint('malar-return', nearReflect, 'url(#fp-bounce)', light * 0.58) +
      paint('dorsal-plane', table, 'url(#fp-ridge)', light) +
      paint('ridge-light', crest, 'url(#fp-bounce)', light * 0.31) +
      paint('cheek-reflection', sideLight, 'url(#fp-bounce)', light * 0.38) +
      paint('muzzle-turn', lower, 'url(#fp-bounce)', light * 0.32),
  );
}
