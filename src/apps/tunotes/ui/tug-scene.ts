import { animated, tugName, tugPose } from '../../../official/shared/ui/tug-pose.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import { el } from '../../../shared/ui/components.ts';
import { control } from './preset-picker.ts';

export const stops = [5, 8, 12, 15, 22];
export function tugScene(resize: (n: number) => void) {
  const yard = el('div', 'tug-yard'),
    handle = control('', () => {}),
    marks = el('div', 'tug-marks');
  handle.classList.add('tug-handle', 'control--primary');
  handle.setAttribute('aria-label', 'Tug range. Left and right change size, up and down transpose.');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'),
    defs = document.createElementNS(ns, 'defs');
  const body = group('body'),
    head = group('head'),
    rope = group('rope');
  svg.append(defs, body, rope, head);
  svg.setAttribute('aria-label', tugName + ' pulling the rope');
  svg.setAttribute('role', 'img');
  const backdrop = el('canvas');
  backdrop.setAttribute('aria-hidden', 'true');
  yard.append(backdrop, svg, marks, handle);
  const pose = tugPose(defs, body, head);
  const palette = ['#f36073', '#ff9746', '#ffd962', '#57cb8a', '#48bcec', '#9874e8'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paths = Array.from({ length: 9 }, () => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('fill', 'none');
    rope.append(p);
    return p;
  });
  const [outline, core, shade, ...rainbow] = paths;
  outline!.setAttribute('stroke', '#56331e');
  core!.setAttribute('stroke', '#ce732e');
  shade!.setAttribute('stroke', '#ffcf73');
  rainbow.forEach((p, i) => {
    p.setAttribute('stroke', palette[i]!);
    p.setAttribute('stroke-linecap', 'butt');
  });
  const twists = group('braid');
  rope.append(twists);
  let w = 0,
    h = 0,
    z = 0,
    left = 0,
    top = 0,
    count = 5,
    max = 22,
    midi = 65,
    active = false,
    react = 0,
    phase = 0,
    last = 0,
    frame = 0,
    lean = 0,
    x = 0,
    y = 0,
    visible = false,
    theme = '';
  const at = (n: number) => w * 0.38 + ((w * 0.62 - Math.max(32, w * 0.07)) * (n - 3)) / (max - 3);
  const step = () => at(4) - at(3);

  for (const n of stops) {
    const mark = control(String(n), () => resize(Number(mark.textContent)));
    marks.append(mark);
  }
  function paint(now: number) {
    frame = 0;
    if (!visible || document.hidden || !yard.isConnected) return;
    const motion = !reduced.matches,
      energy = motion ? (active ? 1 : Math.min(1, Math.max(0, (react - now) / 1050))) : 0;
    const dt = Math.min(0.06, (now - last) / 1000);
    if (motion && last && now - last < (energy ? 24 : 55)) {
      frame = requestAnimationFrame(paint);
      return;
    }
    last = now;
    const f = motion && x ? 1 - Math.exp(-dt * (active ? 60 : 24)) : 1;
    lean += ((count - 3) / (max - 3) - lean) * f;
    x += (w - at(count) - x) * f;
    y += (Math.max(77, Math.min(h - 34, h * 0.63 - (midi - 65) * 2)) - y) * f;
    if (motion) phase += dt * (3 + lean * 5 + energy * 6);
    handle.style.left = w - x + 'px';
    handle.style.top = y + 'px';
    const d = pose(motion ? now / 1000 : 0, lean, (y - top) / h, motion ? phase : 0, energy);
    const X = left + z * d.x,
      Y = top + z * d.y,
      sag = (1 - lean) * (23 - energy * 16);
    const path = `M${x} ${y} Q${(x + X) / 2} ${(y + Y) / 2 + sag} ${X} ${Y}`;
    for (const p of paths) p.setAttribute('d', path);
    const a = w < 500 ? 9 : 14,
      steps = Math.max(2, Math.round(Math.hypot(X - x, Y - y) / (0.84 * a)));
    for (let i = 1; i < steps; i++) {
      let twist = twists.children[i - 1];
      if (!twist) {
        twist = group('twist');
        twist.innerHTML =
          '<path d="M-5 5Q-5 0 4-5" stroke="#5d301c" stroke-width="3"/><path d="M0 5Q1 0 8-4" stroke="white" stroke-width="2.7"/>';
        twists.append(twist);
      }
      const u = i / steps,
        angle = (Math.atan2(Y - y + 2 * sag * (1 - 2 * u), X - x) * 180) / Math.PI;
      twist.setAttribute(
        'transform',
        `translate(${x + (X - x) * u} ${y + (Y - y) * u + 2 * sag * u * (1 - u)}) rotate(${angle}) scale(${a / 14})`,
      );
    }
    while (twists.children.length >= steps) twists.lastElementChild!.remove();
    if (motion && (animated || energy || Math.abs(x - w + at(count)) > 0.1)) frame = requestAnimationFrame(paint);
  }
  function restart() {
    cancelAnimationFrame(frame);
    last = 0;
    paint(performance.now());
  }
  function stop() {
    visible = false;
    cancelAnimationFrame(frame);
    document.removeEventListener('visibilitychange', restart);
    reduced.removeEventListener('change', restart);
  }
  function update(n: number, pitch: number, drag: boolean, color: boolean, limit: number) {
    if (!yard.clientWidth || !yard.clientHeight) {
      stop();
      return;
    }
    const width = yard.clientWidth,
      height = yard.clientHeight;
    if (!visible || w !== width || h !== height || theme !== document.documentElement.dataset.theme) {
      theme = document.documentElement.dataset.theme ?? '';
      w = width;
      h = height;
      x = 0;
      z = Math.min((w * 0.32) / 774, (h - 42) / 510);
      left = w - z * 772 - 3;
      top = h * 0.94 - z * 290;
      for (const layer of [body, head]) layer.setAttribute('transform', `translate(${left} ${top}) scale(${z})`);
      const landscape = document.querySelector<HTMLCanvasElement>('body>canvas.landscape');
      backdrop.width = w * 2;
      backdrop.height = h * 2;
      if (landscape?.clientWidth && landscape.width)
        backdrop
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
      const a = w < 500 ? 9 : 14;
      paths.forEach((p, i) => p.setAttribute('stroke-width', String(i === 0 ? a + 4 : i === 2 ? a - 4 : a)));
      rainbow.forEach((p, i) => {
        p.setAttribute('stroke-dasharray', a + ' ' + a * 5);
        p.setAttribute('stroke-dashoffset', String(-a * i));
      });
    }
    if (!visible) {
      visible = true;
      document.addEventListener('visibilitychange', restart);
      reduced.addEventListener('change', restart);
    }
    if (n !== count || pitch !== midi || drag !== active || color !== yard.classList.contains('edited'))
      react = performance.now() + 1350;
    count = n;
    midi = pitch;
    active = drag;
    max = n > 22 ? limit : 22;
    const wideStops = stops.map((_, i) => 5 + Math.round((i * (max - 5)) / 4));
    yard.classList.toggle('edited', color);
    handle.textContent = String(n);
    Array.from(marks.children).forEach((b, i) => {
      const value = (max === 22 ? stops : wideStops)[i]!;
      b.textContent = String(value);
      (b as HTMLElement).style.left = at(value) + 'px';
      b.setAttribute('aria-pressed', String(value === n));
    });
    if (!frame || reduced.matches) restart();
  }
  return { yard, handle, update, step, stop };
}
