import { p, g, line } from './anatomy.js';
import { smooth } from './motion.js';

// From the front edge of the neck to the underside of the ribs.
// The sternum recedes behind the nearer humerus as the elbows fold.
// The marking and the silhouette are evaluated in the same chest section.
export function breast(m, ring, near, far, flat) {
  const r = m.prone,
    q = m.chin,
    fold = smooth(r);
  const [sx, sy] = far.S,
    [nx, ny] = near.S;
  const width = nx - sx;
  const shoulder = [sx - (flat ? 26 : 27) + 7 * fold - 1.5 * (m.breath || 0), sy + 11 * r + 11 * q];
  const keel = [sx + width * (flat ? 0.32 : 0.47) + 5 * r, sy + (flat ? 78 : 91) - 7 * m.load + 5 * r];
  const [a, b] = shoulder,
    [c, d] = keel;
  const path =
    'C' +
    [ring.point(flat ? -46 : -50, 22 - 9 * q), [a - 1, b - 31 + 18 * r], shoulder] +
    'C' +
    [[a + 1, b + 34 - 16 * r], [c - 27, d - 18 + 6 * r], keel];
  // The upper boundary rotates away first. Longitudinal foreshortening
  // and the advance of the shoulder expose progressively less white coat.
  const x = a + (flat ? 45 : 43) + fold * (flat ? 30 : 9) + m.shoulder * 2 + q * (flat ? 24 : 12);
  const y = b - (flat ? 32 : 42) * (1 - 0.82 * r) + r * 7 - q * 9;
  function paint(u, v) {
    return [
      x + u * (1 - 0.32 * fold) + v * ((flat ? 0.31 : 0.21) * fold + 0.04 * m.shoulder) + v * v * 0.0008 * r,
      y + v * (1 - 0.46 * fold) - 0.2 * fold * u,
    ];
  }
  const mark = flat
    ? 'M' +
      paint(-17, 13) +
      'Q' +
      [paint(-12, 1), paint(-6, -4)] +
      'L' +
      [paint(-1, 3), paint(11, -2), paint(12, 8), paint(23, 5), paint(19, 35), paint(14, 31)] +
      'Q' +
      [paint(3, 61), paint(0, 82)] +
      'Q' +
      [paint(-17, 63), paint(-15, 44)] +
      'L' +
      [paint(-21, 50), paint(-17, 25), paint(-24, 32)] +
      'Z'
    : 'M' +
      paint(-6, -2) +
      'L' +
      [
        paint(0, 1),
        paint(5, -6),
        paint(8, -1),
        paint(16, -4),
        paint(13, 20),
        paint(18, 17),
        paint(13, 47),
        paint(10, 39),
      ] +
      'Q' +
      [paint(0, 65), paint(6, 84)] +
      'Q' +
      [paint(-9, 69), paint(-13, 43)] +
      'L' +
      [paint(-5, 22), paint(-12, 27)] +
      'Z';
  const top = flat
    ? [
        [-18, 12],
        [-7, 0],
        [-1, 7],
        [11, 2],
        [13, 10],
        [20, 8],
        [17, 17],
        [-2, 21],
      ]
    : [
        [-8, 15],
        [-6, 0],
        [0, 3],
        [5, -3],
        [8, 2],
        [14, 0],
        [11, 19],
        [3, 13],
        [-1, 18],
      ];
  const marking = g(
    'blaze',
    p(mark, flat ? '#f7e7cf' : '#f4d9b7') +
      p('M' + top.map(([u, v]) => paint(u, v)) + 'Z', flat ? '#c6a88b' : '#c7a384'),
  );
  const light =
    'M' +
    [a + 9, b + 5] +
    'Q' +
    [a + 8, b - 26 + 16 * r, a + 26, b - 40 + 27 * r] +
    'Q' +
    [a + 13, b - 17 + 14 * r, a + 18, b + 23 - 12 * r] +
    'Z';
  const shade = g(
    'breast-light',
    p(light, flat ? '#514f5c' : '#615158'),
    '',
    'opacity="' + (0.86 - 0.65 * fold) + '"',
  );
  return { path, keel, chest: g('chest', shade + marking) };
}
