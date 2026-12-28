// Uno on the move, from the side, facing screen left. Built from his bones outward: shoulder blade, arm, wrist; hip, knee, hock.
// Proportions and timing follow the maintainer's private references. None of them is in this repository.
// Walk: four footfalls, each paw down for .68 of a .87 second stride, each back foot landing .2 of a stride before the front foot on its side. Trot: diagonal pairs.
// phase 0..1 is one full stride. STRIDE and WALK are how far the ground passes in that time, in drawing units.
import { rest, uno, smooth, S } from './figure.js';
import { curve, whip, bendy, taper } from './tail.js';
import { profile, shadow, NAPE, THROAT } from './profile.js';
export const STRIDE = 1040,
  WALK = 900,
  TROT = '-300 -190 1900 1370';
// head up: how far back and down over his shoulders it is carried
const HEAD = 0.86,
  BIG = 0.87,
  UP = [34, 56],
  MEET = [70, -14, -9];
const PI = Math.PI,
  f1 = (v) => v.toFixed(1),
  GROUND = 1085,
  COAT = '#28232a',
  FAR = '#1b171a';
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
export const ik = (a, b, l1, l2, dir) => {
  let dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = Math.min(l1 + l2 - 1, Math.hypot(dx, dy)),
    t = Math.atan2(dy, dx),
    c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return [a[0] + Math.cos(t + dir * c) * l1, a[1] + Math.sin(t + dir * c) * l1];
};
export const limb = (pts, ws) => {
  const n = pts.length,
    L = [],
    R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(n - 1, i + 1)],
      x = b[0] - a[0],
      y = b[1] - a[1],
      l = Math.hypot(x, y) || 1,
      w = ws[i];
    const [wl, wr] = Array.isArray(w) ? w : [w, w];
    L.push([pts[i][0] + (y / l) * wl, pts[i][1] - (x / l) * wl]);
    R.push([pts[i][0] - (y / l) * wr, pts[i][1] + (x / l) * wr]);
  }
  return { d: curve([...L, ...R.reverse()], true), L, R: R.reverse() };
};
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// a smooth loop through [time, value] keys. 0..1 the foot is down, 1..2 it swings
const track = (keys) => (s) => {
  const n = keys.length - 1;
  let i = 0;
  while (i < n - 1 && s >= keys[i + 1][0]) i++;
  const [t0, a] = keys[i],
    [t1, b] = keys[i + 1],
    h = t1 - t0,
    k = (s - t0) / h,
    sl = (j) => {
      const p = j === 0 ? [keys[n - 1][0] - 2, keys[n - 1][1]] : keys[j - 1],
        q = j === n ? [keys[1][0] + 2, keys[1][1]] : keys[j + 1];
      return (q[1] - p[1]) / (q[0] - p[0]);
    },
    m0 = sl(i) * h,
    m1 = sl(i + 1) * h;
  return (
    (2 * k ** 3 - 3 * k * k + 1) * a +
    (k ** 3 - 2 * k * k + k) * m0 +
    (-2 * k ** 3 + 3 * k * k) * b +
    (k ** 3 - k * k) * m1
  );
};
// Below the wrist a dog has two more moving parts. The pastern slants forward to the ball of the foot; the toes lie flat ahead of it.
// PASTERN and METATARSUS: how far the wrist or hock sits behind (+) or ahead (-) of the ball. Toes: 0 flat, 90 pointing straight down
const PASTERN = track([
    [0, 44],
    [0.3, 38],
    [0.55, 28],
    [0.75, 10],
    [0.9, -14],
    [1, -46],
    [1.1, -76],
    [1.25, -102],
    [1.4, -92],
    [1.53, -64],
    [1.68, -20],
    [1.85, 22],
    [2, 44],
  ]),
  TOES = track([
    [0, -7],
    [0.1, 0],
    [0.68, 0],
    [0.86, 18],
    [1, 82],
    [1.12, 122],
    [1.26, 148],
    [1.4, 136],
    [1.55, 104],
    [1.7, 58],
    [1.86, 8],
    [2, -7],
  ]);
