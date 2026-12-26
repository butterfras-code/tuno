// Zoomies. Daisy's celebration: she comes through at full tilt, goes round the back of the room, comes past once more, and skids
// to a stop in the middle to sit down and grin about it, as if nothing had happened.
import { INK, f1, mix } from './ink.js';
import { clamp, full, span } from '../storybook/napper.js';
import { daisy } from './figure.js';
import { BODY, GAITS, runner } from './run.js';
import { state } from './acting.js';

export const BOX = [0, 0, 3200, 1900];
export const LENGTH = 9000;
const MIDDLE = 1600,
  FLOOR = 1760,
  FAR = 1010;
// Each pass: when it starts and ends, which way, on which line of the floor and how large. She is smaller at the back.
const passes = [
  { from: 0, to: 1500, way: -1, y: FLOOR, size: 1.24 },
  { from: 1620, to: 3240, way: 1, y: FAR, size: 0.8 },
  { from: 3360, to: 4760, way: -1, y: FLOOR, size: 1.24 },
];
// Room for all of her past the edge, tail included.
const LONG = 1150;
// The last run in, from the left, ends in the skid.
const IN = 4880,
  SKID = 5820,
  STOP = 6420,
  // The cloud has closed over her by now. She is sitting when it clears.
  SAT = 6680;
const SIZE = 1.24,
  END = MIDDLE + 40;
// Her sitting drawing faces left with this point on the floor under her shoulder. Facing right it is mirrored.
const SIT = { x: 748, y: 745 };

