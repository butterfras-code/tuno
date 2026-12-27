// UnoMet with Daisy. The sound owns the time: fraction 0 is the beat, index counts beats.
// She sits three-quarters on, chest and both front paws toward us and one haunch behind her near leg.
// Bounce lifts her tail like a dingo's and brings it down on the floor with each beat. Sides sweeps the floor behind her and
// arrives at each side on the beat.
import { full } from '../storybook/napper.js';
import { bendy } from '../uno/story/tail.js';
import { C, G, INK, P, S, band, clip, curve, ease, f1, hex, ink, mix, trace } from './ink.js';
import { flower, HEAD } from './figure.js';
import { head, ROLL } from './head.js';
import { limb, outline } from './run.js';

export const BOX = '-380 -145 1540 1540';
// Her body is measured in its own units: 600 is the middle of her chest and 1875 is the floor under her near front paw.
const at = ([x, y, c]) => [290 + (x - 600) * 0.7, 1310 + (y - 1875) * 0.7, c],
  T = (p) => p.map(at),
  line = (p) => trace(T(p));
const inked = (d, fill) => P(d, INK, `stroke="${INK}" stroke-width="14"`) + P(d, fill);

// ---- the sitting body, back to front
// Between her front legs we see her belly behind her chest, down to the floor she sits on, and the inside of her far thigh.
// That thigh starts narrow at her groin and widens out to a knee on the far side of her front leg, so her hips are as wide as they
// should be. The foot is under the knee.
const KNEE = [[420, 1396], [386, 1476], [371, 1560], [382, 1640], [410, 1694]],
  BELLY = curve(T([[500, 1300], [820, 1260], [850, 1500], [840, 1660], [760, 1696], [690, 1689], [630, 1684], [580, 1692], [530, 1704], [500, 1640]])),
  FAR_THIGH = curve(T([[470, 1376], [560, 1400], [616, 1450], [636, 1530], [626, 1610], [598, 1684], [530, 1704], [430, 1704], ...KNEE.toReversed()]));
const paw = (x, y, w, h) =>
  curve([[-0.5, -0.1], [-0.44, -0.62], [-0.1, -0.95], [0.26, -0.88], [0.48, -0.5], [0.52, -0.08], [0.36, 0.06], [0.1, 0.1], [-0.2, 0.1], [-0.42, 0.06]].map(([a, b]) => at([x + a * w, y + b * h])));
const toes = (x, y, w, h) =>
  [-0.24, 0.02, 0.27].map((a) => ink(T([[x + (a + 0.03) * w, y - h * 0.45], [x + (a - 0.01) * w, y - h * 0.16], [x + a * w, y + h * 0.09]]), [1, 6, 8])).join('');
const FAR_FOOT = [426, 1722, 146, 88],
  FOOT = [902, 1738, 172, 104];
// Neck, shoulders and ribs in one outline, then her back sloping down to the rump.
const TORSO = curve(
  T([[440, 600], [430, 720], [388, 830], [366, 930], [346, 1020], [346, 1130], [366, 1230], [410, 1330], [470, 1376], [556, 1414], [640, 1430], [722, 1414], [830, 1440], [930, 1430], [925, 1340], [890, 1200], [856, 1090], [818, 975], [782, 870], [748, 760], [720, 600]]),
);
const HAUNCH = curve(T([[812, 1250], [880, 1236], [950, 1290], [1004, 1390], [1030, 1510], [1022, 1630], [980, 1704], [900, 1712], [820, 1690], [790, 1560], [785, 1380]]));
// Straight forelegs, from the shoulder to flat paws: down one side, round the paw and up the other.
const FAR_EDGE = [[345, 1130], [364, 1230], [396, 1330], [430, 1470], [453, 1590], [457, 1660], [430, 1706], [398, 1752], [392, 1800], [416, 1826], [462, 1834], [506, 1822], [532, 1776], [543, 1690], [543, 1590], [544, 1480], [552, 1390], [566, 1340]],
  NEAR_EDGE = [[706, 1290], [724, 1370], [734, 1480], [734, 1590], [730, 1680], [706, 1736], [682, 1790], [684, 1840], [712, 1870], [764, 1878], [810, 1864], [834, 1812], [836, 1740], [828, 1640], [836, 1530], [862, 1420], [888, 1310], [889, 1200], [856, 1090], [818, 975]];
const FAR_LEG = curve(T([...FAR_EDGE, [500, 1290], [420, 1210]])),
  NEAR_LEG = curve(T([...NEAR_EDGE, [800, 1080], [740, 1210]]));
