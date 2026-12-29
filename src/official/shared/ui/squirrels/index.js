// Steph and Carl: one buddy, two squirrels. `squirrels` returns a whole SVG for one moment.
import { FORM, PAINT } from './design.js';
import { head, marks } from './head.js';
import { GROUND, acorn, bones, parts, solve } from './body.js';
import { layered, loose, stage } from './acts.js';
import { add, clamp, f1, rad, turn } from './ink.js';
export { durations } from './acts.js';
// The practice reward meets the two palms at their shared contact point.
export const prize = acorn([0, 0], 12, true, false, 1.45);
const defaults = { family: 'storybook', who: 'pair', crop: 'full', act: 'idle', time: 0, still: false, cents: 0, fraction: 0, accent: 0, index: 0, mode: 'bounce', tap: 0, look: 0, speaker: 'none', mood: '', headphones: false, construction: false, ink: false, prefix: 'squirrels-' };
const PHONES = { steph: ['#a83c4b', '#d8737a'], carl: ['#355f63', '#5c8d8c'] };
// Black line on white paper. Everything a student might color is left open.
const PAPER = { ...Object.fromEntries(Object.keys(PAINT.carl).map((k) => [k, '#fff'])), ink: '#141414', nose: '#141414', brow: '#141414' };
const looking = (who, o) => {
  const flat = o.family === 'classic' || o.ink;
  return { grip: o.working === 'drum' || (o.working === 'crew' && who === 'steph'), C: o.ink ? PAPER : PAINT[who], lines: o.ink ? 'stroke="#141414" stroke-width="3"' : '', id: o.prefix + who + '-', light: who === 'carl' ? -1 : 1, flat, W: flat ? 5.4 : 4.6, headphones: o.headphones, phones: o.ink ? ['#fff', '#fff'] : PHONES[who] };
};
/** Curl four fingers over the shaft. The palm and the thumb stay behind it. */
export function grip(who, [x, y], angle) {
  const c = PAINT[who];
  const digits = [-13.5, -4.5, 4.5, 13.5].map((u, i) => {
    const v = [8, 12, 13, 8][i];
    return `<path d="M${u} -7q-2 ${v} 0 ${v + 4}"/>`;
  }).join('');
  return `<g data-part="grip" transform="translate(${x} ${y}) rotate(${angle})" fill="none" stroke-linecap="round">
    <g stroke="${c.ink}" stroke-width="15">${digits}</g><g stroke="${c.paw}" stroke-width="11">${digits}</g>
    <path d="M-9 -5v9M0 -6v13M9 -5v10" stroke="${c.ink}" stroke-width="2.4"/></g>`;
}
// Landmarks come from the same joints as the drawing.
function landmarks(who, pose, J) {
  const seen = marks(who, pose.face),
    way = who === 'carl' ? -1 : 1,
    out = ([x, y]) => [f1(pose.x + x * way), f1(GROUND + pose.y + y)],
    onHead = ([x, y]) => out(add(pose.head, turn([x * FORM[who].head, y * FORM[who].head], rad(pose.tilt)))),
    palm = (s) => {
      const { elbow, wrist } = J.limb[s],
        a = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) + rad(pose[s].bend ?? 0);
      return out(add(wrist, [Math.cos(a), Math.sin(a)], 18 * FORM[who].paw));
    };
  return { mouth: onHead(seen.mouth), nose: onHead(seen.nose), crown: onHead(seen.crown), near: palm('near'), far: palm('far'), chest: out(J.C), hip: out(J.H), tail: out(J.root) };
}
function actor(who, pose, o) {
  const look = looking(who, o),
    b = parts(who, pose, look),
    h = head(who, pose.face, look),
    [hx, hy] = pose.head,
    two = o.jumpLayers || layered(o.act),
    // The copy behind the body is always there. The one in front melts away while the arm swings back, so nothing pops.
    front = f1((1 - clamp(pose.far.back ?? 0)) * 100) / 100;
  return `<g data-squirrel="${who}" transform="translate(${f1(pose.x)} ${f1(GROUND + pose.y)}) scale(${look.light} 1)">` + b.tail + b.leg('far') + (two ? `<g>${b.arm('far', 'tucked-')}</g>` : '') + b.trunk + (two ? `<g opacity="${front}">${b.arm('far')}</g>` : b.arm('far')) + b.leg('near') + b.arm('near') +
    `<g data-part="head" transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1(pose.tilt)}) scale(${FORM[who].head})">${h}</g>${o.construction ? bones(who, pose, FORM[who].head) : ''}</g>`;
}
const cast = (o) => (o.who === 'pair' ? ['carl', 'steph'] : [o.who]);
/** An interrupted performance leaves just these two poses behind. */
export function sample(options) {
  return stage({ ...defaults, ...options }).pose;
}
/** One moment as both a drawing and its landmarks, worked out together. */
export function moment(options = {}) {
  const o = { ...defaults, ...options },
    scene = stage(o);
  return { svg: draw(o, scene), anchors: find(o, scene) };
}
// Most live hosts only paint. Skip a second skeleton solve for unused landmarks.
export function squirrels(options = {}) {
  const o = { ...defaults, ...options };
  return draw(o, stage(o));
}
export function anchors(options = {}) {
  const o = { ...defaults, ...options };
  return find(o, stage(o));
}
const find = (o, { pose }) => Object.fromEntries(cast(o).map((w) => [w, landmarks(w, pose[w], solve(w, pose[w]))]));
function draw(o, { pose, box }) {
  const who = cast(o),
    // A shadow stays on the ground and shrinks under a jump.
    shadow = who.map((w) => {
      const k = Math.max(0.45, 1 + pose[w].y / 400);
      return `<ellipse cx="${f1(pose[w].x)}" cy="${GROUND + 4}" rx="${f1((w === 'carl' ? 150 : 125) * k)}" ry="${f1(11 * k)}" fill="#3b2a2a"${o.ink ? ' display="none"' : ''} opacity="${f1(k * 1.4) / 10}"/>`;
    }).join('');
  const jump = o.jumpLayers || layered(o.act);
  const props = loose(jump && !layered(o.act) ? { ...o, act: 'chestBump', time: 0, still: false } : o)
    .map(([x, y, a, on, size]) => acorn([x, y], a, on && o.crop === 'full', o.ink, f1(size * 100) / 100)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" data-drawing="squirrels/${o.family}/${o.who}/${o.crop}${jump ? '/bump' : ''}${o.working ? '/' + o.working : ''}${o.construction ? '/construction' : ''}${o.ink ? '/ink' : ''}">${shadow}${props}${who.map((w) => actor(w, pose[w], o)).join('')}</svg>`;
}
