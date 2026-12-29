// The body under the coat. `solve` places every joint, and both the artwork and the construction overlay are drawn from it.
import { FORM } from './design.js';
import { P, add, at, clamp, curve, dist, even, f1, fur, ink, joint, mix, normals, poly, rad, shift, sweep, trace, turn } from './ink.js';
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
    neck = [mix(C[0], p.head[0], 0.5), mix(C[1], p.head[1], 0.5)],
    side = p.square ?? 0,
    broad = who === 'carl' ? 1.25 : 1,
    shoulder = { near: on(C, [mix(-24, -42, side) * broad, 10]), far: on(C, [mix(36, 42, side) * (who === 'carl' ? 1.65 : 1), 8]) },
    hip = { near: on(H, [mix(-8, -34, side) * broad, 2]), far: on(H, [mix(24, 34, side) * broad, 0]) },
    limb = {};
  for (const s of ['near', 'far']) {
    const a = joint(shoulder[s], p[s].hand, F.humerus, F.ulna, p[s].elbow ?? 1);
    limb[s] = { shoulder: shoulder[s], elbow: a.mid, wrist: a.end };
    const l = joint(hip[s], p[s].foot, F.femur, F.tibia, p[s].knee ?? -1),
      t = rad(p[s].sole ?? 0),
      heel = l.end;
    limb[s].hip = hip[s];
    limb[s].knee = l.mid;
    limb[s].heel = heel;
    limb[s].toe = add(heel, [Math.cos(t), Math.sin(t)], F.foot * (p[s].point ?? 1));
  }
  // The tail starts at the end of the spine. Its bones keep their length however it curls.
  const root = on(H, who === 'carl' ? [-46, 46] : [-34, 40]),
    tail = [root];
  p.tail.forEach((a) => tail.push(add(tail.at(-1), [Math.cos(rad(a)), Math.sin(rad(a))], F.tail)));
  return { H, C, mid, neck, head: p.head, limb, tail, root, squash: Math.sqrt(F.trunk / span) };
}
export function parts(who, p, look) {
  const F = FORM[who],
    J = solve(who, p),
    { C, id, light, flat, W } = look,
    cut = (n, d, art) => `<clipPath id="${id}${n}"><path d="${d}"/></clipPath><g clip-path="url(#${id}${n})">${art}</g>`,
    edge = (d, q, x, y, fill, draw = curve) => P(d + draw(shift(q, x, y)), fill, 'fill-rule="evenodd"'),
    under = (q, extra = '') => P(curve(shift(q, 1.2 * light, 1.6)), C.ink, extra),
    shaded = (n, q, hi, lo, fill = C.coat, lit = C.lit, shade = C.shade, more = '') => {
      const d = curve(q);
      return P(d, fill) + cut(n, d, more + (flat ? '' : edge(d, q, hi * light, hi * 1.1, lit)) + edge(d, q, -lo * light, -lo * 0.8, shade));
    };
  // ---- tail
  const tail = (() => {
    const N = 49,
      q = even(trace(J.tail, false, 8), N),
      nn = normals(q),
      w = F.plume.map((v) => v * (p.puff ?? 1)),
      // Roots and tips of the clumps, up one side and back down the other. Fur lies toward the end of the tail.
      side = (s, k, long, by) => Array.from({ length: 11 }, (_, i) => {
        const a = i * 4 + by,
          tip = Math.min(N - 1, a + 4.6 | 0),
          u = a / (N - 1),
          v = tip / (N - 1),
          grow = long * Math.sin(Math.PI * clamp(v * 0.94)) ** 1.4 * (i % 3 === 1 ? 1.35 : i % 3 === 2 ? 0.75 : 1);
        return [add(q[a], nn[a], s * at(w, u) * k), add(q[tip], nn[tip], s * (at(w, v) * k + grow))];
      }),
      end = (k) => add(q[N - 1], [nn[N - 1][1], -nn[N - 1][0]], 30 * k),
      shape = (k, long, by = 0) => {
        const near = add(q[N - 4], nn[N - 4], at(w, 0.94) * k),
          far = add(q[N - 4], nn[N - 4], -at(w, 0.94) * k),
          back = side(-1, k, long, by).flat().reverse();
        // Coming back down, each tip is reached before its root.
        return [...side(1, k, long, by).flat(), near, end(k), far, ...back];
      },
      outer = shape(0.97, who === 'carl' ? 13 : 11),
      d = fur(outer, true, 0.62),
      inner = shape(0.72, 11, 1),
      core = shape(0.34, 11, 2),
      streak = (o, a, b, fill, width) => ink(q.slice(a, b).map((v, i) => add(v, nn[a + i], at(w, (a + i) / (N - 1)) * o)).filter((_, i, l) => i % 4 === 0 || i === l.length - 1), [0, width, width, 0], fill);
    return `<g data-part="tail"><path d="${d}" fill="${C.ink}" stroke="${C.ink}" stroke-width="${W * 2}" stroke-linejoin="round" transform="translate(${1.2 * light} 1.6)"/>` + P(d, C.fringe) +
      cut('tail', d, P(fur(inner, true, 0.62), C.coat) + (flat ? '' : P(fur(core, true, 0.62), C.core) + streak(0.55 * light, 6, 24, C.lit, 6) + streak(0.52 * light, 22, 39, C.lit, 6) + streak(-0.6 * light, 10, 34, C.shade, 6) + streak(0.05, 14, 38, C.coat, 5)) + edge(d, outer, -8 * light, -7, flat ? C.fringe : who === 'carl' ? C.wash : C.lit, (v) => fur(v, true, 0.62))) + '</g>';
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
    trunkArt = under(sweep(spine, R, L, [W, W, W, W])) + shaded('trunk', trunk, 8, 10, C.coat, C.lit, C.shade, P(bib, C.cream) + (flat ? '' : P(poly([...along(0.42).slice(0, -3), ...along(1.3).slice(0, -3).reverse()]), C.creamShade, `opacity="${f1((1 - square) * 7) / 10}"`))) +
      // Chest fur below the chin.
      ink([add(J.C, [6, -4]), add(J.C, [12, 12]), add(J.C, [8, 25])], [0, 5, 0], C.creamShade) + ink([add(J.C, [22, 6]), add(J.C, [27, 19]), add(J.C, [22, 30])], [0, 5, 0], C.creamShade);
  // ---- hind limb. The heel is off the knee, and the long foot reaches forward from it.
  const leg = (s) => {
    const l = J.limb[s],
      far = s === 'far',
      fold = clamp(1 - (dist(l.hip, l.heel) - 40) / 100),
      thigh = trace([add(l.hip, [0, -4]), [mix(l.hip[0], l.knee[0], 0.55), mix(l.hip[1], l.knee[1], 0.55)], l.knee], false, 17),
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
        return trace([b, e], false, 17);
      }),
      tr = [8.4 * size, 7.6 * size],
      th = F.thigh.map((v) => v * mix(0.8, 1, fold) * (far ? 0.9 : 1)),
      st = sweep(thigh, th),
      ss = sweep(shin, F.shin),
      sf = sweep(foot, fr),
      paint = far ? [C.shade, C.coat, C.deep] : [C.coat, C.lit, C.shade];
    return `<g data-part="leg-${s}">` + under(sweep(shin, F.shin, F.shin, [W, W])) + under(sweep(foot, fr, fr, [W, W])) + toes.map((t) => under(sweep(t, tr, tr, [W, W]))).join('') +
      shaded('shin' + s, ss, 3, 6, ...paint) + shaded('foot' + s, sf, 3, 5, C.paw, C.pawLit, C.deep) + toes.map((t) => P(curve(sweep(t, tr)), C.paw) + (flat ? '' : ink([add(t[0], [2, -3]), add(t.at(-1), [0, -3])], [0, 4, 2], C.pawLit))).join('') +
      toes.slice(0, 3).map((t, i) => ink([add(t[0], turn([8, 5], a)), add(t.at(-1), turn([3, 4], a))], [0, 3], C.ink)).join('') +
      under(sweep(thigh, th, th, [-2, W, W])) + shaded('thigh' + s, st, 7, 9, ...paint, far || flat ? '' : ink([add(l.knee, [-26, -14]), add(l.knee, [-9, -17]), add(l.knee, [4, -10])], [0, 6, 0], C.lit)) + '</g>';
  };
  // ---- forelimb. Four fingers and a thumb pad.
  const arm = (s) => {
    const l = J.limb[s],
      far = s === 'far',
      h = p[s],
      A = F.arm.map((v) => v * (far ? 0.92 : 1)),
      q = trace([l.shoulder, [mix(l.shoulder[0], l.elbow[0], 0.5), mix(l.shoulder[1], l.elbow[1], 0.5)], l.elbow], false, 16),
      f = trace([l.elbow, [mix(l.elbow[0], l.wrist[0], 0.5), mix(l.elbow[1], l.wrist[1], 0.5)], l.wrist], false, 16),
      up = [A[0], mix(A[0], A[1], 0.6), A[1]],
      lo = [A[1], A[2], A[3]],
      a = Math.atan2(l.wrist[1] - l.elbow[1], l.wrist[0] - l.elbow[0]) + rad(h.bend ?? 0),
      z = F.paw,
      palm = trace([l.wrist, add(l.wrist, [Math.cos(a), Math.sin(a)], 17 * z)], false, 6),
      pr = [12 * z, 16 * z],
      curl = h.curl ?? 0.6,
      fan = h.fan ?? 0.12,
      fingers = [-1.5, -0.5, 0.5, 1.5].map((i) => {
        const b = add(palm.at(-1), turn([4 - Math.abs(i) * 2, i * 8.4], a), z),
          g = a + i * fan * 1.5 + curl * 0.5 * (h.grip ?? 1);
        return trace([b, add(b, [Math.cos(g), Math.sin(g)], (Math.abs(i) > 1 ? 17 : 21) * z * mix(1, 0.42, curl))], false, 7);
      }),
      tb = add(l.wrist, turn([10, -12 * (h.thumb ?? 1)], a), z),
      tg = a - (h.thumb ?? 1) * mix(0.35, 0.8, clamp(fan * 2)),
      thumb = trace([tb, add(tb, [Math.cos(tg), Math.sin(tg)], 12 * z)], false, 7),
      fr = [7.4 * z, 6.4 * z],
      all = [...fingers, thumb],
      uq = sweep(q, up),
      fq = sweep(f, lo),
      pq = sweep(palm, pr),
      paint = far ? [flat ? C.shade : C.coat, C.coat, C.shade] : [C.coat, C.lit, C.shade];
    return `<g data-part="arm-${s}">` + under(sweep(q, up, up, [-6, W * 0.7, W])) + under(sweep(f, lo, lo, [W, W])) + under(sweep(palm, pr, pr, [W, W])) + all.map((t) => under(sweep(t, fr, fr, [W * 0.85, W * 0.85]))).join('') +
      shaded('upper' + s, uq, 5, 7, ...paint) + shaded('fore' + s, fq, 4, 6, ...paint) + P(curve(pq), C.paw) + all.map((t) => P(curve(sweep(t, fr)), C.paw)).join('') + (flat ? '' : fingers.map((t) => ink([add(t[0], turn([-3, -2], a)), add(t.at(-1), turn([0, -1.5], a))], [0, 4, 3], C.pawLit)).join('')) +
      fingers.slice(1).map((t, i) => ink([add(fingers[i].at(-1), [0, 0]), add(t[0], turn([0, -4], a))].map((v, j) => (j ? v : [mix(v[0], t.at(-1)[0], 0.5), mix(v[1], t.at(-1)[1], 0.5)])), [3, 2.4], C.ink)).join('') + '</g>';
  };
  return { J, tail, trunk: trunkArt, leg, arm };
}
