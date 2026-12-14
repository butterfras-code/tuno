import { group } from '../../shared/ui/dog-artwork.ts';
import type { Friend, welcome } from '../shared/ui/buddies.ts';

// Local origin behind the pelvis. The broad root stays under the seated body
// throughout the sweep. Keep the highlight and underside on the same joint.
const tails = {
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
    outline: 'M0 -9 C48 -13 62 15 100 7 C119 3 127 -5 130 -15 Q132 -20 134 -14 C139 11 110 25 79 21 C51 18 29 7 0 8Z',
    shadow: 'M16 0 C64 4 109 45 132 -8 C127 23 93 24 66 17 Q35 7 16 7Z',
    light: 'M52 4 Q95 21 121 0 Q102 24 52 4Z',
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
  parts.get('tail')?.remove();
  drawing.root.prepend(joint);

  function pose(playing: boolean, mode: 'bounce'|'sides'|'edges', fraction: number, swing: number) {
    const sides = playing && mode === 'sides';
    const lift = sides ? 1 - Math.abs(swing) : Math.sin(Math.PI * fraction) ** 2;
    // At the side change the tip passes behind the spine before mirroring.
    const hip = (classic ? 42 : 24) * (sides ? Math.abs(swing) : 1);
    const angle = !playing || mode === 'edges' ? -14
      : shape.down - lift * (sides ? shape.down + 90 : 54);
    joint.setAttribute('transform',`translate(160 ${classic ? 230 : 222}) scale(${sides && swing > 0 ? -1 : 1} 1) rotate(${angle} ${hip} 0)`);
  }
  pose(false,'bounce',0,0);
  return pose;
}
