// One head, turned by `yaw`: 0 looks at us, 1 is three-quarters, 2 is profile, and a minus sign looks the other way.
import { HEAD } from './design.js';
import { P, add, clamp, curve, f1, fur, ink, mix, shift } from './ink.js';
const keyed = (list, k) => {
  const i = Math.min(list.length - 2, Math.floor(k)),
    t = k - i,
    a = list[i],
    b = list[i + 1];
  return typeof a === 'number' ? mix(a, b, t) : typeof a[0] === 'number' ? a.map((v, j) => mix(v, b[j], t)) : a.map((v, j) => v.map((w, m) => mix(w, b[j][m], t)));
};
/** Where the mouth, nose and crown are for a face, without drawing it. */
export function marks(who, face) {
  const D = HEAD[who],
    way = face.yaw < 0 ? -1 : 1,
    k = clamp(Math.abs(face.yaw), 0, 2),
    lip = keyed(D.lip, k),
    nose = keyed(D.nose, k),
    top = keyed(D.skull, k)[0];
  return { mouth: [lip[0] * way, lip[1] + clamp(face.open) * 16], nose: [nose[0] * way, nose[1]], crown: [top[0] * way, top[1]] };
}
export function head(who, face, look) {
  const D = HEAD[who],
    { C, id, light, flat, W } = look,
    way = face.yaw < 0 ? -1 : 1,
    k = clamp(Math.abs(face.yaw), 0, 2),
    lx = light * way,
    pair = (a) => (way < 0 ? [a[1], a[0]] : a),
    skull = keyed(D.skull, k).map((v) => [...v]),
    muzzle = keyed(D.muzzle, k),
    nose = keyed(D.nose, k),
    nw = keyed(D.noseWide, k),
    lip = keyed(D.lip, k),
    eyes = keyed(D.eyes, k),
    ears = keyed(D.ears, k),
    cups = keyed(D.cups, k),
    open = clamp(face.open),
    smile = face.smile;
  // The jaw hinges down. The cranium above it does not change.
  [[7, 26], [6, 17], [8, 17]].forEach(([i, d]) => (skull[i][1] += d * open));
  const puff = Math.max(0, smile) * 4;
  [4, 5, 9, 10].forEach((i) => (skull[i][0] += Math.sign(skull[i][0] - 10) * puff));
  const cut = (name, d, art) => `<clipPath id="${id}${name}"><path d="${d}"/></clipPath><g clip-path="url(#${id}${name})">${art}</g>`,
    // The part of a shape its own light has moved off.
    edge = (d, p, x, y, fill) => P(d + curve(shift(p, x, y)), fill, 'fill-rule="evenodd"');
  // ---- ears. They sit behind the crown, and each one swings from its own base.
  const swing = pair(face.ears),
    ear = (i) => {
      const [x, y, a] = ears[i],
        n = i ? 'far' : 'near',
        s = i ? 1 : -1,
        e = D.ear.map(([u, v]) => [u * (i ? -1 : 1), v]),
        t = D.tuft.map(([u, v]) => [u * (i ? -1 : 1), v]),
        d = curve(e),
        inner = e.map(([u, v]) => [u * 0.62 + s * -3, v * 0.76 - 6]),
        lobe = curve(inner);
      return `<g data-part="ear-${n}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a + s * swing[i])}) scale(${i ? f1(mix(1, 0.94, clamp(k)) * 100) / 100 : 1} 1)">` +
        `<path d="${d}${fur(t)}" fill="${C.ink}" stroke="${C.ink}" stroke-width="${W * 2}" stroke-linejoin="round"/>` + P(fur(t), C.deep) + P(d, C.coat) +
        cut('ear' + i, d, P(lobe, C.earIn, look.lines) + P(curve(inner.map(([u, v]) => [u * 0.7 + s * 5, v * 0.72 + 12])), C.earDeep) + edge(d, e, 5 * lx, 3, C.shade) + (flat ? '' : ink([[-9, 6], [-6, -16], [-1, -32]], [9, 4, 0], C.creamShade))) + '</g>';
    };
  // ---- skull and coat
  const sk = skull,
    sd = curve(sk),
    md = curve(muzzle),
    mid = [nose[0], -50],
    cx = mix(0, 40, clamp(k)) + clamp(k - 1) * 50,
    [e0, e1] = eyes,
    // The pale lower face: cheeks, lips and chin, with a soft peak up beside each eye.
    bib = curve([[cx, 24], [mix(e1[0], cx, 0.3) + 8, 34], [e1[0] + 26, 14], [150, 40], [120, 130], [0, 150], [-120, 130], [-130, 62], [e0[0] - 52, 26], [mix(e0[0], cx, 0.3) - 8, 36]]);
  const coat = P(sd, C.coat) + cut('skull', sd,
    (flat ? '' : edge(sd, sk, 9 * lx, 11, C.lit)) +
    // Brow ridge and the darker top of the nose, which model the skull.
    P(curve([[mid[0] - 3, -78], [mid[0] + 3, -78], [mid[0] + 11, -34], [mid[0] + 19, 14], [mid[0], 24], [mid[0] - 19, 14], [mid[0] - 11, -34]]), flat ? C.coat : C.wash) +
    P(bib, who === 'carl' && !flat ? C.cheek : C.cream, look.lines) + P(curve([[e0[0] - 66, 8], [e0[0] - 30, 22], [e0[0] - 4, 40], [e0[0] - 30, 60], [e0[0] - 74, 52]]), C.wash, `opacity="${flat ? 0 : 0.62}"`) +
    P(curve([[-90, 120], [-60, 80], [cx - 40, 90], [cx + 40, 90], [100, 70], [130, 130]]), C.creamShade, `opacity="${flat ? 0 : 0.8}"`) +
    edge(sd, sk, -8 * lx, -7, flat ? C.coat : C.shade));
  // Cheek fur breaks the outline on the side nearest us.
  const ruff = [0, 1].map((i) => {
      const s = i ? D.ruff[1] * clamp(1 - k * 1.25) : 1;
      return D.ruff[0].map(([x, y], j) => [i ? mix(skull[4][0] - 50, -x, s) : x - (j % 2 ? 4 * puff : 0), mix(30, y, s) + (j > 3 ? open * 6 * s : 0)]);
    }),
    ruffs = ruff.map((q) => fur(q, false, 0.8) + 'Z').join('');
  // ---- mouth. The lips hide it when it is shut.
  const wide = mix(1, 0.56, clamp(k - 1)) * mix(1, 0.94, clamp(k)),
    mw = (who === 'carl' ? 33 : 34) * wide * (1 + 0.12 * smile),
    lift = smile * 9,
    [px, py] = lip,
    drop = open * (who === 'carl' ? 40 : 42),
    gapPts = [[px - mw, py - 4 - lift], [px, py - 8], [px + mw, py - 4 - lift], [px + mw * 0.74, py + drop * 0.72], [px, py + 6 + drop], [px - mw * 0.74, py + drop * 0.72]],
    gd = curve(gapPts),
    [t1, t2] = [who === 'carl' ? 15 : 13, who === 'carl' ? 17 : 16],
    teeth = [-1, 1].map((s) => {
      const w = t1 * wide,
        x = px + (s < 0 ? -w : 0.8);
      return `<path d="M${f1(x)} ${f1(py - 4)}h${f1(w - 0.8)}v${f1(t2 + 3)}q${f1(-(w - 0.8) / 2)} 4 ${f1(-(w - 0.8))} 0Z" fill="${C.tooth}" stroke="${C.ink}" stroke-width="2.4"/>`;
    }).join(''),
    show = clamp(open * 6 + (who === 'steph' ? 1 : 0)),
    mouth = `<g data-part="mouth" opacity="${open > 0.03 || who === 'steph' ? 1 : 0}">` + P(gd, C.mouth, `stroke="${C.ink}" stroke-width="${f1(W * 0.75)}"`) +
      cut('gap', gd, P(curve([[px - mw * 0.7, py + drop * 0.95], [px, py + drop * 0.55], [px + mw * 0.7, py + drop * 0.95], [px, py + drop + 26]]), C.tongue)) +
      `<g opacity="${show > 0.5 ? 1 : 0}">${teeth}</g></g>`;
  // ---- lips and nose
  const lips = muzzle.map((v, i) => [v[0], v[1] - (i === 3 || i === 7 ? lift * 0.7 : i === 4 || i === 6 ? lift * 0.15 : 0)]),
    ld = curve(lips),
    lq = lips,
    snout = P(ld, C.cream) + cut('lips', ld, edge(md, lq, -6 * lx, -9, flat ? C.cream : C.creamShade) + (flat ? '' : P(curve([[lips[5][0] - 26 * wide, lips[0][1] + 13], [lips[5][0], lips[0][1] + 7], [lips[5][0] + 20 * wide, lips[0][1] + 14], [lips[5][0] - 2, lips[0][1] + 27]]), C.white, 'opacity=".55"'))) +
      ink([lips[3], lips[4], lips[5]], [0, W * 0.9, W * 0.8], C.ink) + ink([lips[5], lips[6], lips[7]], [W * 0.8, W * 0.9, 0], C.ink) +
      ink([lips[7], [lips[7][0] - 9, lips[7][1] - 1 - lift * 0.9]], [2, W * 0.7], C.ink) + ink([lips[3], [lips[3][0] + 6 * (1 - clamp(k - 1)), lips[3][1] - 1 - lift * 0.8]], [2, W * 0.6], C.ink) +
      ink([[nose[0] + (px - nose[0]) * 0.2, nose[1] + 12], [px, lips[5][1]]], [W * 0.7, W * 0.7], C.ink),
    np = [[-19, -7], [-9, -13], [9, -13], [19, -7], [13, 6], [0, 13], [-13, 6]].map(([x, y]) => [nose[0] + x * nw, nose[1] + y * (who === 'carl' ? 1.08 : 0.94)]),
    snoot = P(curve(np), C.nose, `stroke="${C.ink}" stroke-width="3.4"`) + P(curve([[-10, -6], [-3, -9], [6, -8], [2, -4]].map(([x, y]) => [nose[0] + (x + (lx < 0 ? 3 : 0)) * nw * lx, nose[1] + y])), C.noseLit),
    dots = [[-12, 46], [-22, 54], [-8, 58]].map(([x, y]) => `<circle cx="${f1(muzzle[8][0] + 24 + x)}" cy="${y}" r="2.1" fill="${C.creamShade}"/>`).join(''),
    hair = (x, y, s, a) => ink([[x, y], [x + s * 34, y - 9 + a * 0.5], [x + s * 70, y - 6 + a]], [2.6, 1.9, 0], flat ? C.ink : C.deep),
    whiskers = `<g opacity=".72">` + hair(muzzle[8][0] + 8, 48, -1, -4) + hair(muzzle[8][0] + 6, 57, -1, 13) + hair(muzzle[2][0] - 6, 44, 1 - clamp(k) * 0.25, -2) + hair(muzzle[2][0] - 8, 54, 1 - clamp(k) * 0.25, 12) + '</g>';
  // ---- eyes. A pale ring, a big dark iris, then lids that belong to the coat.
  const lids = pair(face.lids),
    under = pair(face.under),
    brows = pair(face.brows),
    tilts = pair(face.tilts),
    [rx, ry] = D.eye,
    eye = (i) => {
      const [x, y, w0] = eyes[i],
        w = Math.max(0.04, w0),
        s = i ? 1 : -1,
        n = i ? 'far' : 'near',
        big = 1 + 0.1 * clamp(-lids[i]),
        lid = clamp(lids[i]),
        low = clamp(under[i]),
        shut = lid > 0.93,
        o = [[-rx, 2], [-rx * 0.72, -ry * 0.74], [0, -ry], [rx * 0.72, -ry * 0.74], [rx, 2], [rx * 0.7, ry * 0.78], [0, ry], [-rx * 0.7, ry * 0.78]].map(([a, b]) => [a * big, b * big]),
        d = curve(o),
        gx = clamp(face.gaze[0] * way, -1, 1) * rx * 0.44,
        gy = clamp(face.gaze[1], -1, 1) * ry * 0.34,
        r = rx * 0.76 * face.pupil,
        top = -ry * 1.12 + lid * ry * 1.72,
        slope = -s * tilts[i] * 7,
        ring = curve(o.map(([a, b]) => [a * 1.23, b * 1.18 + 1]));
      return `<g data-part="eye-${n}" transform="translate(${f1(x)} ${f1(y)}) scale(${f1(w * 100) / 100} 1)" opacity="${w0 > 0.1 ? 1 : 0}">` + P(ring, who === 'steph' ? C.fringe : C.fringe, `opacity="${flat ? 0 : 0.9}"`) +
        `<g opacity="${shut ? 0 : 1}">` + P(d, C.white, `stroke="${C.ink}" stroke-width="${f1(W * 0.8)}"`) + cut('eye' + i, d,
          `<g transform="translate(${f1(gx)} ${f1(gy)}) scale(${f1(Math.min(1.22, 1 / Math.sqrt(Math.max(w, 0.4))) * 100) / 100} 1)"><ellipse rx="${f1(r)}" ry="${f1(r * 1.14)}" fill="${C.iris}"${look.lines && ' ' + look.lines}/>` + P(`M${f1(-r * 0.74)} ${f1(r * 0.3)}Q0 ${f1(r * 1.6)} ${f1(r * 0.74)} ${f1(r * 0.3)}Q0 ${f1(r * 0.82)} ${f1(-r * 0.74)} ${f1(r * 0.3)}Z`, C.irisLit) +
          `<ellipse rx="${f1(r * 0.64)}" ry="${f1(r * 0.76)}" fill="#150c10"/><circle cx="${f1(-r * 0.36 * lx)}" cy="${f1(-r * 0.46)}" r="${f1(r * 0.33)}" fill="#fffdf6"/><circle cx="${f1(r * 0.38 * lx)}" cy="${f1(r * 0.42)}" r="${f1(r * 0.14)}" fill="#fffdf6" opacity=".8"/></g>` +
          // Shade from the lid, then the lids themselves.
          P(`M${-rx * 1.5} ${-ry * 1.5}H${rx * 1.5}V${f1(top - slope + 6)}Q0 ${f1(top + 9 + lid * 4)} ${-rx * 1.5} ${f1(top + slope + 6)}Z`, C.ink, 'opacity=".28"') +
          P(`M${-rx * 1.5} ${-ry * 1.6}H${rx * 1.5}V${f1(top - slope)}Q0 ${f1(top + 5 + lid * 5)} ${-rx * 1.5} ${f1(top + slope)}Z`, who === 'carl' && !flat ? C.shade : C.coat, `stroke="${C.ink}" stroke-width="${f1(W * 0.72)}"`) +
          P(`M${-rx * 1.5} ${ry * 1.6}H${rx * 1.5}V${f1(ry * 1.2 - low * ry * 0.95)}Q0 ${f1(ry * 1.2 - low * ry * 1.35)} ${-rx * 1.5} ${f1(ry * 1.2 - low * ry * 0.95)}Z`, C.cream, `stroke="${C.ink}" stroke-width="${f1(W * 0.6)}"`)) + '</g>' +
        `<g opacity="${shut ? 1 : 0}">` + P(d, who === 'carl' && !flat ? C.shade : C.coat) + ink(face.happy > 0.5 ? [[-rx, 8], [0, -10], [rx, 8]] : [[-rx, 2], [0, 14], [rx, 2]], [3, W * 1.2, 3], C.ink) + '</g></g>';
    },
    // Brows are fur on the bone above each eye. Their inner ends carry worry and doubt.
    brow = (i) => {
      const [x, y, w] = eyes[i],
        s = i ? 1 : -1,
        h = D.brow[1] - 1 - brows[i] * 13 + Math.max(0, lids[i] - 0.3) * 5,
        t = tilts[i] * 10,
        q = [[-s * 20 * w, h + t], [s * 3 * w, h - 6], [s * 25 * w, h + 5 - t * 0.5]].map((v) => add(v, [x, y + 6]));
      return `<g data-part="brow-${i ? 'far' : 'near'}" opacity="${w > 0.1 ? 1 : 0}">` + ink(q, who === 'carl' ? [9, 14, 4] : [5, 8.5, 2], C.brow, 7) + '</g>';
    };
  // ---- headphones hang from the crown and cover the lower ear, clear of the pinna.
  const on = look.headphones ? 'inline' : 'none',
    [c0, c1] = cups,
    top = skull[0][1] - 8,
    cup = ([x, y], n, w) => `<g data-part="${n}" display="${on}" transform="translate(${f1(x)} ${f1(y)}) scale(${f1(w * 100) / 100} 1)"><ellipse rx="22" ry="33" fill="${look.phones[0]}" stroke="${C.ink}" stroke-width="${W}"/><ellipse cx="${-7 * lx}" cy="-4" rx="11" ry="20" fill="${look.phones[1]}"/></g>`,
    band = ink([[c0[0], c0[1] - 26], [mix(c0[0], skull[0][0], 0.22), mix(c0[1], top, 0.72)], [skull[0][0], top], [mix(c1[0], skull[0][0], 0.22), mix(c1[1], top, 0.72)], [c1[0], c1[1] - 26]], [16, 17, 17, 17, 16], C.ink) +
      ink([[c0[0], c0[1] - 26], [mix(c0[0], skull[0][0], 0.22), mix(c0[1], top, 0.72)], [skull[0][0], top], [mix(c1[0], skull[0][0], 0.22), mix(c1[1], top, 0.72)], [c1[0], c1[1] - 26]], [8, 9, 9, 9, 8], look.phones[0]);
  // Loose fur on the crown, a little different on each of them.
  const tuft = [[-14, 6], [-13, -9], [-4, -4], [2, -17], [7, -3], [16, -8], [16, 6]].map(([x, y]) => [x * (who === 'carl' ? 1.2 : 1) + skull[0][0], y * (who === 'carl' ? 0.8 : 1) + skull[0][1] + 4]),
    art = `<g data-part="phone-far" display="${on}">` + cup(c1, 'cup-far', k > 0.5 ? 0.55 : 0.05) + '</g>' + ear(1) + ear(0) +
      `<path d="${sd}${fur(tuft)}${ruffs}" fill="${C.ink}" stroke="${C.ink}" stroke-width="${W * 2}" stroke-linejoin="round" transform="translate(${1.2 * lx} 1.4)"/>` + P(fur(tuft), C.coat) + P(ruffs, C.coat) + ruff.map((q) => P(fur(q.slice(2), false, 0.8) + 'Z', C.cream)).join('') + coat + mouth + snout + dots + whiskers +
      `<g data-part="muzzle-ink" opacity="${f1(clamp(k * 1.6 - 1.4) * 10) / 10}">` + ink([[nose[0] - 34, nose[1] - 26], [nose[0] - 14, nose[1] - 16], [nose[0] - 2, nose[1] - 13]], [0, W * 0.9, W], C.ink) + ink([[muzzle[2][0] - 14, muzzle[1][1] + 1], muzzle[2], muzzle[3], [muzzle[4][0] + 3, muzzle[4][1]]], [W, W, W, W * 0.6], C.ink) + '</g>' +
      snoot + eye(1) + eye(0) + brow(1) + brow(0) + `<g data-part="band" display="${on}">${band}</g>` + cup(c0, 'cup-near', mix(0.7, 1, clamp(k))) + `<g data-part="cup-side" opacity="${k > 0.5 ? 0 : 1}">${cup(c1, 'cup-other', 0.7)}</g>`;
  return `<g data-part="head-turn" transform="scale(${way} 1)">${art}</g>`;
}