// The inside line fades out at the chest and the outside one runs on from her shoulder, so each leg grows out of her body.
const legInk = (edge, start, end) => ink(T(edge), [start, 9, ...Array(14).fill(10.5), 9, end]);
const legToes = (x, y) => [[-32, -4], [0, 0], [32, -4]].map(([a, b]) => ink(T([[x + a + 5, y - 62 + b], [x + a, y - 28 + b], [x + a + 1, y + 2 + b]]), [1, 7, 8])).join('');
const strap = (q, ...lit) => band(q, 50, INK) + band(q, 35, C.strap) + lit.map(([a, b, fill]) => band(q, 35, fill ?? C.strapLit, a, b)).join('');
// Her harness makes a V on her chest and one strap runs back between her front legs.
const V = [590, 1186],
  LEFT = line([[350, 900], [402, 1020], [486, 1122], V]),
  RIGHT = line([V, [680, 1128], [762, 1024], [816, 900]]),
  UNDER = line([V, [596, 1280], [600, 1420]]);
const buckle = (() => {
  const [x, y] = at([742, 1052]),
    box = 'x="-21" y="-27" width="42" height="54" rx="8" fill="none"';
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(-52)"><rect ${box} stroke="${INK}" stroke-width="16"/><rect ${box} stroke="#d9b25c" stroke-width="7"/></g>`;
})();
const FAR_COAT = hex(C.shade, C.coat, 0.5);
const HIND_FAR =
  // The shadow she sits in, so no pale floor shows under her.
  `<ellipse cx="${f1(at([640, 0])[0])}" cy="${f1(at([0, 1690])[1])}" rx="130" ry="34" fill="${INK}" opacity=".3"/>` +
  inked(BELLY, C.shade) +
  clip(
    'beat-belly',
    BELLY,
    // Her chest throws a soft shadow on it.
    S(T([[460, 1280], [820, 1280], [800, 1436], [720, 1456], [640, 1466], [560, 1452], [460, 1420]]), C.deep),
  ) +
  P(FAR_THIGH, C.shade) +
  clip(
    'beat-far-thigh',
    FAR_THIGH,
    // The inside of her thigh turns from the light toward her belly, under the shadow of her chest. Her knee catches it again.
    S(T([[330, 1360], [580, 1380], [604, 1500], [592, 1590], [548, 1660], [500, 1740], [330, 1740]]), FAR_COAT) +
      S(T([[460, 1280], [820, 1280], [800, 1436], [720, 1456], [640, 1466], [560, 1452], [460, 1420]]), C.deep) +
      S(T([[414, 1450], [396, 1530], [398, 1596], [420, 1570], [434, 1500], [440, 1440]]), C.coat),
  ) +
  // Ink only round her knee, and a short fold up from the floor where her thigh meets her belly. A fold running across would look like
  // the edge of a cushion.
  ink(T(KNEE), [9, 10.5, 10.5, 10.5, 9]) +
  ink(T([[594, 1688], [620, 1628], [634, 1570], [632, 1520]]), [9, 8, 5, 1]) +
  inked(paw(...FAR_FOOT), FAR_COAT) +
  toes(...FAR_FOOT);
const CHEST =
  inked(TORSO, C.coat) +
  clip(
    'beat-body',
    TORSO,
    // Her side turns from the light, and so does the hollow of her chest above the legs.
    S(T([[812, 880], [820, 1000], [842, 1090], [862, 1220], [880, 1460], [980, 1460], [980, 1200], [860, 880]]), C.shade) +
      S(T([[520, 1420], [560, 1336], [620, 1306], [690, 1326], [730, 1440]]), C.shade) +
      S(T([[372, 1000], [408, 1040], [426, 1090], [420, 1140], [392, 1158], [366, 1120], [354, 1060]]), C.lit) +
      S(T([[640, 960], [690, 1000], [676, 1062], [610, 1112], [560, 1080], [580, 1000]]), C.lit) +
      // Her pale throat, and the shadow of her chin on it.
      S(T([[500, 640], [496, 860], [530, 1000], [574, 1070], [606, 1000], [640, 860], [650, 640]]), C.cream) +
      S(T([[380, 600], [396, 770], [462, 836], [572, 856], [694, 836], [800, 770], [840, 600]]), C.deep) +
      strap(UNDER) +
      strap(LEFT, [0.16, 0.4], [0.6, 0.78, C.lime]) +
      strap(RIGHT, [0.2, 0.44], [0.8, 1]),
  ) +
  buckle;
