import { classic, brush } from './classic.js';
import { bed } from './bed.js';
import { present, expression, floorPose, smooth, blend, catchPose } from './motion.js';
import { actor, nextId } from './story/actor.js';
import * as acting from './story/acting.js';
import { picker } from './story/stills.js';

const area = '-12 -10 500 500';
const encode = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const upholstery = bed(false).replaceAll('id="', 'id="uno-');
const cushion = (opacity) =>
  `<g id="uno-stage" opacity="${opacity}" transform="translate(-150 285) scale(1.85 1.7)">${upholstery}</g>`;

export function portraitUno(flat, crop = false, sleep = false) {
  if (flat) {
    const pose = sleep ? expression('sleep') : present;
    const view = crop ? '86 10 260 260' : sleep ? '-85 -64 620 620' : area;
    return encode(
      classic({ ...pose, area: view, wake: sleep }, 'portrait').replace('class="treat"', 'display="none"'),
    );
  }
  if (crop) return encode(picker());
  return encode(
    sleep
      ? acting.picture(acting.asleep, acting.FRAME.bed, cushion(1))
      : acting.picture(acting.state('rest'), acting.FRAME.practice),
  );
}

// Classic. Fixed SVG topology. Only compare attributes on changed tags.
// Keep element references even when the jaw changes stacking order.
export function rig(onBed = false, initial = present, view = onBed ? '-85 -64 620 620' : area) {
  const id = nextId();
  const markup = (m) => classic({ ...m, area: view, wake: onBed }, id);
  const host = document.createElement('div');
  const svg = markup(initial);
  host.innerHTML = svg;
  const root = host.firstElementChild;
  const nodes = Array.from(host.querySelectorAll('*'));
  const tags = /<[a-zA-Z][^>]*>/g;
  const attrs = /([\w:-]+)="([^"]*)"/g;
  let previous = svg.match(tags);
  root.dataset.uno = 'classic';
  root.setAttribute('aria-hidden', 'true');
  const part = (name) => root.querySelector('#' + id + '-' + name);
  const head = part('head'),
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
    const b = brush(m);
    edge.setAttribute('d', b.contour);
    light.setAttribute('d', b.light);
    mark.setAttribute('transform', b.tip);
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
      y = u * local.y - 4 * u * f * 76;
    }
    treat.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + -24 * u + ') ' + angle);
  }
  return { root, head, tail, part, draw, wag, reward, matrix, treat, bite };
}

// The two drawings share one host clock. Each answers for its own pose at any moment, so a
// change of theme or buddy mid-gesture continues instead of starting over.
function mountClassic(onBed, tuner, pose) {
  if (!tuner) {
    const art = rig(onBed, pose);
    return { ...art, show: classicShow(art, art.draw) };
  }
  // In Tune the stationary cushion recedes as weight comes off it.
  const art = rig(true, pose, area);
  const pad = art.part('destination');
  // Fit the upholstery to the existing figure scale, with a clear rim
  // below the planted toes. The board retains its deeper bolster.
  pad.setAttribute('transform', 'translate(-12 50) scale(1.03 .88)');
  const pressure = art.part('cushion-load');
  function shade(m) {
    const opacity = String(smooth(m.prone / 0.75));
    if (pad.style.opacity === opacity) return;
    pad.style.opacity = opacity;
    pressure.style.opacity = opacity;
  }
  shade(pose);
  return {
    ...art,
    show: classicShow(art, (m) => {
      art.draw(m);
      shade(m);
    }),
  };
}
const classicShow = (art, draw) => (m, flight, source, tailOnly) => {
  if (tailOnly) return art.wag(m);
  draw(m);
  art.reward(flight, source);
};
function mountStory(onBed, tuner, pose, story, redrawn) {
  const frame = onBed || tuner ? story.FRAME.bed : story.FRAME.practice;
  const soft = story.cushion ?? cushion;
  const pad = (m) => (tuner ? soft(smooth(m.down / 0.75).toFixed(3)) : onBed ? soft(1) : '');
  const markup = (m) => story.picture(m, frame, pad(m));
  let mounted = false;
  const art = actor(markup(pose), () => {
    if (mounted) redrawn();
    mounted = true;
  });
  // Where a gesture turns his head, in the head's own space.
  if (story.NECK) art.root.dataset.neck = story.NECK;
  return {
    ...art,
    // Looked up when asked for, because a new drawing brings new parts.
    get head() {
      return art.part('head');
    },
    get tail() {
      return art.part('tail');
    },
    get treat() {
      return art.root.querySelector('.treat');
    },
    show: (m, flight, source, _tailOnly, lean) =>
      art.draw(markup(story.aim(lean && story.listen ? story.listen(m, lean) : m, flight, source))),
  };
}

