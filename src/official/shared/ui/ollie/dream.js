// Ollie's daydream, his Super celebration. He sits up, puffs himself into a tiger twice his size, roars, and shrinks back mid-roar.
// He only finds out when he opens his eyes. The message arrives with the roar (REVEAL) and stays to the end.
// `dream(ms)` draws everything except Ollie himself. `cast(ms)` says how his own live drawing sits in the slot it leaves for him.
import { S, clamp, curve, ink as line, mix, trace } from '../daisy/ink.js';
import { alert, composed, paws, rest, surprised, tiny } from './dream-poses.js';
import * as outlines from './outlines.js';
import { tiger } from './tiger.js';

export const BOX = [-370, -510, 1480, 1080];
/** When his jaw drops and the message comes with it, and how long the whole scene lasts. */
export const REVEAL = 5040,
  LENGTH = 11600;
/** The one picture for reduced motion: the roar. */
export const HELD = 5600;

const soft = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const gather = (x) => clamp(x) ** 2;
const burst = (x) => 1 - (1 - clamp(x)) ** 2;
/** Follows a list of [seconds, value, easing into it]. */
function track(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [from, a] = keys[i - 1],
      [to, b, easing = soft] = keys[i];
    if (t < to) return mix(a, b, easing((t - from) / (to - from)));
  }
  return keys.at(-1)[1];
}
const blend = (a, b, k) => Object.fromEntries(Object.keys(a).map((key) => [key, mix(a[key], b[key], k)]));
const lids = (t, at) => clamp(1 - Math.abs(t - at) / 0.09);
function blinking(pose, amount) {
  pose.upper *= 1 - amount;
  pose.lower *= 1 - amount;
  if (amount > 0.8) pose.blink = 1;
  return pose;
}

function face(t) {
  if (t < 6.3) {
    const p = blend(
      rest,
      alert,
      track(t, [
        [0.75, 0],
        [1.02, 1.12, burst],
        [1.25, 1],
      ]),
    );
    p.lift = clamp(p.lift, -7, 7);
    p.blink = 0;
    p.twitchN = Math.sin(clamp((t - 1.35) / 0.22) * Math.PI * 2) * 0.8;
    p.gazeX = mix(p.gazeX, -0.3, soft((t - 1.7) / 0.15));
    return blinking(p, Math.max(lids(t, 0.42), lids(t, 1.62)));
  }
  // He holds quite still while the tiger hands over to him, then goes on roaring.
  if (t < 7.9)
    return {
      ...tiny,
      tilt: tiny.tilt + Math.sin((t - 6.75) * 46) * 1.1 * clamp((t - 6.75) / 0.1) * clamp((7.45 - t) / 0.25),
    };
  let p = blend(tiny, surprised, burst((t - 7.92) / 0.12));
  p = blend(p, paws, soft((t - 8.75) / 0.22));
  p = blend(p, composed, soft((t - 9.45) / 0.25));
  p.blink = t < 7.96 ? 1 : 0;
  return blinking(p, Math.max(lids(t, 9.52), lids(t, 10.75)));
}

function plan(ms) {
  const t = ms / 1000;
  const roar = clamp((t - 5) / 0.1) * clamp((6.5 - t) / 0.15),
    tremble = Math.sin(t * 61) * roar;
  return {
    t,
    roar,
    tremble,
    // Three puffs, with a breath between them, and gone in a third of a second.
    u: track(t, [
      [2.25, 0],
      [2.47, 0.37, burst],
      [2.72, 0.29],
      [2.88, 0.29],
      [3.1, 0.71, burst],
      [3.35, 0.62],
      [3.5, 0.62],
      [3.76, 1.06, burst],
      [3.94, 0.985],
      [4.1, 1],
      [6.35, 1],
      [6.64, 0, gather],
    ]),
    mouth: track(t, [
      [4.98, 0],
      [5.1, 1.08, burst],
      [5.22, 1],
      [7.45, 1],
      [7.6, 0.55],
      [9.42, 0.5],
      [9.58, 0],
    ]),
    lid: track(t, [
      [4.55, 0],
      [4.8, 0.75],
      [4.98, 0.75],
      [5.06, 0],
      [6.36, 0],
      [6.5, 1],
    ]),
    tall: track(t, [
      [0.72, 0.968],
      [0.98, 1.025, burst],
      [1.2, 1],
      [2, 1],
      [2.2, 0.95],
      [2.42, 1.035, burst],
      [2.7, 0.985],
      [2.86, 0.97],
      [3.05, 1.03, burst],
      [3.32, 0.985],
      [3.48, 0.965],
      [3.7, 1.035, burst],
      [3.95, 0.985],
      [4.12, 1],
      [4.55, 1],
      [4.88, 1.022],
      [5.06, 0.985, burst],
      [5.3, 1],
      [6.35, 1],
      [6.62, 1.06],
      [6.72, 0.87, burst],
      [6.9, 1.03],
      [7.05, 1],
      [7.92, 1],
      [8.02, 1.03, burst],
      [8.2, 1],
    ]),
    // How much of him is his own live drawing. The tiger drawing starts and ends on exactly his outline.
    himself: Math.max(1 - clamp((t - 2.02) / 0.2), clamp((t - 6.62) / 0.09)),
  };
}

/** His own drawing at this moment: the settings of his rig, how wide his mouth is, and whether he is on stage. */
export function cast(ms) {
  const { t, mouth, himself } = plan(ms);
  return { on: himself > 0, pose: face(t), mouth: t > 6 ? clamp(mouth) : 0 };
}

