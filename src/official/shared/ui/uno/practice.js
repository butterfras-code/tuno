import { breast } from './sternum.js';
import { contacts } from './bed.js';
import { throat as section } from './neck.js';
import { receive } from './anatomy.js';
import { smooth } from './motion.js';
import { tr, rot, sc, g, p, line, limb, chewAt } from './anatomy.js';
import {
  tag,
  shadows,
  defs,
  tail,
  rear,
  thigh,
  temple,
  cheekLight,
  bridgeLight,
  freckles,
  leather,
} from './coat.js';
const ink = '#170f12',
  coat = 'url(#expectant-coat)',
  tone = 'url(#body-tone)',
  grey = 'url(#expectant-grey)';
const oval = (x, y, a, b, c) =>
  '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="' + c + '"/>';
function eyes(m) {
  const yaw = m.yaw,
    F = m.front;
  function eye(near) {
    const x = (near ? 729 + 22 * F : 688 + 4 * F) + 11.6 * yaw,
      y = (near ? 544 - 8 * F : 529 + 8 * F) - 0.75 * yaw * (near ? 1 : -1);
    const ridge = (Math.atan2(15 - 16 * F, 41 + 18 * F) * 180) / Math.PI;
    const angle = ridge + (near ? 8 : -25 + 15 * F),
      sx = near ? 0.85 - 0.025 * F - 0.055 * yaw : 0.545 + 0.26 * F + 0.055 * yaw,
      sy = near ? 0.82 : 0.59 + 0.222 * F;
    const blink = m.blink,
      // Meet the pupil with the upper lid as the skull turns. The outer
      // canthus stays on its perspective axis, including at full closure.
      softness = F * (1 - blink),
      height = (1 - blink) * (1 + 0.044 * m.joy + 0.034 * m.pride);
    const bottom = 2 + blink * 1.5,
      upper = bottom - 14 * height + softness * (2.55 + 0.62 * m.joy),
      lower = bottom + 10 * height - 0.95 * softness;
    const lid =
        'M-15 1C-9 ' +
        [upper + (near ? -0.45 : 0.74) * softness, 7, upper + (near ? 0.72 : -0.41) * softness, 15, 1],
      base = 'C' + [7, lower, -9, lower, -15, 1];
    const aperture = lid + base + 'Z',
      key = near ? 'near' : 'far';
    const angleRad = (angle * Math.PI) / 180,
      gx = m.gaze + (near ? -1.68 + 0.34 * F : 0.32 + 0.97 * F) - 0.4 * yaw,
      gy = m.gy * (1 - 0.45 * F) - 0.75 + 1.29 * F;
    const dx = Math.cos(angleRad) * gx + Math.sin(angleRad) * gy,
      dy = Math.cos(angleRad) * gy - Math.sin(angleRad) * gx;
    const pupil = g(
      key + '-pupil',
      oval(0, 0, 9.5, 10, ink) +
        oval(0, 0, 8.15, 8.68, 'url(#expectant-iris)') +
        oval(0, -1, 5.65 + m.joy * 0.65 + 0.45 * F, 6.6 + 0.45 * F, '#211517') +
        oval(-3, -3.6 + F * 0.63, 2.05 - 0.19 * F, 2.05 - 0.19 * F, '#fff9e7') +
        oval(3.2, 0.7 * F, 1 - 0.26 * F, 1 - 0.26 * F, '#ffe7bd'),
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
        line('M15 1' + base, ink, 1.95) +
        line(lid, '#100c10', 3.1) +
        p('M-13 8Q-5 14 10 9Q0 17-13 8', '#866a59') +
        g(
          key + '-brow',
          p(near ? 'M-21-15Q-6-37 17-19Q-3-28-21-15' : 'M-10-17Q2-29 15-17Q3-23-10-17', '#886b59'),
          tr(0, blink * 3 - m.joy * (2.6 - F) - m.interest * (near ? 3.5 : 1) - F * (near ? -1.2 : -2.6)) +
            rot((near ? -1 : 1) * m.sleep * 7),
        ),
      tr(x, y) + rot(angle) + sc(sx, sy),
    );
  }
  return eye(false) + eye(true);
}
// The cranium, folded pinnae and bridge occupy different depth planes.
// Paired controls are authored in the Practice and forward views. The
// bridge projects further during yaw than the eyes or the rear ear roots.
function muzzlePoints(m) {
  const f = m.front,
    yaw = m.yaw;
  return {
    tip: [654 + 67 * f + 28 * yaw, 544 + 34 * f],
    lip: [645 + 76 * f + 27 * yaw, 569 + 27 * f],
    bite: [651 + 70 * f + 25 * yaw, 582 + 23 * f],
    hinge: [694 + 62 * f + 17 * yaw, 591 - 5 * f],
  };
}
// The outside edge and the silver surface use the same far-side Bézier.
// Once the muzzle turns inside the cheek, the temple takes over the rim.
// No second profile is painted behind it. All points are in head space.
function faceSection(m) {
  const f = m.front,
    u = m.yaw;
  const { tip, lip, bite, hinge } = muzzlePoints(m);
  const blend = (a, b, w) => a.map((n, i) => n + (b[i] - n) * w);
  const turn = smooth((f - 0.19 + Math.max(0, u) * 0.18 * (1 - f)) / 0.39);
  const drag = (1 - smooth(f / 0.8)) * u;
  const angle = ((15 - 17 * f + 5 * u) * Math.PI) / 180;
  const leather = (x, y) => [
    tip[0] + 0.77 * (x * Math.cos(angle) - y * Math.sin(angle)),
    tip[1] + 0.77 * (x * Math.sin(angle) + y * Math.cos(angle)),
  ];
  const L = [636 + 50 * f + 18 * u, 577 + 8 * f],
    R = [695 + 62 * f + 18 * u, 594 - 10 * f];
  const pad = blend(leather(-17, 7), [698 + 23 * u, 579], f * f);
  const control = [L[0] - 3 + 9 * f + 2 * u, L[1] - 16 + 2 * f];
  const root = [673 - 10 * f + 4 * f * u + 11 * drag, 526 + 18 * f];
  const fold = blend(L, [664 + 5 * u + 9 * drag, 581], turn);
  const knuckle = blend(control, [660 + 4 * u + 9 * drag, 568], turn);
  const high = blend(pad, [660 + 4 * u + 9 * drag, 556], turn);
  const crest = blend(leather(1, -10), [661 + 4 * u + 9 * drag, 550], turn);
  const rim =
    'C' +
    [[644 + 42 * f + 8 * u + 16 * drag, 598], [fold[0] + 1 + 5 * f, 592], fold] +
    'Q' +
    [knuckle, high] +
    'Q' +
    [blend(leather(-10, -7), [660 + 4 * u + 9 * drag, 553], turn), crest] +
    'C' +
    [
      blend([crest[0] + 5, crest[1] - 1], [661 + 4 * u + 9 * drag, 548], turn),
      blend([root[0] - 1, root[1] + 11], [root[0] - 1, root[1] + 4], turn),
      root,
    ];
  return {
    tip,
    lip,
    L,
    R,
    bite,
    hinge,
    root,
    pad,
    control,
    turn,
    drag,
    rim,
    crest,
    fold,
    high,
  };
}
function mouth(m, section) {
  const F = m.front,
    u = m.yaw;
  const mix = (a, b) => a + (b - a) * F;
  const { tip, lip, bite, L, R, pad, control } = section;
  const open = Math.max(m.jaw, 0.35 * m.grip, 0.45 * m.smile, F * 0.2);
  const turn = -36 * open,
    th = (turn * Math.PI) / 180;
  const x = mix(694 - 57 * Math.cos(th) + 16 * Math.sin(th), 692) + 23 * u;
  const y = mix(591 - 57 * Math.sin(th) - 16 * Math.cos(th), 595 + 33 * open);
  const upper = [
    L,
    [mix(638, 693) + 19 * u, mix(566, 607)],
    lip,
    [mix(651, 731) + 25 * u, mix(573, 600)],
    [mix(662, 739) + 23 * u, mix(582, 599)],
    [mix(672, 751) + 20 * u, mix(591, 598)],
    R,
  ];
  const curve = (pts) => 'M' + pts[0] + 'Q' + pts.slice(1);
  const seam = curve(upper);
  const corner = [694 + 56 * F + 22 * u, 592 + 3 * F + 31 * open * F];
  // Split the existing open-jaw quadratic into three matching arcs. The
  // lower lip meets the upper seam at rest without a second translucent jaw.
  const ctrl = [mix(650, 721) + 25 * u, mix(584, 602) + 34 * open];
  const hingePoint = (a, b) =>
    [x, y].map((n, i) => n * (1 - a) * (1 - b) + ctrl[i] * (a + b - 2 * a * b) + corner[i] * a * b);
  const k = smooth(open / 0.088);
  const lower = upper.map((pt, j) =>
    hingePoint(Math.floor(j / 2) / 3, Math.ceil(j / 2) / 3).map((n, i) => pt[i] + (n - pt[i]) * k),
  );
  const bottom = curve(lower);
  const inner =
    seam +
    'Q' +
    [mix(695, 756) + 18 * u, mix(591, 598) + open * 12 * F, ...corner] +
    'Q' +
    [mix(673, 721) + 25 * u, mix(595 + 34 * open, 605 + 33 * open), x, y] +
    'Q' +
    [mix(637, 684) + 20 * u, mix(y, 595) + open * 12 * F, ...L] +
    'Z';
  const reveal = 'opacity="' + smooth(open / 0.08) + '"';
  const throat = g(
    'oral-cavity',
    p(inner, '#361921', 2.1) +
      g(
        'tongue',
        p('M643 578Q656 570 680 592Q663 597 646 588Z', '#d9756a') + line('M652 580l10 6', '#a64c51', 1.6),
        tr(59 * F + 25 * u, 16 * F) + rot(turn * 0.74, 694, 591),
        'opacity="' + m.tongue + '"',
      ),
    '',
    reveal,
  );
  const chin = g(
    'chin',
    p(
      bottom +
        'Q' +
        [
          mix(685, 745) + 22 * u + 15 * (1 - k),
          mix(606 + 5 * open, 613 + 33 * open) - 2 * (1 - k),
          mix(658, 721) + 24 * u + 4 * (1 - k),
          mix(602 + 28 * open, 613 + 33 * open) - 5 * (1 - k),
        ] +
        'Q' +
        [
          mix(638, 697) + 22 * u - 2 * (1 - k),
          mix(599 + 30 * open, 613 + 32 * open) - 1 * (1 - k),
          ...lower[0],
        ] +
        'Z',
      grey,
      2.8 * k,
    ) + line(bottom, '#25151a', 3 * k),
  );
  // Silver begins low on the jowls. Keep a long dark bridge between the
  // eye sockets and the nose leather, including at maximum foreshortening.
  const silver =
    seam +
    'Q' +
    [mix(707, 757) + 18 * u, mix(604 - 9 * k, 584), mix(705, 757) + 18 * u, mix(596, 584)] +
    'C' +
    [
      mix(705, 754) + 19 * u,
      mix(586, 577),
      mix(686, 755) + 23 * u,
      mix(593, 575),
      mix(683, 746) + 24 * u,
      mix(569, 570),
    ] +
    'Q' +
    [mix(684, 745) + 24 * u, mix(555, 578), mix(657, 724) + 27 * u, mix(549, 590)] +
    'L' +
    pad +
    'Q' +
    [control, L] +
    'Z';
  // The bridge broadens between the eye sockets and projects beyond
  // the cheek in profile. Shade it in head space, not on the moving tip.
  const bridge = g(
    'nose-bridge',
    p(
      'M' +
        [mix(683, 705) + 13 * u, 537] +
        'C' +
        [mix(674, 705) + 16 * u, mix(544, 557), mix(642, 688) + 17 * u, mix(531, 560), ...L] +
        'Q' +
        [mix(664, 707) + 19 * u, mix(588, 602), ...R] +
        'C' +
        [mix(685, 752) + 20 * u, 562, mix(706, 737) + 16 * u, 554, mix(706, 737) + 13 * u, 537] +
        'Z',
      'url(#nasal-plane)',
    ) +
      p(
        'M' +
          [mix(660, 705) + 23 * u, mix(545, 575)] +
          'C' +
          [mix(676, 709) + 23 * u, mix(544, 565), mix(685, 709) + 16 * u, 546, mix(703, 720) + 14 * u, 541] +
          'Q' +
          [mix(697, 715) + 16 * u, 551, mix(700, 716) + 19 * u, 557] +
          'L' +
          [mix(704, 722) + 20 * u, 553] +
          'Q' +
          [mix(681, 714) + 19 * u, 561, mix(672, 711) + 23 * u, mix(549, 573)] +
          'Z',
        '#584c50',
      ) +
      p(
        'M' +
          [mix(701, 737) + 15 * u, 552] +
          'Q' +
          [mix(684, 740) + 20 * u, 571, mix(690, 753) + 18 * u, 579] +
          'Q' +
          [mix(690, 740) + 20 * u, 576, mix(701, 737) + 15 * u, 552],
        '#2b2226',
      ),
    '',
    'opacity="' + smooth(F) + '" clip-path="url(#cranium)"',
  );
  const farEdge = 'M' + pad + 'Q' + [control, L];
  const nose = g('nose-plane', leather, tr(tip[0] - 654, tip[1] - 544) + rot(-17 * F + 5 * u, 654, 544));
  const muzzle = g(
    'near-lip',
    bridge +
      p(silver, grey) +
      line(farEdge, ink, 3.45 * (1 - smooth((F - 0.26) / 0.29))) +
      g(
        'profile-glint',
        g('bridge-light', bridgeLight, tr(54 * F + 24 * u, 26 * F)),
        '',
        'clip-path="url(#cranium)" opacity="' + (1 - smooth(F / 0.55)) + '"',
      ) +
      line(seam, ink, 3.55 - 0.75 * F) +
      line('M' + [mix(645, 721) + 28 * u, mix(554, 586)] + 'L' + lip, ink, 3.55 - 1.1 * F) +
      g('freckles', freckles, tr(71 * F + 24 * u, 18 * F), 'opacity="' + (1 - 0.31 * F) + '"') +
      g(
        'far-freckles',
        freckles,
        tr(1349 + 24 * F + 23 * u, 18 * F) + sc(-1, 1),
        'opacity="' + 0.7 * smooth((F - 0.43) / 0.57) + '"',
      ) +
      nose,
  );
  return g('muzzle', throat + receive(chewAt(...bite, 0.7, 1.045, 0.65), g('jaw', chin)) + muzzle);
}

