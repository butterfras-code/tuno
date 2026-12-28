import { animated, tugName, tugPose } from '../../../official/shared/ui/tug-pose.ts';
import { group } from '../../../shared/ui/dog-artwork.ts';
import { el } from '../../../shared/ui/components.ts';
import { control } from './preset-picker.ts';
import { stops } from '../domain/tug-range.ts';

export { stops };
type Point = { x: number; y: number };
/** Another screen can place the grip itself. Without a goal the scene follows the ruler. */
export interface TugGoal { readonly point: Point; readonly text: string; readonly label: string }

// The knotted throat of the loop is 28 units left of the pivot.
// Only the loop rotates. The numeral stays upright inside the braid.
function ropeGrip(handle: HTMLButtonElement) {
  const grip = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  grip.setAttribute('viewBox', '-40 -38 80 76');
  grip.setAttribute('aria-hidden', 'true');
  const strands = Array.from({ length: 20 }, (_, i) => `
    <g transform="rotate(${18 * i})">
      <path d="M-8 -22 Q-8 -34 4 -35 Q11 -35 9 -31 Q-1 -30 1 -22 Q-3 -19 -8 -22Z"
            fill="${i % 2 ? '#ee943b' : '#ffbf58'}" stroke="#8d481e" stroke-width="1.6"/>
      <path d="M-5 -27 Q-3 -33 4 -33" stroke="#ffe8ac" stroke-width="2.8"/>
    </g>`).join('');
  grip.innerHTML = `<g fill="none" stroke-linejoin="round" stroke-linecap="round">
    <circle r="35" fill="#87431c" stroke="#482819" stroke-width="4"/>
    ${strands}
    <path d="M-36 -7 Q-29 -12 -22 -9 L-20 8 Q-26 12 -36 8Z" fill="#c46527" stroke="#55301e" stroke-width="3"/>
    <path d="M-34 -6 L-31 7 M-28 -7 L-25 7" stroke="#ffcf73" stroke-width="4"/>
    <circle r="20" fill="var(--color-accent)" stroke="#482819" stroke-width="2.5"/>
    <path d="M-13 -11 A17 17 0 0 1 12 -12" stroke="white" stroke-opacity=".42" stroke-width="2"/>
    <path d="M-13 11 A17 17 0 0 0 13 11" stroke="black" stroke-opacity=".24" stroke-width="3"/>
  </g><text text-anchor="middle" dominant-baseline="central" fill="var(--color-on-accent)"></text>`;
  handle.append(grip);
  return { grip, loop: grip.querySelector('g')!, label: grip.querySelector('text')! };
}
// SVG references only need to be unique on this page, including on HTTP previews.
let nextGlowId = 0;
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
  const ground = document.createElementNS(ns, 'ellipse');
  ground.setAttribute('class', 'tug-shadow');
  svg.append(defs, ground, body, rope, head);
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
  glow.id = 'tug-glow-' + ++nextGlowId;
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
  let goal: TugGoal | undefined;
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
    const homeX = goal ? goal.point.x : at(count),
      homeY = h * 0.65 - (midi - 65) * 2;
    const radius = 41 * gripScale;
    const clampY = (value: number) => Math.max(radius, Math.min(h - radius - 1, value));
    const restingY = clampY(goal ? goal.point.y : Math.max(homeY, (w <= 600 ? 42 : 50) + radius));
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
    // Resize, dialog close and unmount can all stop the same scene.
    if (!visible) return;
    visible = false;
    hand = release = undefined;
    cancelAnimationFrame(frame);
    // update() schedules the first paint only when no frame is pending.
    frame = 0;
    document.removeEventListener('visibilitychange', restart);
    reduced.removeEventListener('change', restart);
  }
  function update(n: number, pitch: number, drag: boolean, color: boolean, limit: number, place?: TugGoal) {
    if (!yard.clientWidth || !yard.clientHeight) {
      stop();
      return;
    }
    const width = yard.clientWidth,
      height = yard.clientHeight;
    const scale = handle.offsetWidth / 80;
    const layout = !visible || w !== width || h !== height || gripScale !== scale ||
      theme !== (document.documentElement.dataset.theme ?? '');
    if (layout) {
      theme = document.documentElement.dataset.theme ?? '';
      w = width;
      h = height;
      x = 0;
      gripScale = scale;
      release = undefined;
      z = Math.min((w * 0.32) / 774, (w * 0.38 - 3 - 50 * gripScale) / 772, (h - 42) / 510);
      left = w - z * 772 - 3;
      top = h * 0.94 - z * 290;
      ground.setAttribute('cx', String(left + 355 * z));
      ground.setAttribute('cy', String(h * 0.92));
      ground.setAttribute('rx', String(364 * z));
      ground.setAttribute('ry', String(34 * z));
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
    goal = place;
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
    if (goal) {
      label.textContent = goal.text;
      handle.setAttribute('aria-label', goal.label);
      buddy.title = 'Tug with ' + tugName;
      nextStop = count; // A tap on the buddy is only play here.
    }
    marks.hidden = !!goal;
    if (layout || !frame || reduced.matches) restart();
  }
  function pull(point: Point) {
    hand = point;
    if (!frame || reduced.matches) restart();
  }
  return { yard, handle, update, step, stop, pull, position: () => ({ x, y }) };
}
