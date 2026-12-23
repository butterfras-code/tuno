import { animated, tugName, tugPose } from '../../../official/shared/ui/tug-pose.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import { el } from '../../../shared/ui/components.ts';
import { control } from './preset-picker.ts';

export const stops = [5, 8, 12, 15, 22];
type Point = { x: number; y: number };

// The knotted throat of the loop is 28 units left of the pivot.
// Only the loop rotates. The range stays upright on the rubber grip.
function ropeGrip(handle: HTMLButtonElement) {
  const grip = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  grip.setAttribute('viewBox', '-40 -38 80 76');
  grip.setAttribute('aria-hidden', 'true');
  const loop = 'M-28 0 C-16 -8 -11 -28 9 -28 Q21 -28 21 -16 V16 Q21 28 9 28 C-11 28 -16 8 -28 0';
  grip.innerHTML = `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="${loop}" stroke="#55301e" stroke-width="15"/>
    <path d="${loop}" stroke="#bf6329" stroke-width="11"/>
    <path d="${loop}" stroke="#ffbf5d" stroke-width="8"/>
    <path d="${loop}" stroke="#8d481e" stroke-width="9" stroke-dasharray="2 6"/>
    <path d="${loop}" stroke="#ffe2a1" stroke-width="5" stroke-dasharray="3 5" stroke-dashoffset="-2"/>
    <g stroke="#572f1a" stroke-width="2.5" fill="#df8031">
      <path d="M-37 -7 Q-34 -14 -24 -10 L-19 6 Q-19 14 -30 11Z"/>
      <path d="M-30 -9 Q-23 -15 -19 -9 L-15 6 Q-15 13 -23 10Z"/>
      <path d="M-35 3 Q-38 10 -30 12 L-16 -3 Q-15 -12 -23 -10Z" fill="#ffc35c"/>
    </g>
    <path d="M-33 -6 L-31 -2 M-29 6 L-21 -4 M-21 4 L-20 7" stroke="#ffe7a5" stroke-width="3"/>
    <path d="M-3 -22 Q-5 -30 4 -31 H25 Q34 -31 32 -21 Q29 0 32 21 Q34 31 25 31 H4 Q-5 30 -3 22 Q0 0 -3 -22Z"
          fill="var(--color-accent)" stroke="#362b21" stroke-width="3"/>
    <path d="M0 -22 Q0 -28 6 -28 H25 M2 -18 H27 M2 18 H27" stroke="white" stroke-opacity=".4" stroke-width="3"/>
    <path d="M2 -14 H27 M2 22 H27 M5 27 H23 Q29 27 28 21" stroke="#14140b" stroke-opacity=".32" stroke-width="3"/>
  </g><text x="14" y="1" text-anchor="middle" dominant-baseline="central" fill="var(--color-on-accent)"></text>`;
  handle.append(grip);
  return { grip, loop: grip.querySelector('g')!, label: grip.querySelector('text')! };
}
export function tugScene(resize: (n: number) => void) {
  const yard = el('div', 'tug-yard'),
    handle = control('', () => {}),
    marks = el('div', 'tug-marks');
  handle.classList.add('tug-handle');
  const { grip, loop, label } = ropeGrip(handle);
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
  const buddy = el('button', 'tug-buddy');
  buddy.type = 'button';
  yard.append(backdrop, svg, buddy, marks, handle);
  const pose = tugPose(defs, body, head);
  const palette = ['#f36073', '#ff9746', '#ffd962', '#57cb8a', '#48bcec', '#9874e8'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spectrum = group('tug-spectrum');
  const glow = document.createElementNS(ns, 'filter');
  glow.id = 'tug-glow-' + crypto.randomUUID();
  // A taut, horizontal rope has no bounding-box height. Use yard coordinates.
  glow.setAttribute('filterUnits', 'userSpaceOnUse');
  glow.innerHTML = `<feGaussianBlur stdDeviation="4"/>
    <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>`;
  defs.append(glow);
  spectrum.setAttribute('filter', `url(#${glow.id})`);
  const paths = Array.from({ length: 3 + palette.length }, () => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('fill', 'none');
    rope.append(p);
    return p;
  });
  const [outline, core, shade, ...rainbow] = paths;
  outline!.setAttribute('stroke', '#56331e');
  core!.setAttribute('stroke', '#ce732e');
  shade!.setAttribute('stroke', '#ffcf73');
  rope.append(spectrum);
  rainbow.forEach((p, i) => {
    p.setAttribute('stroke', palette[i]!);
    p.setAttribute('stroke-linecap', 'butt');
    spectrum.append(p);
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
    gripScale = 1,
    react = 0,
    phase = 0,
    last = 0,
    frame = 0,
    lean = 0,
    x = 0,
    y = 0,
    visible = false,
    theme = '';
  let hand: Point | undefined, release: (Point & { time: number }) | undefined;
  let nextStop = 5;
  const at = (n: number) => w * 0.38 + ((w * 0.62 - Math.max(32, w * 0.07)) * (n - 3)) / (max - 3);
  const step = () => at(4) - at(3);

  for (const n of stops) {
    const mark = control(String(n), () => resize(Number(mark.textContent)));
    marks.append(mark);
  }
  buddy.onclick = () => {
    if (hand) return;
    if (nextStop > count) resize(nextStop);
    // A tap at the last stop still gets a playful response, without an undo entry.
    react = performance.now() + 2000;
    if (!frame) restart();
  };
  function paint(now: number) {
    frame = 0;
    if (!visible || document.hidden || !yard.isConnected) return;
    const motion = !reduced.matches;
    const energy = motion ? (hand ? 1 : Math.min(1, Math.max(0, (react - now) / 1050))) : 0;
    const dt = Math.min(0.06, (now - last) / 1000);
    if (motion && last && !hand && !release && now - last < (energy ? 24 : 55)) {
      frame = requestAnimationFrame(paint);
      return;
    }
    last = now;
    const layout = !x;
    const follow = motion && !layout ? 1 - Math.exp(-dt * 24) : 1;
    const homeX = at(count),
      homeY = h * 0.65 - (midi - 65) * 2;
    const radius = 41 * gripScale;
    const clampY = (value: number) => Math.max(radius, Math.min(h - radius - 1, value));
    const restingY = clampY(Math.max(homeY, (w <= 600 ? 42 : 50) + radius));
    // Track unrounded hand movement, including motion between two notes.
    // Allow pulls across the ruler, then settle below it on release.
    const clampX = (value: number) => Math.max(w - left + 50 * gripScale, Math.min(w - 41 * gripScale, value));
    if (hand) {
      x = clampX(hand.x);
      y = clampY(hand.y);
    } else if (release && motion) {
      const t = Math.max(0, now - release.time) / 1000;
      const spring = Math.exp(-10 * t) * (Math.cos(16 * t) + 0.625 * Math.sin(16 * t));
      x = clampX(homeX + (release.x - homeX) * spring);
      y = clampY(restingY + (release.y - restingY) * spring);
      if (t > 0.55) release = undefined;
    } else {
      x += (clampX(homeX) - x) * follow;
      y += (restingY - y) * follow;
    }
    const force = Math.max(0, Math.min(1, (x - at(3)) / (at(max) - at(3))));
    lean += (force - lean) * follow;
    if (motion) phase += dt * (3 + lean * 5 + energy * 6);
    // A small counter-pull moves the toy, never the range or its hit target.
    const counterPull = motion && animated ? Math.pow(Math.max(0, Math.sin(now * 0.0038)), 4) : 0;
    const play = motion && animated ? gripScale * (hand ? 0.45 : 1) : 0;
    const gripX = clampX(x - play * counterPull * 7);
    const gripY = clampY(y + play * (Math.sin(now * 0.0047) * 4 - counterPull * 3));
    handle.style.left = x + 'px';
    handle.style.top = y + 'px';
    grip.style.transform = `translate(${gripX - x}px,${gripY - y}px)`;
    const d = pose(motion ? now / 1000 : 0, lean, (gripY - top) / h, motion ? phase : 0, energy);
    if (layout) {
      // Fit the button to the mirrored character once per layout. The rope and
      // animated tail must not drag its keyboard focus ring around the yard.
      const boxes = [body, head].filter((layer) => layer.childElementCount).map((layer) => layer.getBBox());
      const minX = Math.min(...boxes.map((b) => b.x));
      const maxX = Math.max(...boxes.map((b) => b.x + b.width));
      const minY = Math.min(...boxes.map((b) => b.y));
      const maxY = Math.max(...boxes.map((b) => b.y + b.height));
      const pad = 6;
      // Reserve room for the full wag even when the initial pose has its tail down.
      const sweep = animated ? 95 * z : 0;
      buddy.style.inset = [top + minY * z - sweep, left + minX * z, h - top - maxY * z, w - left - maxX * z - sweep]
        .map((edge) => Math.max(0, edge - pad) + 'px')
        .join(' ');
    }
    // The character layer faces right through a mirror. The button is in screen space.
    const X = left + z * d.x,
      Y = top + z * d.y;
    const sag = Math.min((1 - lean) * (23 - energy * 16), Math.max(0, gripX - (w - X) - 28 * gripScale) * 0.22);
    const angle = Math.max(-0.55, Math.min(0.55, Math.atan2(gripY - Y - 2 * sag, gripX - (w - X))));
    loop.setAttribute('transform', `rotate(${(angle * 180) / Math.PI})`);
    label.setAttribute('transform', `translate(${14 * (Math.cos(angle) - 1)} ${14 * Math.sin(angle)})`);
    const knotX = w - gripX + 28 * gripScale * Math.cos(angle),
      knotY = gripY - 28 * gripScale * Math.sin(angle);
    const path = `M${knotX} ${knotY} Q${(knotX + X) / 2} ${(knotY + Y) / 2 + sag} ${X} ${Y}`;
    for (const p of paths) p.setAttribute('d', path);
    const a = w < 500 ? 9 : 14,
      steps = Math.max(2, Math.round(Math.hypot(X - knotX, Y - knotY) / (0.84 * a)));
    for (let i = 1; i < steps; i++) {
      let twist = twists.children[i - 1];
      if (!twist) {
        twist = group('twist');
        twist.innerHTML =
          '<path d="M-5 5Q-5 0 4-5" stroke="#5d301c" stroke-width="3"/><path d="M0 5Q1 0 8-4" stroke="white" stroke-width="2.7"/>';
        twists.append(twist);
      }
      const u = i / steps,
        angle = (Math.atan2(Y - knotY + 2 * sag * (1 - 2 * u), X - knotX) * 180) / Math.PI;
      twist.setAttribute(
        'transform',
        `translate(${knotX + (X - knotX) * u} ${knotY + (Y - knotY) * u + 2 * sag * u * (1 - u)}) rotate(${angle}) scale(${a / 14})`,
      );
    }
    while (twists.children.length >= steps) twists.lastElementChild!.remove();
    if (
      motion &&
      (animated || hand || release || energy || Math.abs(x - clampX(homeX)) > 0.1 || Math.abs(y - restingY) > 0.1)
    )
      frame = requestAnimationFrame(paint);
  }
  function restart() {
    cancelAnimationFrame(frame);
    last = 0;
    paint(performance.now());
  }
  function stop() {
    visible = false;
    hand = release = undefined;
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
      gripScale = handle.offsetWidth / 80;
      release = undefined;
      z = Math.min((w * 0.32) / 774, (w * 0.38 - 3 - 50 * gripScale) / 772, (h - 42) / 510);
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
      // The path starts at the knot. Advance one full palette toward the hand per cycle.
      spectrum.setAttribute('stroke-dasharray', `${a} ${a * (palette.length - 1)}`);
      spectrum.style.setProperty('--cycle', a * palette.length + 'px');
      rainbow.forEach((p, i) => p.style.setProperty('--start', -a * i + 'px'));
    }
    if (!visible) {
      visible = true;
      document.addEventListener('visibilitychange', restart);
      reduced.addEventListener('change', restart);
    }
    if (n !== count || pitch !== midi || drag !== !!hand || color !== yard.classList.contains('edited'))
      react = performance.now() + 1350;
    count = n;
    midi = pitch;
    if (hand && !drag && !reduced.matches) release = { x, y, time: performance.now() };
    if (drag || reduced.matches) release = undefined;
    hand = drag ? (hand ?? { x, y }) : undefined;
    max = n > 22 ? limit : 22;
    const ruler = max === 22 ? stops : stops.map((_, i) => 5 + Math.round((i * (max - 5)) / 4));
    nextStop = Math.min(limit, ruler.find((value) => value > count) ?? count);
    buddy.title = nextStop > count ? 'Try a wider range' : 'Tug with ' + tugName;
    buddy.setAttribute(
      'aria-label',
      nextStop > count ? `${tugName}, try a wider range of ${nextStop} notes` : `${tugName}, tug at the last stop`,
    );
    yard.classList.toggle('edited', color);
    label.textContent = String(n);
    handle.setAttribute('aria-label', `Tug range, ${n} notes. Left and right change size, up and down transpose.`);
    Array.from(marks.children).forEach((b, i) => {
      const value = ruler[i]!;
      b.textContent = String(value);
      (b as HTMLElement).style.left = at(value) + 'px';
      b.setAttribute('aria-pressed', String(value === n));
    });
    if (!frame || reduced.matches) restart();
  }
  function pull(point: Point) {
    hand = point;
    if (!frame || reduced.matches) restart();
  }
  return { yard, handle, update, step, stop, pull, position: () => ({ x, y }) };
}