function classicTrack({ value, from, duration, contact, lead, raised, quiet, reward }) {
  const waking = from.prone > 0.001 && value !== 'sleep' && value !== 'idle';
  // Resume a partly supported rise without returning to the pillow.
  const interrupted = from.prone > 0 && (from.prone < 1 || from.chin < 1);
  const floor = (t, up) => {
    const target = floorPose(t, up);
    return interrupted ? blend(from, target, smooth(t)) : target;
  };
  function body(time) {
    const t = Math.min(1, time / duration);
    if (value === 'sleep' || value === 'idle')
      return { pose: blend(from, floor(t, false), smooth(t / 0.25)), flight: -1 };
    if (value !== 'catch') {
      const dest = expression(value, t);
      if (waking) return { pose: blend(floor(t, true), dest, smooth((t - 0.7) / 0.3)), flight: -1 };
      return { pose: blend(from, dest, smooth(t)), flight: -1 };
    }
    const base = lead ? expression('beg') : from;
    if (time < lead) {
      const a = time / lead;
      const pose = waking
        ? blend(floor(a, true), base, smooth((a - 0.64) / 0.36))
        : blend(from, base, smooth(a));
      return { pose, flight: -1 };
    }
    const ms = time - lead,
      f = Math.min(1, ms / contact);
    let pose = blend(base, catchPose(f, Math.max(0, ms - contact), raised), smooth(f / 0.47));
    if (reward && raised && from.beg < 1 && f < 0.88) {
      const { beg, nearLift, farLift, dx, dy } = blend(
        base,
        catchPose(f, Math.max(0, ms - contact), raised),
        smooth(f / 0.88),
      );
      pose = { ...pose, beg, nearLift, farLift, dx, dy };
    }
    return { pose, flight: f };
  }
  return {
    end: quiet ? duration : Math.max(duration, 1450),
    at(time) {
      const now = body(Math.min(time, duration));
      const wag = quiet
        ? 0
        : from.wag * (1 - smooth(time / 150)) +
          smooth(time / 150) * (0.47 - 0.43 * Math.cos(time * 0.014)) * (1 - smooth((time - 1070) / 380));
      return { pose: { ...now.pose, wag }, flight: now.flight, held: time > duration };
    },
  };
}

