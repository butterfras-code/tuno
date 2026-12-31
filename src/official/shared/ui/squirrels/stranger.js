// Any other squirrel, for the branch in Yard Guard. Nobody in particular: seen from the side, down on its haunches, with a small plain
// face, a dark stripe along the flank and a tail that trails away behind. Steph and Carl face us, sit up and curl theirs forward.
import { P, curve, f1, ink, mix } from './ink.js';
import { PERCH } from './perch.js';

const C = { ink: '#3f2b22', coat: '#c39a62', lit: '#dfbe88', shade: '#94703f', dark: '#5b4030', cream: '#f6e8c8', ear: '#d9a37e' };
/** Drawn five times as large as the yard, with its feet where the others have theirs. */
const SIZE = 0.2,
  FLOOR = 140,
  W = 6.5;
const outline = `stroke="${C.ink}" stroke-width="${W}" stroke-linejoin="round" stroke-linecap="round"`;
const cut = (id, d, art) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${art}</g>`;

function tail() {
  const d = curve([[-112, 122], [-170, 128], [-232, 104], [-268, 44], [-262, -30], [-276, -84], [-318, -118], [-326, -150], [-270, -196], [-196, -186], [-148, -132], [-142, -62], [-160, -4], [-156, 36], [-124, 66]]);
  return P(d, C.coat) + cut('stranger-tail', d,
    P(curve([[-250, 130], [-290, 40], [-284, -40], [-300, -100], [-350, -130], [-300, -220], [-238, -170], [-216, -90], [-222, 0], [-206, 70], [-150, 120]]), C.lit) +
    P(curve([[-350, -90], [-340, -190], [-250, -220], [-170, -190], [-128, -110], [-176, -126], [-224, -146], [-258, -104], [-290, -84]]), C.dark)) + P(d, 'none', outline);
}
function limb(line, widths, fill) {
  // The line starts from nothing at the shoulder, so an arm grows out of the body.
  const wide = widths.map((w, i) => (i ? w + W * 2 : w));
  return ink(line, wide, C.ink) + ink(line, widths, fill);
}
const paw = ([x, y], fill) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="17" ry="12" fill="${fill}" ${outline}/>`;

/** The same moments as `perch`: `reach` from holding on to letting go, `heavy` for a whole limb. */
export function stranger(reach = 0, heavy = false) {
  const back = heavy ? -26 * (1 - reach) : 0,
    lean = reach * 22 + back,
    dip = reach * 16;
  const at = (x, y, k = 1) => [x + lean * k, y + dip * k];
  const hand = heavy ? [mix(116, 168, reach), mix(36, 50, reach)] : [mix(74, 124, reach), mix(40, 62, reach)];
  const shoulder = at(26, 6);
  const body = curve([[-150, 118], [-166, 62], [-138, 4], at(-84, -36, 0.4), at(-24, -52, 0.8), at(34, -50), at(62, -14), at(50, 30), at(12, 66, 0.7), [-34, 100], [-84, 124]]);
  const haunch = curve([[-150, 116], [-152, 60], [-110, 26], [-62, 38], [-44, 82], [-62, 122], [-110, 128]]);
  const head = curve([[-60, 14], [-66, -28], [-42, -64], [0, -74], [36, -56], [56, -28], [70, -8], [64, 12], [36, 28], [-6, 40], [-42, 36]]);
  const ear = curve([[-46, -50], [-56, -78], [-42, -98], [-20, -92], [-10, -64]]);
  const [hx, hy] = at(62, -58, 1.15);
  return (
    `<g transform="scale(${SIZE})">` + tail() +
    limb([shoulder, at(58, 44, 0.7), [hand[0] + 12, hand[1] - 5]], [24, 18, 14], C.shade) + paw([hand[0] + 16, hand[1] - 4], C.shade) +
    P(body, C.coat) + cut('stranger-body', body,
      P(curve([[-70, 130], [-30, 70], at(20, 30), at(40, -30), at(90, -20), at(70, 60), [0, 130]]), C.cream) +
      P(curve([[-170, 40], [-140, -10], at(-80, -44, 0.4), at(-20, -62, 0.8), at(30, -60), at(20, -40), at(-30, -34, 0.8), at(-84, -14, 0.4), [-130, 34]]), C.lit) +
      ink([[-110, 30], at(-70, -2, 0.5), at(-24, -20, 0.8), at(16, -24)], [10, 22, 18, 2], C.dark)) + P(body, 'none', outline) +
    P(haunch, C.coat) + cut('stranger-haunch', haunch, P(curve([[-160, 130], [-110, 112], [-62, 96], [-40, 60], [-30, 130]]), C.shade)) + P(haunch, 'none', outline) +
    P(`M-118 ${FLOOR - 26}Q-60 ${FLOOR - 34} -18 ${FLOOR - 16}Q-4 ${FLOOR} -24 ${FLOOR}H-112Q-134 ${FLOOR - 8} -118 ${FLOOR - 26}Z`, C.shade, outline) +
    ink([[-44, FLOOR - 13], [-34, FLOOR - 4]], [2, 5], C.ink) + ink([[-62, FLOOR - 14], [-53, FLOOR - 4]], [2, 5], C.ink) +
    limb([shoulder, at(34, 44, 0.7), hand], [30, 22, 16], C.coat) + `<circle cx="${f1(shoulder[0] + 1)}" cy="${f1(shoulder[1] + 4)}" r="17" fill="${C.coat}"/>` + paw(hand, C.coat) +
    `<g transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1((heavy ? 4 : 12) + reach * 12)}) scale(1.2)">` +
    P(ear, C.shade, outline) + P(curve([[-40, -56], [-46, -76], [-38, -87], [-27, -82], [-20, -64]]), C.ear) +
    P(head, C.coat) + cut('stranger-head', head,
      P(curve([[-76, 34], [-30, 16], [8, 8], [40, -10], [90, -18], [90, 44], [-40, 70]]), C.cream) +
      P(curve([[-72, -26], [-44, -80], [8, -86], [44, -54], [6, -56], [-34, -42]]), C.lit)) + P(head, 'none', outline) +
    `<ellipse cx="15" cy="-24" rx="18" ry="18.5" fill="${C.cream}"/><circle cx="17.5" cy="-23" r="13" fill="#20130f"/><circle cx="13" cy="-28" r="4.2" fill="#fffdf6"/>` +
    P(curve([[54, -28], [70, -23], [73, -10], [60, -9]]), C.dark, `stroke="${C.ink}" stroke-width="3"`) +
    ink([[64, 0], [52, 12], [34, 12]], [2, 5, 2], C.ink) +
    '</g></g>'
  );
}
/** The same as a picture of its own, the size of PERCH. */
export function strangers(reach, heavy) {
  const [x, y, w, h] = PERCH;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${stranger(reach, heavy)}</svg>`;
}