const META = track([
    [0, 36],
    [0.3, 32],
    [0.55, 22],
    [0.8, -3],
    [1, -20],
    [1.2, -9],
    [1.4, 7],
    [1.6, 25],
    [1.8, 36],
    [2, 36],
  ]),
  HTOES = track([
    [0, -4],
    [0.1, 0],
    [0.62, 0],
    [0.84, 20],
    [1, 66],
    [1.2, 88],
    [1.4, 78],
    [1.6, 46],
    [1.82, 6],
    [2, -4],
  ]);
const LIFT = track([
  [0, 0],
  [0.5, 0],
  [0.98, 0],
  [1.22, 0.7],
  [1.5, 1],
  [1.78, 0.5],
  [2, 0],
]);
const rad = PI / 180;
// the toes stay on the ground while the heel peels up around them. Returns ball, middle of the toes, tip
const foot = (t, a, len) => {
  const c = Math.cos(a * rad),
    d = Math.sin(a * rad),
    b = a > 0 ? [t[0] - len + len * c, t[1] - len * d] : t;
  return {
    ball: b,
    toe: [b[0] - len * 0.56 * c, b[1] + len * 0.56 * d],
    tip: [b[0] - len * c, b[1] + len * d],
  };
};
const toes = (l, far) =>
  `<g transform="translate(${f1(l.ball[0])} ${f1(l.ball[1])}) rotate(${f1(-l.a)}) scale(${l.z.toFixed(3)})">` +
  P('M-66-7C-58-19-44-23-30-21C-42-15-54-9-61-1Z', far ? '#262125' : '#4a3e40') +
  P('M-49 15Q-55 5-47-4Q-47 5-42 15ZM-27 16Q-33 6-25-3Q-25 7-20 16Z', S) +
  P('M-73 9Q-81 10-82 16Q-75 17-69 14ZM-55 13Q-62 13-64 18Q-57 19-51 17Z', far ? '#3a3336' : '#6a5a55') +
  '</g>';