const rays = (roar, t) =>
  Array.from({ length: 24 }, (_, i) => {
    const a = -3.02 + (i * 2.9) / 23,
      n = 0.5 + 0.5 * Math.sin(i * 2.4 + t * 30),
      near = 560 + n * 30,
      // Straight up there is only the message, so those stop short of it.
      far = Math.min(near + (90 + 110 * n) * roar, 612 / Math.max(0.01, -Math.sin(a))),
      at = (r) => [370 + Math.cos(a) * r, 110 + Math.sin(a) * r];
    return line(trace([at(near), at(far)], false, 8), [11, 9, 2], '#f59a23', true);
  }).join('');

const n3 = (v) => Math.round(v * 1000) / 1000;
let waiting;
export function dream(ms) {
  const p = plan(ms),
    { t, tremble } = p;
  const wag = Math.sin((t - 3.8) * 3.2) * 5 * clamp((t - 3.9) / 0.4) * clamp((6.35 - t) / 0.2);
  // While he is all himself the tiger waits out of sight and is not drawn again.
  const drawn =
    p.himself === 1
      ? (waiting ??= tiger(outlines.alert, { u: 0 }))
      : tiger(t < 6 ? outlines.alert : outlines.tiny, {
          u: p.u,
          o: p.mouth,
          lid: p.lid,
          tilt:
            track(t, [
              [4.5, 0],
              [4.88, -8],
              [5.08, 3, burst],
              [5.25, 0],
            ]) +
            tremble * 0.7,
          lift:
            track(t, [
              [4.5, 0],
              [4.88, 9],
              [5.08, -6, burst],
              [5.25, 0],
            ]) +
            tremble * 1.2,
          puff: track(t, [
            [4.5, 0],
            [4.88, 1],
            [5.1, 0.5],
            [6.35, 0.2],
          ]),
          wag,
        });
  // He squashes and stretches about the floor under him, and gets wider as he gets shorter.
  const x = mix(362, 430, p.u),
    floor = 451,
    shake = tremble * 3.2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX.join(' ')}" data-drawing="ollie/daydream" overflow="visible" stroke-linecap="round" stroke-linejoin="round"><g opacity="${n3(p.roar)}">${rays(p.roar, t)}</g><g transform="translate(${n3(x + shake)} ${n3(floor + Math.abs(shake) * 0.4)}) scale(${n3(1 + (1 - p.tall) * 0.75)} ${n3(p.tall)}) translate(${n3(-x)} ${-floor})"><g display="${p.himself < 1 ? 'inline' : 'none'}">${drawn}</g><g id="ollie-slot" transform="translate(130 0)" display="${p.himself > 0 ? 'inline' : 'none'}" opacity="${n3(p.himself)}"></g></g></svg>`;
}

const K = '#43251f';
/** His own mouth, open: 1 is a full roar. It goes in his head between the muzzle and the eyes. `own` keeps its clips apart from another copy's. */
export function maw(open, own) {
  const g = Math.max(0.001, open),
    drop = (points) => points.map(([x, y]) => [x, 190 + (y - 190) * g]);
  let clips = 0;
  const clip = (points, art) => {
    const id = own + '-maw' + clips++;
    return `<clipPath id="${id}"><path d="${curve(points)}"/></clipPath><g clip-path="url(#${id})">${art}</g>`;
  };
  const stroke = (points, widths) => line(trace(points, false, 8), widths, K, true);
  // The jaw hangs from behind the muzzle: no line across its top, and the lip above it is his own.
  const jaw = drop([
      [113, 186],
      [114, 204],
      [122, 228],
      [134, 243],
      [148, 246],
      [163, 240],
      [174, 222],
      [180, 202],
      [180, 184],
    ]),
    shade = drop([
      [184, 186],
      [190, 250],
      [140, 258],
      [162, 234],
      [172, 212],
    ]),
    hole = [
      [119, 194],
      [131, 194],
      [146, 190],
      [161, 192],
      [175, 191],
      ...drop([
        [173, 208],
        [165, 224],
        [152, 234],
        [139, 234],
        [128, 225],
        [121, 210],
      ]),
    ],
    tongue = drop([
      [126, 240],
      [131, 219],
      [147, 212],
      [163, 217],
      [168, 240],
      [146, 250],
    ]);
  const fangs = [
    [126, 137, 131, 195.5],
    [157, 168, 163, 193],
  ].map(([a, b, tip, top]) => {
    const fang = [
      [a, top, 1],
      [b, top, 1],
      [tip, 193 + 13 * Math.sqrt(g), 1],
    ];
    return S(fang, '#fffaf0') + `<path d="${curve(fang)}" fill="none" stroke="${K}" stroke-width="1.5"/>`;
  });
  return (
    S(jaw, '#f8d9a2') +
    clip(jaw, S(shade, '#cf9862')) +
    stroke(jaw, [1, 2.8, 2.8, 3, 2.8, 2.8, 1]) +
    S(hole, '#6d1f25') +
    clip(hole, S(tongue, '#e27a78')) +
    stroke([...hole.slice(4), hole[0]], [2.6, 2.4, 2.4, 2.4, 2.6]) +
    fangs.join('') +
    stroke(
      [
        [113, 190],
        [121, 195],
        [133, 195],
        [146, 190],
        [160, 193],
        [173, 192],
        [181, 186],
      ],
      [1.5, 3.4, 3, 3.4, 3, 3.4, 1.5],
    )
  );
}
