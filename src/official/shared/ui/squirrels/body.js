// The body under the coat. `solve` places every joint, and both the artwork and the construction overlay are drawn from it.
import { FORM } from './design.js';
import { P, add, clamp, curve, dist, f1, ink, joint, mix, normals, rad, armOutline, turn } from './ink.js';
export const GROUND = 735;
const pawAngle = ({ wrist, elbow }, bend) => Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) + rad(bend ?? 0);
// The prop clears the palm by the same distance in the grip and on the first frame of flight.
function heldAcorn(wrist, angle, scale) {
  return [add(wrist, turn([42, -4], angle), scale), (angle * 180) / Math.PI + 70];
}
export function release(pose) {
  const limb = solve('steph', pose).limb.near;
  const [point, angle] = heldAcorn(limb.wrist, pawAngle(limb, pose.near.bend), FORM.steph.paw);
  return [...add([pose.x, GROUND + pose.y], point), angle];
}
/** Joints for one pose, facing right, with the ground at y = 0. */
export function solve(who, p) {
  const F = FORM[who],
    H = p.hip,
    lean = Math.atan2(p.chest[1] - H[1], p.chest[0] - H[0]),
    span = clamp(dist(H, p.chest), F.trunk * 0.72, F.trunk * 1.2),
    C = add(H, [Math.cos(lean), Math.sin(lean)], span),
    back = [Math.sin(lean), -Math.cos(lean)],
    mid = add([mix(H[0], C[0], 0.5), mix(H[1], C[1], 0.5)], back, p.bow ?? 16),
    up = lean + Math.PI / 2,
    on = (o, v) => add(o, turn(v, up)),
    neck = [mix(C[0], p.head[0], 0.6) - 5, mix(C[1], p.head[1], 0.6)],
    side = p.square ?? 0,
    front = clamp((side - 0.4) / 0.6),
    broad = who === 'carl' ? 1.25 : 1,
    shoulder = {
      near: on(C, [mix(-24 - 15 * side, -32, front) * broad, 16 - 6 * front]),
      far: on(C, [mix(mix(who === 'carl' ? 55.8 : 36, 39 * broad, side), 32 * broad, front), 15 - 5 * front]),
    },
    hip = { near: on(H, [mix(-6 - 8 * side, -22, front) * broad, 2]), far: on(H, [mix(22 - 8 * side, 22, front) * broad, 2 * front]) },
    limb = {};
  for (const s of ['near', 'far']) {
    const a = joint(shoulder[s], p[s].hand, F.humerus, F.ulna, (p[s].elbow ?? 1) < 0 ? -1 : 1);
    limb[s] = { shoulder: shoulder[s], elbow: a.mid, wrist: a.end };
    const l = joint(hip[s], p[s].foot, F.femur, F.tibia, (p[s].knee ?? -1) < 0 ? -1 : 1),
      t = rad(p[s].sole ?? 0),
      heel = l.end;
    limb[s].hip = hip[s];
    limb[s].knee = l.mid;
    limb[s].heel = heel;
    limb[s].toe = add(heel, [Math.cos(t), Math.sin(t)], F.foot * (p[s].point ?? 1));
  }
  // The tail starts at the end of the spine. Its bones keep their length however it curls.
  const root = on(H, who === 'carl' ? [-38, 42] : [-26, 37]),
    tail = [root];
  p.tail.forEach((a) => tail.push(add(tail.at(-1), [Math.cos(rad(a)), Math.sin(rad(a))], F.tail)));
  return { H, C, mid, neck, head: p.head, limb, tail, root, squash: Math.sqrt(F.trunk / span) };
}
export function parts(who, p, look) {
  const F = FORM[who],
    J = solve(who, p),
    { C, id, flat, W } = look,
    outline = `stroke="${C.ink}" stroke-width="${W}" stroke-linejoin="round" stroke-linecap="round"`,
    point = (v) => v.map(f1).join(' '),
    // The shin narrows towards the heel, behind the folded haunch.
    shin = (a, b) => {
      const [r0, r1] = F.shin,
        bow = 3;
      const d = dist(a, b),
        theta = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const pos = (x, y) => point(add(a, turn([x, y], theta)));
      const line = `M${pos(0, -r0)} Q${pos(d * 0.48, -r0 + bow)} ${pos(d, -r1)} C${pos(d + 1.32 * r1, -r1)} ${pos(d + 1.32 * r1, r1)} ${pos(d, r1)} Q${pos(d * 0.44, r0 + bow)} ${pos(0, r0)}`;
      return line + `C${pos(-1.32 * r0, r0)} ${pos(-1.32 * r0, -r0)} ${pos(0, -r0)}Z`;
    };
  // The brush follows the seven tail bones. Four long curves roll its tip
  // forward and leave an opening under the curl, even without interior paint.
  const tail = (() => {
    const t = J.tail,
      size = (p.puff ?? 1) * (who === 'carl' ? 1.09 : 1);
    const angle = Math.atan2(t[5][1] - t[3][1], t[5][0] - t[3][0]) + Math.PI / 2;
    const at = (i, x = 0, y = 0) =>
      add(t[i], turn([x, y], angle), size)
        .map(f1)
        .join(' ');
    const d = `M${at(0, 20, 5)}
      C${at(1, -28, 18)} ${at(3, -83, 20)} ${at(4, -69, -13)}
      S${at(6, -91, -78)} ${at(6, -10, -70)}
      C${at(6, 74, -62)} ${at(7, 57, -18)} ${at(7, 18, 0)}
      Q${at(7, 1, 8)} ${at(7, -11, 3)}
      C${at(7, 12, -37)} ${at(5, 28, -24)} ${at(5, 26, 10)}
      C${at(5, 23, 72)} ${at(3, 64, -17)} ${at(2, 49, -41)}
      C${at(2, 65, 2)} ${at(1, 23, -16)} ${at(0, 20, -20)}Z`.replace(/\s+/g, ' ');
    const coat = who === 'carl' ? C.fringe : C.coat;
    const inner = `M${at(0)} C${at(2, -9, 3)} ${at(4, -73, -24)} ${at(5, 1, -31)}
      S${at(6, 44, -50)} ${at(7, 34, -32)}
      Q${at(6, 14, -24)} ${at(5, 70, 13)}
      C${at(4, 90, -2)} ${at(2, 58, -30)} ${at(0)}Z`.replace(/\s+/g, ' ');
    const shade = `M${at(1, 23, -4)}C${at(2, -21, -35)} ${at(4, -22, -8)} ${at(5, 28, 16)}
      C${at(4, 29, 2)} ${at(2, 51, -6)} ${at(1, 23, -4)}Z`.replace(/\s+/g, ' ');
    const paint = flat
      ? ''
      : `<clipPath id="${id}tail"><path d="${d}"/></clipPath><g clip-path="url(#${id}tail)">` +
        P(inner, who === 'carl' ? C.coat : C.shade) +
        P(shade, C.core) +
        ink(
          [
            [4, -59, -7],
            [5, -29, -24],
            [6, -27, -55],
          ].map(([i, x, y]) => add(t[i], turn([x, y], angle), size)),
          [0, 13, 0],
          who === 'carl' ? C.cream : C.lit,
        ) +
        '</g>';
    return `<g data-part="tail">` + P(d, flat ? C.coat : coat) + paint + P(d, 'none', `stroke="${C.ink}" stroke-width="${W}" stroke-linejoin="round"`) + '</g>';
  })();
  // The flank and bib are long, continuous curves from the hip to the nape.
  // The far shoulder lives behind these curves even when the wrist comes forward.
  const k = clamp(J.squash, 0.86, 1.14),
    square = p.square;
  const spine = [add(J.H, [0, 6]), J.mid, J.C, J.neck];
  const sn = normals(spine);
  const along = (widths) => spine.map((v, i) => add(v, sn[i], widths[i] * k));
  const back = along(F.back.map((x) => -x)),
    front = along(F.belly);
  const bottom = add(J.H, [0, Math.min(-J.H[1] - 8, F.back[0] * 0.78)]);
  const trunk = curve([...back, ...front.slice().reverse(), bottom]);
  const bib = curve([
    add(bottom, [0, -3]),
    ...along(F.belly.map((v, i) => v * mix([0.17, 0.08, 0.12, -0.16][i], -0.56, square))),
    ...along(F.belly.map((v) => v * mix(1.4, 0.56, square))).reverse(),
  ]);
  const outside = `<clipPath id="${id}flank"><path clip-rule="evenodd" d="M-400 -700H400V200H-400Z${trunk}"/></clipPath>`;
  const coat = `<use href="#${id}trunk-line" fill="${C.coat}"/>`;
  const trunkArt =
    outside +
    `<clipPath id="${id}trunk"><path id="${id}trunk-line" d="${trunk}"/></clipPath>` +
    coat +
    `<g clip-path="url(#${id}trunk)">` +
    (flat ? '' : P(curve([...back, ...back.map((v) => add(v, [22, 6])).reverse()]), C.shade)) +
    P(bib, C.cream, look.lines) +
    (flat ? '' : P(curve([add(J.neck, [-81, 20]), add(J.neck, [96, -4]), add(J.C, [50, 24]), add(J.C, [-20, 8])]), C.deep, 'opacity=".24"')) +
    '</g>' +
    P(trunk, 'none', outline);

  // Fold a single round haunch over the shin. Keep the foot underneath it,
  // with a straight weight-bearing edge. The toe clefts rise from that edge.
  const leg = (s) => {
    const { hip, knee, heel, toe } = J.limb[s];
    const far = s === 'far',
      left = !far && square > 0.7;
    const base = far && square < 0.7 ? C.shade : C.coat;
    const size = who === 'carl' ? 1.12 : 1;
    const fold = clamp((165 - dist(hip, heel)) / 110);
    const legAngle = Math.atan2(knee[1] - hip[1], knee[0] - hip[0]);
    const L = F.femur,
      r = size * mix(0.69, 1, fold) * (far ? 0.89 : 1);
    const a = (u, v) => point(add(hip, turn([u, v * r], legAngle)));
    const q = (u, v) => point([u * (left ? -1 : 1) * size, v * size]);
    const frontal = square > 0.7;
    const thigh = frontal
      ? `M${q(36, -85)} C${q(57, -117)} ${q(106, -121)} ${q(111, -80)} Q${q(115, -48)} ${q(63, -17)}`
      : `M${a(-24, -28)} C${a(5, -62)} ${a(L + 20, -60)} ${a(L + 25, -8)} C${a(L + 29, 34)} ${a(13, 59)} ${a(-27, 40)}`;
    const edge = frontal ? ` Q${q(7, -8)} ${q(36, -85)}` : ` Q${a(-64, 23)} ${a(-24, -28)}`;
    const shade = frontal
      ? `M${q(111, -80)} Q${q(115, -48)} ${q(63, -17)} L${q(33, -18)} Q${q(104, -53)} ${q(111, -80)}Z`
      : `M${a(L + 25, -8)} C${a(L + 29, 34)} ${a(13, 59)} ${a(-27, 40)} Q${a(53, 44)} ${a(L + 25, -8)}Z`;
    const shine = frontal
      ? `M${q(39, -78)} Q${q(57, -106)} ${q(85, -102)} Q${q(67, -101)} ${q(39, -78)}Z`
      : `M${a(-4, -44)} Q${a(60, -72)} ${a(86, -34)} Q${a(38, -56)} ${a(-4, -44)}Z`;
    const hipArt =
      P(thigh + edge + 'Z', base) +
      (flat ? '' : `<g opacity="${far && !frontal ? 0 : 1}">` + P(shade, C.shade) + P(shine, C.lit) + '</g>') +
      P(thigh, 'none', outline) +
      P(`M${frontal ? q(63, -17) : a(-27, 40)}${edge}`, 'none', outline + ` clip-path="url(#${id}flank)" opacity="${frontal ? 0 : 1}"`);
    // x points from heel through the toes, -y is the top of the foot.
    const angle = Math.atan2(toe[1] - heel[1], toe[0] - heel[0]),
      sizeX = dist(heel, toe) / 76;
    const foot =
      `<g transform="translate(${point(heel)}) rotate(${f1((angle * 180) / Math.PI)}) scale(${f1(100 * sizeX) / 100} ${(left ? -1 : 1) * size})">` +
      P('M-9 -12 Q-1 -22 15 -14 Q29 -6 54 -9 Q74 -13 82 -1 C89 12 77 12 70 12 H1 Q-21 12 -9 -12Z', far && square < 0.7 ? C.shade : C.paw, outline) +
      (flat ? '' : P('M-6 -5Q5 9 33 7L70 8Q79 9 81 5Q78 12 67 11H-1Q-12 8 -6 -5Z', C.deep, 'opacity=".5"')) +
      P('M74 12Q76 3 69 -2 M63 12Q65 4 59 0 M52 12Q54 7 50 3', 'none', `stroke="${C.ink}" stroke-width="2.5" stroke-linecap="round"`) +
      '</g>';
    return (
      `<g data-part="leg-${s}" id="${id}leg-${s}">` +
      P(shin(knee, heel), far ? C.deep : C.shade, outline + ` opacity="${f1(1 - clamp((square - 0.45) * 2))}"`) +
      hipArt +
      foot +
      '</g>'
    );
  };

  const arm = (s) => {
    const l = J.limb[s],
      far = s === 'far',
      h = p[s];
    const [upper, elbow, wrist] = F.arm.map((v) => v * (far ? 0.93 : 1));
    // Ease the point of the elbow into a soft bend, using two arcs over
    // the joint. The open end runs under the coat at the shoulder.
    const elbowIn = l.elbow.map((v, i) => 0.73 * v + 0.27 * l.shoulder[i]);
    const elbowOut = l.elbow.map((v, i) => 0.73 * v + 0.27 * l.wrist[i]);
    const line = [l.shoulder, elbowIn, l.elbow.map((v, i) => 0.5 * v + 0.25 * (elbowIn[i] + elbowOut[i])), elbowOut, l.wrist];
    const { seam, solid } = armOutline(line, [upper, elbow + 2, elbow, elbow - 1, wrist], h.elbow < 0 ? -1 : 1);
    const fill = far && square < 0.7 ? C.shade : C.coat;
    const a = pawAngle(l, h.bend),
      z = F.paw;
    const nut = h.acorn > 0.5 ? acorn(...heldAcorn(l.wrist, a, z), true, look.lines, 1.45) : look.lines ? blankInk : blank;
    const hand = digits(h, far && look.grip, C, W, flat, id + 'palm' + s + '-line');

    return (
      `<g data-part="arm-${s}" id="${id}arm-${s}">` +
      nut +
      P(solid, fill) +
      P(far && square < 0.7 ? solid : seam, 'none', outline) +
      `<g data-part="paw-${s}" transform="translate(${point(l.wrist)}) rotate(${f1((a * 180) / Math.PI)}) scale(${z})">${hand}</g></g>`
    );
  };
  return { J, tail, trunk: trunkArt, leg, arm };
}

