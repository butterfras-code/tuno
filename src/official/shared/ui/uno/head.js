import { nearPinna } from './ear.js';
import { surfaces } from './planes.js';
// All landmarks are head-local at the Practice neck pivot. Values in each row
// are authored in order C, D, B, A. The shot labels describe a drawing intent.
import { g, p, tr, sc, rot, line, receive, chewAt } from './anatomy.js';
import { smooth } from './motion.js';
import { temple, cheekLight, leather, freckles, bridgeLight } from './coat.js';
const clamp = (x) => Math.min(1, Math.max(0, x));
const ink = '#170f12',
  coat = 'url(#expectant-coat)',
  grey = 'url(#expectant-grey)';
const rad = Math.PI / 180;
const oval = (x, y, a, b, c) =>
  '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="' + c + '"/>';
const opacity = (x) => 'opacity="' + clamp(x) + '"';
const mix = (a, b, f) => a + (b - a) * f;
const blend = (a, b, f) => a.map((v, j) => mix(v, b[j], f));
const q = (...v) => 'Q' + v.flat(),
  c = (...v) => 'C' + v.flat(),
  M = (v) => 'M' + v;

function interp(f) {
  const n = Math.min(2, Math.floor(f * 3)),
    u = f * 3 - n;
  return (...E) => {
    const a = E[n],
      b = E[n + 1],
      j = n ? (b - E[n - 1]) * 0.5 : b - a,
      k = n === 2 ? b - a : (E[n + 2] - a) * 0.5;
    return mix(a, b, smooth(u)) + u * (1 - u) * (j * (1 - u) - k * u);
  };
}
function landmarks(m) {
  const f = clamp(m.front),
    u = m.yaw,
    h = interp(f);
  const P = (a, b, d, e, depth = 0) => [h(a[0], b[0], d[0], e[0]) + depth * u, h(a[1], b[1], d[1], e[1])];
  const z = m.pitch || 0;
  const tip = P([654, 544], [665, 559], [688, 571], [721, 578], 28);
  const lip = P([645, 569], [660, 581], [686, 592], [721, 598], 26);
  const bite = P([651, 582], [665, 590], [689, 601], [721, 605], 25);
  const hinge = P([694, 591], [719, 587], [740, 587], [754, 586], 16);
  const left = P([636, 577], [647, 582], [664, 589], [691, 591], 19);
  const right = P([695, 594], [716, 592], [735, 591], [752, 591], 16);
  const far = P([688, 529], [683, 528], [685, 528], [695, 528], 13);
  const near = P([729, 544], [736, 538], [741, 533], [747, 527], 12);
  const ear = P([708, 526], [679, 515], [678, 511], [676, 503], 4);
  const fold = P([766, 526], [768, 518], [766, 511], [764, 505], 3);
  for (const v of [tip, lip, bite, left, right, hinge]) v[1] += z * (v === tip ? 6 : v === hinge ? 2 : 4.7);
  for (const v of [far, near]) v[1] += z * 2;
  const tilt = Math.atan2(near[1] - far[1], near[0] - far[0]) / rad;
  const eyes = [far, near].map(([x, y], i) => [
    x,
    y,
    tilt + (i ? h(8, 6, 5, 6) : -h(25, 19, 11, 7)),
    i ? h(0.85, 0.84, 0.83, 0.806) - 0.077 * u : h(0.545, 0.642, 0.739, 0.797) + 0.075 * u,
    i ? h(0.82, 0.83, 0.83, 0.81) : h(0.59, 0.69, 0.765, 0.8),
  ]);
  return {
    h,
    f,
    u,
    z,
    tip,
    lip,
    bite,
    hinge,
    left,
    right,
    far,
    near,
    ear,
    fold,
    eyes,
  };
}
function eyelids(m, l) {
  const { f, u, eyes } = l;
  return eyes
    .map(([x, y, angle, sx, sy], i) => {
      const key = i ? 'near' : 'far',
        blink = clamp(m.blink),
        lift = 1 - blink;
      const upper = 2 + blink * 1.25 - lift * (14 - f * (i ? 1.68 : 1.86) + 0.45 * m.joy);
      const lower = 2 + blink * 1.25 + lift * (10 - 0.35 * f + 0.12 * m.interest);
      const lid =
        'M-15 ' +
        (1 + 2.25 * blink) +
        c(-9, upper - 0.58 * i * f * lift, 7, upper + 0.23 * f, 15, 1 + 2.25 * blink);
      const base = c(7, lower, -9, lower, -15, 1 + 2.25 * blink),
        aperture = lid + base + 'Z';
      const gx = m.gaze + (i ? -1.68 + 0.83 * f : 0.32 + 0.64 * f) - 0.65 * u;
      const gy = m.gy * (1 - 0.36 * f) - 0.75 + 1.64 * f;
      const a = angle * rad,
        dx = Math.cos(a) * gx + Math.sin(a) * gy,
        dy = Math.cos(a) * gy - Math.sin(a) * gx;
      const pupil = g(
        key + '-pupil',
        oval(0, 0, 9.5, 10, ink) +
          oval(0, 0, 8.15, 8.68, 'url(#expectant-iris)') +
          oval(0, -1, 5.65 + m.joy * 0.65 + 0.28 * f, 6.6 + 0.3 * f, '#211517') +
          g(
            key + '-lights',
            oval(-3, -3.6 + 0.34 * f, 2.05 - 0.05 * f, 2.05 - 0.05 * f, '#fff9e7') +
              oval(3.2, 0.7 * f, 1 - 0.26 * f, 1 - 0.26 * f, '#ffe7bd'),
            rot(-angle * f),
          ),
        tr(dx, dy),
      );
      return g(
        key + '-eye',
        p('M-22 4Q-8-23 8-14Q18-7 21 8Q6 6 0 11Q-13 12-22 4', '#271f22') +
          '<clipPath id="' +
          key +
          '-aperture"><path d="' +
          aperture +
          '"/></clipPath>' +
          g(key + '-contents', p(aperture, '#d6ae88') + pupil, '', 'clip-path="url(#' + key + '-aperture)"') +
          line('M15 ' + (1 + 2.25 * blink) + base, ink, 1.95) +
          line(lid, '#100c10', 3.1) +
          p('M-13 8Q-5 14 10 9Q0 17-13 8', '#866a59') +
          g(
            key + '-brow',
            p(i ? 'M-21-15Q-6-37 17-19Q-3-28-21-15' : 'M-10-17Q2-29 15-17Q3-23-10-17', '#886b59'),
            tr(0, blink * 3 - m.joy * (2.6 - f) - m.interest * (i ? 3.5 : 1) + f * (i ? 1.1 : 1.6)) +
              rot((i ? -1 : 1) * m.sleep * 7),
          ),
        tr(x, y) + rot(angle) + sc(sx, sy),
      );
    })
    .join('');
}
function pinnae(m, l) {
  const { f, u, h, ear } = l;
  // Root remains tucked behind its temple. Only the hanging lobe swings.
  return (
    g(
      'far-ear',
      p(
        'M5 9' +
          q(-7, -10, -31, 5) +
          c(-44, 15, -55, 9 + 12 * f, -48, 30) +
          q(-40 - 5 * f, 53, -26 - 4 * f, 59 - 5 * f) +
          q(-18 - 4 * f, 61, -16, 42) +
          q(-15, 13, 5, 9) +
          'Z',
        coat,
        3.1,
      ) +
        p('M-46 22Q-42 15-34 14Q-20 1-7 5Q-23 10-28 33Q-29 23-27 16Q-38 17-46 22', '#675451') +
        p('M-37 43Q-26 49-19 22Q-19 46-24 56Q-30 55-37 43', '#221a1d'),
      tr(...ear) +
        rot(m.earL * (1 - 0.35 * f) + 3 * f) +
        sc(h(0.49, 0.57, 0.65, 0.744) + 0.09 * u, h(0.39, 0.723, 0.853, 0.785)),
    ) + nearPinna(m, l)
  );
}
// One continuous edge. The far cheek takes the silhouette from the nose.
function structure(m, l) {
  const { f, u, h, tip, left: L, lip, far, near } = l;
  const bend = h(0, 1.12, 0.94, 0.88);
  const root = [h(673, 664, 662, 665) + 3 * u, h(526, 531, 535, 536)];
  const crown =
    M(root) +
    q(
      h(679, 671, 671, 669) + 4 * u,
      h(503, 494, 488, 486),
      h(703, 705, 711, 720) + 4 * u,
      h(505, 497, 490, 487),
    ) +
    q(
      h(743, 746, 750, 759) + 5 * u,
      h(501, 495, 489, 486),
      h(765, 765, 766, 771) + 4 * u,
      h(524, 518, 516, 519),
    ) +
    q(h(782, 781, 780, 778) + 3 * u, h(527, 531, 531, 534), h(781, 780, 779, 777) + 3 * u - 0.8 * bend, 551) +
    'L' +
    [h(781, 779, 774, 769) + 4 * u - 4.6 * bend, h(579, 575, 573, 572)] +
    q(
      h(779, 775, 767, 763) + 7 * u - 6 * bend,
      h(601, 598, 594, 591),
      h(771, 765, 756, 749) + 10 * u - 4 * bend,
      h(611, 606, 603, 602),
    );
  const jaw = [h(663, 672, 680, 693) + 11 * u, h(600, 597, 600, 604)];
  const bottom = c(
    h(759, 752, 741, 737) + 11 * u - 3 * bend,
    h(638, 631, 623, 617) - 27 * m.chin,
    h(701, 700, 704, 709) + 11 * u,
    h(656, 646, 635, 620) - 38 * m.chin,
    jaw,
  );
  const a = (15 - 17 * f + 5 * u) * rad,
    leather = (x, y) => [
      tip[0] + 0.77 * (x * Math.cos(a) - y * Math.sin(a)),
      tip[1] + 0.77 * (y * Math.cos(a) + x * Math.sin(a)),
    ];
  const pad = blend(leather(-17, 7), [tip[0] - 21, tip[1] + 1], smooth(f));
  const control = [L[0] - 3 + 6 * f, L[1] - 16 + 2 * f];
  const turn = smooth((f - 0.08) / 0.385);
  const edge = blend(L, [root[0] - 1 + f * 7 + bend * 3.4, 578], turn);
  const rim =
    c(h(644, 662, 673, 681) + 9 * u, 598, edge[0] + 1 + 6 * f, 592 - 9 * Math.sin(f * 3.14), edge) +
    q(blend(control, [root[0] - 1 + 1.4 * bend, 564], turn), blend(pad, [root[0] - 1, 553], turn)) +
    q(blend(leather(-10, -7), [root[0] - 1, 550], turn), blend(leather(1, -10), [root[0] - 1, 547], turn)) +
    c(
      blend([leather(1, -10)[0] + 5, leather(1, -10)[1] - 1], [root[0] - 1, 544], turn),
      [root[0] - 1, root[1] + 11 - 7 * turn],
      root,
    );
  const contour = crown + bottom + rim + 'Z';
  Object.assign(l, { pad, control });
  const plane =
    'M' +
    [root[0], root[1] + 10] +
    q(676, 495, 710, 489) +
    q(746, 483, 759, 505) +
    q(736, 491, 711, 499) +
    'l5 -5' +
    q(678, 502, root[0], root[1] + 10);
  const planes =
    g(
      'profile-planes',
      temple + g('softened-return', cheekLight, '', opacity(0.29)),
      tr(-3 * f, -12 * f),
      opacity(1 - smooth(f / 0.85)),
    ) +
    g(
      'turn-planes',
      p(plane, '#615357') +
        p(
          'M659 537 Q674 584 696 588 L691 579 Q712 604 744 593 Q771 580 777 539 Q790 610 736 628 L668 618Z',
          '#251c20',
        ) +
        g(
          'side-return',
          p(
            'M664 541Q673 569 690 576L687 581Q665 569 664 541M768 534Q771 563 742 585Q774 574 768 534',
            '#584746',
          ),
          '',
          opacity(0.29),
        ),
      tr(4 * u, 0),
      opacity(smooth(f / 0.85)),
    );
  return (
    p(contour, coat) +
    line(crown, ink, 4 - 0.7 * f) +
    g('continuous-profile', line(M(jaw) + rim, ink, 4 - 0.7 * f)) +
    '<clipPath id="cranium"><path d="' +
    contour +
    '"/></clipPath>' +
    g('planes', planes + surfaces(l), '', 'clip-path="url(#cranium)"')
  );
}
function snout(m, l) {
  const { h, f, u, tip, lip, bite, hinge, left: L, right: R, control, pad } = l;
  const [x, y] = tip,
    [b, v] = lip;
  const upper = [
    L,
    [h(638, 649, 670, 699) + 21 * u, h(566, 586, 596, 602)],
    lip,
    [b + h(6, 9, 11, 8), v + h(4, 5, 5, 4)],
    [b + h(17, 24, 24, 18), v + h(13, 11, 6, 2)],
    [R[0] - h(23, 14, 11, 7), R[1] + h(-3, 4, 7, 10)],
    R,
  ];
  const seam = M(L) + q(...upper.slice(1));
  const open = Math.max(0.84 * m.jaw, 0.62 * (m.receive ?? 0), 0.37 * m.grip, 0.45 * m.smile);
  const k = smooth(open / 0.092);
  // The open lip recedes in perspective. The near hinge stays on the cheek.
  const JL = [L[0] + f * 4 + 4 * open, L[1] + f * 5 + open * (28 + 4 * f)];
  const JR = [R[0] - 2 - 4 * open, R[1] + f * 3 + open * (7 + 25 * f)];
  const V = [b + 6 * (1 - f), v + 7 + 36 * open];
  const ctrl = (a, t) => JL.map((w, j) => w * (1 - a) * (1 - t) + V[j] * (a + t - 2 * a * t) + JR[j] * a * t);
  const lower = upper.map((pt, j) => blend(pt, ctrl(Math.floor(j / 2) / 3, Math.ceil(j / 2) / 3), k));
  const base = M(lower[0]) + q(...lower.slice(1));
  // Ease from the original Practice chin into the turning jaw. Convert its
  // two quadratic arcs to cubic controls so the same lower lip stays closed.
  const profile = (1 - smooth(f * 3)) * (1 - k);
  const bottomY = v + h(28, 24, 19, 16) + open * 27;
  const bottomX = b + h(13, 11, 6, 1);
  const leftChin = [636, 598],
    rightChin = [700, 604],
    low = [662, 597];
  const bottom = blend([bottomX, bottomY], low, profile);
  const corner = (a, b, pt) => blend(pt, blend(a, b, 2 / 3), profile);
  const lowerEdge =
    base +
    c(
      corner(lower[6], rightChin, [R[0] - 6, lower[6][1] + 14]),
      corner(low, rightChin, [bottomX + 14, bottomY]),
      bottom,
    ) +
    c(
      corner(low, leftChin, [bottomX - 14, bottomY]),
      corner(lower[0], leftChin, [lower[0][0] - 3, lower[0][1] + 13]),
      lower[0],
    ) +
    'Z';
  const cavity = seam + q(hinge, JR) + q(V, JL) + q([L[0] - 3, L[1] + 6], L) + 'Z';
  const jaw = g(
    'jaw',
    g(
      'chin',
      p(lowerEdge, grey, 2.67 * (1 - profile) * (k + (1 - k) * (1 - 0.52 * f))) +
        line(base, '#25151a', 2.85 * k),
    ),
  );
  const throat = g(
    'oral-cavity',
    p(cavity, '#351920', 2) +
      g(
        'tongue',
        p('M-15 1Q-10-4 0-2Q10-5 15 1Q13 7-4 7Q-13 7-15 1', '#d9756a') + line('M0-2l-1 4', '#a64c51', 1.3),
        tr(b + 8 * (1 - f), v + open * 21) + rot(13 * (1 - f)) + sc(1, smooth(open / 0.42)),
        opacity(m.tongue * (1 - m.grip)),
      ),
    '',
    opacity(k),
  );
  const farWidth = x - L[0];
  const practice = 1 - smooth(3 * f);
  const at = (point, seated) => blend(point, seated, practice);
  const end = [657, 549];
  const silver =
    seam +
    c(
      at([R[0] + 7 * (1 - f), R[1] + 2], [703, 600.6666667]),
      at([R[0] + 3 * (1 - f), R[1] - 6], [706.3333333, 601.3333333]),
      at([R[0] - 3 * f, R[1] - 6], [705, 596]),
    ) +
    c(
      at([R[0] - h(9, 13, 12, 7), R[1] - 5], [705, 586]),
      at([x + h(36, 30, 23, 24) + h(2, 3, 2, 1), y + h(33, 19, 3, -8) - h(1, 1.4, 0.7, 0)], [686, 593]),
      at([x + h(29, 22, 19, 14) + h(2, 3.6, 2.7, 1.4), y + h(25, 13, 4, 2) - h(1, 2.4, 1.8, 1)], [683, 569]),
    ) +
    q(at([x + 26 * (1 - f), y + h(7, 2, 2, 5)], [684, 555]), at([x + 1, y + 6], end)) +
    q(at([x - farWidth * 0.58, y + 6], end), pad) +
    q(control, L) +
    'Z';
  const farEdge = M(pad) + q(control, L);
  const muzzle = g(
    'near-lip',
    g('grizzle', p(silver, grey), '', opacity(1 - 0.155 * f)) +
      line(farEdge, ink, 3.45 * (1 - smooth((f - 0.58) / 0.3))) +
      g(
        'profile-glint',
        bridgeLight,
        tr(32 * f, 38 * f),
        opacity(1 - smooth(f / 0.27)) + ' clip-path="url(#cranium)"',
      ) +
      line(seam, ink, 3.55 - 0.69 * f) +
      line(M(at([x, y + 9], [645, 554])) + 'L' + lip, ink, 3.2 - 0.84 * f + 0.35 * practice) +
      g('freckles', freckles, tr(x - 654 - 4 * f, y - 544 - 12 * f) + sc(1), opacity(1 - 0.32 * f)) +
      g(
        'far-freckles',
        freckles,
        tr(x + 657, y - 544 - 12 * f) + sc(-1, 1),
        opacity(0.69 * smooth((f - 0.54) / 0.46)),
      ) +
      g('nose-plane', leather, tr(x - 654, y - 544) + rot(-17 * f + 5 * u, 654, 544)),
  );
  return g('muzzle', throat + receive(chewAt(...bite, 0.7, 1.045, 0.65), jaw) + muzzle);
}

// The cheek rim and graying muzzle share the projected pad and control.
export function head(m) {
  const l = landmarks(m);
  const cranium = structure(m, l);
  return g('head', pinnae(m, l) + cranium + snout(m, l) + eyelids(m, l));
}
