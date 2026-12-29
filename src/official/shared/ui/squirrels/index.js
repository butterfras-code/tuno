// Steph and Carl: one buddy, two squirrels. `squirrels` returns a whole SVG for one moment.
import { FORM, PAINT } from './design.js';
import { head } from './head.js';
import { parts, solve } from './body.js';
import { stage } from './acts.js';
import { add, f1, rad, turn } from './ink.js';
export { durations } from './acts.js';
const GROUND = 735;
const defaults = { family: 'storybook', who: 'pair', crop: 'full', act: 'idle', time: 0, still: false, cents: 0, fraction: 0, accent: 0, index: 0, mode: 'bounce', tap: 0, look: 0, speaker: 'none', headphones: false, construction: false, ink: false, prefix: 'squirrels-' };
const PHONES = { steph: ['#a83c4b', '#d8737a'], carl: ['#355f63', '#5c8d8c'] };
const looking = (who, o) => {
  const flat = o.family === 'classic';
  return { C: PAINT[who], id: o.prefix + who + '-', light: who === 'carl' ? -1 : 1, flat, W: flat ? 5.4 : 4.6, headphones: o.headphones, phones: PHONES[who] };
};
// Landmarks come from the same joints as the drawing.
function landmarks(who, pose, J, marks) {
  const way = who === 'carl' ? -1 : 1,
    out = ([x, y]) => [f1(pose.x + x * way), f1(GROUND + pose.y + y)],
    onHead = ([x, y]) => out(add(pose.head, turn([x * FORM[who].head, y * FORM[who].head], rad(pose.tilt)))),
    palm = (s) => {
      const { elbow, wrist } = J.limb[s],
        a = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) + rad(pose[s].bend ?? 0);
      return out(add(wrist, [Math.cos(a), Math.sin(a)], 18 * FORM[who].paw));
    };
  return { mouth: onHead(marks.mouth), nose: onHead(marks.nose), crown: onHead(marks.crown), near: palm('near'), far: palm('far'), chest: out(J.C), hip: out(J.H), tail: out(J.root) };
}
function actor(who, pose, o) {
  const look = looking(who, o),
    b = parts(who, pose, look),
    h = head(who, pose.face, look),
    [hx, hy] = pose.head;
  return `<g data-squirrel="${who}" transform="translate(${f1(pose.x)} ${f1(GROUND + pose.y)}) scale(${look.light} 1)">` + b.tail + b.leg('far') + b.trunk + b.arm('far') + b.leg('near') + (pose.over ? '' : b.arm('near')) +
    `<g data-part="head" transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1(pose.tilt)}) scale(${FORM[who].head})">${h.art}</g>` + (pose.over ? b.arm('near') : '') + '</g>';
}
const cast = (o) => (o.who === 'pair' ? ['carl', 'steph'] : [o.who]);
export function anchors(options = {}) {
  const o = { ...defaults, ...options },
    { pose } = stage(o);
  return Object.fromEntries(cast(o).map((w) => [w, landmarks(w, pose[w], solve(w, pose[w]), head(w, pose[w].face, looking(w, o)).marks)]));
}
export function squirrels(options = {}) {
  const o = { ...defaults, ...options },
    { pose, box } = stage(o),
    who = cast(o),
    // A shadow stays on the ground and shrinks under a jump.
    shadow = who.map((w) => {
      const k = Math.max(0.45, 1 + pose[w].y / 400);
      return `<ellipse cx="${f1(pose[w].x)}" cy="${GROUND + 4}" rx="${f1((w === 'carl' ? 150 : 125) * k)}" ry="${f1(11 * k)}" fill="#3b2a2a" opacity="${f1(k * 1.4) / 10}"/>`;
    }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" data-drawing="squirrels/${o.family}/${o.who}/${o.crop}">${shadow}${who.map((w) => actor(w, pose[w], o)).join('')}</svg>`;
}
