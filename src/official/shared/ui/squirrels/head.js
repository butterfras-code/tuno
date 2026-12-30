// One head, turned by `yaw`: 0 looks at us, 1 is three-quarters, 2 is profile, and a minus sign looks the other way.
import { HEAD } from './design.js';
import { P, add, clamp, curve, f1, ink, mix } from './ink.js';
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
  const cut = (name, d, art) => `<clipPath id="${id}${name}"><path d="${d}"/></clipPath><g clip-path="url(#${id}${name})">${art}</g>`;
  const outline = `stroke="${C.ink}" stroke-width="${W}" stroke-linejoin="round"`;
  const red = who === 'steph';
  // A single taper grows out of Steph's ear. Carl has a plain, rounded pinna.
  const swing = pair(face.ears),
    ear = (i) => {
      const [x, y, angle] = ears[i], s = i ? 1 : -1;
      const outer = curve(D.ear);
      const inner = D.ear.map(([u,v]) => [u * .68 - s * 1.5, v * .74 - 4]);
      const tuft = red ? P('M-12 -70Q-4 -88 -5 -107Q5 -100 9 -78L12 -69Z', C.deep, outline) : '';
      return `<g data-part="ear-${i ? 'far' : 'near'}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle+s*swing[i])}) scale(${i ? -1 : 1} ${look.helmet ? .6 : 1})">` +
        tuft + P(outer, C.coat, outline) + P(curve(inner), C.earIn, look.lines) +
        (flat ? '' : P(curve(inner.map(([u,v])=>[u*.84-2, v*.75+7])), C.earDeep)) + '</g>';
    };
  // One uninterrupted dome, with the cheek swelling forward under the eye.
  // The edge of the pale coat follows the muzzle at every turn.
  const sd = curve(skull), [cx] = nose, [e0,e1] = eyes;
  const bib = curve([[-122,65], [e0[0]-39,25], [e0[0]-5,31], [cx,21],
    [e1[0]+5,31], [e1[0]+36,26], [137,62], [98,124], [0,150], [-94,135]]);
  const coat = P(sd, C.coat) + cut('skull', sd,
    (flat ? '' : P(curve([[-117,-28],[-92,-98],[0,-130],[88,-72],[61,-75],[6,-72],[-58,-45],[-101,18]]), C.lit, 'opacity=".52"')) +
    P(bib, C.cream, look.lines) +
    (flat ? '' : P(curve([[66*lx,-96],[124*lx,-60],[140*lx,119],[0,153],[-106*lx,103],
      [-104*lx,54],[-31*lx,78+open*15],[43*lx,65+open*14],[82*lx,-7]]), C.deep, 'opacity=".22"'))) +
    P(sd, 'none', outline);
  // ---- mouth. The lips hide it when it is shut.
  const wide = mix(1, 0.56, clamp(k - 1)) * mix(1, 0.94, clamp(k)),
    mw = (who === 'carl' ? 33 : 34) * wide * (1 + 0.12 * smile),
    lift = smile * 9,
    [px, py] = lip,
    drop = open * (who === 'carl' ? 40 : 42),
    gapPts = [[px - mw, py - 4 - lift], [px, py - 8], [px + mw, py - 4 - lift], [px + mw * 0.74, py + drop * 0.72], [px, py + 6 + drop], [px - mw * 0.74, py + drop * 0.72]],
    gd = curve(gapPts),
    // The incisors tuck behind the upper lip, only the rounded tips show.
    teeth = [-1,1].map(side => {
      const w = (red ? 10 : 11) * wide;
      const x = px + (side < 0 ? -w : 0);
      return `<rect x="${f1(x)}" y="${f1(py-5)}" width="${f1(w)}" height="${f1(14 + 3*open)}" rx="3" fill="${C.tooth}" stroke="${C.ink}" stroke-width="2"/>`;
    }).join(''),
    mouth = `<g data-part="mouth" opacity="${open > 0.03 || red ? 1 : 0}">` + P(gd,C.mouth,`stroke="${C.ink}" stroke-width="${f1(W*.8)}"`) +
      cut('gap', gd, P(curve([[px - mw*.8, py+drop+1],[px,py+drop*.64],[px + mw*.65,py+drop],[px,py+drop+20]]), C.tongue)) +
      `<g opacity="${red || open > .12 ? 1 : 0}">${teeth}</g></g>`;
  const lips = muzzle.map(([x,y],i) => [x,y-(i===3 || i===7 ? lift : i===4 || i===6 ? lift*.4 : 0)]);
  const snout = P(curve(lips), C.cream) +
    ink([lips[3],lips[4],lips[5]], [1, W*1.07, W*.92], C.ink) +
    ink([lips[5],lips[6],lips[7]], [W*.92,W*1.07,1], C.ink) +
    ink([[nose[0],nose[1]+7],[px,py]],[W*.8,W*.66],C.ink);
  const np = [[-18,-6],[-10,-12],[10,-12],[18,-6],[12,4],[0,11],[-12,4]]
    .map(([x,y])=>[nose[0]+x*nw,nose[1]+y*.84]);
  const snoot = P(curve(np),C.nose,`stroke="${C.ink}" stroke-width="2.6"`) +
    (flat ? '' : ink([[-10,-4],[-5,-6],[6,-6]].map(([x,y])=>[nose[0]+x*nw*lx,nose[1]+y]),[0,4,1],C.noseLit));
  const hair = (i,s) => {
    const [x,y] = muzzle[i], reach = s * (s===1 ? 1 - clamp(k/1.35) : 1);
    return [-1,1].map(t=>ink([[x,y+5+6*t],[x+34*reach,y+3+13*t],[x+70*reach,y+6+21*t]], [1.9,1.4,0], C.deep)).join('');
  };
  const whiskers = flat && !look.lines ? '' : `<g opacity=".77">${hair(8,-1)}${hair(2,1)}</g>`;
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
        lid = clamp(lids[i]) ** (red ? 1.16 : 1.23),
        low = clamp(under[i]),
        shut = lid > 0.79,
        o = [[-rx, 2], [-rx * 0.69, -ry * 0.67], [0, -ry * .94], [rx * 0.69, -ry * 0.67], [rx, 2], [rx * 0.7, ry * 0.68], [0, ry * .92], [-rx * 0.7, ry * 0.68]].map(([a, b]) => [a * big, b * big]),
        d = curve(o),
        gx = clamp(face.gaze[0] * way, -1, 1) * rx * 0.47,
        gy = clamp(face.gaze[1], -1, 1) * ry * 0.34,
        r = rx * 0.82 * face.pupil,
        top = -ry * 1.12 + lid * ry * 1.72,
        slope = -s * tilts[i] * 7,
        ring = curve(o.map(([a, b]) => [a * 1.09, b * 1.07 + 1]));
      return `<g data-part="eye-${n}" transform="translate(${f1(x)} ${f1(y)}) scale(${f1(w * 100) / 100} 1)" opacity="${w0 > 0.1 ? 1 : 0}">` + P(ring, C.cream, `opacity="${flat || shut ? 0 : 0.19}"`) +
        `<g opacity="${shut ? 0 : 1}">` + P(d, C.white, `stroke="${C.ink}" stroke-width="${f1(W * 0.8)}"`) + cut('eye' + i, d,
          `<g transform="translate(${f1(gx)} ${f1(gy)}) scale(${f1(Math.min(1.22, 1 / Math.sqrt(Math.max(w, 0.4))) * 100) / 100} 1)"><ellipse rx="${f1(r)}" ry="${f1(r * 1.14)}" fill="${C.iris}"${look.lines && ' ' + look.lines}/>` + P(`M${f1(-r * 0.74)} ${f1(r * 0.3)}Q0 ${f1(r * 1.6)} ${f1(r * 0.74)} ${f1(r * 0.3)}Q0 ${f1(r * 0.82)} ${f1(-r * 0.74)} ${f1(r * 0.3)}Z`, C.irisLit) +
          `<ellipse rx="${f1(r * 0.64)}" ry="${f1(r * 0.76)}" fill="#150c10"/><circle cx="${f1(-r * 0.36 * lx)}" cy="${f1(-r * 0.46)}" r="${f1(r * 0.216)}" fill="#fffdf6"/><circle cx="${f1(r * 0.38 * lx)}" cy="${f1(r * 0.42)}" r="${f1(r * 0.085)}" fill="#fffdf6" opacity=".8"/></g>` +
          // Shade from the lid, then the lids themselves.
          P(`M${-rx * 1.5} ${-ry * 1.5}H${rx * 1.5}V${f1(top - slope + 6)}Q0 ${f1(top + 9 + lid * 4)} ${-rx * 1.5} ${f1(top + slope + 6)}Z`, C.ink, 'opacity=".28"') +
          P(`M${-rx * 1.5} ${-ry * 1.6}H${rx * 1.5}V${f1(top - slope)}Q0 ${f1(top + 5 + lid * 5)} ${-rx * 1.5} ${f1(top + slope)}Z`, who === 'carl' && !flat ? C.shade : C.coat, `stroke="${C.ink}" stroke-width="${f1(W * 0.72)}"`) +
          P(`M${-rx * 1.5} ${ry * 1.6}H${rx * 1.5}V${f1(ry * 1.2 - low * ry * 0.95)}Q0 ${f1(ry * 1.2 - low * ry * 1.35)} ${-rx * 1.5} ${f1(ry * 1.2 - low * ry * 0.95)}Z`, C.cream, `stroke="${C.ink}" stroke-width="${f1(W * 0.6)}"`)) + '</g>' +
        `<g opacity="${shut ? 1 : 0}">` + ink(face.happy > 0.5 ? [[-rx, 8], [0, -10], [rx, 8]] : [[-rx, 2], [0, 14], [rx, 2]], [1.2, W * 1.27, 1.2], C.ink) + '</g></g>';
    },
    // Brows are fur on the bone above each eye. Their inner ends carry worry and doubt.
    brow = (i) => {
      const [x, y, w] = eyes[i],
        s = i ? 1 : -1,
        h = D.brow - 1 - brows[i] * 13 + Math.max(0, lids[i] - 0.3) * 5,
        t = tilts[i] * 10,
        q = [[-s * 20 * w, h + t], [s * 3 * w, h - 6], [s * 25 * w, h + 5 - t * 0.5]].map((v) => add(v, [x, y + 6]));
      return `<g data-part="brow-${i ? 'far' : 'near'}" opacity="${w > 0.1 ? 1 : 0}">` + ink(q, who === 'carl' ? [5, 9, 2] : [3, 6.5, 1], C.brow, 7) + '</g>';
    };
  // ---- headphones hang from the crown and cover the lower ear, clear of the pinna.
  const on = look.headphones ? 'inline' : 'none',
    [c0, c1] = cups,
    top = skull[0][1] - 8,
    cup = ([x, y], n, w) => `<g data-part="${n}" display="${on}" transform="translate(${f1(x)} ${f1(y)}) scale(${f1(w * 100) / 100} 1)"><ellipse rx="22" ry="33" fill="${look.phones[0]}" stroke="${C.ink}" stroke-width="${W}"/><ellipse cx="${-7 * lx}" cy="-4" rx="11" ry="20" fill="${look.phones[1]}"/></g>`,
    band = ink([[c0[0], c0[1] - 26], [mix(c0[0], skull[0][0], 0.22), mix(c0[1], top, 0.72)], [skull[0][0], top], [mix(c1[0], skull[0][0], 0.22), mix(c1[1], top, 0.72)], [c1[0], c1[1] - 26]], [16, 17, 17, 17, 16], C.ink) +
      ink([[c0[0], c0[1] - 26], [mix(c0[0], skull[0][0], 0.22), mix(c0[1], top, 0.72)], [skull[0][0], top], [mix(c1[0], skull[0][0], 0.22), mix(c1[1], top, 0.72)], [c1[0], c1[1] - 26]], [8, 9, 9, 9, 8], look.phones[0]);
  const art = `<g data-part="phone-far" display="${on}">` + cup(c1,'cup-far',k > .5 ? .55 : .05) + '</g>' +
      ear(1) + ear(0) + coat + mouth + snout + whiskers +
      `<g data-part="muzzle-ink" opacity="${f1(clamp(k*1.5-1.5))}">` +
      ink([[skull[3][0]-1,skull[3][1]-1], [nose[0]-14,nose[1]-10], [nose[0],nose[1]-6]],[W,W,W*.5],C.ink) +
      ink([[nose[0]+4,nose[1]],muzzle[2],muzzle[3],muzzle[4]],[W,W,W*.92,0],C.ink) + '</g>' +
      snoot + eye(1) + eye(0) + brow(1) + brow(0) + `<g data-part="band" display="${on}">${band}</g>` + cup(c0, 'cup-near', mix(0.7, 1, clamp(k))) + `<g data-part="cup-side" opacity="${k > 0.5 ? 0 : 1}">${cup(c1, 'cup-other', 0.7)}</g>`;
  return `<g data-part="head-turn" transform="scale(${way} 1)">${art}</g>`;
}
