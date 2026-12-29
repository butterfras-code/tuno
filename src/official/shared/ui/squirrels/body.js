// The body under the coat. `solve` places every joint, and both the artwork and the construction overlay are drawn from it.
import { FORM } from './design.js';
import { P, add, at, clamp, curve, dist, even, f1, ink, joint, mix, normals, poly, rad, shift, sweep, trace, turn } from './ink.js';
export const GROUND = 735;
const pawAngle = ({ wrist, elbow }, bend) => Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) + rad(bend ?? 0);
// The prop clears the palm by the same distance in the grip and on the first frame of flight.
function heldAcorn(wrist, angle, scale) {
  return [add(wrist, turn([42, -4], angle), scale), angle * 180 / Math.PI + 70];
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
    broad = who === 'carl' ? 1.25 : 1,
    shoulder = { near: on(C, [mix(-24, -42, side) * broad, 16]), far: on(C, [mix(36, 42, side) * (who === 'carl' ? 1.55 : 1), 15]) },
    hip = { near: on(H, [mix(-8, -34, side) * broad, 2]), far: on(H, [mix(24, 34, side) * broad, 0]) },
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
    { C, id, light, flat, W } = look,
    edge = (d, q, x, y, fill) => P(d + curve(shift(q, x, y)), fill, 'fill-rule="evenodd"'),
    under = (q) => P(curve(shift(q, 1.2 * light, 1.6)), C.ink),
    // Each outline is written once. Its line, coat and light all refer back to it.
    use = (n, fill, extra = '') => `<use href="#${id}${n}-line" fill="${fill}"${extra && ' ' + extra}/>`,
    line = (n) => use(n, C.ink, `stroke="${C.ink}" stroke-width="${f1(W * 2)}" transform="translate(${1.2 * light} 1.6)"`),
    shaded = (n, q, hi, lo, fill = C.coat, lit = C.lit, shade = C.shade, more = '') => {
      const d = curve(q);
      if (flat && !more) return `<defs><path id="${id}${n}-line" d="${d}"/></defs>` + use(n, fill);
      return `<clipPath id="${id}${n}"><path id="${id}${n}-line" d="${d}"/></clipPath>` + use(n, flat ? fill : lit) + `<g clip-path="url(#${id}${n})">` + (flat ? '' : use(n, fill, `transform="translate(${f1(hi * light)} ${f1(hi * 1.1)})"`)) + more + edge(d, q, -lo * light, -lo * 0.8, shade) + '</g>';
    },
    // Fingers and toes are round strokes.
    digit = (p, w, fill, extra = '') => `<path d="M${p.map((v) => v.map(f1).join(' ')).join('L')}" fill="none" stroke="${fill}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"${extra && ' ' + extra}/>`,
    digits = (l, w) => l.map((t) => digit(t, w + W * 1.8, C.ink, `transform="translate(${1.2 * light} 1.6)"`)).join('');
  // ---- tail
  const tail = (() => {
    const N = 49,
      q = even(trace(J.tail, false, 8), N),
      nn = normals(q),
      w = F.plume.map((v) => v * (p.puff ?? 1)),
      // Locks of fur, each from its root to its tip as parts of the tail, and how far the tip stands off. No two neighbors match, and
      // the two sides differ, so the edge flows instead of repeating.
      LOCKS = who === 'carl'
        ? [[[0, 0.2, 5], [0.15, 0.31, 13], [0.27, 0.53, 9], [0.47, 0.6, 17], [0.57, 0.82, 10], [0.77, 0.93, 16]], [[0.02, 0.27, 6], [0.22, 0.38, 14], [0.35, 0.66, 10], [0.6, 0.75, 16], [0.71, 0.95, 9]]]
        : [[[0, 0.24, 4], [0.19, 0.36, 12], [0.32, 0.6, 8], [0.54, 0.7, 15], [0.66, 0.92, 9]], [[0.03, 0.18, 5], [0.15, 0.42, 9], [0.37, 0.5, 14], [0.47, 0.75, 8], [0.7, 0.88, 13]]],
      place = (u, side, off) => {
        const s = clamp(u) * (N - 1),
          i = Math.min(N - 2, Math.floor(s)),
          c = [mix(q[i][0], q[i + 1][0], s - i), mix(q[i][1], q[i + 1][1], s - i)];
        return add(c, nn[i], side * off);
      },
      // Every lock follows the bend of the tail while it lifts away, then tucks under the next one.
      shape = (k, long, late = 0) => {
        const l = [1, -1].map((side, j) => LOCKS[j].map(([a, b, h]) => [0, 0.3, 0.6, 0.85, 1].map((t) => {
          const u = mix(a + late * (1 - a), b + late * 0.5 * (1 - b), t);
          return place(u, side, at(w, u) * k + h * long * t * t);
        })));
        const end = add(q[N - 1], [nn[N - 1][1], -nn[N - 1][0]], 30 * k),
          tip = (side) => [place(0.9, side, at(w, 0.9) * k), place(0.97, side, at(w, 0.97) * k), end];
        return [...l[0], tip(1), tip(-1).reverse(), ...l[1].reverse().map((r) => r.reverse())];
      },
      flow = (runs, x = 0, z = 0) => runs.map((r, i) => (i ? 'L' : 'M') + curve(shift(r, x, z), false).slice(1)).join('') + 'Z',
      outer = shape(0.94, 1.1),
      d = flow(outer),
      inner = shape(0.68, 1.1, 0.05),
      core = flat ? null : shape(0.28, 0.8, 0.12),
      streak = (o, a, b, fill, width) => ink(q.slice(a, b).map((v, i) => add(v, nn[a + i], at(w, (a + i) / (N - 1)) * o)).filter((_, i, l) => i % 4 === 0 || i === l.length - 1), [0, width, width, 0], fill);
    return `<g data-part="tail"><clipPath id="${id}tail"><path id="${id}tail-line" d="${d}"/></clipPath>` +
      use('tail', C.ink, `stroke="${C.ink}" stroke-width="${W * 2}" stroke-linejoin="round" transform="translate(${1.2 * light} 1.6)"`) +
      use('tail', C.fringe) + `<g clip-path="url(#${id}tail)">` + P(flow(inner), C.coat, look.lines) +
      (flat ? '' : P(flow(core), C.core) + streak(0.52 * light, 5, 27, C.lit, 7) + streak(0.5 * light, 25, 42, C.lit, 6) +
        streak(-0.55 * light, 9, 30, C.shade, 7) + streak(-0.5 * light, 28, 43, C.shade, 5) + streak(0.12, 10, 30, C.shade, 5)) +
      P(d + flow(outer, -8 * light, -7), flat ? C.fringe : who === 'carl' ? C.wash : C.lit, 'fill-rule="evenodd"') + '</g></g>';
  })();
  // ---- trunk
  const k = clamp(J.squash, 0.86, 1.14),
    spine = trace([add(J.H, [0, 6]), J.mid, J.C, J.neck], false, 16),
    L = F.back.map((v) => v * k),
    R = F.belly.map((v) => v * k),
    // The line runs from rump to neck, so its left-hand side is the back.
    trunk = sweep(spine, R, L),
    td = poly(trunk),
    sn = normals(spine),
    m = spine.length - 1,
    along = (o, a = 0, b = 1) => spine.map((v, i) => add(v, sn[i], (o > 0 ? at(R, i / m) : at(L, i / m)) * o)).slice(Math.round(a * m), Math.round(b * m) + 1),
    square = p.square ?? 0,
    lo = mix(-0.06, -0.52, square),
    hi = mix(1.2, 0.56, square),
    // The pale front, with fur along the edge where it meets the coat.
    rim = along(lo),
    bib = 'M' + rim.map((v, i) => (i ? 'Q' + [mix(rim[i - 1][0], v[0], 0.5) - 9, mix(rim[i - 1][1], v[1], 0.5) + 2, v[0], v[1]].map(f1).join(' ') : v.map(f1).join(' '))).join('') + 'L' + along(hi).reverse().map((v) => v.map(f1).join(' ')).join('L') + 'Z',
    trunkArt = line('trunk') + shaded('trunk', trunk, 8, 10, C.coat, C.lit, C.shade, P(bib, C.cream) + (look.lines ? P(curve(rim, false), 'none', look.lines) + P(curve(along(hi), false), 'none', look.lines + ` display="${square > 0.5 ? 'inline' : 'none'}"`) : '') + (flat ? '' : P(poly([...along(0.42).slice(0, -3), ...along(1.3).slice(0, -3).reverse()]), C.creamShade, `opacity="${f1((1 - square) * 7) / 10}"`))) +
      // Chest fur below the chin.
      ink([add(J.C, [6, -4]), add(J.C, [12, 12]), add(J.C, [8, 25])], [0, 5, 0], C.creamShade) + ink([add(J.C, [22, 6]), add(J.C, [27, 19]), add(J.C, [22, 30])], [0, 5, 0], C.creamShade);
  // ---- hind limb. The heel is off the knee, and the long foot reaches forward from it.
  const leg = (s) => {
    const l = J.limb[s],
      far = s === 'far',
      fold = clamp(1 - (dist(l.hip, l.heel) - 40) / 100),
      thigh = trace([add(l.hip, [12 * fold, -5]), [mix(l.hip[0], l.knee[0], 0.55), mix(l.hip[1], l.knee[1], 0.55)], l.knee], false, 17),
      shin = trace([l.knee, [mix(l.knee[0], l.heel[0], 0.5), mix(l.knee[1], l.heel[1], 0.5)], l.heel], false, 17),
      a = Math.atan2(l.toe[1] - l.heel[1], l.toe[0] - l.heel[0]),
      size = who === 'carl' ? 1.12 : 1,
      flex = rad(p[s].flex ?? 0),
      ball = add(l.heel, [Math.cos(a), Math.sin(a)], dist(l.heel, l.toe) * 0.62),
      foot = trace([l.heel, [mix(l.heel[0], ball[0], 0.5) + Math.sin(a) * 4, mix(l.heel[1], ball[1], 0.5) - Math.cos(a) * 4], ball], false, 8),
      fr = [12, 13, 14].map((v) => v * size),
      toes = [-1, 0, 1, 2].map((i) => {
        const g = a + flex + i * 0.07 - 0.1,
          b = add(ball, turn([(i === -1 ? -2 : 2), i * 5.2 - 4], a)),
          e = add(b, [Math.cos(g), Math.sin(g)], (i === -1 || i === 2 ? 21 : 27) * size);
        return [b, e];
      }),
      tr = 16 * size,
      th = F.thigh.map((v, i) => v * mix(0.8, 1, fold) * (far ? 0.9 : 1) * [0.88, 1, 1][i]),
      st = sweep(thigh, th),
      ss = sweep(shin, F.shin),
      sf = sweep(foot, fr),
      paint = far ? [C.shade, C.coat, C.deep] : [C.coat, C.lit, C.shade];
    return `<g data-part="leg-${s}">` + line('shin' + s) + line('foot' + s) + digits(toes, tr) +
      shaded('shin' + s, ss, 3, 6, ...paint) + shaded('foot' + s, sf, 3, 5, C.paw, C.pawLit, C.deep) + toes.map((t) => digit(t, tr, C.paw) + (flat ? '' : digit([add(t[0], [6, -3]), add(t[1], [0, -3])], 3, C.pawLit))).join('') +
      toes.slice(0, 3).map((t) => digit([add(t[0], turn([9, 5], a)), add(t[1], turn([3, 4], a))], 2.4, C.ink)).join('') +
      under(sweep(thigh, th, th, look.lines ? [W, W] : [-2, W, W])) + shaded('thigh' + s, st, 7, 9, ...paint, far || flat ? '' : ink([add(l.knee, [-26, -14]), add(l.knee, [-9, -17]), add(l.knee, [4, -10])], [0, 6, 0], C.lit)) + '</g>';
  };
  // ---- forelimb. Four fingers and a thumb pad.
  const arm = (s, layer = '') => {
    const l = J.limb[s],
      far = s === 'far',
      h = p[s],
      A = F.arm.map((v) => v * (far ? 0.92 : 1)),
      q = trace([l.shoulder, [mix(l.shoulder[0], l.elbow[0], 0.5), mix(l.shoulder[1], l.elbow[1], 0.5)], l.elbow], false, 16),
      f = trace([l.elbow, [mix(l.elbow[0], l.wrist[0], 0.5), mix(l.elbow[1], l.wrist[1], 0.5)], l.wrist], false, 16),
      up = [A[0], mix(A[0], A[1], 0.6), A[1]],
      lo = [A[1], A[2], A[3]],
      a = pawAngle(l, h.bend),
      z = F.paw,
      palm = trace([l.wrist, add(l.wrist, [Math.cos(a), Math.sin(a)], 15 * z)], false, 12),
      pr = [11 * z, 13.5 * z],
      curl = h.curl ?? 0.6,
      fan = h.fan ?? 0.12,
      // A prop in this paw carries the four fingers in front of its handle. Otherwise, slim toes of four lengths. The outer ones start further back, and curling tucks each tip over.
      fingers = far && look.grip ? [] : [-1.5, -0.5, 0.5, 1.5].map((i, n) => {
        const b = add(palm.at(-1), turn([6 - Math.abs(i) * 4, i * 6.9], a), z),
          g = a + i * fan * 1.5 + curl * 0.35,
          long = [15, 22, 24, 17][n] * z * mix(1, 0.5, curl),
          m = add(b, [Math.cos(g), Math.sin(g)], long * 0.58),
          h = g + mix(0.12, 0.95, curl);
        return [b, m, add(m, [Math.cos(h), Math.sin(h)], long * 0.5)];
      }),
      tb = add(l.wrist, turn([7, -9.5 * (h.thumb ?? 1)], a), z),
      tg = a - (h.thumb ?? 1) * mix(0.35, 0.8, clamp(fan * 2)),
      thumb = [tb, add(tb, [Math.cos(tg), Math.sin(tg)], 7 * z)],
      fr = 11 * z,
      all = [...fingers, thumb],
      uq = sweep(q, up),
      fq = sweep(f, lo),
      pq = sweep(palm, pr),
      nut = (h.acorn ?? 0) > 0.5 ? acorn(...heldAcorn(l.wrist, a, z), true, look.lines, 1.45) : (look.lines ? blankInk : blank),
      paint = far ? [flat ? C.shade : C.coat, C.coat, C.shade] : [C.coat, C.lit, C.shade];
    return `<g data-part="arm-${s}">` + under(sweep(q, up, up, look.lines ? [W, W] : [-6, W * 0.7, W])) + nut + line(layer + 'fore' + s) + line(layer + 'palm' + s) + digits(all, fr) +
      shaded(layer + 'upper' + s, uq, 4, 6, ...paint) + shaded(layer + 'fore' + s, fq, 0, 6, ...paint) + `<defs><path id="${id}${layer}palm${s}-line" d="${curve(pq)}"/></defs>` + use(layer + 'palm' + s, C.paw) + all.map((t) => digit(t, fr, C.paw)).join('') + (flat ? '' : fingers.map((t) => digit([add(t[0], turn([-1, -1.5], a)), add(t[1], turn([0, -1], a))], 2.8, C.pawLit)).join('')) +
      fingers.slice(1).map((t, i) => digit([add(t[0], turn([-1, -3.4], a)), [mix(fingers[i][1][0], t[1][0], 0.5), mix(fingers[i][1][1], t[1][1], 0.5)]], 2.2, C.ink)).join('') + '</g>';
  };
  return { J, tail, trunk: trunkArt, leg, arm };
}

