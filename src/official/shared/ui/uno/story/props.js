import { mix, smooth, S } from './figure.js';
const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
// neck planes between collar and jaw, for a lifted nose. Sits under the strap, in collar coordinates.
export const throat =
  P('M150 440C158 380 150 330 170 250L470 240C452 320 452 380 456 440Q300 560 150 440Z', '#262228') +
  P('M150 440C158 390 152 340 172 290C196 350 198 430 226 520Q176 480 150 440Z', '#3d383f') +
  P('M456 420C452 370 452 310 470 260C430 300 396 380 372 530Q430 480 456 420Z', '#171315') +
  P(
    'M250 300C240 360 222 400 214 452L230 484L238 476Q246 520 268 547L300 556L340 548L334 534L348 522L330 505C344 450 330 370 322 310Q286 330 250 300Z',
    '#ead4b9',
  ) +
  P('M250 300C246 340 236 372 230 400Q286 420 336 388C334 360 326 334 322 310Q286 330 250 300Z', '#a98c75');
// tongue hanging over the lip. out 0..1, sway in units
export const lap = (turn, out, sway = 0) => {
  const u = smooth(turn),
    y = out,
    A = (x, k) => x + sway * k;
  const at = (a, b) => mix(a, b, u);
  const d = at(
    `M-34 176C-14 150 60 150 76 172C82 ${200 + 30 * y} ${A(78, 0.6)} ${220 + 70 * y} ${A(62, 1)} ${232 + 92 * y}Q${A(24, 1)} ${262 + 104 * y} ${A(-10, 1)} ${234 + 92 * y}C${A(-34, 0.6)} ${220 + 66 * y} -38 ${200 + 30 * y} -34 176Z`,
    `M-172 196C-150 170-92 168-70 188C-64 ${212 + 30 * y} ${A(-66, 0.6)} ${230 + 66 * y} ${A(-80, 1)} ${244 + 84 * y}Q${A(-116, 1)} ${268 + 98 * y} ${A(-146, 1)} ${246 + 86 * y}C${A(-168, 0.6)} ${232 + 64 * y} -176 ${214 + 30 * y} -172 196Z`,
  );
  const c = at(
    `M22 170Q26 ${210 + 40 * y} ${A(24, 0.8)} ${226 + 70 * y}`,
    `M-122 186Q-118 ${218 + 40 * y} ${A(-116, 0.8)} ${236 + 64 * y}`,
  );
  return (
    `<g id="uno-lap" opacity="${smooth(out * 5)}">` +
    P(d, '#f08d78', 'stroke="#431f1f" stroke-width="7"') +
    `<path d="${c}" fill="none" stroke="#b5574a" stroke-width="7"/></g>`
  );
};
