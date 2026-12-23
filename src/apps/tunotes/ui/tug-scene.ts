import { tugName, tugPose } from '../../../official/shared/ui/tug-pose.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';

export function tugScene(yard: HTMLElement, handle: HTMLButtonElement) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const background = document.createElement('canvas');
  background.setAttribute('aria-hidden', 'true');
  svg.setAttribute('aria-label', tugName + ' pulling the rope');
  svg.setAttribute('role', 'img');
  const defs = document.createElementNS(ns, 'defs'),
    body = group('body'),
    head = group('head');
  const rope = group('rope');
  for (const [width, color] of [
    [15, '#60391e'],
    [11, '#ffbe54'],
    [9, '#ae5725'],
  ] as const) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', String(width));
    path.setAttribute('fill', 'none');
    if (width === 9) path.setAttribute('stroke-dasharray', '3 7');
    rope.append(path);
  }
  svg.append(defs, body, rope, head);
  yard.prepend(background, svg);
  const prefix = 'pose-' + crypto.randomUUID() + '-';
  let previous = '',
    backdrop = '';
  return (count: number, midi: number, active: boolean, edited: boolean) => {
    const w = yard.clientWidth,
      h = yard.clientHeight;
    if (!w || !h) return;
    const tension = Math.min(1, Math.max(0, (count - 3) / 19));
    const y = Math.min(0.75, Math.max(0.25, 0.54 - (midi - 65) * 0.02)) * h;
    const x = Math.max(26, w * (0.61 - 0.53 * tension));
    handle.style.left = w - x + 'px';
    handle.style.top = y + 'px';
    const z = Math.min((w * 0.33) / 774, (h * 0.87) / 520),
      left = w - z * 772 - 4,
      top = h * 0.91 - z * 290;
    const moving = active && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cache = [w, h, x, y, moving, edited, document.documentElement.dataset.theme].join('/');
    if (cache === previous) return;
    previous = cache;
    const theme = [w, h, document.documentElement.dataset.theme].join('/');
    if (theme !== backdrop) {
      backdrop = theme;
      const landscape = document.querySelector<HTMLCanvasElement>('body>canvas.landscape');
      if (landscape && landscape.clientWidth && landscape.width) {
        background.width = w * 2;
        background.height = h * 2;
        background
          .getContext('2d')
          ?.drawImage(
            landscape,
            0,
            landscape.height * 0.53,
            landscape.width,
            landscape.height * 0.47,
            0,
            0,
            w * 2,
            h * 2,
          );
      } else background.width = w;
    }
    const pose = tugPose(prefix, tension, (y - top) / h, moving);
    if (!defs.childNodes.length) defs.innerHTML = pose.defs;
    for (const layer of [body, head]) layer.setAttribute('transform', `translate(${left} ${top}) scale(${z})`);
    body.innerHTML = pose.body;
    head.innerHTML = pose.head;
    const jawX = left + pose.x * z,
      jawY = top + pose.y * z;
    const sag = (1 - tension) * (moving ? 6 : 24);
    for (const path of rope.children)
      path.setAttribute('d', `M${x} ${y} Q${(x + jawX) / 2} ${(y + jawY) / 2 + sag} ${jawX} ${jawY}`);
    rope.lastElementChild!.setAttribute('stroke', edited ? '#8150bc' : '#ae5725');
    rope.children[1]!.setAttribute('stroke', edited ? '#60dbc3' : '#ffbe54');
  };
}