// `story` is the dog who performs: the Companion in ../storybook/contract.ts. Only Uno has a Classic rig.
// `redrawn` is told when a Storybook drawing has been replaced in place, so whoever holds a part can take it again.
export function performer(stage, flat, reduced, onBed, tuner = false, buddy = acting, redrawn = () => {}) {
  const story = (!onBed && !tuner && buddy.seated) || buddy;
  // Keep the same camera throughout a session.
  const mount = (m) => (flat ? mountClassic(onBed, tuner, m) : mountStory(onBed, tuner, m, story, redrawn));
  // A buddy who lies down only on his bed stays seated where the page has none.
  const seated = Boolean(story.bedOnly) && !onBed && !tuner;
  const resting = { classic: expression('sleep'), story: seated ? story.state('rest') : story.asleep };
  const family = () => (flat ? 'classic' : 'story');
  let pose = resting[family()],
    art = mount(pose);
  stage.prepend(art.root);
  // `tracks` answers for both drawings. `time` is the moment last drawn.
  let raf = 0,
    blinking = 0,
    action,
    tracks,
    start = 0,
    time = 0,
    flight = -1,
    source,
    preview,
    lean,
    leaned = 0,
    leanShown,
    heldBefore = false;
  function cancel() {
    cancelAnimationFrame(raf);
    clearTimeout(blinking);
    raf = 0;
  }
  function render(now) {
    time = now;
    const next = tracks[family()].at(now);
    pose = next.pose;
    flight = next.flight;
    art.show(pose, flight, source, next.held && heldBefore, lean);
    heldBefore = Boolean(next.held);
  }
  const bitePoint = (m) => new DOMPoint().matrixTransform(flat ? art.matrix(art.bite) : story.biteMatrix(m));
  function theme(classicNow) {
    cancel();
    const matrix = flight >= 0 && flight < 1 ? art.treat.getScreenCTM() : null;
    flat = classicNow;
    pose = tracks ? tracks[family()].at(time).pose : resting[family()];
    const next = mount(pose);
    art.root.replaceWith(next.root);
    art = next;
    heldBefore = false;
    if (matrix) rebase(new DOMPoint().matrixTransform(matrix), flight);
    if (!tracks) return;
    render(time);
    if (!document.hidden) raf = requestAnimationFrame(action);
  }
  function rebase(screen, f) {
    const inverse = art.root.getScreenCTM()?.inverse();
    if (!inverse || f < 0 || f >= 1) return;
    const center = screen.matrixTransform(inverse);
    if (!flat) {
      source = story.origin(pose, f, center);
      return;
    }
    const local = art.matrix(art.bite);
    const bite = new DOMPoint().matrixTransform(local);
    const arc = new DOMPoint(0, 4 * f * 76, 0, 0).matrixTransform(local);
    source = new DOMPoint(
      bite.x + (center.x - bite.x) / (1 - f) + arc.x,
      bite.y + (center.y - bite.y) / (1 - f) + arc.y,
    );
  }
  // Between gestures he still blinks. Everything else holds, so a quiet page stays quiet.
  function doze(value) {
    if (flat || reduced.matches || value === 'sleep') return;
    blinking = setTimeout(
      () => {
        if (document.hidden || !stage.checkVisibility()) return doze(value);
        const began = performance.now(),
          open = pose;
        const lid = (now) => {
          const t = (now - began) / 190;
          raf = t < 1 ? requestAnimationFrame(lid) : 0;
          const blink = t < 1 ? Math.max(open.blink, Math.sin(Math.PI * Math.max(0, t))) : open.blink;
          art.show({ ...open, blink }, flight, source, false, lean);
          if (t >= 1) doze(value);
        };
        lid(began);
      },
      3600 + Math.random() * 2400,
    );
  }
  function play(asked, instant = false, reward, elapsed = 0, handoff) {
    cancel();
    const value = seated && !flat && (asked === 'sleep' || asked === 'idle') ? 'rest' : asked;
    const still = instant || reduced.matches,
      begun = performance.now() - elapsed,
      catching = value === 'catch';
    const from = {
      classic: tracks ? tracks.classic.at(time).pose : resting.classic,
      story: tracks ? tracks.story.at(time).pose : resting.story,
    };
    from[family()] = pose;
    // While new notes are introduced the notes do the moving. He is already up when the first arrives.
    const introducing = Boolean(stage.closest('.preview-introducing'));
    // A buddy chosen while a treat is in the air is already up, or he could not catch it.
    if ((introducing || handoff) && from.story.down > 0) from.story = story.state('rest');
    // Finish a sit-pretty that was cued by the streak, even when the
    // learner supplies the next answer before the paws reach their apex.
    const raised = Number(!reward || pose.beg > 0);
    const lead = reward ? 0 : pose.beg >= 0.98 ? 0 : Math.max(150, 460 * (1 - pose.beg));
    const contact = reward ? reward.duration * (reward.marker ? 0.74 : 1) : 450;
    const waking = (flat ? pose.prone : from.story.down) > 0.001;
    const duration = catching
      ? (reward?.duration ?? lead + 740)
      : value === 'sleep' || value === 'idle'
        ? 860
        : waking
          ? 650
          : ({ beg: 460, wag: 690 }[value] ?? 390);
    const quiet = ['sleep', 'idle', 'rest'].includes(value) || introducing;
    const call = { value, duration, reward, contact, lead, raised, quiet };
    // A practice biscuit he has already caught is his to finish. Any later cue interrupts him.
    const since = performance.now() - start,
      last = tracks?.story;
    const carry =
      value === 'happy' && !still && last?.contact <= since && since < last.end
        ? { at: last.at, end: last.end, offset: since }
        : undefined;
    const settled = { pose: story.shown(value), flight: catching ? 1 : -1 };
    tracks = {
      classic: classicTrack({ ...call, quiet: quiet || still, from: from.classic }),
      story:
        still && !(value === 'idle' && !reduced.matches)
          ? { end: 0, at: () => settled }
          : story.perform({ ...call, from: from.story, long: onBed && !tuner && !reward, carry }),
    };
    // The note preview brings its own toy, so there is nothing left for him to chew.
    if (reward && !reward.marker) tracks.story.contact = Infinity;
    start = begun;
    heldBefore = false;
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
      if (flat) {
        art.draw(catchPose(1, 0, raised));
        preview = bitePoint();
        art.draw(pose);
      } else preview = bitePoint(tracks.story.at(lead + contact).pose);
    }
    const end = () => (still && flat ? duration : tracks[family()].end);
    let drawn = -Infinity;
    const gap = catching || carry ? 15 : 30;
    function animate(now) {
      if (document.hidden && !still) return;
      const until = end(),
        t = still && until < Infinity ? until : Math.max(0, Math.min(until, now - start));
      if (t < until) raf = requestAnimationFrame(animate);
      if (t < until && t - drawn < gap) return;
      if (value === 'idle' && t > 0 && !stage.checkVisibility()) return;
      drawn = t;
      render(t);
      if (t >= until) {
        raf = 0;
        doze(value);
      }
    }
    action = animate;
    animate(start + elapsed);
    if (handoff) {
      rebase(handoff, flight);
      art.show(pose, flight, source, false, lean);
    }
  }
  function resume() {
    cancel();
    if (!document.hidden) action?.(performance.now());
  }
  document.addEventListener('visibilitychange', resume);
  return {
    /** A hand on him at this point of the page, or nothing when it lifts. Answers whether he felt it. */
    touch(point, first = false) {
      const track = flat ? undefined : tracks?.story,
        ctm = point && art.root.getScreenCTM();
      if (!track?.touch || reduced.matches) return false;
      return track.touch(ctm ? new DOMPoint(point.x, point.y).matrixTransform(ctm.inverse()) : null, first);
    },
    get art() {
      return art;
    },
    /** How long this act has left. */
    get lasts() {
      return tracks ? Math.max(0, tracks[family()].end - (performance.now() - start)) : 0;
    },
    /** Tips his head with the pitch, see `Lean`. Answers whether this drawing can. */
    lean(next) {
      const able = !flat && Boolean(story.listen);
      lean = able ? next : undefined;
      const wanted = JSON.stringify(lean);
      // A gesture under way draws him anyway. Between gestures this is the only thing moving.
      const now = performance.now();
      if (able && wanted !== leanShown && !raf && now - leaned >= 30) {
        leaned = now;
        leanShown = wanted;
        art.show(pose, flight, source, false, lean);
      }
      return able;
    },
    play,
    theme,
    mouth() {
      const point = preview ?? bitePoint(pose);
      return point.matrixTransform((flat ? art.matrix(art.head) : story.headMatrix(pose)).inverse());
    },
    dispose() {
      cancel();
      action = undefined;
      document.removeEventListener('visibilitychange', resume);
      art.root.remove();
    },
  };
}