export function trot(
  phase = 0,
  {
    joy = 0.7,
    box = TROT,
    run = 1,
    walk = false,
    plant = null,
    nose = 0,
    sniff = 0,
    blink = 0,
    mouth = null,
    sit = 0,
    side = null,
  } = {},
) {
  const st = smooth(sit),
    nd = smooth(nose),
    T = (p, q) => lerp(p, q, st),
    STAND = walk ? 0.68 : 0.42,
    REACH = (((walk ? WALK : STRIDE) * STAND) / 2) * run;
  // three drawings of the same outline: standing, nose down, sitting. Everything between is a blend of them
  const M3 = (a, b, c) => lerp(lerp(a, b, nd), c, st);
  const cyc = (x) => ((x % 1) + 1) % 1,
    part = (p) => {
      p = cyc(p);
      return p < STAND ? p / STAND : 1 + (p - STAND) / (1 - STAND);
    };
  // walking, each end rises as a leg passes under it; a trot springs, so he sinks over each planted pair and is highest in between
  const LEAD = walk ? 0.2 : 0.53,
    bob = (p, A) => A * run * Math.cos(4 * PI * (p - STAND / 2)),
    front = bob(phase, walk ? -7 : 12),
    rear = bob(phase + LEAD, walk ? -7 : 12);
  // nose down, his whole front end drops between the shoulders and the elbows fold
  const CROUCH = 44 * nd * (1 - st),
    wt = (x) => 1 - Math.max(0, Math.min(1, (x - 450) / 520)),
    PS = 1.24 - 0.24 * st,
    by = (x, y) => y + (front + CROUCH) * wt(x) + rear * (1 - wt(x)),
    X = ([x, y]) => [x, by(x, y)];
  const go = (s, cx, lift, p, initial, neutral) => {
    const k = Math.max(0, s - 1),
      e = k * k * (3 - 2 * k);
    return [
      plant ? plant(p, initial, neutral) : s < 1 ? cx - REACH + 2 * REACH * s : cx + REACH - 2 * REACH * e,
      GROUND - 20 - Math.max(0, LIFT(s)) * lift * run,
    ];
  };
  const blendTo = (v, rest) => rest + (v - rest) * run;
  const ws = (a, b) =>
    a.map((v, i) =>
      [0, 1].map((k) => {
        const p = Array.isArray(v) ? v[k] : v,
          q = Array.isArray(b[i]) ? b[i][k] : b[i];
        return p + (q - p) * st;
      }),
    );
  const fore = (p, far) => {
    const s = part(p),
      z = PS / 1.24,
      cx =
        M3([368 + (walk ? 62 : 0) * run, 0], [462 + (walk ? 18 : 0) * run, 0], [338, 0])[0] - (far ? -14 : 0),
      t = go(s, cx, walk ? 66 : 118, p, far ? 378 : 364, far ? 382 : 368),
      lean = blendTo(PASTERN(s), 27) * rad,
      a = blendTo(TOES(s), 0),
      fwd = run ? ((cx - t[0]) / REACH) * run : 0;
    if (far) t[1] -= 9;
    const F = foot(t, a, 70 * z),
      PL = 88 * z,
      wr = [F.ball[0] + PL * Math.sin(lean), F.ball[1] - PL * Math.cos(lean)],
      shx = M3([294, 0], [412, 0], [0, 0])[0] - (far ? -8 : 0),
      root = T([shx - (fwd > 0 ? 14 + 22 * nd : 36) * fwd, by(shx, 590) - 12 * fwd], [far ? 306 : 330, 606]),
      arm = T([172, 0], [156, 0])[0],
      forearm = T([290, 0], [246, 0])[0],
      distance = Math.hypot(wr[0] - root[0], wr[1] - root[1]),
      // Let the shoulder blade travel the final few units on long steps.
      sh = lerp(root, wr, Math.max(0, 1 - (arm + forearm - 1) / distance)),
      el = ik(sh, wr, arm, forearm, -1);
    // the blade slides back over the ribs as the leg reaches
    const blade = T([(far ? 414 : 426) + 18 * fwd, by(450, 330)], [448, 520]);
    // one outline from shoulder to toenail: the small pad behind the wrist, the slanting pastern, the pad, the toes
    const l = limb(
      [
        lerp(blade, sh, 0.45),
        sh,
        lerp(sh, el, 0.6),
        el,
        lerp(el, wr, 0.5),
        lerp(el, wr, 0.9),
        lerp(wr, F.ball, 0.1),
        lerp(wr, F.ball, 0.55),
        F.ball,
        F.toe,
        F.tip,
      ],
      ws(
        far
          ? [56, [60, 36], 62, 54, 40, 29, [33, 25], [21, 22], [20, 21], [15, 20], [10, 11]]
          : [
              [62, 40],
              [84, 30],
              [80, 56],
              [60, 54],
              [43, 40],
              [30, 30],
              [35, 26],
              [22, 23],
              [21, 22],
              [15, 21],
              [10, 11],
            ],
        far
          ? [50, 58, 54, 42, 30, 22, [26, 20], 17, [20, 17], [14, 17], [9, 10]]
          : [
              [60, 56],
              [72, 64],
              [70, 60],
              [50, 46],
              [35, 32],
              [24, 24],
              [28, 21],
              18,
              [21, 18],
              [14, 18],
              [9, 10],
            ],
      ),
    );
    const st8 =
        smooth(Math.max(0, Math.min(1, (Math.hypot(sh[0] - wr[0], sh[1] - wr[1]) / 444 - 0.7) / 0.14))) *
        (1 - st) *
        0.85,
      f0 = l.R[1],
      r3 = lerp(l.R[3], lerp(f0, l.R[4], 0.6), st8),
      R = l.R.map((p, i) => (i === 2 ? lerp(lerp(f0, r3, 0.5), p, st) : i === 3 ? r3 : p));
    return {
      t,
      a,
      z,
      far,
      fwd,
      el,
      sh,
      blade,
      wr,
      ...F,
      d: curve([...l.L, ...R.slice().reverse()], true),
      L: l.L,
      R,
    };
  };
  const back = (p, far) => {
    const s = part(p),
      z = PS / 1.24,
      cx = lerp([far ? 1098 : 1126, 0], [far ? 546 : 572, 0], st)[0] - (walk ? 8 : 24) * run * (1 - st),
      t = go(s, cx, walk ? 40 : 92, p, far ? 1004 : 1032, far ? 1074 : 1102),
      lean = blendTo(META(s), 15) * rad,
      a = blendTo(HTOES(s), 0),
      fwd = run ? ((cx - t[0]) / REACH) * run : 0;
    if (far) t[1] -= 9;
    const F = foot(t, a, 76 * z),
      ML = 152 * z;
    const hip = T([(far ? 1010 : 1034) - 14 * fwd, by(1030, 440)], [far ? 610 : 650, far ? 856 : 872]),
      hk = T([F.ball[0] + ML * Math.sin(lean), F.ball[1] - ML * Math.cos(lean)], [t[0] + 142, t[1] - 17]),
      kn = ik(hip, hk, T([256, 0], [212, 0])[0], T([284, 0], [226, 0])[0], 1);
    // the hock is a point, not a bend; from it one long bone slants down to the ball of the foot
    const l = limb(
      [
        [hip[0] + 20, hip[1] - 70],
        [hip[0] + 12, hip[1] + 10],
        lerp(hip, kn, 0.55),
        kn,
        lerp(kn, hk, 0.5),
        lerp(kn, hk, 0.86),
        lerp(hk, F.ball, 0.04),
        lerp(hk, F.ball, 0.5),
        F.ball,
        F.toe,
        F.tip,
      ],
      ws(
        far
          ? [
              96,
              [110, 118],
              [110, 112],
              [80, 68],
              [50, 44],
              [29, 30],
              [32, 25],
              [21, 22],
              [20, 21],
              [15, 20],
              [10, 11],
            ]
          : [
              [84, 100],
              [112, 136],
              [118, 120],
              [88, 72],
              [54, 46],
              [31, 32],
              [34, 26],
              [22, 23],
              [21, 22],
              [15, 21],
              [10, 11],
            ],
        far
          ? [80, [102, 96], [108, 86], [78, 52], [42, 32], 23, [26, 20], 17, [20, 17], [14, 17], [9, 10]]
          : [
              [72, 84],
              [104, 112],
              [118, 94],
              [88, 56],
              [46, 34],
              [27, 23],
              [28, 21],
              18,
              [21, 18],
              [14, 18],
              [9, 10],
            ],
      ),
    );
    const hb = l.L[5],
      b0 = [hip[0] + 118, hip[1] - 84],
      b1 = [hip[0] + 152, hip[1] + 8],
      b2 = [hip[0] + 132, hip[1] + 118],
      b3 = lerp(b2, hb, 0.42),
      b4 = lerp(b2, hb, 0.76);
    b3[0] -= 34;
    b4[0] -= 26;
    const L = [b0, b1, b2, b3, b4]
      .map((p, i) => lerp(p, lerp(l.L[i], hip, i < 3 ? 0.4 : 0), st))
      .concat(l.L.slice(5));
    return {
      t,
      a,
      z,
      far,
      fwd,
      kn,
      hk,
      hip,
      ...F,
      d: curve([...L, ...l.R.slice().reverse()], true),
      L,
      R: l.R,
    };
  };
  const nf = fore(phase, false),
    ff = fore(phase + 0.5, true),
    nh = back(phase + LEAD, false),
    fh = back(phase + LEAD + 0.5, true);
  // head: raised he can look our way; nose down we see him from the side. It rides level while the body springs under it
  const nod = run * Math.sin(4 * PI * (phase - STAND / 2) - 1.1),
    sd = side ?? Math.max(0, Math.min(1, (nd - 0.1) / 0.26)),
    hp = lerp([224, 178 + front * 0.4 + 4 * nod], [192 + 3 * nod, 700 + 4 * nod + 16 * sniff], nd),
    OUT = 4 * nd * (1 - nd) * (1 - st),
    hr = ((-3 - 63 * nd + 1.6 * nod + 4 * sniff * nd) * PI) / 180;
  // walking along, he carries his head low and well out in front
  hp[0] -= 95 * OUT + 15 * sd;
  hp[1] += 88 * OUT;
  // turning between the two views, both heads meet at the same place and the muzzle is short, so one replaces the other cleanly
  const clip = (v) => Math.max(0, Math.min(1, v)),
    to = smooth(clip(sd * 2)),
    from = 1 - smooth(clip(sd * 2 - 1)),
    SQ = 1 - 0.27 * from;
  hp[1] -= MEET[1] * from;
  const H = ([x, y]) => [
    hp[0] + HEAD * (SQ * x * Math.cos(hr) - y * Math.sin(hr)),
    hp[1] + HEAD * (SQ * x * Math.sin(hr) + y * Math.cos(hr)),
  ];
  const W = M3([468, by(468, 272) - 7 * nf.fwd], [482, by(482, 268) - 7 * nf.fwd], [458, 445]),
    nape = H(NAPE),
    thr = H(THROAT);
  // outline, nose end first: throat, forechest, brisket, the tuck behind the ribs, buttock, croup, loin, withers, neck
  const U = [
    T(X([204, 316]), [157, 388]),
    T(X([212, 430]), [118, 474]),
    T(X([226, 530]), [155, 584]),
    T(X([256, 626]), [190, 650]),
  ];
  const low = M3(X([256, 626]), X([384, 690]), [190, 650]),
    D = [lerp(nape, thr, 0.5), thr, lerp(thr, low, 0.45), low];
  const V = [W, T(X([398, 196]), [420, 363]), T(X([352, 128]), [392, 263]), T(X([262, 150]), [270, 243])];
  const crest = [lerp(W, nape, 0.12), lerp(W, nape, 0.5), lerp(W, nape, 0.9), lerp(nape, thr, 0.22)];
  crest[1][1] -= 12;
  crest[1][0] -= 6;
  crest.forEach((c, i) => {
    c[1] += [10, 40, 46, 20][i] * from;
  });
  const J = (a, b, c) => M3(X(a), X(b), c);
  const body = curve(
    [
      ...U.map((p, i) => lerp(p, D[i], sd)),
      J([334, 694], [452, 700], [300, 752]),
      J([480, 708], [540, 700], [400, 806]),
      J([650, 684], [670, 680], [462, 866]),
      J([806, 630], [806, 630], [540, 960]),
      J([958, 560], [958, 560], [668, 1052]),
      J([1154, 540], [1154, 540], [752, 1034]),
      J([1184, 420], [1184, 420], [770, 936]),
      J([1122, 318], [1122, 318], [736, 812]),
      J([980, 272], [980, 268], [652, 652]),
      J([690, 294], [700, 274], [548, 512]),
      ...V.map((p, i) => lerp(p, crest[i], sd)),
    ],
    true,
  );
  const line = (l, w) => P(l.d, S, `stroke="${S}" stroke-width="${w}"`),
    far = (l) => line(l, 17) + P(l.d, FAR) + toes(l, true);
  const swing = run * Math.sin(4 * PI * phase - 0.7),
    root = T([1080, by(1080, 364)], [728, 972]),
    spine = bendy(
      root[0],
      root[1],
      490,
      (s) => (10 - 112 * s) * (1 - st) - (4 + 30 * s) * st + (3 + 16 * s) * joy * swing * (walk ? 0.7 : 1),
    );
  const tailW = (s) => taper(s) * (1 - 0.12 * s),
    tail = whip(spine, tailW),
    rootD = whip.root(0.84, -0.84, 4),
    rootLit = whip.root(0.92, 0.28, 4);
  const m = mouth ?? (0.5 + 0.3 * joy + 0.06 * swing) * (1 - nd),
    flop = run * Math.sin(4 * PI * phase - 1.2);
  const n = uno({
    turn: 1,
    parts: 1,
    size: 1 + (rest.size - 1) * st,
    gaze: [-7, -2],
    blink,
    mouth: m,
    head: 6 + 2 * nod,
    earR: -8 - 9 * flop,
    earL: 6 + 6 * flop,
    browR: 4,
    browL: 3,
  });
  const three = `<g opacity="${(1 - clip((sd - 0.5) / 0.06)).toFixed(2)}" transform="translate(${f1(-78 + UP[0] * (1 - st) - 50 * nd + 60 * st - 95 * OUT - MEET[0] * to)} ${f1(front * 0.4 - 105 + UP[1] * (1 - st) + 520 * nd + 140 * st + 3 * nod + 88 * OUT + MEET[2] * to)}) rotate(${f1(-40 * nd)} 278 243) translate(278 330) scale(${(BIG + (1 - BIG) * st).toFixed(3)}) translate(-278 -330)">${n.head}</g>`;
  const place = `translate(${f1(hp[0])} ${f1(hp[1])}) rotate(${f1((hr * 180) / PI)}) scale(${(HEAD * SQ).toFixed(3)} ${HEAD})`,
    vis = clip((sd - 0.44) / 0.06).toFixed(2);
  // collar: one band around the neck, wherever the neck goes
  const A = lerp(T(X([392, 212]), [434, 400]), lerp(W, nape, 0.68), sd),
    B = lerp(T(X([205, 420]), [141, 550]), lerp(thr, low, 0.3), sd);
  A[1] -= 8 * sd;
  const ax = [B[0] - A[0], B[1] - A[1]],
    al = Math.hypot(...ax),
    u = [ax[0] / al, ax[1] / al],
    N = [-u[1], u[0]],
    s1 = N[0] > 0 ? 1 : -1,
    q = (t, o) => {
      const bow = Math.sin(PI * t) * (62 - 14 * sd);
      return [A[0] + ax[0] * t + N[0] * s1 * (bow + o), A[1] + ax[1] * t + N[1] * s1 * (bow + o)];
    },
    K = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const ring = q(0.9, 34),
    collar =
      P(
        curve(
          [
            ...K.map((t) => q(t, -20)),
            ...K.slice()
              .reverse()
              .map((t) => q(t, 20)),
          ],
          true,
        ),
        'url(#uno-leather)',
        'stroke="#160f11" stroke-width="7"',
      ) +
      P(
        curve(
          [
            ...K.slice(1, -1).map((t) => q(t, -12)),
            ...K.slice(1, -1)
              .reverse()
              .map((t) => q(t, -2)),
          ],
          true,
        ),
        '#ff7445',
      ) +
      `<g transform="translate(${f1(ring[0])} ${f1(ring[1])}) rotate(${f1(8 * swing)})"><path d="M0-14Q10 2 0 14" fill="none" stroke="#e2b792" stroke-width="7"/><ellipse cy="42" rx="20" ry="29" fill="url(#uno-leather)" stroke="#201214" stroke-width="6"/>${P('M8 22Q20 34 12 54Q12 36 8 22', '#ffb480')}</g>`;
  const id = 'uno-side',
    mid = (l, i, k) => lerp(l.L[i], l.R[i], k);
  const seam = (l, a, b) => {
    const c = l.d.replace('Z', '').split('C');
    return 'M' + c[a].trim().split(' ').slice(-2).join(' ') + 'C' + c.slice(a + 1, b + 1).join('C');
  };
  const leg = (l, n) => {
    const hind = n === 'nh',
      R = l.R,
      e = 8,
      I = [...Array(e + 1).keys()];
    const strip = (a, b, k0, k1) =>
      curve(
        [
          ...I.slice(a, b + 1).map((i) => mid(l, i, k0)),
          ...I.slice(a, b + 1)
            .reverse()
            .map((i) => mid(l, i, i === a || i === b ? k0 : k1)),
        ],
        true,
      );
    const plane = (ix, k0, ks) =>
      curve([...ix.map((i) => mid(l, i, k0)), ...ix.map((i, n) => mid(l, i, ks[n])).reverse()], true);
    // warm bounce up the back of the leg, light down the front; on the thigh the light is a broad plane, because the muscle is round
    return (
      `<clipPath id="${id}-${n}"><path d="${l.d}"/></clipPath>` +
      P(l.d, COAT) +
      `<g clip-path="url(#${id}-${n})">` +
      P(strip(3, e, -0.05, 0.2), '#574238') +
      `<g opacity="${(1 - st).toFixed(2)}">` +
      P(
        plane(
          hind ? [0, 1, 2, 3, 4] : [0, 1, 2, 3],
          1.06,
          hind ? [1, 0.7, 0.6, 0.7, 0.9] : [1, 0.56, 0.86, 1.06],
        ),
        hind ? '#38323a' : '#2d272e',
      ) +
      (hind ? P(plane([1, 2, 3, 4], -0.06, [0.02, 0.12, 0.13, -0.05]), '#1f1b1f') : '') +
      '</g>' +
      P(strip(hind ? 4 : 3, e - 1, 1.05, 0.76), '#3d363d') +
      '</g>' +
      (hind ? `<path d="${seam(l, 17, 19)}" fill="none" stroke="${S}" stroke-width="8"/>` : '') +
      toes(l)
    );
  };
  const O = (p, x, y) => [p[0] + x, p[1] + y];
  const sk = smooth((st - 0.66) / 0.16),
    hau = curve(
      [
        [474, 968],
        [508, 866],
        [592, 806],
        [684, 822],
        [746, 900],
        [758, 990],
        [716, 1056],
        [590, 1064],
        [494, 1040],
      ],
      true,
    ),
    hf = curve(
      [
        [672, 1030],
        [560, 1022],
        [470, 1034],
        [424, 1050],
        [420, 1080],
        [470, 1090],
        [600, 1090],
        [690, 1076],
      ],
      true,
    );
  const haunch =
    `<g opacity="${sk.toFixed(2)}" transform="translate(${f1(80 * (1 - st))} ${f1(-90 * (1 - st))})">` +
    P(hf, '#2f282c', `stroke="${S}" stroke-width="9"`) +
    P('M440 1050Q480 1032 560 1036Q490 1046 446 1064Z', '#4a3e40') +
    P('M450 1090Q440 1074 452 1062Q452 1076 458 1091ZM488 1092Q480 1076 490 1064Q490 1078 496 1093Z', S) +
    P(hau, '#2b2529') +
    `<clipPath id="uno-hau"><path d="${hau}"/></clipPath><g clip-path="url(#uno-hau)">` +
    P(
      curve(
        [
          [470, 980],
          [496, 860],
          [590, 800],
          [660, 806],
          [584, 850],
          [530, 910],
          [508, 1010],
        ],
        true,
      ),
      '#443d43',
    ) +
    P(
      curve(
        [
          [756, 880],
          [770, 1000],
          [720, 1070],
          [600, 1070],
          [690, 1020],
          [724, 940],
        ],
        true,
      ),
      '#5a443c',
    ) +
    '</g>' +
    `<path d="${curve([
      [494, 1036],
      [474, 968],
      [508, 866],
      [592, 806],
      [684, 822],
    ])}" fill="none" stroke="${S}" stroke-width="8"/><path d="${curve([
      [758, 960],
      [752, 1020],
      [716, 1056],
      [590, 1064],
    ])}" fill="none" stroke="${S}" stroke-width="8"/></g>`;
  const gone = (1 - smooth((st - 0.82) / 0.13)).toFixed(2);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="uno/trot" viewBox="${box}" role="img"><title>Uno on the move</title>${uno({}).match(/<defs>[\s\S]*?<\/defs>/)[0]}
<g stroke-linejoin="round" stroke-linecap="round"><ellipse cx="${f1(600 - 60 * st)}" cy="${GROUND + 2}" rx="${f1(400 + 30 * (1 - st))}" ry="30" fill="url(#uno-shade)"/>` +
    tail +
    far(fh) +
    far(ff) +
    `<g opacity="${gone}">` +
    line(nh, 17) +
    '</g>' +
    `<g opacity="${vis}" transform="${place}">${shadow(m)}</g>` +
    P(body, S, `stroke="${S}" stroke-width="17"`) +
    line(nf, 17) +
    `<clipPath id="${id}"><path d="${body}"/></clipPath>` +
    P(body, COAT) +
    P(rootD, COAT) +
    P(rootLit, '#474047', `opacity="${(1 - st).toFixed(2)}"`) +
    `<g opacity="${gone}">` +
    P(nh.d, COAT) +
    `</g><g clip-path="url(#${id})">` +
    // light along the topline: broad on the shoulders and croup, thin over the loin
    P(
      curve(
        [
          lerp(T(X([330, 60]), [403, 363]), H([128, -130]), sd),
          lerp(T(X([388, 224]), [458, 470]), O(lerp(W, nape, 0.5), 14, 12), sd),
          O(W, 20, T([32, 0], [43, 0])[0]),
          J([690, 322], [700, 304], [540, 536]),
          J([860, 306], [860, 300], [636, 664]),
          J([992, 312], [992, 310], [712, 806]),
          J([1108, 356], [1108, 356], [748, 930]),
          J([1184, 300], [1184, 300], [900, 900]),
          J([880, 180], [880, 180], [760, 600]),
          lerp(T(X([460, 80]), [480, 390]), O(W, -30, -60), sd),
        ],
        true,
      ),
      '#413b42',
    ) +
    // the ribs turn under, and the waist hollows behind them
    P(
      curve(
        [
          J([250, 700], [360, 740], [120, 730]),
          J([380, 650], [460, 668], [250, 716]),
          J([520, 660], [560, 664], [384, 780]),
          J([680, 630], [690, 630], [446, 860]),
          J([826, 560], [826, 560], [560, 960]),
          J([908, 480], [908, 480], [720, 1050]),
          J([1000, 700], [1000, 700], [640, 1140]),
          J([400, 820], [400, 820], [300, 920]),
        ],
        true,
      ),
      '#1f1b1f',
    ) +
    P(
      curve(
        [
          lerp(T(X([166, 450]), [100, 548]), O(lerp(thr, low, 0.1), -40, 30), sd),
          lerp(T(X([228, 456]), [162, 550]), lerp(thr, low, 0.3), sd),
          lerp(T(X([242, 526]), [195, 597]), O(lerp(thr, low, 0.7), 0, -14), sd),
          lerp(T(X([262, 612]), [217, 652]), O(low, 16, -26), sd),
          lerp(T(X([296, 672]), [240, 703]), O(low, 30, 14), sd),
          lerp(T(X([246, 700]), [153, 720]), O(low, -10, 60), sd),
          lerp(T(X([180, 560]), [70, 618]), O(lerp(thr, low, 0.4), -30, 70), sd),
        ],
        true,
      ),
      '#ead4b9',
      `opacity="${(1 - smooth(sd)).toFixed(2)}"`,
    ) +
    '</g>' +
    `<g opacity="${gone}">` +
    leg(nh, 'nh') +
    '</g>' +
    haunch +
    leg(nf, 'nf') +
    collar +
    `<g opacity="${vis}" transform="${place}">${profile({ blink, mouth: m, ear: 3 * flop - 10 * nd, gaze: [-2, 3 + 4 * nd] })}</g>` +
    three +
    '</g></svg>'
  );
}
