import { rig } from './index.js';
import { present } from './motion.js';
import { group } from '../../../../shared/ui/dog-artwork.ts';

// A wider sweep for the musical instrument. The rotation origin is buried
// in the pelvis, the tip folds behind the ribs before changing sides.
export function beatUno(flat) {
  // Slight turn toward the player. Dragging shifts the gaze back toward the dial.
  const facing = flat ? 1 : 2 / 3;
  const gaze = 6 * facing * (1 - facing);
  const pose = { ...present, front: facing, gaze, smile: flat ? 0.45 : 0 };
  const { root, head, part, tail, draw } = rig(
    flat,
    false,
    pose,
    flat ? '-30 -12 516 516' : '466 424 562 562',
  );
  const nod = group('uno-head'),
    mirror = group('uno-tail-side'),
    pulse = group('uno-tail');
  const x = flat ? 228 : 747,
    y = flat ? 381 : 851;
  head.replaceWith(nod);
  nod.append(head);
  nod.style.transformOrigin = flat ? '214px 196px' : '729px 627px';
  nod.style.transition = 'none';
  const partId = part('ivory').id;
  tail.replaceWith(mirror);
  mirror.append(pulse);
  mirror.style.transformOrigin = pulse.style.transformOrigin = x + 'px ' + y + 'px';
  const fill = flat ? '#34333e' : tail.querySelector('path').getAttribute('fill');
  const coat = group('beat-brush');
  coat.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + (flat ? 0.94 : 1) + ')');
  coat.innerHTML =
    '<path d="M0 -17 C75 -6 146 -25 205 -71 Q229 -85 219 -59 C182 6 78 40 0 18Z" fill="' +
    fill +
    '" stroke="#19151c" stroke-width="' +
    (flat ? 5.4 : 4) +
    '"/>' +
    '<path d="M95 -13 Q160 -26 208 -68 Q176 -30 95 -13" fill="' +
    (flat ? '#504e5c' : '#605157') +
    '"/>' +
    '<path d="M192 -55 Q198 -61 204 -61 L202 -53 195 -47Z" fill="#fae5c7"/>';
  coat.lastElementChild.id = partId;
  pulse.append(coat);
  const ears = [part('far-ear'), part(flat ? 'near-ear' : 'ear')],
    brows = [part('far-brow'), part('near-brow')];
  let last = 0,
    angle = 0;
  function accent(amount) {
    if (last === amount) return;
    last = amount;
    for (const brow of brows) brow.style.translate = amount ? '0 ' + -4 * amount + 'px' : '';
    for (const ear of ears) ear.style.translate = amount ? '0 ' + 4 * amount + 'px' : '';
  }
  function look(active, offset = 0) {
    const a = active ? offset : 0;
    if (angle === a && active === (pose.front !== facing)) return;
    angle = a;
    Object.assign(pose, {
      front: active ? (flat ? 0.54 : facing - 0.2) : facing,
      yaw: flat && active ? -0.28 : 0,
      angle: active ? 4 : 0,
      gaze: active ? gaze - 3 : gaze,
      gy: -a * 0.11,
    });
    draw(pose);
  }
  return {
    root,
    nod,
    look,
    accent,
    pulse(angle, playing, index, mode, fraction) {
      const sides = mode === 'sides' && playing;
      const swing = Math.cos(Math.PI * (((index ?? 0) % 2) + fraction));
      const degrees =
        !playing || mode === 'edges' ? 0 : sides ? -72 + 72 * Math.abs(swing) : -36 + (60 * angle) / 25;
      const turn = 'rotate(' + degrees + 'deg)',
        flip = sides && swing > 0 ? 'scaleX(-1)' : '';
      if (mirror.style.transform !== flip) mirror.style.transform = flip;
      if (pulse.style.transform !== turn) pulse.style.transform = turn;
    },
    reset() {
      accent(0);
      look(false);
      mirror.style.transform = pulse.style.transform = '';
    },
  };
}
