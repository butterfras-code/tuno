import { smooth } from './motion.js';
import { g, tr, rot, p, line } from './anatomy.js';

// The coat, strap and D-ring share a moving cross-section of the neck.
// L/R are silhouette knots, in drawing coordinates. The tag hangs in
// world space even when the cross-section tilts as the dog lies down.
export function throat(m, flat, x, y, tag) {
  const r = m.prone,
    q = m.chin;
  // The three-quarter drawing exposes the nape as the chin lowers. Slide
  // the whole section towards the jaw, then roll its far end under the
  // ear. The same two pose channels drive Settle, Wake and interruptions.
  // Classic's forward-facing skull already covers the throat here.
  const prone = flat ? 0 : smooth((r - 0.25) / 0.75);
  const fold = prone * q;
  const cx =
    x +
    (flat ? -2 : 722) +
    (flat ? 6 : 8) * m.yaw +
    0.27 * m.angle +
    (flat ? 8 : 14) * r +
    (flat ? 7 : 20) * q -
    6 * prone -
    (17 + 22 * q) * fold;
  const cy = y + (flat ? -35 : 619) + (flat ? 33 : 44) * r + (flat ? 33 : 42) * q - 6 * prone * (1 - q);
  const a =
    (flat ? -4 : -9) +
    m.angle * 0.19 +
    2.7 * m.body -
    1.2 * m.shoulder -
    19 * r -
    13 * q -
    4 * prone -
    18 * fold;
  const w = (flat ? 46 : 50) + 2 * m.front - 2 * q - 4 * fold,
    sag = (flat ? 15 : 18) - 4 * r - 3 * fold,
    depth = flat ? 16 : 15;
  const theta = (a * Math.PI) / 180;
  const point = (X, Y) => [
    cx + X * Math.cos(theta) - Y * Math.sin(theta),
    cy + X * Math.sin(theta) + Y * Math.cos(theta),
  ];
  const T = tr(cx, cy) + rot(a);
  const L = point(-w, 2),
    R = point(w, 2);
  const edge = (x, y) => [x, sag * (1 - (x / w) ** 2) + y];
  const run = (from, to, y) => 'Q' + [(from + to) / 2, sag * (1 - (from * to) / (w * w)) + y, ...edge(to, y)];
  const arc = (a, b, y) => 'M' + edge(a, y) + run(a, b, y);
  const band = (a, b, top, bottom) => arc(a, b, top) + 'L' + edge(b, bottom) + run(b, a, bottom) + 'Z';
  // As the band rolls, its projected ring moves towards the middle.
  // The pendant then rests inside the crook of the folded foreleg.
  const pin = edge((flat ? -10 : -9) + m.front * 5 + 3 * m.yaw + 7 * fold, depth - 1.5);
  const shade = flat ? '#22202b' : '#281f24',
    ink = flat ? '#19151c' : '#170f12';
  const neck = g(
    'neck',
    p('M-43 -35Q-10 -1 42 -34Q22 15 -14 6Q-35 0 -43 -35', shade) +
      p('M-43 -24Q-44 14 -20 32Q-49 23 -43 -24', flat ? '#535160' : '#69565a') +
      p('M43 -22Q44 3 29 20Q48 10 43 -22', flat ? '#494856' : '#5a4b51'),
    T,
  );
  const collar = g(
    'collar',
    p(band(-w + 2, w - 2, depth - 1, depth + 5), shade) +
      p(band(-w - 1, w + 1, 0, depth), flat ? '#eb3a2e' : 'url(#expectant-red)', flat ? 3.6 : 2.6, ink) +
      p(band(-w, -w + 7, 1, depth - 1), '#83171b') +
      p(band(w - 7, w, 1, depth - 1), '#8c1d1c') +
      line(arc(-w + 7, w - 9, 3.2), flat ? '#ff9873' : '#ff875d', flat ? 2.2 : 1.7) +
      p(band(-w + 14, -w + 22, -0.3, depth + 0.4), flat ? '#d6a359' : '#583a30', 1.9, ink) +
      line(arc(-w + 16, -w + 21, 2), '#ffd091', 1.5) +
      g('pendant', tag, tr(...pin) + rot(-a + m.tag * 0.84 - 5 * r + 8 * q - 12 * fold)),
    T,
  );
  return { L, R, point, neck, collar, fold };
}
