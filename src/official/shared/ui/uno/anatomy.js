// Shared construction in local drawing units. Shoulder, elbow and wrist are
// centers. Two tapered edges share a tangent at the elbow, with an open root.
import { smooth } from './motion.js';
export const tr = (x, y = 0) => 'translate(' + x + ' ' + y + ')',
  rot = (a, x = 0, y = 0) => 'rotate(' + a + ' ' + x + ' ' + y + ')',
  sc = (x, y = x) => 'scale(' + x + ' ' + y + ')';
export const g = (id, s, t = '', attrs = '') =>
  '<g id="' + id + '" transform="' + t + '" ' + attrs + '>' + s + '</g>';
export const p = (d, c = 'none', w = 0, l = '#170f12') =>
  '<path d="' + d + '" fill="' + c + '" stroke="' + (w ? l : 'none') + '" stroke-width="' + w + '"/>';
export const line = (d, c, w = 2) => p(d, 'none', w, c);
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const diff = (a, b) => plus(a, b, -1);
const norm = (a) => Math.hypot(...a);
const unit = (a) => a.map((x) => x / norm(a));
const normal = ([x, y]) => [y, -x];
export function limb(m, near, flat, S) {
  const side = near ? 'near' : 'far',
    r = m.prone,
    h = near ? m.nearLift : m.farLift;
  const place = near ? m.nearStep : m.farStep;
  const k = flat ? 0.89 : 1,
    depth = near ? 1 : 0.965;
  const W = [
    (flat ? (near ? 270 : 182) : near ? 740 : 666) - (near ? 130 : 102) * k * place - (near ? 32 : 43) * h,
    (flat ? (near ? 430 : 423) : near ? 898 : 889) -
      Math.sin(Math.PI * place) * (near ? 10 : 15) -
      (near ? 79 : 85) * h,
  ];
  // A dog folds its upper arm against the ribcage. The forearm then goes
  // directly from the elbow to the carpus. Do not smooth one curve through
  // both bones or force every in-depth turn to retain its projected length.
  const upper = (flat ? 78 : 88) * depth,
    lower = (flat ? 99 : 109) * depth;
  const d = diff(W, S),
    len = norm(d),
    f = unit(d);
  const along = (len * len + upper * upper - lower * lower) / (2 * len);
  const limit = plus(plus(S, f, along), normal(f), Math.sqrt(Math.max(0, upper * upper - along * along)));
  const load = Math.sin(Math.PI * place);
  const drift = (near ? 6 : 4) + 7 * m.absorb + 8 * m.lean + 34 * h + 42 * r + 4 * load;
  const ex = Math.min(S[0] + drift, limit[0], W[0] + lower * 0.965);
  const ax = Math.sqrt(Math.max(0, upper ** 2 - (ex - S[0]) ** 2));
  const bx = Math.sqrt(Math.max(0, lower ** 2 - (W[0] - ex) ** 2));
  const ey = Math.min(S[1] + ax, Math.max(W[1] - bx, S[1] + ax * (0.954 - 0.09 * load - 0.073 * h)));
  // During a weight transfer the upper arm may turn into depth, but the
  // forearm must still span the elbow and wrist. Re-solve at the projected
  // lower limit before the wrist can collapse into the elbow.
  const minimum = lower * 0.89;
  const uMin = upper * 0.794;
  const mid = (len * len + uMin * uMin - minimum * minimum) / (2 * len);
  const minElbow = plus(plus(S, f, mid), normal(f), Math.sqrt(Math.max(0, uMin * uMin - mid * mid)));
  const ex2 = Math.max(ex, Math.min(limit[0], minElbow[0]));
  const top = W[1] - Math.sqrt(Math.max(0, minimum ** 2 - (ex2 - W[0]) ** 2));
  const E = [
    ex2,
    Math.min(
      ey,
      Math.max(top, S[1] + Math.sqrt(Math.max(0, uMin ** 2 - (ex2 - S[0]) ** 2))),
      S[1] + Math.sqrt(Math.max(0, upper ** 2 - (ex2 - S[0]) ** 2)),
    ),
  ];
  // Sit pretty needs a second elbow solution once the wrist folds
  // above the elbow. Sweep the carpus forward on an arc, with the paw
  // hanging below it. The grounded solution is unchanged at the handoff.
  if (m.beg) {
    const t = m.beg,
      angle = (near ? 2.36 : 2.47) * t;
    const elbow = plus(S, [(near ? -12 : 0) * k, upper * 0.89]);
    for (let i = 0; i < 2; i++) E[i] += (elbow[i] - E[i]) * t;
    const arc = plus(E, [-Math.sin(angle), Math.cos(angle)], lower * 0.94);
    for (let i = 0; i < 2; i++) W[i] += (arc[i] - W[i]) * smooth(t / 0.66);
  }
  const u = unit(diff(E, S)),
    v = unit(diff(W, E));
  const palm = flat ? 0.89 : 1,
    flex = -h * (near ? 35 : 27) - 2 * m.beg - place * 5 + (near ? 12 : 17) * Math.sin(Math.PI * place);
  const outline = flat ? '#19151c' : '#170f12',
    weight = flat ? 4.6 : 3.7;
  const coat = flat ? (near ? '#34333e' : '#24222c') : near ? 'url(#body-tone)' : 'url(#expectant-fold)';
  const light = flat ? '#565161' : '#605157';
  const at = (a, b) => plus(plus(E, v, a), normal(v), b);
  const radius = near ? 21 : 19;
  const end = (s) => plus(plus(W, v, 2), normal(v), s * 16);
  const cuff = near ? 31 : 22;
  // Carry the root of the arm around the ribs with the scapula. At full
  // fold a fixed horizontal cuff pinches the outside edge into a hook.
  const roll = smooth((u[0] - 0.19) / 0.68);
  const sweep = near ? smooth((r - 0.15) / 0.79) : 0;
  const inner = plus(S, [-cuff + roll * 10 - 19 * sweep, 4 + roll * 8 - 8 * sweep]);
  const outer = plus(S, [cuff - roll * 21, 2 - roll * 32]);
  const half = Math.acos(Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1]))) / 2;
  const length = Math.min(39, radius * Math.tan(half));
  const fold = at(length, -radius);
  // Taper the inside of the triceps into the forearm. As the blade rolls
  // forward there is no ink around the root or down to the elbow crease.
  const bend = Math.min(1, half / 0.78);
  const innerEnd = at(length + 21 + 5 * roll, -radius);
  const start = plus(inner, [8 * roll, 18 - 5 * roll]);
  const meet = at(length + 5 - bend, -radius - 3 * bend);
  const innerControl = plus(start, [2 + 8 * roll, 11 + 3 * roll]);
  const back = plus(E, normal(u), radius + 2);
  const high = plus(outer, [8 + 13 * roll, 15 - 10 * roll]);
  const tip = at(4, radius);
  const outside = plus(back, u, -12);
  const corner = plus(plus(back, u, 14 * bend), v, 3 * bend);
  const seam =
    'M' +
    start +
    'C' +
    [innerControl, meet, innerEnd] +
    'Q' +
    [at(64, -radius + 3), end(-1)] +
    'A16 16 0 0 0 ' +
    end(1) +
    'Q' +
    [at(61, radius - 1), at(24, radius)] +
    'C' +
    [tip, corner, outside] +
    'C' +
    [plus(outside, u, -23), plus(high, [9 + 11 * roll, 16 - 9 * roll]), high];
  const root =
    'Q' +
    [outer, plus(outer, [-9, -4])] +
    'Q' +
    [plus(S, [-14, -38 + roll * 11]), inner] +
    'Q' +
    [plus(inner, [0.5, 6]), start];
  const taper = (a, b, c, d) =>
    p('M' + a + 'Q' + [b, plus(c, d)] + 'L' + plus(c, d, -1) + 'Q' + [b, a], outline);
  const leg =
    p(seam + root, coat) +
    line(seam, outline, weight * 0.74) +
    taper(inner, plus(inner, [0.5, 6]), start, [1.45, -0.8]) +
    taper(plus(outer, [-7, -6]), plus(high, [-6 - 6 * roll, -11 + 7 * roll]), high, [
      1.5 - roll,
      -1.4 * roll,
    ]) +
    p(
      'M' +
        at(length + 21, -radius + 2) +
        'Q' +
        [at(64, -radius + 10), plus(end(-1), normal(v), 2)] +
        'Q' +
        [at(61, -radius + 4), at(length + 21, -radius + 2)],
      near ? (flat ? '#24232e' : '#251e25') : '#201a20',
    ) +
    p(
      'M' +
        at(12, radius - 5) +
        'Q' +
        [at(37, radius - 10), plus(end(1), normal(v), -7)] +
        'Q' +
        [at(45, radius - 4), at(12, radius - 5)],
      light,
    ) +
    p(
      'M' +
        plus(inner, [4, 1]) +
        'Q' +
        [plus(S, [-26 + roll * 14, -16 + roll * 8]), plus(S, [4, -21 + roll * 2])] +
        'Q' +
        [plus(S, [-14 + roll * 8, -10 + roll * 2]), plus(inner, [4, 1])],
      near ? light : coat,
    );
  const paw = g(
    side + '-paw',
    p('M-16 4Q-14-10 0-10Q17-10 17 11L17 21L-23 16Z', flat ? coat : near ? '#332b31' : '#282128') +
      p(
        'M-17 4C-20 10-36 12-36 26Q-36 35-25 35Q-19 40-8 36Q4 39 13 33Q20 29 17 5',
        flat ? coat : near ? '#332b31' : '#282128',
        weight,
      ) +
      p('M-32 25Q-20 3-1 7Q7 8 11 15Q-8 6-32 25', light) +
      line('M-24 35Q-25 24-15 19M-8 36Q-10 27 1 21', outline, weight * 0.7),
    rot(flex) + sc(palm * (1 - 0.13 * h), (flat ? 0.82 : 1) * (1 + 0.07 * h)),
  );
  return {
    S,
    E,
    W,
    svg: g(side + '-shoulder', g(side + '-foreleg', leg) + g(side + '-wrist', paw, tr(...W))),
  };
}
const biscuit =
  '<g id="practice-biscuit" transform="scale(1 1.45)">' +
  '<path fill="#ec9945" stroke="#542519" stroke-width="3" d="M-33-7C-44-24-60-7-49 0C-60 13-42 23-33 7H33C44 24 60 8 49 0C60-12 42-23 33-7Z"/>' +
  '<path stroke="#ffe29b" stroke-width="3" d="M-33-3H31M-46-8l3-1"/>' +
  '<path stroke="#a85a30" stroke-width="4" d="M-16 3h0M0 3h0M16 3h0"/></g>';

// Keep the mouth topology stable. At contact the jaw is brought in
// front of the biscuit by the retained renderer.
export function chewAt(x, y, angle, sx, sy) {
  return g('bite-point', g('small-reward', biscuit, rot(angle) + sc(sx, sy), 'class="treat"'), tr(x, y));
}
export function receive(stick, jaw) {
  return jaw + stick;
}
