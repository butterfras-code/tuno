import type { Buddy } from '../../theme/buddy.ts';
import resting from './pip.svg';
import type { BuddySeat, NoteReward, UnoPose } from '../../ui/uno-pose.ts';

export const hasFigure = (_id: Buddy) => false;
export function restPortrait(_id: Buddy) { return resting; }

// Keep the score-to-reward anchor in the same coordinate space as notes-uno.
export function animatedUno(_prefix = '', _personal = true, _fixed?: Buddy, _scene?: 'practice'|'tuner'|'guard'|'board') {
  const node = document.createElement('div');
  node.className = 'uno uno-animated pitch-dog';
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = `<svg viewBox="389 317 520 520">
    <g class="face">
      <circle cx="649" cy="577" r="214" fill="#5ccbc1" stroke="#133951" stroke-width="20"/>
      <path stroke="#133951" stroke-width="32" stroke-linecap="round" d="M560 490v22m178-22v22"/>
      <path class="grin" stroke="#133951" stroke-width="30" fill="none" d="M553 632q96 98 192 0"/>
      <g class="treat"><g><path fill="#ffc45c" stroke="#133951" stroke-width="12" d="M649 540l32 60 68 10-50 48 12 69-62-32-62 32 12-69-50-48 68-10z"/></g></g>
    </g>
  </svg><img alt="">`;
  node.querySelector('img')!.src = resting;
  const svg = node.querySelector('svg')!;
  const head = svg.querySelector<SVGGElement>('.face')!;
  const face = head.querySelector('circle')!;
  const reward = head.querySelector<SVGGElement>('.treat')!;
  function pose(value: UnoPose, _instant = false, _reward?: NoteReward) {
    node.dataset.pose = value;
    face.setAttribute('fill', value === 'beg' ? '#ffc45c' : value === 'rest' ? '#b7ccdb' : '#5ccbc1');
    reward.style.display = value === 'catch' ? 'inline' : 'none';
  }
  pose('sleep');
  const seat: BuddySeat = { head: [.5, .5], ground: [.5, .92], rise: 0, awake: 1.05, asleep: .8 };
  return { node, head, tail: null as SVGGElement | null, svg, pose, seat, settle: (instant = false) => pose('sleep', instant),
    // No dedicated guard or petting act. Hosts use the ordinary feedback and drag paths.
    get guard(): { muzzle(): DOMPoint | null; bark(): void; leave(): number } | undefined { return undefined; },
    touch: (_point: { x: number; y: number } | null, _first = false) => false,
    lean(value: { cents: number; amount: number } | null) {
      head.style.transformOrigin = '649px 577px';
      head.style.rotate = `${value && node.dataset.pose !== 'sleep' ? value.cents * .4 * value.amount : 0}deg`;
    },
    specials: [] as readonly string[], performs: (_act: string) => false, live: true, lasts: 0, onRedraw(_listener: () => void) {}, mouth: () => new DOMPoint(649,585), dispose() {} };
}