// The inner fold follows the temple. Only the free lobe trails a turn.
// The far pinna remains behind the crown and is revealed by the silhouette.
function folds(m) {
  const f = m.front,
    u = m.yaw;
  const farX = 708 - 32 * f + 5 * u,
    nearX = 766 - 0.5 * f + 3 * u;
  const farY = 526 - 13 * f,
    nearY = 526 - 9 * f;
  const far = g(
    'far-ear',
    p('M5 9Q-7-10-31 5C-44 15-55 9-48 30Q-40 53-26 59Q-18 61-16 42Q-15 13 5 9Z', coat, 3.1) +
      p('M-46 22Q-42 15-34 14Q-20 1-7 5Q-23 10-28 33Q-29 23-27 16Q-38 17-46 22', '#675451') +
      p('M-37 43Q-26 49-19 22Q-19 46-24 56Q-30 55-37 43', '#221a1d'),
    tr(farX, farY) + rot(m.earL * (1 - 0.35 * f)) + sc(0.49 + 0.37 * f + 0.13 * u, 0.39 + 0.48 * f),
  );
  const fold = g(
    'ear',
    p(
      'M-1-2Q23-10 36 15C' +
        [49 + 2 * f, 24 - 7 * f, 67 - 12 * f, 30, 26 + 5 * f, 54 + 2 * f] +
        'C' +
        [-4 + 17 * f, 76, 26 - 15 * f, 4, 0, 6],
      coat,
      2.7,
    ) +
      p(
        'M6 0Q26-4 32 22Q23 12 24 32Q20 4 6 0M31 9L' +
          [50 - 4 * f, 27 - 4 * f, 42 - 2 * f, 35 - 6 * f] +
          'Q44 24 31 9',
        '#806657',
      ) +
      g('underside', p('M20 26Q29 49 45 29Q40 42 29 55Q21 53 20 26', '#211a1d'), '', 'opacity="' + f + '"'),
    tr(nearX, nearY) +
      rot(m.earR * (1 - 0.38 * f)) +
      sc(1 + 0.04 * f - 0.12 * u, 1 + 0.07 * f) +
      rot(5.8 * f),
  );
  return { far, fold };
}