/** The skeleton of one pose, from the joints the coat is drawn over. Each mark is named for the overlay in the workshop. */
export function bones(who, p, scale) {
  const J = solve(who, p),
    F = FORM[who],
    dot = (n, [x, y], r = 6) => `<circle data-anchor="${n}" cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="#fff" stroke="#0b6bd3" stroke-width="3"/>`,
    bone = (l, c) => `<path d="M${l.map((v) => v.map(f1).join(' ')).join('L')}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    limbs = ['far', 'near'].map((s) => {
      const l = J.limb[s],
        c = s === 'near' ? '#e2366f' : '#f08a24';
      return bone([l.shoulder, l.elbow, l.wrist], c) + bone([l.hip, l.knee, l.heel, l.toe], c) + ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'heel', 'toe'].map((n) => dot(s + '-' + n, l[n])).join('');
    }).join('');
  return `<g data-part="construction"><ellipse cx="${f1(J.C[0])}" cy="${f1(J.C[1] + 24)}" rx="${F.back[2]}" ry="${F.back[2] * 1.2}" fill="none" stroke="#0b6bd3" stroke-width="3" stroke-dasharray="8 7"/><ellipse cx="${f1(J.H[0])}" cy="${f1(J.H[1])}" rx="${F.back[1] * 0.8}" ry="${F.back[1] * 0.62}" fill="none" stroke="#0b6bd3" stroke-width="3" stroke-dasharray="8 7"/>` +
    `<circle cx="${f1(J.head[0])}" cy="${f1(J.head[1])}" r="${f1(94 * scale)}" fill="none" stroke="#0b6bd3" stroke-width="3" stroke-dasharray="8 7"/>` + bone([J.root, J.H, J.mid, J.C, J.neck, J.head], '#0b6bd3') + bone(J.tail, '#3b9a4a') + limbs +
    [['tail-root', J.root], ['pelvis', J.H], ['spine', J.mid], ['chest', J.C], ['neck', J.neck], ['skull', J.head]].map(([n, v]) => dot(n, v, 7)).join('') + '</g>';
}

/** An oak acorn, point down, about 40 units tall. */
export const acorn = ([x, y], angle, shown, ink, size = 1) => {
  const [nut, lit, cup, tick, line] = ink ? ['#fff', '#fff', '#fff', '#141414', '#141414'] : ['#b9783a', '#dda45c', '#6e4531', '#a47350', '#3b2118'];
  return `<g data-part="acorn" display="${shown ? 'inline' : 'none'}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle)}) scale(${size})"><path d="M0 -17Q1 -25 6 -27" fill="none" stroke="${line}" stroke-width="5" stroke-linecap="round"/><path d="M-13 -4C-14 10 -7 18 0 24C7 18 14 10 13 -4Z" fill="${nut}" stroke="${line}" stroke-width="3.4" stroke-linejoin="round"/><path d="M-7 1Q-7 9 -3 14" fill="none" stroke="${lit}" stroke-width="3" stroke-linecap="round"/><path d="M-17 -4C-17 -14 -8 -18 0 -18C8 -18 17 -14 17 -4C10 0 -10 0 -17 -4Z" fill="${cup}" stroke="${line}" stroke-width="3.4" stroke-linejoin="round"/><path d="M-9 -8L-6 -11M-1 -7L2 -11M7 -8L10 -11" fill="none" stroke="${tick}" stroke-width="2.4" stroke-linecap="round"/></g>`;
};
// Keep every live arm's node order stable without moving invisible props on each frame.
const blank = acorn([0, 0], 0, false, false);
const blankInk = acorn([0, 0], 0, false, true);
