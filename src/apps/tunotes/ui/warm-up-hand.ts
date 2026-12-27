import { fingerLayout, type HandChart } from '../../../shared/input/fingering-layout.ts';

const ns = 'http://www.w3.org/2000/svg';
/** One pad step. The middle of the pad row sits at y = 0. */
const step = 84;
/** Fingers 1 to 4, from the index finger. Knuckles follow the arc of a relaxed hand. */
const knuckles = [104, 98, 101, 112];

/**
 * A plain diagram of the playing hand under the pads, palm down, so a student can see which finger goes where.
 * It is decoration for sighted students. The pad numbers and the words beside it carry the same information,
 * and the warm-up works without it.
 */
export function warmUpHand(chart: HandChart, direction: number) {
  const node = document.createElementNS(ns, 'svg');
  node.classList.add('warm-up-hand'); node.setAttribute('aria-hidden', 'true');
  node.setAttribute('viewBox', `${-3 * step} -34 ${6 * step} 214`);
  const fingers = new Map<string, SVGElement>();
  const draw = (d: string, name: string) => {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d); path.setAttribute('class', name); node.append(path); return path;
  };
  const { points } = fingerLayout(chart.fingers.length, chart.thumb);
  const pads = chart.fingers.map((finger, i) => ({ label: finger.label, thumb: i === chart.thumb?.index, x: points[i]!.along * step * direction }));
  const used = pads.filter(pad => !pad.thumb), last = used.at(-1)!;
  // A three-valve hand rests its little finger beside the last valve.
  const tips = [0, 1, 2, 3].map(i => used[i] ? { x: used[i].x, y: 4 } : { x: last.x + .65 * step * direction, y: 44 });
  const middle = (tips[0]!.x + tips[3]!.x) / 2;
  const palm = tips.map((tip, i) => ({ x: middle + (tip.x - middle) * .62, y: knuckles[i]! }));
  const thumbSide = chart.hand === 'left' ? 1 : -1;
  const thumbPad = pads.find(pad => pad.thumb);
  const thumbTip = thumbPad ? { x: thumbPad.x, y: step } : { x: tips[0]!.x + 58 * thumbSide, y: 96 };
  const wrist = 260;
  const shapes = {
    palm: `M ${palm.map(point => `${point.x} ${point.y}`).join(' L ')} L ${palm[3]!.x + 6 * thumbSide} ${wrist} L ${palm[0]!.x} ${wrist} Z`,
    thumb: `M ${palm[0]!.x + 6 * thumbSide} 200 Q ${palm[0]!.x + 54 * thumbSide} 170 ${thumbTip.x} ${thumbTip.y}`,
  };
  for (const layer of ['ink', 'skin']) {
    draw(shapes.palm, `hand-palm hand-${layer}`);
    const thumb = draw(shapes.thumb, `hand-thumb hand-${layer}`);
    if (thumbPad && layer === 'skin') fingers.set(thumbPad.label, thumb);
    tips.forEach((tip, i) => {
      const line = draw(`M ${tip.x} ${tip.y} L ${palm[i]!.x} ${palm[i]!.y + 24}`, `hand-finger hand-${layer}`);
      if (layer === 'skin' && used[i]) fingers.set(used[i].label, line);
    });
  }
  return { node, light(on: (label: string) => boolean) { for (const [label, finger] of fingers) finger.classList.toggle('is-on', on(label)); } };
}
