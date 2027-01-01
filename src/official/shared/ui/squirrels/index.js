// Steph and Carl: one buddy, two squirrels. `squirrels` returns a whole SVG for one moment.
import { FORM, PAINT } from './design.js';
import { head, marks } from './head.js';
import { GROUND, acorn, bones, parts, solve } from './body.js';
import { layered, loose, stage } from './acts.js';
import { add, clamp, f1, mix, rad, turn } from './ink.js';
export { durations } from './acts.js';
// The practice reward meets the two palms at their shared contact point.
export const prize = acorn([0, 0], 12, true, false, 1.45);
const defaults = {
  family: 'storybook',
  who: 'pair',
  crop: 'full',
  act: 'idle',
  time: 0,
  still: false,
  cents: 0,
  fraction: 0,
  accent: 0,
  index: 0,
  mode: 'bounce',
  tap: 0,
  look: 0,
  speaker: 'none',
  mood: '',
  headphones: false,
  construction: false,
  ink: false,
  prefix: 'squirrels-',
};
const PHONES = { steph: ['#a83c4b', '#d8737a'], carl: ['#355f63', '#5c8d8c'] };
// Black line on white paper. Everything a student might color is left open.
const PAPER = { ...Object.fromEntries(Object.keys(PAINT.carl).map((k) => [k, '#fff'])), ink: '#141414', nose: '#141414', brow: '#141414' };
const looking = (who, o) => {
  const flat = o.family === 'classic' || o.ink;
  return {
    helmet: o.working === 'crew',
    grip: o.working === 'drum' || (o.working === 'crew' && who === 'steph'),
    C: o.ink ? PAPER : PAINT[who],
    lines: o.ink ? 'stroke="#141414" stroke-width="3"' : '',
    id: o.prefix + who + '-',
    light: who === 'carl' ? -1 : 1,
    flat,
    W: flat ? 4.1 : 3.1,
    headphones: o.headphones,
    phones: o.ink ? ['#fff', '#fff'] : PHONES[who],
  };
};
/** Curl four fingers over the shaft. The palm and the thumb stay behind it. */
export function grip(who, [x, y], angle) {
  const c = PAINT[who];
  const digits = [-13.5, -4.5, 4.5, 13.5]
    .map((u, i) => {
      const v = [8, 12, 13, 8][i];
      return `<path d="M${u} -7q-2 ${v} 0 ${v + 4}"/>`;
    })
    .join('');
  return `<g data-part="grip" transform="translate(${x} ${y}) rotate(${angle})" fill="none" stroke-linecap="round">
    <g stroke="${c.ink}" stroke-width="15">${digits}</g><g stroke="${c.paw}" stroke-width="11">${digits}</g>
    <path d="M-9 -5v9M0 -6v13M9 -5v10" stroke="${c.ink}" stroke-width="2.4"/></g>`;
}
// Ease the camera up to the two faces together. The cheeks press together
// while the ears, eyes, brows and the little anticipatory nods stay independent.
function closeUp(who, p) {
  const f = p.focus,
    red = who === 'steph',
    way = red ? 1 : -1;
  const x = (red ? 337 : 658) - p.x;
  const y = (red ? 558 : 539) - GROUND - p.y + 0.48 * (p.head[1] + (red ? 291 : 310));
  return {
    at: [mix(p.head[0], x * way, f), mix(p.head[1], y, f)],
    scale: FORM[who].head * mix(1, 1.8, f),
    tilt: mix(p.tilt, (red ? 9 : 7) + p.tilt * 0.7, f),
  };
}
// Landmarks come from the same joints as the drawing.
function landmarks(who, pose, J) {
  const seen = marks(who, pose.face),
    framing = closeUp(who, pose),
    way = who === 'carl' ? -1 : 1,
    out = ([x, y]) => [f1(pose.x + x * way), f1(GROUND + pose.y + y)],
    onHead = ([x, y]) => out(add(framing.at, turn([x * framing.scale, y * framing.scale], rad(framing.tilt)))),
    palm = (s) => {
      const { elbow, wrist } = J.limb[s],
        a = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) + rad(pose[s].bend ?? 0);
      return out(add(wrist, [Math.cos(a), Math.sin(a)], 18 * FORM[who].paw));
    };
  return {
    mouth: onHead(seen.mouth),
    nose: onHead(seen.nose),
    crown: onHead(seen.crown),
    near: palm('near'),
    far: palm('far'),
    chest: out(J.C),
    hip: out(J.H),
    tail: out(J.root),
  };
}
function actor(who, pose, o) {
  const look = looking(who, o);
  const {
    at: [hx, hy],
    scale,
    tilt,
  } = closeUp(who, pose);
  const face =
    `<g data-part="head" transform="translate(${f1(hx)} ${f1(hy)}) rotate(${f1(tilt)}) scale(${f1(scale * 100) / 100})">` + head(who, pose.face, look) + '</g>';
  const group = `<g data-squirrel="${who}" transform="translate(${f1(pose.x)} ${f1(GROUND + pose.y)}) scale(${look.light} 1)">`;
  if (pose.focus === 1) {
    const skull = o.construction
      ? `<g data-part="construction"><circle data-anchor="skull" cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(94 * scale)}" fill="none" stroke="#0b6bd3" stroke-width="4"/></g>`
      : '';
    return group + face + skull + '</g>';
  }
  const b = parts(who, pose, look);
  // Only a front view exposes both shoulders and knees.
  const front = f1(clamp((pose.square - 0.42) * 2));
  return (
    group +
    `<g opacity="${f1(1 - pose.focus)}">` +
    b.tail +
    b.leg('far') +
    b.arm('far') +
    b.trunk +
    `<use href="#${look.id}leg-far" opacity="${front}"/>` +
    b.leg('near') +
    `<use href="#${look.id}arm-far" opacity="${front}"/>` +
    b.arm('near') +
    '</g>' +
    face +
    (o.construction ? bones(who, pose, FORM[who].head) : '') +
    '</g>'
  );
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
// A small lobed oak leaf with a bent stem, outlined for the coloring sheet too.
function leaf([x, y], angle, shown, ink, size, i) {
  const fill = ink ? '#fff' : ['#e7a439', '#bb6331', '#95ac4b'][i];
  return `<g data-part="leaf" display="${shown ? 'inline' : 'none'}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(angle)}) scale(${size})"
    stroke="${ink ? '#141414' : '#644729'}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path fill="${fill}" d="M0 20C-4 11 -24 11 -14 0Q-25 -16 -7 -11C-9 -33 10 -34 8 -12Q27 -19 15 -1C27 10 7 12 0 20Z"/>
    <path fill="none" d="M-5 28Q2 19 1 -17M1 1L-8 -5M1 6L11 1"/></g>`;
}
function draw(o, { pose, box }) {
  const who = cast(o),
    // A shadow stays on the ground and shrinks under a jump.
    huddle = pose[who[0]].focus === 1,
    shadow = huddle
      ? ''
      : who
          .map((w) => {
            const k = Math.max(0.45, 1 + pose[w].y / 400);
            return `<ellipse cx="${f1(pose[w].x)}" cy="${GROUND + 4}" rx="${f1((w === 'carl' ? 150 : 125) * k)}" ry="${f1(11 * k)}" fill="#3b2a2a"${o.ink ? ' display="none"' : ''} opacity="${f1(k * (1 - pose[w].focus) * 14) / 100}"/>`;
          })
          .join('');
  const jump = o.jumpLayers || layered(o.act);
  const prop = jump ? leaf : acorn;
  const props = huddle
    ? ''
    : loose(o)
        .map(([x, y, a, on, size], i) => prop([x, y], a, on && o.crop === 'full', o.ink, f1(size * 100) / 100, i))
        .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" data-drawing="squirrels/${o.family}/${o.who}/${o.crop}${huddle ? '/huddle' : ''}${jump ? '/bump' : ''}${o.working ? '/' + o.working : ''}${o.construction ? '/construction' : ''}${o.ink ? '/ink' : ''}">${shadow}${props}${who.map((w) => actor(w, pose[w], o)).join('')}</svg>`;
}

/** A still for the episode covers. Allow room around the portrait for tilted tails and paws. */
export function coverPortrait(who, options, expression) {
  const o = { ...defaults, ...options, who, crop: 'portrait' };
  const { pose, box } = stage(o);
  const [x, y, size] = box.split(' ').map(Number);
  const actor = pose[who];
  const portrait = { ...actor, face: { ...actor.face, ...expression } };
  return draw(o, { pose: { ...pose, [who]: portrait }, box: [x - size / 2, y - size / 2, size * 2, size * 2].join(' ') });
}
