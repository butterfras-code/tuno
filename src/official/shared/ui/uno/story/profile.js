// Uno's head from the side, facing screen left. Drawn for walking nose down; same markings, ears and eye as the approved face.
// Origin is the middle of his skull. mouth 0..1, blink 0..1, ear in degrees (+ swings forward), gaze in units.
import { S } from './figure.js';
import { curve } from './tail.js';
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`,
  L = (d, w = 8, c = S) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
// Upper head: crown, brow, bridge, nose, upper lip, and the lip ends at the corner of the mouth. Behind the corner there is only cheek.
const LIP =
  'M84-138C40-150-24-148-64-130C-90-118-104-94-122-76C-140-62-168-58-204-54L-268-48C-296-44-310-26-310 4C-310 34-306 62-290 80C-254 106-206 114-160 106C-130 100-108 90-94 72';
const skullD = LIP + 'C-70 92-40 116 10 122C80 124 150 96 172 40C186-30 150-124 84-138Z';
// where the neck joins, in head coordinates
export const NAPE = [132, -104],
  THROAT = [34, 136];
// The lower jaw is one bone, hinged under the ear. The chin swings fully; toward the hinge the skin of the cheek stretches with it, so it never comes apart.
const HINGE = [56, 34],
  OPEN = 17;
const jaw = (mouth) => {
  const r = ([x, y, w]) => {
      const a = (-mouth * OPEN * w * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a),
        X = x - HINGE[0],
        Y = y - HINGE[1];
      return [HINGE[0] + X * c - Y * s, HINGE[1] + X * s + Y * c];
    },
    R = (l) => l.map(r);
  // the lower lip runs from the corner of the mouth to the chin; the jawline runs from the chin back to the throat
  const lip = R([
      [-100, 70, 0.1],
      [-128, 84, 0.6],
      [-176, 92, 0.95],
      [-226, 92, 1],
      [-268, 84, 1],
    ]),
    line = R([
      [-268, 84, 1],
      [-279, 96, 1],
      [-272, 114, 1],
      [-246, 125, 1],
      [-190, 131, 1],
      [-120, 137, 0.9],
      [-50, 141, 0.62],
      [0, 141, 0.3],
      [34, 136, 0.08],
    ]);
  return { lip, line, R, d: curve([...lip, ...line.slice(1), [110, 90], [60, 10], [-60, 30]], true) };
};
// the black shape behind everything, so head and neck share one outline
export const shadow = (mouth = 0) =>
  [skullD, jaw(mouth).d].map((d) => `<path d="${d}" fill="${S}" stroke="${S}" stroke-width="17"/>`).join('');
export function profile({ mouth = 0, blink = 0, ear = 0, gaze = [0, 0] } = {}) {
  const J = jaw(mouth),
    show = Math.min(1, mouth * 5).toFixed(2);
  // inside of the mouth, then the tongue lying along the jaw, then the jaw itself in front of them
  return (
    P(
      curve(
        [
          [-90, 66],
          [-140, 76],
          [-200, 84],
          ...J.R([
            [-196, 84, 0.2],
            [-166, 88, 0.5],
            [-170, 92, 0.8],
            [-196, 96, 1],
            [-170, 100, 1],
            [-128, 92, 0.6],
            [-98, 76, 0.1],
          ]),
        ],
        true,
      ),
      '#391e20',
      `opacity="${show}"`,
    ) +
    P(
      curve(
        J.R([
          [-116, 80, 0.45],
          [-150, 80, 0.86],
          [-196, 74, 1],
          [-236, 72, 1],
          [-254, 80, 1],
          [-236, 96, 1],
          [-180, 100, 1],
          [-130, 92, 0.7],
        ]),
        true,
      ),
      '#d9716c',
      `stroke="${S}" stroke-width="5" opacity="${show}"`,
    ) +
    `<clipPath id="uno-pro-jaw"><path d="${J.d}"/></clipPath>` +
    P(J.d, '#28232a') +
    '<g clip-path="url(#uno-pro-jaw)">' +
    P(
      curve(
        J.R([
          [-300, 70, 1],
          [-226, 84, 1],
          [-160, 86, 0.95],
          [-172, 100, 1],
          [-150, 106, 0.95],
          [-184, 114, 1],
          [-170, 124, 1],
          [-214, 150, 1],
          [-310, 140, 1],
        ]),
        true,
      ),
      'url(#uno-silver)',
    ) +
    // the jaw turns under: one dark plane from the chin to the throat
    P(
      curve(
        J.R([
          [-190, 122, 1],
          [-120, 122, 0.9],
          [-50, 122, 0.62],
          [10, 112, 0.3],
          [54, 70, 0.05],
          [74, 40, 0],
          [84, 90, 0],
          [50, 170, 0.1],
          [-60, 175, 0.6],
          [-190, 150, 1],
        ]),
        true,
      ),
      '#1e191d',
    ) +
    '</g>' +
    L(curve(J.lip), 7) +
    L(curve(J.line), 8) +
    `<clipPath id="uno-pro"><path d="${skullD}"/></clipPath>` +
    P(skullD, '#28232a') +
    '<g clip-path="url(#uno-pro)">' +
    // light along the crown and down the bridge, then the dark plane under the cheek
    P(
      'M200-90C150-140 90-150 30-154C-30-156-76-140-96-104C-60-122-10-128 40-120C80-114 120-104 200-60Z',
      '#514a51',
    ) +
    P('M-126-74C-160-62-220-56-268-46L-262-24C-220-34-170-36-134-44C-120-50-116-62-126-74Z', '#484146') +
    P(
      curve(
        J.R([
          [-60, 124, 0.6],
          [10, 110, 0.3],
          [54, 70, 0.05],
          [72, 40, 0],
          [84, 90, 0],
          [50, 170, 0.1],
          [-60, 175, 0.6],
        ]),
        true,
      ),
      '#1e191d',
    ) +
    // graying muzzle: ragged edge back toward the cheek
    P(
      'M-300 34C-282 30-262 34-246 26C-226 18-206 22-190 10L-192 26C-176 22-160 18-146 8L-150 30C-134 30-120 34-104 48L-122 50C-112 60-104 66-92 78C-116 108-170 118-220 112C-262 120-300 104-316 34Z',
      'url(#uno-silver)',
    ) +
    '</g>' +
    `<path d="${LIP}" fill="none" stroke="${S}" stroke-width="8"/>` +
    // the corner of the mouth: a short soft tuck in the cheek, and nothing past it
    L('M-98 76C-90 68-86 60-88 50', 6) +
    `<path stroke="#513b34" stroke-width="5" fill="none" d="M-232 58h0M-214 70h0M-196 56h0M-178 72h0M-212 46h0"/>` +
    // nose leads
    P(
      'M-266-52C-288-58-316-48-321-24C-325 0-312 18-295 20C-277 20-268 8-262-6C-256-20-251-44-266-52Z',
      'url(#uno-nose-fill)',
      `stroke="#181113" stroke-width="6"`,
    ) +
    P('M-268-42C-288-46-306-38-311-22C-296-34-280-34-264-30Z', '#70676a') +
    P('M-307-6C-303-17-288-18-282-9C-286-2-281 5-274 5C-286 12-303 9-307-6Z', '#171112') +
    // brow up, eye open and soft: he has found something good
    P('M-102-103C-86-129-55-134-33-115C-56-119-76-115-89-98Z', '#897367') +
    P('M-112-48C-112-88-62-104-34-64C-40-34-92-22-112-48Z', '#1c181b') +
    `<clipPath id="uno-pro-eye"><path d="M-105-52C-104-90-62-98-42-64C-50-38-92-32-105-52Z"/></clipPath>` +
    P('M-105-52C-104-90-62-98-42-64C-50-38-92-32-105-52Z', '#a77a58', 'stroke="#100c10" stroke-width="6"') +
    `<g clip-path="url(#uno-pro-eye)"><g transform="translate(${(-78 + gaze[0]).toFixed(1)} ${(-60 + gaze[1]).toFixed(1)}) scale(.92 1)"><circle r="24" fill="url(#uno-iris)" stroke="#231210" stroke-width="4"/><circle cx="-3" cy="-2" r="14" fill="#171315"/><circle cx="4" cy="-11" r="6" fill="#fff1d9"/><circle cx="-9" cy="5" r="2.5" fill="#fff1d9"/></g></g>` +
    L('M-106-54C-104-90-64-99-41-66', 7, '#100d0f') +
    `<g opacity="${blink.toFixed(2)}">` +
    P('M-108-50C-106-92-60-98-38-62C-50-34-92-28-108-50Z', '#2b262b') +
    L('M-106-48C-88-34-58-38-40-58', 8, '#0c090b') +
    '</g>' +
    P('M-98-36C-84-26-62-28-48-42C-64-34-84-30-98-36Z', '#6c554a') +
    // folded ear, set high, falling beside the cheek
    `<g transform="rotate(${(-ear).toFixed(1)} 96 -118)">` +
    P(
      'M20-124C44-152 100-158 142-134C172-114 178-84 170-54C160-20 140 4 116 16C92 10 74-16 58-50C48-74 36-98 20-124Z',
      '#221e21',
      `stroke="${S}" stroke-width="8"`,
    ) +
    P(
      'M34-124C62-146 104-146 134-126C108-130 86-124 76-108C76-76 90-36 112 2C86-14 70-46 62-72C56-94 46-110 34-124Z',
      '#51484a',
    ) +
    P('M164-92C168-52 146-14 120 8C136-24 144-60 140-102Z', '#151113') +
    '</g>'
  );
}