// Four slim digits, each with a rounded tip. The gaps run to open air.
// A tool gets a separate grip on top of the handle in the host's drawing.
function digits(h, hold, C, W, flat, id) {
  const curl = h.curl ?? 0.6,
    fan = h.fan ?? 0.12;
  const line = `stroke="${C.ink}" stroke-width="${f1(W * 0.77)}" stroke-linejoin="round" stroke-linecap="round"`;
  const thumb = 'M3 -7q4 -8 10 -6q4 3 0 7';
  const finger = (i) => {
    const s = i - 1.5;
    const x = 9 - Math.abs(s) * 1.8,
      y = s * 5.9;
    const length = [18, 24, 25, 19][i] * mix(1, 0.61, curl);
    const point = (dx, dy) =>
      add([x, y], turn([dx, dy], fan * s * 1.45))
        .map(f1)
        .join(' ');
    const v = 5 * curl,
      d = `M${point(0, -3.4)}Q${point(length * 0.8, -4.7)} ${point(length + 2, v - 3)}Q${point(length + 6, v)} ${point(length + 1, v + 3)}Q${point(length * 0.55, 2.5)} ${point(0, 3.5)}Z`;
    return P(d, C.paw, line);
  };
  const palm = 'M-4 -9 Q5 -13 15 -11 Q23 0 14 11 Q4 14 -4 9Z';
  return (
    P(thumb, C.paw, line) +
    `<defs>${P(palm, 'inherit', `id="${id}"`)}</defs><use href="#${id}" fill="${C.paw}" ${line}/>` +
    (hold ? '' : [3, 2, 1, 0].map(finger).join('')) +
    `<use href="#${id}" fill="${C.paw}"/>` +
    (flat ? '' : P('M-3 -7 Q4 -11 12 -7 Q6 -8 3 -2Z', C.pawLit))
  );
}
/** The skeleton of one pose, from the joints the coat is drawn over. Each mark is named for the overlay in the workshop. */
export function bones(who, p, scale) {
  const J = solve(who, p),
    F = FORM[who],
    dot = (n, [x, y], r = 6) => `<circle data-anchor="${n}" cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="#fff" stroke="#0b6bd3" stroke-width="3"/>`,
    bone = (l, c) =>
      `<path d="M${l.map((v) => v.map(f1).join(' ')).join('L')}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    limbs = ['far', 'near']
      .map((s) => {
        const l = J.limb[s],
          c = s === 'near' ? '#e2366f' : '#f08a24';
        return (
          bone([l.shoulder, l.elbow, l.wrist], c) +
          bone([l.hip, l.knee, l.heel, l.toe], c) +
          ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'heel', 'toe'].map((n) => dot(s + '-' + n, l[n])).join('')
        );
      })
      .join('');
  return (
    `<g data-part="construction"><ellipse cx="${f1(J.C[0])}" cy="${f1(J.C[1] + 24)}" rx="${F.back[2]}" ry="${F.back[2] * 1.2}" fill="none" stroke="#0b6bd3" stroke-width="3" stroke-dasharray="8 7"/><ellipse cx="${f1(J.H[0])}" cy="${f1(J.H[1])}" rx="${F.back[1] * 0.8}" ry="${F.back[1] * 0.62}" fill="none" stroke="#0b6bd3" stroke-width="3" stroke-dasharray="8 7"/>` +
    `<circle cx="${f1(J.head[0])}" cy="${f1(J.head[1])}" r="${f1(94 * scale)}" fill="none" stroke="#0b6bd3" stroke-width="3" stroke-dasharray="8 7"/>` +
    bone([J.root, J.H, J.mid, J.C, J.neck, J.head], '#0b6bd3') +
    bone(J.tail, '#3b9a4a') +
    limbs +
    [
      ['tail-root', J.root],
      ['pelvis', J.H],
      ['spine', J.mid],
      ['chest', J.C],
      ['neck', J.neck],
      ['skull', J.head],
    ]
      .map(([n, v]) => dot(n, v, 7))
      .join('') +
    '</g>'
  );
}

/** An oak acorn, point down, about 40 units tall. */
export const acorn = ([x, y], angle, shown, ink, size = 1) => {
  const [nut, lit, cup, tick, line] = ink ? ['#fff', '#fff', '#fff', '#141414', '#141414'] : ['#b9783a', '#dda45c', '#6e4531', '#a47350', '#3b2118'];
  return `<g data-part="acorn" display="${shown ? 'inline' : 'none'}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle)}) scale(${size})"><path d="M0 -17Q1 -25 6 -27" fill="none" stroke="${line}" stroke-width="5" stroke-linecap="round"/><path d="M-13 -4C-14 10 -7 18 0 24C7 18 14 10 13 -4Z" fill="${nut}" stroke="${line}" stroke-width="3.4" stroke-linejoin="round"/><path d="M-7 1Q-7 9 -3 14" fill="none" stroke="${lit}" stroke-width="3" stroke-linecap="round"/><path d="M-17 -4C-17 -14 -8 -18 0 -18C8 -18 17 -14 17 -4C10 0 -10 0 -17 -4Z" fill="${cup}" stroke="${line}" stroke-width="3.4" stroke-linejoin="round"/><path d="M-9 -8L-6 -11M-1 -7L2 -11M7 -8L10 -11" fill="none" stroke="${tick}" stroke-width="2.4" stroke-linecap="round"/></g>`;
};
// Keep every live arm's node order stable without moving invisible props on each frame.
const blank = acorn([0, 0], 0, false, false);
const blankInk = acorn([0, 0], 0, false, true);