const LEG_FAR =
  P(FAR_LEG, C.coat) +
  clip(
    'beat-far',
    FAR_LEG,
    S(T([[548, 1290], [520, 1400], [508, 1520], [512, 1640], [492, 1740], [500, 1860], [600, 1860], [620, 1300]]), C.shade) +
      S(T([[404, 1300], [440, 1380], [462, 1480], [468, 1580], [446, 1500], [420, 1400]]), C.lit),
  ) +
  legInk(FAR_EDGE, 7, 1) +
  legToes(462, 1826);
const HIND_NEAR =
  inked(HAUNCH, C.coat) +
  clip(
    'beat-haunch',
    HAUNCH,
    S(T([[950, 1230], [984, 1380], [986, 1500], [950, 1590], [870, 1620], [800, 1600], [800, 1760], [1060, 1760], [1080, 1400]]), C.shade) +
      S(T([[884, 1290], [934, 1330], [958, 1410], [950, 1490], [914, 1450], [884, 1370]]), C.lit),
  ) +
  // Her knee, and the shin folded back under it to the heel.
  ink(T([[838, 1600], [900, 1628], [960, 1614], [1000, 1560]]), [1, 10, 9, 1]) +
  inked(paw(...FOOT), C.coat) +
  clip('beat-foot', paw(...FOOT), S(T([[930, 1640], [956, 1690], [950, 1760], [1010, 1760], [1010, 1640]]), C.shade)) +
  toes(...FOOT);
const LEG_NEAR =
  P(NEAR_LEG, C.coat) +
  clip(
    'beat-near',
    NEAR_LEG,
    S(T([[838, 1060], [860, 1200], [838, 1400], [800, 1540], [794, 1660], [800, 1760], [790, 1900], [900, 1900], [930, 1100]]), C.shade) +
      S(T([[762, 1230], [806, 1210], [822, 1270], [800, 1370], [776, 1500], [768, 1600], [754, 1500], [748, 1350]]), C.lit),
  ) +
  legInk(NEAR_EDGE, 1, 2) +
  legToes(758, 1870);
const SITTING = G('hind-far', HIND_FAR) + G('body', CHEST) + G('leg-far', LEG_FAR) + G('hind-near', HIND_NEAR) + G('leg-near', LEG_NEAR);

// ---- her tail
const ROOT = at([905, 1500]).slice(0, 2),
  LONG = 480,
  N = 14,
  FLOOR = at([0, 1720])[1];
function tail(spine) {
  const t = limb(Array.from({ length: N + 1 }, (_, i) => spine(i / N)), [60, 60, 56, 50, 42, 30, 10], 24),
    d = outline(t),
    n = t.c.length - 1,
    cut = Math.round(n * 0.82);
  // Light falls from above, so the shaded edge swaps when the tail points the other way.
  const m = n >> 1,
    low = t.L[m][1] > t.R[m][1] ? [t.L, t.R] : [t.R, t.L];
  const inner = low[0].map((p, i) => [mix(p[0], low[1][i][0], 0.38), mix(p[1], low[1][i][1], 0.38)]);
  const tip = [...t.L.slice(cut), ...t.R.slice(cut).reverse()].map((p, i, all) => (i === 0 || i === all.length - 1 ? [...p, 1] : p));
  return `<g id="daisy-beat-tail">${inked(d, C.coat)}${clip('beat-tail', d, S([...low[0], ...inner.reverse()], C.shade) + S(tip, C.white))}</g>`;
}
/** Flat on the floor. The floor climbs the page as it goes away from us, so the tip follows a low arch: nearest out to the right,
 * hidden straight behind her, and past her far front leg on the left. `swing` goes from 1 on the right to -1 on the left. */
function sweep(swing) {
  let x = ROOT[0] - 22 * (1 - swing(0)),
    y = ROOT[1];
  const points = [[x, y]],
    M = 48;
  for (let i = 1; i <= M; i++) {
    const s = (i - 0.5) / M,
      a = ((66 - 104 * swing(0.12 * (1 - s))) * Math.PI) / 180;
    x += (Math.cos(a) * LONG) / M;
    y -= (Math.sin(a) * 0.24 * LONG) / M;
    points.push([x, y + (FLOOR - ROOT[1] - 40) * (1 - 0.6 * Math.max(0, Math.sin(a))) * ease(s / 0.5)]);
  }
  return (s) => {
    const k = Math.min(M - 1, Math.floor(s * M)),
      u = s * M - k;
    return [mix(points[k][0], points[k + 1][0], u), mix(points[k][1], points[k + 1][1], u)];
  };
}

