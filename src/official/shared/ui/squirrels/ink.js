// Drawing tools for Steph and Carl. Every shape is a list of points, and every line is a filled shape a little larger than the
// part above it, so limbs run into the body without a closed outline. Nothing here knows about time or the page.
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
export const f1 = (v) => Math.round(v * 10) / 10;
export const rad = (a) => (a * Math.PI) / 180;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
export const between = (p, q, t) => p.map((v, i) => [mix(v[0], q[i][0], t), mix(v[1], q[i][1], t)]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const turn = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Blends any two poses made of numbers, lists and objects. Anything else switches halfway. */
export function blend(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return mix(a, b, t);
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => blend(v, b[i] ?? v, t));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const out = { ...a };
    for (const k in b) out[k] = k in a ? blend(a[k], b[k], t) : b[k];
    return out;
  }
  return t < 0.5 ? a : b;
}

/** Points along a smooth line through `p`. */
export function trace(p, closed = false, step = 9) {
  const n = p.length,
    at = (i) => p[closed ? (i + n) % n : clamp(i, 0, n - 1)],
    out = [[p[0][0], p[0][1]]];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1),
      b = at(i),
      c = at(i + 1),
      e = at(i + 2),
      steps = clamp(Math.ceil(dist(b, c) / step), 2, 16);
    for (let s = 1; s <= steps; s++) {
      const u = s / steps,
        uu = u * u,
        w = uu * u;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * uu + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * w)));
    }
  }
  if (closed) out.pop();
  return out;
}
/** The same number of evenly spaced points, whatever the line's length, so a tail keeps its tufts as it bends. */
export function even(p, n) {
  const l = [0];
  for (let i = 1; i < p.length; i++) l.push(l[i - 1] + dist(p[i], p[i - 1]));
  let i = 1;
  return Array.from({ length: n }, (_, k) => {
    const s = (l.at(-1) * k) / (n - 1);
    while (i < l.length - 1 && l[i] < s) i++;
    const u = clamp((s - l[i - 1]) / (l[i] - l[i - 1] || 1));
    return [mix(p[i - 1][0], p[i][0], u), mix(p[i - 1][1], p[i][1], u)];
  });
}
/** A smooth closed or open path. */
export function curve(p, closed = true) {
  const n = p.length,
    at = (i) => p[closed ? (i + n) % n : clamp(i, 0, n - 1)];
  let d = 'M' + f1(p[0][0]) + ' ' + f1(p[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1),
      b = at(i),
      c = at(i + 1),
      e = at(i + 2);
    // Matched Catmull–Rom tangents let SVG reflect the previous control point.
    // Write the first tangent explicitly, then save two coordinates per segment.
    d += i ? 'S' : 'C' + f1(b[0] + (c[0] - a[0]) / 6) + ' ' + f1(b[1] + (c[1] - a[1]) / 6) + ' ';
    d += f1(c[0] - (e[0] - b[0]) / 6) + ' ' + f1(c[1] - (e[1] - b[1]) / 6) + ' ' + f1(c[0]) + ' ' + f1(c[1]);
  }
  return d + (closed ? 'Z' : '');
}
export const poly = (p) => 'M' + p.map(([x, y]) => f1(x) + ' ' + f1(y)).join('L') + 'Z';
export const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra && ' ' + extra}/>`;
export const shift = (p, x, y) => p.map((v) => [v[0] + x, v[1] + y]);
export const at = (list, u) => {
  const s = clamp(u) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(s));
  return mix(list[i], list[i + 1], ease(s - i) * 0.5 + (s - i) * 0.5);
};
export function normals(q) {
  return q.map((_, i) => {
    const a = q[Math.max(0, i - 1)],
      b = q[Math.min(q.length - 1, i + 1)],
      h = dist(a, b) || 1;
    return [-(b[1] - a[1]) / h, (b[0] - a[0]) / h];
  });
}
/** A rounded solid along a line. `l` and `r` are its radii on each side, and `grow` a list of how much line shows around it. */
export function sweep(q, l, r = l, grow = [0, 0]) {
  const N = normals(q),
    n = q.length - 1,
    left = [],
    right = [],
    cap = (i, side) => {
      const w = at(grow, i / n),
        a = at(l, i / n) + w,
        b = at(r, i / n) + w,
        t = [N[i][1] * side, -N[i][0] * side],
        out = [];
      for (let k = 1; k < 4; k++) {
        const g = (Math.PI * k) / 4,
          c = Math.cos(g),
          w1 = side > 0 ? (c > 0 ? a : b) : c > 0 ? b : a;
        out.push(add(add(q[i], N[i], (side > 0 ? 1 : -1) * c * w1), t, Math.sin(g) * ((a + b) / 2)));
      }
      return out;
    };
  q.forEach((v, i) => {
    const w = at(grow, i / n);
    left.push(add(v, N[i], at(l, i / n) + w));
    right.push(add(v, N[i], -at(r, i / n) - w));
  });
  return [...left, ...cap(n, 1), ...right.reverse(), ...cap(0, -1)];
}
/** A line that swells and tapers. */
export function ink(p, w, fill, step = 13) {
  const q = trace(p, false, step),
    N = normals(q),
    n = q.length - 1,
    h = q.map((_, i) => at(w, i / n) / 2);
  return P(poly([...q.map((v, i) => add(v, N[i], h[i])), ...q.map((v, i) => add(v, N[i], -h[i])).reverse()]), fill);
}
/** Where the middle joint goes, given two bone lengths that never change. `side` picks which way it bends. */
export function joint(a, b, l1, l2, side) {
  const d = dist(a, b),
    reach = clamp(d, Math.abs(l1 - l2) + 1, (l1 + l2) * 0.997),
    u = d ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d] : [0, 1],
    end = add(a, u, reach),
    k = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach),
    h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  return { mid: add(add(a, u, k), [-u[1], u[0]], h * side), end };
}

/** Fur: `p` alternates between the roots of the clumps and their tips, and each clump is a curved leaf that lies toward the next. */
export function fur(p, closed = true, belly = 0.34) {
  let d = 'M' + f1(p[0][0]) + ' ' + f1(p[0][1]);
  for (let i = 0; i + 2 < p.length + (closed ? 1 : 0); i += 2) {
    const a = p[i],
      b = p[i + 1],
      c = p[(i + 2) % p.length],
      out = [b[0] - (a[0] + c[0]) / 2, b[1] - (a[1] + c[1]) / 2];
    // The long edge of a clump is full, and the short one tucks back under it.
    const first = Math.hypot(b[0] - a[0], b[1] - a[1]) >= Math.hypot(c[0] - b[0], c[1] - b[1]),
      bow = (p0, p1, u, k) => {
        const h = [-(p1[1] - p0[1]), p1[0] - p0[0]],
          s = Math.sign(h[0] * out[0] + h[1] * out[1]) * k * belly;
        return [mix(p0[0], p1[0], u) + h[0] * s, mix(p0[1], p1[1], u) + h[1] * s, p1[0], p1[1]].map(f1).join(' ');
      };
    d += 'Q' + bow(a, b, first ? 0.55 : 0.4, first ? 0.36 : 0.06) + 'Q' + bow(b, c, first ? 0.6 : 0.45, first ? 0.06 : 0.36);
  }
  return d + (closed ? 'Z' : '');
}
