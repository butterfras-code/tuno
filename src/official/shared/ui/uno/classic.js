import { breast } from './sternum.js';
import { bed as cushion, contacts } from './bed.js';
import { throat as section } from './neck.js';
import { receive } from './anatomy.js';
import { limb, chewAt } from './anatomy.js';
import { smooth } from './motion.js';
const ink = '#19151c',
  warm = '#f7e7cf',
  rad = Math.PI / 180;
const tr = (x, y = 0) => 'translate(' + x + ' ' + y + ')',
  rot = (a, x = 0, y = 0) => 'rotate(' + a + ' ' + x + ' ' + y + ')',
  sc = (x, y = x) => 'scale(' + x + ' ' + y + ')';
const g = (id, s, t = '', extra = '') =>
  '<g id="' + id + '" transform="' + t + '" ' + extra + '>' + s + '</g>';
const p = (d, c = ink, w = 0, l = ink) =>
  '<path d="' + d + '" fill="' + c + '" stroke="' + (w ? l : 'none') + '" stroke-width="' + w + '"/>';
const line = (d, c = ink, w = 2) => p(d, 'none', w, c);
const e = (x, y, a, b, c, w = 0) =>
  '<ellipse cx="' +
  x +
  '" cy="' +
  y +
  '" rx="' +
  a +
  '" ry="' +
  b +
  '" fill="' +
  c +
  '" stroke="' +
  ink +
  '" stroke-width="' +
  w +
  '"/>';
const grad = (id, a, b, c) =>
  '<linearGradient id="' +
  id +
  '" x1=".25" y1="0" x2=".65" y2="1"><stop stop-color="' +
  a +
  '"/><stop offset=".58" stop-color="' +
  b +
  '"/><stop offset="1" stop-color="' +
  c +
  '"/></linearGradient>';
