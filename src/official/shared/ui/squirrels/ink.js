// Shared curves, strokes and joint geometry for the pair. All coordinates use the 1000 × 800 stage.
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
export const f1 = (v) => Math.round(v * 10) / 10;
export const rad = (a) => (a * Math.PI) / 180;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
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
/** Follow the outside of a folded limb, rounding the ends. On the inside
 * the offset curves would cross. Use one point along the angle bisector. */
export function armOutline(line, width, bend) {
  const n = line.length - 1;
  const N = normals(line);
  const side = (sign) => line.map((p, i) => add(p, N[i], sign * width[i])).filter((_, i) => sign === bend || i === 0 || i === 2 || i === n);
  const cap = (i, sign) =>
    [1, 2, 3].map((k) => {
      const [x, y] = N[i];
      const angle = (k * Math.PI) / 4;
      return add(line[i], [x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)], sign * width[i]);
    });
  const open = [...side(1), ...cap(n, 1), ...side(-1).reverse()];
  return { seam: curve(open, false), solid: curve([...open, ...cap(0, -1)]) };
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
