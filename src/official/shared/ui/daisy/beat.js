// UnoMet with Daisy. The sound owns the time: fraction 0 is the beat, index counts beats.
// She carries her tail like a dingo, up in a sickle. Bounce brings it down on the floor with each beat. Sides swings it like a
// pendulum, from straight up to out behind her, and it arrives at each side on the beat.
import { full } from '../storybook/napper.js';
import { bendy } from '../uno/story/tail.js';
import { C, INK, P, S, clip, ease, f1, mix } from './ink.js';
import { daisy } from './figure.js';
import { limb, outline } from './run.js';

export const BOX = '-330 -10 1440 1440';
const ROOT = [604, 1206],
  N = 9,
  FLOOR = 1316;
// The figure is drawn facing right and turned round, so her tail is handed over the same way.
const turned = ([x, y, c]) => [995 - x, y - 571, c];
function sickle(spine) {
  const tail = limb(Array.from({ length: N + 1 }, (_, i) => turned(spine(i / N))), [74, 72, 66, 58, 48, 34, 10], 30),
    d = outline(tail),
    n = tail.c.length - 1,
    cut = Math.round(n * 0.8);
  const low = tail.L.map((p, i) => [mix(p[0], tail.R[i][0], 0.38), mix(p[1], tail.R[i][1], 0.38)]);
  const tip = [...tail.L.slice(cut), ...tail.R.slice(cut).reverse()].map((p, i, all) => (i === 0 || i === all.length - 1 ? [...p, 1] : p));
  return (
    '<g id="daisy-beat-tail">' + P(d, INK, `stroke="${INK}" stroke-width="13"`) + P(d, C.coat) + clip('beat-tail', d, S([...tail.L, ...low.reverse()], C.shade) + S(tip, C.white)) + '</g>'
  );
}
export function beat({ playing = false, still = false, index = 0, fraction = 0, mode = 'bounce', accent = 0, tap = 0, look = 0, dial = 0, blink = 0 } = {}) {
  const wag = playing && mode !== 'edges',
    f = ((fraction % 1) + 1) % 1;
  // 0 on the beat, 1 between beats. A little hang at the top, a quicker fall.
  const lift = (x) => ((1 - Math.cos(2 * Math.PI * x)) / 2) ** 0.8,
    swing = (delay) => {
      const c = Math.cos(Math.PI * ((((index % 2) + 2) % 2) + f - delay));
      return Math.sign(c) * Math.abs(c) ** 0.8;
    };
  const sides = wag && mode === 'sides';
  // The root leads and the tip arrives with the sound.
  const angle = (s) => {
    if (sides) return -44 + 34 * swing(0.1 * (1 - s)) - 16 * s;
    const u = wag ? lift(f + 0.08 * (1 - s)) : 0.62;
    return (1 - u) * (24 * (1 - ease(s / 0.6)) - 4 * s) - u * (34 + 62 * s);
  };
  const spine = bendy(...ROOT, 440, angle),
    tip = spine(1),
    near = Math.max(0, 1 - (FLOOR - 40 - tip[1]) / 200);
  const nod = playing && !still ? Math.exp(-f * 5) * Math.sin(Math.min(1, f * 3) * Math.PI) : 0,
    hold = ease(look),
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
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" data-drawing="daisy/beat" viewBox="${BOX}" role="img"><title>Daisy keeping the beat with her tail</title><g stroke-linejoin="round" stroke-linecap="round">` +
    `<ellipse cx="${f1(spine(0.7)[0])}" cy="${FLOOR + 6}" rx="${f1(180 - 40 * (1 - near))}" ry="18" fill="${INK}" opacity="${(0.18 * near).toFixed(2)}"/>` +
    daisy(pose, { left: true, tail: '<g/>', behind: sickle(spine) }) +
    puff +
    '</g></svg>'
  );
}