const url = (n) => 'url(#' + n + ')';
const balanced = {
  w: 5.4,
  coat: '#34333e',
  shade: '#24222c',
  light: '#504e5c',
  muzzle: '#93837b',
  mx: -18,
  tilt: -3,
};
function face(d, m) {
  const { w, coat, shade, light, muzzle, mx } = d;
  const left = -44 + 3 * m.front + 8 * m.yaw,
    right = 38 + 2 * m.front + 8 * m.yaw;
  const eye = (near) => {
    const id = near ? 'near' : 'far',
      x = near ? right : left,
      y = near ? -15 : -19;
    const sy = near ? 1.18 : 1.1,
      sx = near ? 1.18 : 1.04 + 0.08 * m.yaw;
    const easeLid = m.front * (1 - m.blink);
    const ky = (1 - m.blink) * 13.0 * (1 + 0.055 * m.joy - 0.06 * m.grip);
    const lid =
        'M-16 2 C-10 ' +
        (2 + 4 * m.blink - 1.38 * ky + 2.6 * easeLid) +
        ' 8 ' +
        (2 + 4 * m.blink - 1.38 * ky + 2.6 * easeLid) +
        ' 16 2',
      lower = 'C8 ' + (2 + 4 * m.blink + ky * 0.96) + ' -10 ' + (2 + 4 * m.blink + ky * 0.96) + ' -16 2';
    const clip = id + '-aperture';
    return g(
      id + '-eye',
      p('M-23 5Q-15-20 1-18Q18-17 22 9Q3 20-23 5', shade) +
        '<clipPath id="' +
        clip +
        '"><path d="' +
        lid +
        lower +
        'Z"/></clipPath>' +
        g(
          id + '-contents',
          e(0, 0, 22, 20, '#d2af91') +
            g(
              id + '-pupil',
              e(0, 0, 12, 13, url('amber'), 1.7) +
                e(0, -1, 8.1 + m.joy, 9.8, ink) +
                e(-3.5, -5 + easeLid, 3, 3, '#fffcf0') +
                e(4, 1, 1.25, 1.25, '#ffe9b0'),
              tr(m.gaze + (near ? -1 : 1), m.gy * (1 - 0.37 * m.front)),
            ),
          '',
          'clip-path="' + url(clip) + '"',
        ) +
        g(id + '-upper-lid', line(lid, '#130f15', 3.6)) +
        g(
          id + '-lower-lid',
          line('M16 2' + lower, ink, 1.8) + line('M-12 10 Q-2 16 10 11', '#71616a', 1.55),
        ) +
        g(
          id + '-brow',
          p(
            near
              ? 'M-17-19Q-9-31 8-25Q16-22 18-16Q4-23-8-18Q-17-14-17-19'
              : 'M-17-17Q-10-28 5-27Q16-26 17-20Q-4-24-17-17',
            '#988073',
          ),
          tr(0, m.blink * 3 + 2 * m.front + (near ? -1 - 3 * m.joy - 3 * m.interest : 1 - 5 * m.joy)),
        ),
      tr(x, y) + rot(near ? 11 : -7) + sc(sx, sy),
    );
  };
  const dome = -77;
  const skull =
    'M-87-26C-81-55-62 ' +
    [dome, -17, dome] +
    'C' +
    [21, dome, 64, dome + 1, 83, -41] +
    'Q91-24 85 1C84 34 58 57 25 67Q-10 81-49 60Q-87 48-87-26Z';
  const ear = (near) => {
    const x = near ? 73 : -72,
      y = near ? -52 : -54;
    return g(
      near ? 'near-ear' : 'far-ear',
      p('M-15 7Q5-23 25-9C48 9 61 13 56 32Q52 58 29 78C17 87 10 63 7 40Q5 16-15 7Z', coat, w) +
        p('M-7 5Q12-9 34 9Q24 3 18 15Q12 31 19 53Q10 39 10 25Q7 9-7 5', light) +
        p('M19 19Q25 52 50 38Q40 65 26 72Q14 54 19 19', shade) +
        line('M24-1Q42 10 49 20', '#635e68', 2.6) +
        line('M-10 8Q6 8 8 27', ink, 2.7),
      tr(x + (near ? 6 : 3) * m.front + 5 * m.yaw, y - (near ? 1 : 5) * m.front) +
        rot(near ? 8 + m.earR + 3.2 * m.front : -5 + m.earL) +
        sc(near ? 1 - 0.08 * m.front - 0.12 * m.yaw : -0.89 - 0.06 * m.front - 0.11 * m.yaw, near ? 1.06 : 1),
    );
  };
  // The gray runs under the nose and wraps around the jowls. No inked
  // line separates coat colors across the cheek. The far pad narrows in
  // perspective and opens out as the nose passes the skull centerline.
  const turn = ((1 - m.front) * mx) / 21 + 0.89 * m.yaw;
  const offset = mx * (1 - m.front) + 22 * m.yaw;
  const snoutY = 15 + 3 * m.front;
  const sx = 1.08,
    sy = 1.1;
  const lip = 2 * turn,
    noseX = 3 * turn;
  const lx = -43 - 9 * turn,
    rx = 43 - 9 * turn;
  const ly = 24 - 2 * turn,
    ry = 24 + 2 * turn;
  const seam =
    'M' + [lx, ly] + 'C' + [lx + 5, 40, lip - 15, 42, lip, 36] + 'C' + [lip + 16, 42, rx - 6, 39, rx, ry];
  // The jaw opens in perspective. The hinge on the near side stays
  // higher than the chin through closure.
  const opening = Math.max(
    12 * (1 - m.chin) * (1 - m.sleep) * (1 - m.grip),
    m.smile * 19,
    m.jaw * 33,
    m.grip * 14,
  );
  const hx = turn * 3,
    depth = opening + 36;
  const jL = [-31 - 6 * turn, depth - 5 - 1.5 * turn],
    jR = [31 - 6 * turn, depth - 5 + 1.5 * turn];
  const lower = 'M' + jL + 'Q' + [hx, depth + 10, ...jR];
  const cavity =
    seam +
    'Q' +
    [rx - 6, depth - 13, ...jR] +
    'Q' +
    [hx, depth + 11, ...jL] +
    'Q' +
    [lx + 6, depth - 13, lx, ly] +
    'Z';
  const lowerJaw = g(
    'jaw',
    p(lower + 'C' + [25 - 5 * turn, depth + 15, -22 - 5 * turn, depth + 16, ...jL] + 'Z', '#766865', 3.5) +
      p('M' + jL + 'Q' + [hx - 2, depth + 10, ...jR] + 'Q' + [hx - 5, depth + 15, ...jL], '#9c887b') +
      line(lower, ink, 3.2),
  );
  const snout =
    g(
      'mouth',
      p(cavity, '#411e26', 3.2) +
        g(
          'tongue',
          p('M-19 1Q-8-5 0 0Q11-5 17 2C14 17-15 17-19 1Z', '#df8076', 1.9) +
            line('M-2 0L-2 6', '#a64548', 1.5),
          tr(hx, 36 + opening * 0.45) + sc(1, m.tongue * (1 - m.chin) * (1 - m.sleep) * smooth(opening / 10)),
        ) +
        receive(chewAt(0, 46, 1, 1.24, 0.65), lowerJaw),
    ) +
    g(
      'muzzle',
      p(
        'M' +
          [lx, ly] +
          'Q' +
          [lx, 5, -22 - 4 * turn, -11] +
          'Q' +
          [0, -20, 23 - 4 * turn, -11] +
          'Q' +
          [rx, 4, rx, ry],
        '#42404a',
      ) +
        p(
          'M' +
            [noseX - 18, 2] +
            'Q' +
            [-12 - 4 * turn, -17, -2 - 7 * turn, -21] +
            'Q' +
            [-8 - 3 * turn, -10, noseX - 5, 1],
          '#55505a',
        ) +
        p(
          seam +
            'C' +
            [rx - 1, 18, rx - 5, 11, rx - 12, 7] +
            'Q' +
            [rx - 14, 16, lip + 2, 19] +
            'Q' +
            [lx + 10, 15, lx + 11, 6] +
            'Q' +
            [lx + 1, 11, lx, ly] +
            'Z',
          muzzle,
        ) +
        p(
          'M' +
            [lx + 1, ly] +
            'Q' +
            [lx + 4, 15, lx + 11, 13] +
            'Q' +
            [lx + 13, 20, lip - 6, 21] +
            'Q' +
            [lx + 13, 18, lx + 1, ly],
          '#b6a08c',
        ) +
        p(seam + 'Q' + [rx - 10, 36, lip, 34] + 'Q' + [lx + 8, 39, lx, ly], '#71615f') +
        line(seam, ink, 3.6) +
        p(
          'M' +
            [noseX - 1.5, 21] +
            'Q' +
            [noseX, 29, lip - 1.7, 36] +
            'L' +
            [lip + 1.7, 36, noseX + 1.5, 21] +
            'Z',
          ink,
        ) +
        g(
          'nose',
          p('M-24 0C-24-11-10-12 0-12C15-12 24-11 24-1C24 10 8 20 0 20C-7 20-24 11-24 0Z', '#211e26', 3.6) +
            p('M-18-3Q-14-11 6-7Q-7-6-14-1Z', '#a49994') +
            p('M-20 3Q-12 1-10 11Q-18 9-20 3M20 3Q18 10 10 11Q12 1 20 3', '#100e12'),
          tr(noseX, 5) + rot(3 * turn - 1),
        ),
    );
  return (
    ear(false) +
    ear(true) +
    g(
      'skull',
      p(skull, coat, w) +
        p('M-67-38Q-48-75 6-70Q36-70 57-54Q22-67-12-59L-2-65Q-42-66-67-38', light) +
        p('M-66 2Q-47 51 2 45Q58 41 78-8Q73 62 8 68Q-53 65-66 2', shade) +
        p('M31 29Q61 15 65-3Q63 24 31 29', light) +
        line('M-56-49Q-37-68-6-68', '#82716b', 2),
    ) +
    eye(false) +
    eye(true) +
    g('snout', snout, tr(offset, snoutY) + sc(sx, sy))
  );
}
function anchors(d, m) {
  const x = 220 + m.dx - 78 * m.prone,
    y = 222 + m.dy + 81 * m.prone;
  const k = 0.975 * 0.865,
    angle = d.tilt + m.angle - 20 * m.chin;
  const dx = x - 4 + 17 * m.yaw - 32 * m.chin + 71 * Math.sin(m.angle * rad);
  const dy = y - 91 + 41 * m.prone + 115 * m.chin + 71 * (1 - Math.cos(m.angle * rad));
  return { x, y, angle, k, dx, dy };
}
function body(d, m, h) {
  const { w, coat, shade, light } = d,
    { x, y } = h,
    r = m.prone;
  const hipX = 294,
    hipY = 370;
  const near = limb(m, true, true, [x + 46 + 2 * m.shoulder, y + 40 + 4.2 * m.shoulder]),
    far = limb(m, false, true, [x - 36, y + 40 - 3.8 * m.shoulder]);
  // The far knee folds down and back to the hock. Its planted paw
  // points forward behind the wrist, leaving the flank visibly tucked.
  const rear = g(
    'pelvis',
    p(
      'M' +
        [-51, -65 + 21 * r] +
        'C' +
        [-103, -54 + 19 * r, -91, -16, -77, 9] +
        'Q-71 21-70 46L-42 57Q-28 61-19 32L13-30Z',
      shade,
      w,
    ) +
      g('knee-light', p('M-81-15Q-91-35-66-54Q-81-38-81-15', '#42404a'), tr(0, r * 18)) +
      g(
        'far-hind-paw',
        p(
          'M-70 40C-71 47-94 40-101 59Q-106 72-94 74Q-87 78-79 75Q-70 78-62 74L-41 72Q-30 70-38 53L-46 42',
          shade,
          4.3,
        ) +
          p('M-97 57Q-88 43-71 48Q-90 51-97 57', '#544f5a') +
          line('M-91 74Q-95 65-88 60M-78 75Q-82 67-74 63', ink, 2.5),
      ),
    tr(hipX, hipY),
  );
  const ring = section(
    m,
    true,
    x,
    y,
    g(
      'tag',
      e(0, 5, 4, 7, '#d49c48', 1.8) +
        e(0, 20, 11, 12, '#edac42', 2.3) +
        e(-2, 17, 7, 7, '#ffda76') +
        line('M-4 16V21Q0 28 4 21V16', '#753817', 2.5),
    ),
  );
  const { L, R, point } = ring;
  // In deep flexion the jaw folds over the strap. Slide the hidden
  // termination along the nape instead of closing the path across it.
  const cranial = (x, y, side) => {
    const [a, b] = point(side * 35, -34);
    return [x + (a - x) * m.chin, y + (b - y) * m.chin];
  };
  const ribs = breast(m, ring, near, far, true);
  const spine =
    'M' +
    cranial(h.dx - 33, h.dy + 22, -1) +
    'Q' +
    [point(-44, -26), L] +
    ribs.path +
    'C' +
    [
      [ribs.keel[0] + 25, ribs.keel[1] + 16 - 5 * r],
      [273, 389 + 32 * r],
      [295, 402 + 23 * r],
    ] +
    'Q354 411 349 370C' +
    [344, 299 - 29 * r, x + 82 + 54 * r, y + 30 - 48 * r, x + 60 + 43 * r, y - 2 + 8 * r + 9 * m.chin] +
    'Q' +
    [point(47, 25 + 15 * m.chin), R] +
    'Q' +
    [point(46, -21), cranial(h.dx + 37, h.dy + 19, 1)];
  const trunk = g(
    'torso',
    p(spine, coat, w) +
      '<clipPath id="ribcage"><path d="' +
      spine +
      '"/></clipPath>' +
      g(
        'coat-details',
        ring.neck +
          p(
            'M' +
              [x + 42, y + 7 + 23 * r] +
              'Q' +
              [324 - 74 * r, 274 + 2 * r, 340, 362] +
              'Q' +
              [320 - 74 * r, 301 - 9 * r, x + 42, y + 7 + 23 * r],
            light,
          ),
        '',
        'clip-path="url(#ribcage)"',
      ),
  );
  const hipTop = 'M' + [-36 + 10 * r, -26] + 'C' + [-19 + 5 * r, -82, 53, -61, 55, -1],
    haunch =
      'Q56 35 34 52Q46 79 21 80L-34 80Q-55 76-38 58Q-34 52-17 50Q' + [-52 + 12 * r, 24, -36 + 10 * r, -26];
  const thigh = g(
    'hindquarters',
    p(hipTop + haunch + 'Z', coat) +
      line(hipTop, ink, w * (1 - 0.96 * r)) +
      line('M55-1' + haunch, ink, w) +
      p(
        'M' +
          [-36 + 10 * r, -7] +
          'Q' +
          [-30 + 6 * r, -66, 24, -43] +
          'Q' +
          [-15 + 6 * r, -46, -36 + 10 * r, -7],
        light,
      ) +
      p('M42-20Q65 23 18 54L27 66Q15 55-19 55Q34 40 42-20', shade) +
      line('M-32 78Q-35 67-28 63M-17 79Q-19 69-12 65', ink, 2.3) +
      line('M-33 58Q-19 52 0 55', light, 2.6),
    tr(hipX, hipY) + tr(0, 80) + sc(1, 1 + 0.04 * m.up - 0.025 * m.lean - 0.026 * m.absorb) + tr(0, -80),
  );
  const { chest } = ribs;
  return (
    (m.wake ? contacts(m, true, near, far) : '') +
    rear +
    far.svg +
    trunk +
    thigh +
    g('bib', chest, '', 'clip-path="url(#ribcage)"') +
    near.svg +
    ring.collar
  );
}
export function brush(m) {
  const x = 425 - 33 * m.wag,
    y = 339 + 70 * m.prone - 98 * m.wag;
  return {
    contour:
      'M295 380C345 414 ' +
      [x - 28, y + 24, x - 8, y - 2] +
      'Q' +
      [x + 5, y - 15, x + 8, y] +
      'C' +
      [x + 1, y + 38] +
      ' 365 460 295 419Z',
    light: 'M319 401Q' + [x - 37, y + 58, x - 3, y + 1] + 'Q' + [x - 34, y + 65] + ' 319 401',
    tip: tr(x - 6, y + 8) + rot(-47),
  };
}
function tail(d, m) {
  const b = brush(m);
  return g(
    'tail',
    p(b.contour, d.coat, d.w) +
      p(b.light, d.light) +
      g('ivory', p('M-8-2Q-2-7 6-3L5 3 0 2-5 5Z', warm), b.tip),
  );
}
export function classic(m, prefix) {
  const d = balanced,
    h = anchors(d, m);
  const defs =
    '<defs>' +
    grad('limb', '#393137', '#2a252e', '#3b3035') +
    grad('coat', '#53484d', '#302a31', '#211e26') +
    grad('nose-tone', '#695653', '#33282a', '#1b151a') +
    grad('grey', '#76635b', '#ceaf96', '#a18173') +
    grad('amber', '#612c19', '#bf6326', '#ffbd51') +
    grad('red', '#ff5734', '#cf221e', '#861d21') +
    '</defs>';
  const head = g('head', face(d, m), tr(h.dx, h.dy) + rot(h.angle) + sc(h.k));
  const actor = e(253, 449, 175, 14, '#31181c25') + g('uno', tail(d, m) + body(d, m, h) + head);
  const area = m.area;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    area +
    '" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Uno ' +
    'Classic B">' +
    defs +
    (m.wake ? g('destination', cushion(true), tr(-70, 0) + sc(1.21, 1)) : '') +
    actor +
    '</svg>';
  return svg
    .replaceAll('id="', 'id="' + prefix + '-')
    .replaceAll('url(#', 'url(#' + prefix + '-')
    .replaceAll('href="#', 'href="#' + prefix + '-');
}
