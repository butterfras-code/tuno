import { group } from '../../shared/ui/dog-artwork.ts';
import type { Friend, welcome } from '../shared/ui/buddies.ts';

// Local origin behind the pelvis. The broad root stays under the seated body
// throughout the sweep. Keep the highlight and underside on the same joint.
const tails = {
  Ollie: {
    outline: 'M0 -13C50 -16 109 28 122 -15C126 -34 106 -34 107 -47C109 -70 156 -48 149 -12C139 49 59 14 0 13Z',
    shadow: 'M7 4Q118 33 143 3Q124 33 66 20L7 11Z',
    light: 'M20 -8Q70 -3 99 3Q72 4 20 -8Z',
    down: 14,
  },
  Percy: {
    outline: 'M0 -14 C55 -13 75 27 139 5 C146 3 147 9 141 14 C100 47 49 16 0 13Z',
    shadow: 'M12 2 C68 7 89 37 140 12 C100 44 54 14 12 12Z',
    light: 'M44 -3 Q90 16 129 9 Q97 22 44 -3Z',
    down: 10,
  },
  Trooper: {
    outline: 'M0 -12 C54 -9 102 31 137 -16 C141 -21 144 -17 142 -11 C121 48 51 17 0 11Z',
    shadow: 'M15 2 C69 12 113 39 140 -11 C118 42 61 17 15 10Z',
    light: 'M50 0 Q100 17 124 -1 Q103 22 50 0Z',
    down: 20,
  },
  Daisy: {
    outline: 'M0 -9 C36 -12 50 13 78 6 Q98 1 101 -14 C102 -19 105 -18 106 -13 C110 10 87 24 61 19 C39 15 22 7 0 8Z',
    shadow: 'M16 0 C48 4 85 38 104 -8 C99 21 76 22 52 16 Q30 7 16 7Z',
    light: 'M39 3 Q74 17 96 -2 Q80 20 39 3Z',
    down: 20,
  },
};

export function buddyTail(id: Friend, classic: boolean, drawing: ReturnType<typeof welcome>) {
  const { part, parts } = drawing;
  const shape = tails[id];
  const source = classic ? part('tail') : part('haunches');
  const ink = source.querySelector('path')!;
  const coat = classic ? ink.getAttribute('fill') : `url(#${part('coat').id})`;
  const joint = group('buddy-tail');
  joint.setAttribute('stroke-linejoin','round');
  joint.innerHTML = `<path d="${shape.outline}" fill="${coat}" stroke="${ink.getAttribute('stroke')}" stroke-width="${classic ? 3.4 : 2.2}"/>`;
  if (!classic) {
    joint.insertAdjacentHTML('beforeend', `
      <path d="${shape.shadow}" fill="url(#${part('fold').id})"/>
      <path d="${shape.light}" fill="#fff4dc" opacity=".2"/>`);
  }
  if (id==='Ollie') {
    joint.insertAdjacentHTML('beforeend',
      '<path fill="#563120" d="M109 -45Q111 -59 132 -46Q123 -40 122 -28Q109 -38 109 -45Z M122 -7Q135 0 147 -12L142 2Q130 10 116 0Z M93 5L91 21L77 20L80 3Z M49 -4L45 15L33 13L36 -7Z"/>');
  }
  if (id==='Daisy') {
    joint.insertAdjacentHTML('beforeend',
      '<path class="white-tip" fill="#fffaf0" d="M95 -1Q100 -5 103 -15Q108 -5 101 7L98 3L96 5Z"/>');
  }
  parts.get('tail')?.remove();
  drawing.root.prepend(joint);

  function pose(playing: boolean, mode: 'bounce'|'sides'|'edges', fraction: number, swing: number) {
    const sides = playing && mode === 'sides';
    const lift = sides ? 1 - Math.abs(swing) : Math.sin(Math.PI * fraction) ** 2;
    // At the side change the tip passes behind the spine before mirroring.
    const hip = (classic ? 42 : 24) * (sides ? Math.abs(swing) : 1);
    const angle = !playing || mode === 'edges' ? -14
      : shape.down - lift * (sides ? shape.down + 90 : 54);
    // Ollie's curled tip reaches past the cheek at the crossover. Foreshorten
    // the tail behind the torso, keeping the full silhouette on each beat.
    const reach = id === 'Ollie' && sides ? 1 - .6 * lift ** 2 : 1;
    joint.setAttribute('transform',`translate(160 ${classic ? 230 : 222}) scale(${sides && swing > 0 ? -reach : reach} ${reach}) rotate(${angle} ${hip} 0)`);
  }
  pose(false,'bounce',0,0);
  return pose;
}
