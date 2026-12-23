// Near pinna in the Studio's head-local drawing. Tables run Practice → D → B → front.
// The head moves the hidden insertion. A broad roll supports the hanging leather.
// Curves and reflected light share the same deformed frame so the glint cannot
// stay behind when the lobe changes direction.
import { g, p, tr } from './anatomy.js';

const coat = 'url(#expectant-coat)';
const angle = Math.PI / 180;
const M = (a) => 'M' + a;
const C = (...args) => 'C' + args.flat();

export function nearPinna(m, l) {
  const { h, fold, f, u } = l;
  const [x, y] = fold;
  // The temple does not pull the tip the full distance through a head tilt.
  // At rest the cheek supports the leather, limiting the free swing.
  const load = Math.tanh((m.angle - 38 * m.chin) / 20) * 12;
  const impulse = 17 * Math.tanh(m.earR / 17);
  const turn = (impulse * (1 - 0.22 * f) - load) * angle;
  const lift = impulse * 0.19;
  const w = h(1.05, 1.0, 0.955, 0.912) - 0.044 * u;
  const roll = h(19, 18, 17, 17) * w;
  const top = h(-2, -1, 0, -1) + lift * 0.42;
  // The edge of the skull retreats behind the cheek towards the front.
  const tipX = h(19, 18, 17, 17) - 2.3 * u;
  const tipY = h(58.6, 59.2, 58, 54.7);
  const reach = h(44, 39.5, 37.5, 37.4) * w;
  const edgeY = h(33, 35, 36, 34);
  // Local point in the pliable flap. Flexion increases below the fold.
  function point(a, b) {
    const below = Math.max(0, b - 5) / 56;
    const theta = turn * (0.34 + 0.66 * below);
    const dx = a - roll,
      dy = b - 5;
    return [
      a + dx * (Math.cos(theta) - 1) - dy * Math.sin(theta),
      b + lift * Math.min(1, below + 0.25) + dx * Math.sin(theta) + dy * (Math.cos(theta) - 1),
    ];
  }
  const at = (a, b) => point(w * a, b);
  const root = [-10, 10],
    crest = [roll, top + 2];
  const outer = point(reach, edgeY);
  const tip = point(tipX, tipY);
  const skin =
    M(root) +
    C([-6, top - 1], [roll * 0.46, top - 3], crest) +
    C([roll + 8 * w, top + 5], point(reach - 10.2, edgeY - 22), point(reach - 5.3, edgeY - 15)) +
    C(point(reach - 1.4, edgeY - 9.2), point(reach + 1.15, edgeY - 6), outer) +
    C(point(reach - 1.65, edgeY + 8.2), point(tipX + 8, tipY - 1), tip) +
    C(point(tipX - 6, tipY + 0.75), point(tipX - 6.5, tipY - 8.5), at(10, 38)) +
    C(at(10, 25), [3, 16], root) +
    'Z';
  // A rounded lower return, with no sharp edge across the center of the flap.
  const reverse =
    M(at(11, 26)) +
    C(at(15, 44), at(23, 47), point(reach - 2, edgeY - 8)) +
    C(point(reach + 1, edgeY + 2), point(tipX + 15, tipY + 8), point(tipX - 3, tipY + 6)) +
    C(at(4, 59), at(5, 27), at(11, 26)) +
    'Z';
  const gleam =
    M([2, top + 3]) +
    C([roll * 0.72, top - 1], [roll + 6 * w, top + 1], at(h(30, 29, 28, 28), h(21, 19, 18, 17))) +
    C(at(21, 14), at(22, 17), at(h(23, 22, 21, 20), h(29, 29, 28, 26))) +
    C(at(18, 17), [16 * w, top + 7], [2, top + 3]) +
    'Z';
  const curled =
    M(point(reach - 11, edgeY - 22)) +
    C(point(reach - 6, edgeY - 15), point(reach, edgeY - 11), point(reach - 3, edgeY - 0.5)) +
    C(point(reach - 3.6, edgeY - 8), point(reach - 8, edgeY - 14), point(reach - 11, edgeY - 22));
  const lip =
    M(point(reach - 3, edgeY + 3)) +
    C(point(reach - 6, edgeY + 11), point(tipX + 6, tipY - 4), point(tipX + 0.7, tipY - 3)) +
    C(point(tipX + 6, tipY - 7), point(reach - 8, edgeY + 12), point(reach - 3, edgeY + 3));
  const paint =
    g('underside', p(reverse, '#211a1d'), '', 'opacity=".74"') +
    g('ear-fold', p(gleam, '#806657')) +
    g('ear-return', p(curled, '#917665'), '', 'opacity="' + h(0.54, 0.39, 0.28, 0.23) + '"');
  const bounce = g('ear-edge', p(lip, '#625257'), '', 'opacity=".28"');
  return g(
    'ear',
    p(skin, coat) +
      '<clipPath id="near-ear-rim"><path d="' +
      skin +
      '"/></clipPath>' +
      g('ear-leather', paint + bounce, '', 'clip-path="url(#near-ear-rim)"') +
      p(skin, 'none', 2.7),
    tr(x, y),
  );
}
