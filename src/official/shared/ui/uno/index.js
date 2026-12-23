import { practice } from './practice.js';
import { classic, brush } from './classic.js';
import { bed } from './bed.js';
import { present, expression, floorPose, smooth, blend, catchPose } from './motion.js';

let sequence = 0;
const frame = (flat, onBed) =>
  onBed ? (flat ? '-85 -64 620 620' : '397 384 640 640') : flat ? '-12 -10 500 500' : '481 427 540 540';
function drawing(flat, m, prefix, onBed = false, area = frame(flat, onBed)) {
  const pose = { ...m, area, wake: onBed };
  return flat ? classic(pose, prefix) : practice(pose, prefix, bed);
}
export function portraitUno(flat, crop = false, sleep = false) {
  const area = crop ? (flat ? '86 10 260 260' : '594 438 246 246') : undefined;
  const svg = drawing(flat, sleep ? expression('sleep') : present, 'portrait', sleep, area).replace(
    'class="treat"',
    'display="none"',
  );
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Fixed SVG topology within each family. Only compare attributes on changed
// tags. Keep element references even when the jaw changes stacking order.
export function rig(flat, onBed = false, initial = present, area) {
  const id = 'uno' + ++sequence;
  const markup = (m) => drawing(flat, m, id, onBed, area);
  const host = document.createElement('div');
  const svg = markup(initial);
  host.innerHTML = svg;
  const root = host.firstElementChild;
  const nodes = Array.from(host.querySelectorAll('*'));
  const tags = /<[a-zA-Z][^>]*>/g;
  const attrs = /([\w:-]+)="([^"]*)"/g;
  let previous = svg.match(tags);
  root.dataset.uno = flat ? 'classic' : 'storybook';
  root.setAttribute('aria-hidden', 'true');
  const part = (name) => root.querySelector('#' + id + '-' + name);
  const head = part(flat ? 'head' : 'head-motion'),
    tail = part('tail');
  const jaw = part('jaw'),
    bite = part('bite-point'),
    treat = part('small-reward');
  const angle = treat.getAttribute('transform');
  treat.style.display = 'none';
  // During a held expression only the tail moves. Avoid constructing or
  // scanning any face or torso markup on those frames.
  const [edge, light, mark] = tail.children;
  let tailOnly = false;
  function wag(m) {
    tailOnly = true;
    if (flat) {
      const b = brush(m);
      edge.setAttribute('d', b.contour);
      light.setAttribute('d', b.light);
      mark.setAttribute('transform', b.tip);
    } else tail.setAttribute('transform', 'translate(-21 0)rotate(' + -34 * m.wag + ' 829 870)');
  }
  function draw(m) {
    if (tailOnly) {
      wag(m);
      tailOnly = false;
    }
    const next = markup(m).match(tags);
    for (let i = 0; i < next.length; i++) {
      if (previous[i] === next[i]) continue;
      let match;
      while ((match = attrs.exec(next[i]))) {
        const [, key, value] = match;
        if (nodes[i].getAttribute(key) !== value) nodes[i].setAttribute(key, value);
      }
    }
    previous = next;
  }
  // Compose local matrices only. Layout is sampled once at launch, and
  // again only on a change of family or for a preview toy request.
  function matrix(node) {
    let m = new DOMMatrix();
    while (node !== root) {
      const list = node.transform.baseVal;
      for (let i = list.numberOfItems - 1; i >= 0; i--) m.preMultiplySelf(list.getItem(i).matrix);
      node = node.parentNode;
    }
    return m;
  }
  function reward(f, source) {
    treat.style.display = f < 0 ? 'none' : '';
    const closed = f >= 0.935;
    if (closed && jaw.nextElementSibling === bite) jaw.before(bite);
    else if (!closed && bite.nextElementSibling === jaw) jaw.after(bite);
    if (f < 0) return;
    const u = 1 - f;
    let x = -232 * u * (1 + 0.7 * f),
      y = u * 96 - 176 * u * f;
    if (source && u > 0) {
      const local = source.matrixTransform(matrix(bite).inverse());
      x = u * local.x;
      y = u * local.y - 4 * u * f * (flat ? 76 : 95);
    }
    treat.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + -24 * u + ') ' + angle);
  }
  return { root, head, tail, part, draw, wag, reward, matrix, treat, bite };
}