function skull(m) {
  const F = m.front,
    q = m.chin,
    u = m.yaw;
  const mix = (a, b) => a + (b - a) * F;
  const profile = faceSection(m),
    jawX = mix(663, 692 + 10 * u) + 22 * profile.drag,
    right = 782 + 4 * u;
  const crown =
    'M' +
    profile.root +
    'Q' +
    [mix(679, 666 + 3 * u) + 10 * profile.drag, mix(503, 499), mix(703, 721 + 4 * u), mix(505, 498)] +
    'Q' +
    [mix(743, 776 + 4 * u), mix(501, 496), mix(765, right), mix(524, 539)] +
    'Q' +
    [mix(782, 787 + 3 * u), mix(527, 551), mix(781, 781 + 4 * u), mix(551, 565)] +
    'L' +
    [mix(781, 775 + 5 * u), mix(579, 580)] +
    'Q' +
    [mix(779, 769 + 8 * u), mix(601, 598), mix(771, 751 + 10 * u), mix(611, 604)];
  const bottom =
    'C' + [mix(759, 738 + 12 * u), 638 - 27 * q, mix(701, 705 + 12 * u), 656 - 38 * q, jawX, 600];
  const side = 'M' + [jawX, 600] + profile.rim;
  const contour = crown + bottom + profile.rim + 'Z';
  const frontal = g(
    'frontal-planes',
    p('M664 545Q671 503 708 498Q742 493 757 510Q731 499 712 507L718 502Q688 503 664 545', '#594d50') +
      p(
        'M664 544Q670 584 689 586L685 579Q704 601 741 600Q769 589 782 544Q790 603 749 622L692 637Z',
        '#251c20',
      ) +
      p(
        'M665 546Q670 567 697 577L688 590Q667 577 665 546M779 542Q779 579 748 596L745 578Q772 569 779 542',
        '#604d49',
      ),
    tr(5 * u, 0),
    'opacity="' + F + '"',
  );
  const cranial =
    p(contour, coat) +
    line(crown, ink, 4 - 0.9 * F) +
    g('continuous-profile', line(side, ink, 4 - 0.9 * F)) +
    '<clipPath id="cranium"><path d="' +
    contour +
    '"/></clipPath>' +
    g(
      'planes',
      g('profile-planes', temple + cheekLight, '', 'opacity="' + (1 - F) + '"') + frontal,
      '',
      'clip-path="url(#cranium)"',
    );
  const { far, fold } = folds(m);
  return g('head', far + fold + cranial + mouth(m, profile) + eyes(m));
}
export function practice(m, prefix, bed) {
  const F = m.front,
    r = m.prone,
    q = m.chin;
  const x = m.dx - 91 * r,
    y = m.dy + 91 * r;
  const hx = x - 3 * q + 14 * m.yaw,
    hy = y + 39 * r + 95 * q;
  const a = -9 + 8 * F + m.angle - 38 * q;
  const headT = tr(hx, hy) + rot(a, 729, 634);
  // Spine runs through the rib cage into a grounded pelvis. A common
  // user-space coat gradient continues uninterrupted into the near arm.
  const near = limb(m, true, false, [750 + x + 3 * m.shoulder, 713 + y + 5.4 * m.shoulder]),
    far = limb(m, false, false, [682 + x + 15 * r, 711 + y - 4.5 * m.shoulder]);
  const dx = x + 12 * r,
    dy = y + 22 * r;
  const ring = section(m, false, x, y, g('expectant-tag', tag, tr(4, 22)));
  const { L, R, point } = ring;
  const ribs = breast(m, ring, near, far, false);
  // Let the nape flow back into the shoulder from the new strap tangent.
  const bow = ring.fold;
  const spine =
    'M' +
    [684 + hx, 576 + hy] +
    'Q' +
    [point(-48, -24), L] +
    ribs.path +
    'C' +
    [
      [ribs.keel[0] + 27, ribs.keel[1] + 18 - 6 * r],
      [735, 917 - 14 * m.load],
      [805, 901],
    ] +
    'Q847 887 845 840C' +
    [840, 773 + 15 * r, 816 + dx * 0.46, 732 + y * 0.33, 799 + dx + 28 * r, 683 + dy - 28 * r + 17 * q] +
    'C' +
    [
      [793 + dx + 9 * r, 656 + dy - 11 * r + 7 * q - 11 * bow],
      point(49 - 6 * bow, 27 + 9 * q - 11 * bow),
      R,
    ] +
    'Q' +
    [point(49, -24), [765 + hx - 64 * q, 565 + hy - 14 * q]];
  const side = g(
    'torso',
    p(spine, tone, 4) +
      '<clipPath id="ribcage"><path d="' +
      spine +
      '"/></clipPath>' +
      g(
        'rib-shading',
        p(
          'M' +
            [716 + dx, 761 + dy] +
            'Q' +
            [771 + dx, 768 + dy, 793 + dx, 724 + dy] +
            'C' +
            [773 + dx, 782 + dy, 791, 816, 802, 867] +
            'Q' +
            [735 + dx, 814 + dy, 716 + dx, 761 + dy],
          '#2b2228',
        ) +
          p(
            'M' +
              [797 + dx, 691 + dy + 13 * r] +
              'Q' +
              [828 + dx * 0.26, 760 + y * 0.46, 835, 817] +
              'Q' +
              [818 + dx * 0.24, 777 + y * 0.43, 797 + dx, 691 + dy + 13 * r],
            '#5a4c50',
          ),
        '',
        'clip-path="url(#ribcage)"',
      ),
  );
  const { chest } = ribs;
  const { neck: throat, collar } = ring;
  // Shift the upper thigh with the weight transfer, keeping the hock fixed.
  const loadThigh = thigh.replace(
    / d="([^"]+)"/g,
    (_, d) =>
      ' d="' +
      d.replace(/(\d+) (\d+)/g, (_, a, b) => {
        const w = 1 - smooth((+b - 785) / 93);
        return [
          +a + (m.body * 3 - m.load * 6 - m.lean * 2.8) * w,
          +b + (m.absorb * 3 - m.up * 6 + m.lean * 4) * w,
        ].join(' ');
      }) +
      '"',
  );
  const body =
    (m.wake ? contacts(m, false, near, far) : '') +
    g('hindquarters', rear) +
    far.svg +
    side +
    loadThigh +
    g('coat-details', throat + chest, '', 'clip-path="url(#ribcage)"') +
    // Keep one draw order throughout the floor sequence. The raised
    // shoulder covers the pendant as weight comes onto the forelegs.
    collar +
    near.svg;
  const face = g('head-motion', skull(m), headT);
  const area = m.area;
  const stage = m.wake ? g('stage', bed(false), tr(428, 467) + sc(1.18, 1.06)) : '';
  const colors =
    '<linearGradient id="nasal-plane" x2="0" y2="1"><stop stop-color="#392f34" stop-opacity="0"/><stop offset=".55" stop-color="#392f32"/><stop offset="1" stop-color="#231b1f"/></linearGradient>' +
    '<linearGradient id="body-tone" gradientUnits="userSpaceOnUse" x1="710" x2="763" y1="' +
    (602 + y) +
    '" y2="932"><stop stop-color="#50434a"/><stop offset=".55" stop-color="#342b30"/><stop offset="1" stop-color="#241d23"/></linearGradient>';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    area +
    '" role="img" aria-label="Uno · Storybook Practice">' +
    defs +
    '<defs>' +
    colors +
    '</defs><g stroke-linecap="round" stroke-linejoin="round">' +
    stage +
    g('ground', shadows) +
    g('dog', g('tail', tail, tr(-21, 0) + rot(-34 * m.wag, 829, 870)) + body + face) +
    '</g></svg>'
  )
    .replaceAll('id="', 'id="' + prefix + '-')
    .replaceAll('url(#', 'url(#' + prefix + '-');
}