const puff = (x, y, size, life, k = 1) => {
  // One low roll of dust that spreads, lifts and thins out.
  const a = life <= 0 || life >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, life * 1.4)) * (1 - life) * k,
    r = size * (0.5 + life);
  return `<g opacity="${Math.max(0, a).toFixed(3)}" transform="translate(${f1(x)} ${f1(y - 30 * life)})" fill="#d9c3a2"><ellipse rx="${f1(r)}" ry="${f1(r * 0.52)}"/><ellipse cx="${f1(-r * 0.8)}" cy="${f1(r * 0.16)}" rx="${f1(r * 0.62)}" ry="${f1(r * 0.36)}"/><ellipse cx="${f1(r * 0.78)}" cy="${f1(r * 0.18)}" rx="${f1(r * 0.55)}" ry="${f1(r * 0.32)}"/></g>`;
};
// The cloud she stops in: solid puffs, so there is never a see-through dog. It swells up from her feet and drifts off to the side.
const PUFFS = [
  // x, y, radius, when it starts, how far it drifts
  [-640, -110, 170, 0, -420],
  [-420, -100, 200, 30, -320],
  [-190, -80, 210, 60, -200],
  [50, -90, 220, 90, 160],
  [290, -100, 200, 120, 360],
  [-690, -340, 190, 90, -460],
  [-460, -360, 220, 110, -340],
  [-200, -330, 250, 130, -200],
  [80, -340, 250, 150, 200],
  [330, -350, 220, 170, 420],
  [-640, -590, 190, 150, -380],
  [-330, -620, 210, 180, -260],
  [-60, -610, 250, 190, -60],
  [210, -620, 250, 210, 300],
  [430, -640, 170, 220, 460],
  [-200, -880, 200, 220, -240],
  [60, -880, 230, 230, 60],
  [310, -880, 200, 240, 360],
  [-60, -1100, 180, 250, -120],
  [180, -1110, 190, 260, 200],
  // Out over her tail behind, and her nose and ears in front.
  [-880, -540, 230, 60, -480],
  [-850, -230, 180, 80, -480],
  [540, -880, 210, 200, 480],
  [560, -1090, 200, 220, 440],
  [390, -1130, 200, 240, 330],
];
const [RISE, CLEAR] = [6230, 6780];
function cloud(t, x, y, size) {
  const all = PUFFS.map(([px, py, r, late, drift], i) => {
    const grow = span(t, RISE + late * 0.8, RISE + late * 0.8 + 180),
      go = span(t, CLEAR + (i % 4) * 30, CLEAR + 280 + (i % 4) * 40),
      k = grow * (1 - go);
    return [px * mix(0.7, 1, grow) + drift * go, py * mix(0.35, 1, grow) - 60 * go, Math.max(0, r * k * 1.08)];
  });
  const dots = (fill, dx, dy, k, line = 0) =>
    `<g fill="${fill}"${line ? ` stroke="${INK}" stroke-width="${line}"` : ''}>${all.map(([a, b, r]) => `<circle cx="${f1(a + dx * r)}" cy="${f1(b + dy * r)}" r="${f1(r * k)}" display="${r > 3 ? 'inline' : 'none'}"/>`).join('')}</g>`;
  return `<g id="daisy-cloud" display="${t > RISE && t < CLEAR + 420 ? 'inline' : 'none'}" transform="translate(${f1(x)} ${f1(y)}) scale(${size})">${dots(INK, 0, 0, 1, 15)}${dots('#d9c3a2', 0, 0, 1)}${dots('#efe0c4', -0.12, -0.14, 0.72)}</g>`;
}
/** Where she is, for the drawing and for the tests. `half` is how much floor shows on each side of the middle. */
export function place(t, half = 1700) {
  const out = half + LONG;
  const pass = passes.find((p) => t < p.to) ?? null;
  if (pass && t < IN) {
    const k = clamp((t - pass.from) / (pass.to - pass.from));
    return { act: 'run', x: MIDDLE + pass.way * out * (2 * k - 1), y: pass.y, size: pass.size, right: pass.way > 0, ran: k * 2 * out, seen: t >= pass.from };
  }
  // Even speed, then a skid that loses it evenly.
  const speed = (2 * out) / 1500,
    slide = (speed * (STOP - SKID)) / 2,
    start = END - slide - speed * (SKID - IN);
  const u = clamp((t - SKID) / (STOP - SKID)),
    x = t < SKID ? start + speed * Math.max(0, t - IN) : END - slide + slide * (2 * u - u * u);
  return { act: t < SKID ? 'run' : t < SAT ? 'skid' : 'sit', x, y: FLOOR, size: SIZE, right: true, ran: speed * Math.min(SKID - IN, Math.max(0, t - IN)), seen: t >= IN };
}
const wind = { sweep: 26, mouth: 0.8, tongue: 1, gaze: [-3, -1] };
export function zoomies(t, half) {
  const at = place(t, half),
    brace = span(t, SKID - 60, SKID + 160),
    seated = t >= SAT;
  // Her legs go a little faster than the floor needs. Nobody can count them, and it looks frantic.
  const stride = (GAITS.gallop.length * BODY * at.size) / 1.3,
    phase = at.ran / stride;
  // Both drawings are in the scene, one of them hidden, so each needs its own names.
  const dog = runner({
    phase,
    right: at.right,
    brace,
    look: { ...wind, sweep: 26 - 34 * brace, mouth: mix(0.8, 0.5, brace), tongue: 1 - 0.6 * brace, gaze: [-3, -1 + 3 * brace] },
  }).svg.replace(/(id="|url\(#)daisy-/g, '$1daisy-r-');
  // Sitting: a beat to notice everyone looking, one ear swings round, and then the grin.
  const s = Math.max(0, t - SAT),
    grin = span(s, 1050, 1350),
    panting = Math.sin(s / 95) * grin;
  const calm = full({ ...state('rest'), gaze: [-1, 0], mouth: 0.42, tongue: 0.5, ear: 3 });
  const glad = state('happy');
  const mixed = (key) => (Array.isArray(glad[key]) ? glad[key].map((v, i) => mix(calm[key][i], v, grin)) : mix(calm[key], glad[key], grin));
  const pose = full({
    gaze: mixed('gaze'),
    head: mixed('head').map((v, i) => v + (i === 1 ? 3 * panting : 0)),
    ear: mixed('ear'),
    ears: [0, 0],
    brow: mixed('brow'),
    mouth: mixed('mouth') + 0.05 * panting,
    tongue: mixed('tongue'),
    blink: Math.max(1 - Math.abs(s - 800) / 90, 1 - Math.abs(s - 1700) / 90, 0),
    breath: 0.5 * Math.sin(s / 190),
    swing: 16 * Math.exp(-s / 420) * Math.sin(s / 70),
    wag: s > 0 ? 0.9 * span(s, 1050, 1250) * (0.5 - 0.5 * Math.cos(s / 88)) : 0,
  });
  const width = at.size * 330,
    air = at.act === 'run' ? 0.75 + 0.25 * Math.cos(phase * Math.PI * 4) : 1;
  // Dust from her hind feet as she passes, and a long roll of it in the skid.
  const dust = [0, 1, 2, 3]
    .map((i) => {
      const beat = phase - 0.12 - i,
        life = at.act === 'run' ? (beat - Math.floor(beat) + i) / 4 : clamp((t - SKID - i * 130) / 900);
      const went = life * (at.act === 'run' ? 4 : 0) * stride,
        dir = at.right ? -1 : 1;
      return puff(at.x + dir * (at.size * 420 + went + (at.act === 'run' ? 0 : 90 * i)), at.y - 6, at.size * (at.act === 'run' ? 70 : 130), life, at.act === 'run' ? 0.6 : 0.95);
    })
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/zoomies" viewBox="${BOX.join(' ')}" overflow="visible" role="img"><title>Daisy has the zoomies</title><g stroke-linejoin="round" stroke-linecap="round" display="${at.seen ? 'inline' : 'none'}">` +
    `<ellipse cx="${f1(at.x + (at.right ? -1 : 1) * at.size * 200 * (seated ? 0.6 : 1))}" cy="${at.y}" rx="${f1(width * (1 + 0.2 * (1 - air)))}" ry="${f1(26 * at.size)}" fill="${INK}" opacity="${(0.16 * air).toFixed(3)}"/>` +
    `<g display="${seated ? 'none' : 'inline'}" transform="translate(${f1(at.x)} ${f1(at.y)}) scale(${at.size})">${dog}</g>` +
    `<g display="${seated ? 'inline' : 'none'}" transform="translate(${f1(at.x)} ${f1(at.y)}) scale(${at.size}) translate(${-SIT.x} ${-SIT.y})">${daisy(pose)}</g>` +
    dust +
    cloud(t, at.x, at.y, at.size) +
    `</g></svg>`
  );
}
/** One frame for reduced motion: she has already sat down, and she is very pleased. */
export const HELD = 8300;