export function beat({ playing = false, still = false, index = 0, fraction = 0, mode = 'bounce', accent = 0, tap = 0, look = 0, dial = 0, blink = 0 } = {}) {
  const wag = playing && mode !== 'edges',
    f = ((fraction % 1) + 1) % 1,
    sides = wag && mode === 'sides';
  // 0 on the beat, 1 between beats. A little hang at the top, a quicker fall.
  const lift = (x) => ((1 - Math.cos(2 * Math.PI * x)) / 2) ** 0.8;
  // The root leads and the tip arrives with the sound.
  const spine = sides
    ? sweep((delay) => {
        const c = Math.cos(Math.PI * ((((index % 2) + 2) % 2) + f - delay));
        return Math.sign(c) * Math.abs(c) ** 0.75;
      })
    : bendy(...ROOT, LONG, (s) => {
        const u = wag ? lift(f + 0.08 * (1 - s)) : 0.5;
        return (1 - u) * (32 * (1 - ease((s - 0.1) / 0.6)) - 2 * s) - u * (22 + 62 * s);
      });
  const tip = spine(1),
    near = sides ? 1 : Math.max(0, 1 - (FLOOR - 20 - tip[1]) / 200),
    [sx, sy] = spine(0.72);
  const nod = playing && !still ? Math.exp(-f * 5) * Math.sin(Math.min(1, f * 3) * Math.PI) : 0,
    hold = ease(look),
    // Always drawn, so a change of tail mode only changes attributes.
    puff = [
      [-150, 8, -160],
      [20, 0, -60],
      [40, 14, -18],
    ]
      .map(([x, y, a]) => {
        const r = f * 2.6,
          o = wag && !sides ? Math.max(0, 1 - r) * (0.45 + 0.55 * accent) : 0,
          c = Math.cos((a * Math.PI) / 180),
          s = Math.sin((a * Math.PI) / 180);
        return `<path d="M${f1(tip[0] + x + c * (14 + 46 * r))} ${f1(FLOOR + y + s * (10 + 34 * r))}l${f1(c * 30)} ${f1(s * 25)}" stroke="#c89a63" stroke-width="10" opacity="${o.toFixed(2)}"/>`;
      })
      .join('');
  const pose = full({
    gaze: [-3 - 3 * hold, 1 - 2 * hold - dial * 0.08],
    head: [-2 * nod - 4 * hold, 7 * nod + 40 * tap + 3 * accent, 3 * hold - 2 * nod],
    ear: 5 * hold - 6 * nod - 9 * accent - 10 * tap,
    brow: 2 + 3 * accent,
    mouth: (playing ? 0.32 : 0) + 0.05 * nod + 0.25 * tap,
    tongue: playing ? 0.4 : 0,
    blink: Math.max(blink, tap > 0.05 ? ease(tap * 1.6) : 0),
    swing: 6 * nod,
  });
  const [hx, hy] = at([570, 560]),
    [vx, vy] = at(V),
    e = pose.ear;
  const face = head({ k: 1, lid: pose.blink, ears: [ROLL + e * 0.7, -e], gaze: pose.gaze, brow: pose.brow, mouth: pose.mouth, tongue: pose.tongue });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/beat" viewBox="${BOX}" role="img"><title>Daisy keeping the beat with her tail</title><g stroke-linejoin="round" stroke-linecap="round">` +
    `<ellipse cx="${f1(at([690, 0])[0])}" cy="${f1(at([0, 1770])[1])}" rx="290" ry="42" fill="${INK}" opacity=".16"/>` +
    `<ellipse cx="${f1(sx)}" cy="${f1(sides ? sy + 24 : FLOOR + 8)}" rx="${f1(sides ? 60 + Math.abs(tip[0] - spine(0.4)[0]) * 0.5 : 170 - 40 * (1 - near))}" ry="16" fill="${INK}" opacity="${(0.18 * near).toFixed(2)}"/>` +
    tail(spine) +
    SITTING +
    `<g transform="translate(${f1(vx)} ${f1(vy + 14)}) rotate(${f1(pose.swing)})"><circle r="14" fill="none" stroke="${INK}" stroke-width="13"/><circle r="14" fill="none" stroke="${C.metal}" stroke-width="6"/>${flower('translate(0 58)')}</g>` +
    // The page has a rule for `uno-head` that moves where a transform starts from. The inner group is out of its reach, so her head stays on her neck.
    `<g id="daisy-head"><g transform="translate(${f1(hx + pose.head[0])} ${f1(hy + pose.head[1])}) rotate(${pose.head[2].toFixed(2)}) scale(${HEAD.scale}) translate(-400 -740)">${face}</g></g>` +
    puff +
    '</g></svg>'
  );
}
