// The tail as an instrument: a tapered whip drawn along a spine of points.
const S = '#140f11',
  f = (v) => v.toFixed(1);
// smooth closed or open curve through points, always the same number of segments
export const curve = (p, closed = false) => {
  const n = p.length,
    g = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = g(i - 1),
      b = g(i),
      c = g(i + 1),
      e = g(i + 2);
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d + (closed ? 'Z' : '');
};
const N = 12;
// spine: point for s in 0..1. width: half width for s. far: 0 shows the left side of his tail, 1 the right
export function whip(spine, width, id = 'uno-tail', far = 0) {
  const P = [...Array(N + 1)].map((_, i) => spine(i / N)),
    nrm = P.map((p, i) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(N, i + 1)],
        x = b[0] - a[0],
        y = b[1] - a[1],
        l = Math.hypot(x, y) || 1;
      return [y / l, -x / l];
    });
  const off = (i, k) => {
    const w = width(i / N) * k;
    return [P[i][0] + nrm[i][0] * w, P[i][1] + nrm[i][1] * w];
  };
  // light always falls from above, so the lit edge swaps when he wags the other way
  const lit = nrm[5][1] <= 0 ? 1 : -1,
    idx = [...Array(N + 1).keys()];
  const outer = idx.map((i) => off(i, 1)),
    inner = idx.map((i) => off(i, -1)).reverse(),
    e = P[N],
    q = P[N - 1],
    tl = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1,
    w = width(1),
    tip = [e[0] + ((e[0] - q[0]) / tl) * w * 1.15, e[1] + ((e[1] - q[1]) / tl) * w * 1.15];
  const body = curve([...outer, tip, ...inner], true);
  const strip = (a, b, k1, k2) =>
    curve(
      [
        ...idx.slice(a, b + 1).map((i) => off(i, lit * k1 * (i === a || i === b ? 0.98 : 1))),
        ...idx
          .slice(a, b + 1)
          .reverse()
          .map((i) => off(i, lit * (i === a || i === b ? 0.9 : k2))),
      ],
      true,
    );
  // his ivory mark sits inside the dark fur, as in the approved sitting drawing, so the tip always belongs to the tail.
  // It is on the left side of his tail. From the right side of him it is out of sight.
  const on = ([i, side]) => {
    const k = side + 1.7 * far;
    const a = Math.min(N - 1, Math.floor(i)),
      t = i - a,
      x = off(a, lit * k),
      y = off(a + 1, lit * k);
    return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t];
  };
  const ivory =
    'M' +
    [
      [8.5, 0.3],
      [9.05, 0.62],
      [9.7, 0.56],
      [10.3, 0.66],
      [10.95, 0.46],
      [10.6, 0.24],
      [10.95, -0.02],
      [10.4, -0.14],
      [10.2, -0.36],
      [9.6, -0.22],
      [9.1, -0.4],
      [8.95, -0.08],
    ]
      .map((a) => on(a).map(f).join(' '))
      .join('L') +
    'Z';
  // fur without ink over the first stretch, laid on top of the body so no line crosses where the tail grows out of him
  whip.root = (k1 = 0.84, k2 = -0.84, to = 3) =>
    curve(
      [
        ...idx.slice(0, to + 1).map((i) => off(i, lit * (i === to ? k1 * 0.4 + k2 * 0.1 : k1))),
        ...idx
          .slice(0, to + 1)
          .reverse()
          .map((i) => off(i, lit * (i === to ? k1 * 0.1 + k2 * 0.4 : k2))),
      ],
      true,
    );
  return `<g id="${id}"><clipPath id="${id}-clip"><path d="${body}"/></clipPath><path d="${body}" fill="#292327"/><g clip-path="url(#${id}-clip)"><path d="${strip(1, N - 3, 1, 0.35)}" fill="#4a4348"/><path d="${strip(0, N - 2, -1, -0.45)}" fill="#1c181b"/><path d="${ivory}" fill="#fff0d5"/></g><path d="${body}" fill="none" stroke="${S}" stroke-width="9"/></g>`;
}
// bend a fixed length along changing angles (degrees, 0 = screen right, negative = up)
export const bendy = (x, y, len, angle) => {
  const pts = [[x, y]];
  for (let i = 1; i <= 48; i++) {
    const a = (angle((i - 0.5) / 48) * Math.PI) / 180,
      p = pts[i - 1];
    pts.push([p[0] + (Math.cos(a) * len) / 48, p[1] + (Math.sin(a) * len) / 48]);
  }
  return (s) => {
    const k = s * 48,
      i = Math.min(47, Math.floor(k)),
      t = k - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
  };
};
export const taper = (s) => (s < 0.12 ? 36 + (5 * s) / 0.12 : 41 - 24 * Math.pow((s - 0.12) / 0.88, 1.2));
// His tail grows from the end of his spine, low on his rump: not from the floor beside his feet, and not from his waist. Sitting, that is behind
// his hip at TAIL. From there it falls to the floor and lies along it.
export const TAIL = [424, 792];
const ease = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
// the angle of a tail that has fallen from his spine to the floor, for s along it
export const fallen = (s) => 30 * (1 - ease((s - 0.12) / 0.5)) + 3;
