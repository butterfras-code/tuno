// Daisy's drawing tools: smooth outlines, tapered ink and flat color. Shapes are lists of points, and a third value of 1 makes
// that point a corner. Everything here runs on every frame, so points are worked out directly and never read back from a path.
export const INK = '#2c1710';
export const C = {
  coat: '#cf8a42',
  lit: '#e9b169',
  shade: '#a9672f',
  deep: '#7a4522',
  cream: '#f0d3a0',
  white: '#fbf0dc',
  nose: '#6f463d',
  noseLit: '#b58273',
  noseDark: '#2f1a18',
  earIn: '#d6a08e',
  earPale: '#ecd2c6',
  earDeep: '#93564a',
  strap: '#6a4f8c',
  strapLit: '#a48bc2',
  strapDark: '#40305a',
  lime: '#c3bd55',
  metal: '#cdc8c0',
};
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (x) => ((x = clamp(x)), x * x * x * (x * (6 * x - 15) + 10));
export const f1 = (v) => Math.round(v * 10) / 10;
/** Point by point, from one list to another. */
export const between = (p, q, t) => p.map((v, i) => [mix(v[0], q[i][0], t), mix(v[1], q[i][1], t)]);
export const hex = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map((i) => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), t)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');

// The two handles of the piece of curve that starts at point i.
const K = 1 / 6;
function handles(p, i, closed) {
  const n = p.length,
    at = (j) => p[closed ? (j + n) % n : clamp(j, 0, n - 1)];
  const a = at(i - 1),
    b = at(i),
    c = at(i + 1),
    e = at(i + 2),
    from = b[2] ? b : a,
    to = c[2] ? c : e,
    k1 = b[2] ? K * 1.6 : K,
    k2 = c[2] ? K * 1.6 : K;
  return [b[0] + (c[0] - from[0]) * k1, b[1] + (c[1] - from[1]) * k1, c[0] - (to[0] - b[0]) * k2, c[1] - (to[1] - b[1]) * k2, c[0], c[1]];
}
/** A smooth path through points. */
export function curve(p, closed = true) {
  let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < (closed ? p.length : p.length - 1); i++) d += 'C' + handles(p, i, closed).map(f1).join(' ');
  return d + (closed ? 'Z' : '');
}
/** Points along the same smooth line. `n` for each piece, or by default about one for every 9 units. */
export function trace(p, closed = false, n = 0) {
  const out = [[p[0][0], p[0][1]]];
  for (let i = 0; i < (closed ? p.length : p.length - 1); i++) {
    const [x1, y1, x2, y2, x3, y3] = handles(p, i, closed),
      [x0, y0] = p[i],
      steps = n || clamp(Math.ceil(Math.hypot(x3 - x0, y3 - y0) / 9), 1, 14);
    for (let s = 1; s <= steps; s++) {
      const u = s / steps,
        v = 1 - u,
        a = v * v * v,
        b = 3 * v * v * u,
        c = 3 * v * u * u,
        d = u * u * u;
      out.push([a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]);
    }
  }
  return out;
}
export const poly = (p) => 'M' + p.map(([x, y]) => f1(x) + ' ' + f1(y)).join('L') + 'Z';
export const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra && ' ' + extra}/>`;
export const S = (p, fill, extra) => P(curve(p), fill, extra);
/** A line that swells and tapers. `w` is its width along the way. `dense` says the points already follow the curve. */
export function ink(p, w = [3, 9, 3], fill = INK, dense = false) {
  const q = dense ? p : trace(p),
    n = q.length - 1,
    far = [0];
  for (let i = 1; i <= n; i++) far.push(far[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const all = far[n] || 1;
  let out = '',
    back = '';
  for (let i = 0; i <= n; i++) {
    const a = q[i ? i - 1 : 0],
      b = q[i < n ? i + 1 : n],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      s = (far[i] / all) * (w.length - 1),
      k = Math.min(w.length - 2, Math.floor(s)),
      z = (mix(w[k], w[k + 1], s - k) * 0.42) / (Math.hypot(dx, dy) || 1);
    out += (i ? 'L' : 'M') + f1(q[i][0] - dy * z) + ' ' + f1(q[i][1] + dx * z);
    back = 'L' + f1(q[i][0] + dy * z) + ' ' + f1(q[i][1] - dx * z) + back;
  }
  return P(out + back + 'Z', fill);
}
/** A ribbon of one width along a line, from `a` to `b` of the way. */
export function band(q, w, fill, a = 0, b = 1) {
  const n = q.length - 1,
    out = [],
    back = [];
  for (let i = Math.round(a * n); i <= Math.round(b * n); i++) {
    const m = q[Math.max(0, i - 1)],
      e = q[Math.min(n, i + 1)],
      dx = e[0] - m[0],
      dy = e[1] - m[1],
      h = (Math.hypot(dx, dy) || 1) / (w / 2);
    out.push([q[i][0] - dy / h, q[i][1] + dx / h]);
    back.unshift([q[i][0] + dy / h, q[i][1] - dx / h]);
  }
  return P(poly([...out, ...back]), fill);
}
/** Keeps `art` inside the outline `d`. */
export const clip = (id, d, art) =>
  `<clipPath id="daisy-in-${id}"><path d="${d}"/></clipPath><g clip-path="url(#daisy-in-${id})">${art}</g>`;
export const G = (id, art, transform = '') => `<g id="daisy-${id}"${transform && ` transform="${transform}"`}>${art}</g>`;
export const shown = (yes) => (yes ? 'inline' : 'none');
/** Points spaced evenly along a line that already follows its curve. */
export function along(d, n, open = false) {
  const l = [0];
  for (let i = 1; i < d.length; i++) l.push(l[i - 1] + Math.hypot(d[i][0] - d[i - 1][0], d[i][1] - d[i - 1][1]));
  let i = 1;
  return Array.from({ length: n }, (_, k) => {
    const s = (l.at(-1) * k) / (open ? n - 1 : n);
    while (i < l.length - 1 && l[i] < s) i++;
    const u = clamp((s - l[i - 1]) / (l[i] - l[i - 1] || 1));
    return [mix(d[i - 1][0], d[i][0], u), mix(d[i - 1][1], d[i][1], u)];
  });
}
// A piece that has not changed since the last frame keeps its picture, so a sleeping dog costs little.
export function keeper() {
  const kept = new Map();
  return (id, key, draw) => {
    const last = kept.get(id);
    if (last?.key === key) return last.art;
    const art = draw();
    kept.set(id, { key, art });
    return art;
  };
}