export function performer(stage, flat, reduced, onBed, tuner = false) {
  // Keep the same camera throughout a session. In Tune the stationary
  // cushion recedes as weight comes off it. Visitors retain their bed.
  function mount(classic, m) {
    if (!tuner) return rig(classic, onBed, m);
    const area = classic ? frame(true, false) : '454 433 540 540';
    const actor = rig(classic, true, m, area);
    const cushion = actor.part(classic ? 'destination' : 'stage');
    // Fit the upholstery to the existing figure scale, with a clear rim
    // below the planted toes. The board retains its deeper bolster.
    cushion.setAttribute(
      'transform',
      classic ? 'translate(-12 50) scale(1.03 .88)' : 'translate(451 555) scale(1.12 .83)',
    );
    const pressure = actor.part('cushion-load');
    function shade(pose) {
      const opacity = String(smooth(pose.prone / 0.75));
      if (cushion.style.opacity === opacity) return;
      cushion.style.opacity = opacity;
      pressure.style.opacity = opacity;
    }
    shade(m);
    return {
      ...actor,
      draw(next) {
        actor.draw(next);
        shade(next);
      },
    };
  }
  let pose = expression('sleep'),
    art = mount(flat, pose);
  stage.prepend(art.root);
  let raf = 0,
    action,
    source,
    flight = -1,
    preview;
  function cancel() {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  function render(m, f = -1) {
    pose = m;
    flight = f;
    art.draw(m);
    art.reward(f, source);
  }
  function theme(classic) {
    const matrix = flight >= 0 && flight < 1 ? art.treat.getScreenCTM() : null;
    const next = mount(classic, pose);
    art.root.replaceWith(next.root);
    flat = classic;
    art = next;
    if (matrix) rebase(new DOMPoint().matrixTransform(matrix), flight);
    art.reward(flight, source);
  }
  function rebase(screen, f) {
    const inverse = art.root.getScreenCTM()?.inverse();
    if (!inverse || f >= 1) return;
    const center = screen.matrixTransform(inverse),
      local = art.matrix(art.bite);
    const bite = new DOMPoint().matrixTransform(local);
    const arc = new DOMPoint(0, 4 * f * (flat ? 76 : 95), 0, 0).matrixTransform(local);
    source = new DOMPoint(
      bite.x + (center.x - bite.x) / (1 - f) + arc.x,
      bite.y + (center.y - bite.y) / (1 - f) + arc.y,
    );
  }
  function play(value, instant = false, reward, elapsed = 0, handoff) {
    cancel();
    const from = pose,
      start = performance.now() - elapsed,
      catching = value === 'catch';
    const waking = from.prone > 0.001 && value !== 'sleep';
    // Resume a partly supported rise without returning to the pillow.
    const interrupted = from.prone > 0 && (from.prone < 1 || from.chin < 1);
    const floor = (t, rise) => {
      const target = floorPose(t, rise);
      return interrupted ? blend(from, target, smooth(t)) : target;
    };
    // Finish a sit-pretty that was cued by the streak, even when the
    // learner supplies the next answer before the paws reach their apex.
    const raised = Number(!reward || from.beg > 0);
    const lead = reward ? 0 : from.beg >= 0.98 ? 0 : Math.max(150, 460 * (1 - from.beg));
    const contact = reward ? reward.duration * (reward.marker ? 0.74 : 1) : 450;
    const duration = catching
      ? (reward?.duration ?? lead + 740)
      : value === 'sleep'
        ? 860
        : waking
          ? 650
          : value === 'beg'
            ? 460
            : value === 'wag'
              ? 690
              : 390;
    const quiet = value === 'sleep' || value === 'rest' || stage.closest('.preview-introducing');
    const end = instant || reduced.matches || quiet ? duration : Math.max(duration, 1450);
    preview = source = undefined;
    if (reward?.marker && !reduced.matches && stage.checkVisibility()) {
      const rect = reward.marker.getBoundingClientRect(),
        ctm = art.root.getScreenCTM();
      if (ctm && rect.width)
        source = new DOMPoint(rect.x + rect.width / 2, rect.y + rect.height / 2).matrixTransform(
          ctm.inverse(),
        );
    }
    // Preview measures the future bite once, synchronously at launch.
    if (reward && !reward.marker) {
      art.draw(catchPose(1, 0, raised));
      preview = new DOMPoint().matrixTransform(art.matrix(art.bite));
      art.draw(from);
    }
    let last = -Infinity,
      lastBodyDone = false;
    function animate(now) {
      if (document.hidden && !instant && !reduced.matches) return;
      const time = instant || reduced.matches ? end : Math.max(0, Math.min(end, now - start));
      if (time < end) raf = requestAnimationFrame(animate);
      else action = undefined;
      if (time < end && time - last < (catching ? 15 : 30)) return;
      last = time;
      const t = Math.min(1, time / duration);
      const wag =
        instant || reduced.matches || quiet
          ? 0
          : from.wag * (1 - smooth(time / 150)) +
            smooth(time / 150) * (0.47 - 0.43 * Math.cos(time * 0.014)) * (1 - smooth((time - 1070) / 380));
      if (time > duration && lastBodyDone) {
        pose = { ...pose, wag };
        art.wag(pose);
        return;
      }
      lastBodyDone = time >= duration;
      let m,
        f = -1;
      if (value === 'sleep') {
        m = blend(from, floor(t, false), smooth(t / 0.25));
      } else if (catching) {
        const base = lead ? expression('beg') : from;
        if (time < lead) {
          const a = time / lead;
          m = waking ? blend(floor(a, true), base, smooth((a - 0.64) / 0.36)) : blend(from, base, smooth(a));
        } else {
          const ms = time - lead;
          f = Math.min(1, ms / contact);
          const target = catchPose(f, Math.max(0, ms - contact), raised);
          m = blend(base, target, smooth(f / 0.47));
          if (reward && raised && from.beg < 1 && f < 0.88) {
            const rising = blend(base, target, smooth(f / 0.88));
            m = {
              ...m,
              beg: rising.beg,
              nearLift: rising.nearLift,
              farLift: rising.farLift,
              dx: rising.dx,
              dy: rising.dy,
            };
          }
        }
      } else {
        const dest = expression(value, t);
        if (waking) m = blend(floor(t, true), dest, smooth((t - 0.7) / 0.3));
        else m = blend(from, dest, smooth(t));
      }
      render({ ...m, wag }, f);
    }
    action = animate;
    animate(start + elapsed);
    if (handoff) {
      rebase(handoff, flight);
      art.reward(flight, source);
    }
  }
  function resume() {
    cancel();
    if (!document.hidden) action?.(performance.now());
  }
  document.addEventListener('visibilitychange', resume);
  return {
    get art() {
      return art;
    },
    play,
    theme,
    mouth() {
      const point = preview ?? new DOMPoint().matrixTransform(art.matrix(art.bite));
      return point.matrixTransform(art.matrix(art.head).inverse());
    },
    dispose() {
      cancel();
      document.removeEventListener('visibilitychange', resume);
      art.root.remove();
    },
  };
}
