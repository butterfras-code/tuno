import { biscuits, curlPoint, knead, whip } from './beat.js';
import classicArt from './Classic.svg' with { type: 'text' };
import storyArt from './Storybook.svg' with { type: 'text' };
import { asleep, dress } from './collar.js';
import { mount, rig, glintWidth } from './renderer.js';
import { calibrate, preset, mix } from './model.js';
import { perform, schedule } from './score.js';
import { sleepingBody } from './sleep.js';
import { maw } from './dream.js';
import { joint } from './anatomy.js';
import { smooth, clamp } from './engine.js';

const classic = dress(classicArt, 'Classic'),
  story = dress(storyArt, 'Storybook');

let serial = 0;
function drawing(flat) {
  const style = flat ? 'Classic' : 'Storybook',
    prefix = 'ollie-' + ++serial + '-';
  const root = mount(
    document.createElement('div'),
    flat ? classic : story,
    prefix,
  );
  root.removeAttribute('width');
  root.removeAttribute('height');
  root.setAttribute('viewBox', '-30 0 500 500');
  root.dataset.ollie = style;
  return { root, style, prefix, ...rig(root, style, prefix) };
}

/** His live Storybook drawing in a slot that another scene keeps for him. `play` takes what `cast` in dream.js answers. */
export function onStage(slot) {
  const prefix = 'ollie-' + ++serial + '-',
    root = mount(document.createElement('div'), story, prefix);
  slot.append(...root.childNodes);
  const { render, id } = rig(slot, 'Storybook', prefix),
    still = preset('Storybook', 0),
    pivots = calibrate('Storybook'),
    mouth = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  id('Head-Eyes').before(mouth);
  let open = 0;
  return {
    play(now) {
      if (!now.on) return;
      render({ ...still, ...now.pose }, pivots);
      if (now.mouth === open) return;
      open = now.mouth;
      mouth.innerHTML = open > 0.02 ? maw(open, prefix) : '';
    },
  };
}

const sleepers = new Map();
export function sleepingOllie(flat) {
  if (!sleepers.has(flat)) {
    const { root, style, prefix, render, id, idRoot } = drawing(flat);
    // Hold the slow blink, including the relaxed ears and whiskers. This is
    // serialized once per family for an isolated <img>, with no idle clock.
    render(preset(style, 4), calibrate(style));
    const head = id('Head');
    idRoot.innerHTML = sleepingBody(flat).replace('<g id="Chin-rest"', asleep(flat) + '$&').replaceAll('url(#', 'url(#' + prefix);
    idRoot.querySelector('#Chin-rest').append(head);
    root.dataset.pose = 'sleep';
    root.setAttribute('viewBox', '-14 10 480 480');
    sleepers.set(flat, 'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(new XMLSerializer().serializeToString(root)));
  }
  return sleepers.get(flat);
}

export function ollie(flat) {
  const { root, style, render, id } = drawing(flat);
  const p = calibrate(style);
  const poses = Array.from({ length: 6 }, (_, i) => preset(style, i));
  const [neutral, unimpressed, interested, hunting, blink, surprise] = poses;
  const data = { poses: { [style]: neutral }, motion: { channels: [] } };
  // Changing calibration on entry and exit invalidates the rig's cached
  // tail paths, so an idle flick always starts from the original drawing.
  const beatPivots = { ...p, beating: true };
  const kneadPivots = { ...p, kneading: true };
  const head = id('Head'),
    tail = id(flat ? 'Tail' : 'Tail-curl');
  const curl = flat ? [] : [...tail.querySelectorAll('path')].map(el => [el, el.getAttribute('d')]);
  const forelegs = ['Far-foreleg', 'Near-foreleg'].map(name =>
    [...id(name).querySelectorAll('path')].map(el => [el, el.getAttribute('d')]));
  const parts = new Map([
    ['head', head],
    ['tail', tail],
    ['forelegs', id('Near-foreleg')],
    ['far-foreleg', id('Far-foreleg')],
    ['near-haunch', id('Near-haunch')],
    ['far-haunch', id('Far-haunch')],
    ['contact', id('Ground')],
  ]);
  function paint(c, clock = null) {
    const pivots = clock?.sides ? kneadPivots : clock && !flat ? beatPivots : p;
    const { dx, dy, arms } = render(c, pivots);
    if (clock?.sides) {
      const { left, right } = biscuits(clock.index, clock.fraction);
      forelegs.forEach((paths, i) => {
        const bend = knead(i ? right : left, !!i, false, arms[i].skin);
        for (const [el, d] of paths) el.setAttribute('d', bend(d));
      });
    } else if (clock && !flat) {
      const { lift, lag } = whip(clock.fraction);
      for (const [el, d] of curl) {
        el.setAttribute('d', d.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g,
          (_, a, b) => curlPoint(+a, +b, lift, lag).join(' ')));
      }
    }
    // Match the muzzle's nested translation and head rotation in the authored frame.
    const [x, y] = joint(
      (flat ? 153 : 145) + c.look * 5,
      (flat ? 242 : 190) + 2 + c.jaw * 0.44 + c.rise * 3 + c.pitch * 0.25,
      p.Head,
      c.tilt,
      dx,
      dy,
    );
    return { x, y };
  }
  paint(neutral);
  function animate(stage, reduced, land) {
    let disposed = false;
    let seed = (performance.now() * 1000 + serial * 337) >>> 0;
    let score = schedule('Generated Idle', seed),
      elapsed = 0,
      last = 0,
      frame = 0,
      visible = false;
    let t = 0,
      opening = 0,
      smile = 0,
      gaze = 0,
      flight = -1,
      angle = -9;
    let lastPose = neutral,
      release = null,
      joyStart = -Infinity;
    let tap = -Infinity,
      look = 0,
      accent = 0,
      beat = null,
      lean = 0;
    function draw(now) {
      const still = reduced.matches;
      const active = beat !== null;
      if (!land) {
        const bump = active ? accent : 0;
        id('Bow').setAttribute('transform', `translate(${-6 * bump} ${10 * bump})`);
        if (!beat?.sides) tail.removeAttribute('transform');
      }
      const idle =
        still || active || t === 1
          ? neutral
          : perform(data, style, elapsed, score);
      // Reserve the dry sideways look for the stopped metronome, away from scoring.
      let c =
        !still && !land && !active && elapsed > 56
          ? mix(
              idle,
              unimpressed,
              smooth(elapsed - 56) * smooth(59.7 - elapsed),
            )
          : idle;
      if (land) {
        // Continue the same focus curve through the existing wag and beg cues.
        const eyes = smooth(t * 2.5),
          ears = smooth((t - 0.08) * 1.7),
          neck = smooth((t - 0.19) * 1.24);
        const focus = mix(interested, hunting, smooth((t - 0.5) * 2));
        c = mix(c, focus, neck);
        for (const k of ['gazeX', 'gazeY', 'dilation', 'blink'])
          c[k] = idle[k] + (focus[k] - idle[k]) * eyes;
        for (const k of ['nearEar', 'farEar'])
          c[k] = idle[k] + (focus[k] - idle[k]) * ears;
        c.lean += 0.62 * neck;
        c.shoulder -= 0.4 * neck;
        c.tip += 7 * t;
        const follow = smooth((flight - 0.11) / 0.76);
        if (flight >= 0) {
          const acquire = smooth(flight / 0.16);
          c.gazeX += (-0.97 + 0.67 * follow - c.gazeX) * acquire;
          c.gazeY +=
            (0.35 - 0.83 * Math.sin(Math.PI * flight) - c.gazeY) * acquire;
          c.look = -0.65 * follow;
          c.pitch -= 10 * follow;
          c.lift += 4 * follow;
          c.tilt += (angle - 9) * 0.4 * follow;
        }
        c = mix(c, surprise, clamp(0.44 * opening + 0.37 * smile));
        c.jaw = 8 * opening + 1.2 * smile;
        c.whiskers += 0.12 * gaze;
        if (smile > 0) c.blink = Math.max(c.blink, 0.24 * smile);
        if (!still && smile > 0 && now - joyStart < 1350)
          c = mix(
            c,
            blink,
            0.86 *
              smile *
              smooth((now - joyStart) / 500) *
              smooth((joyStart + 1350 - now) / 620),
          );
        if (release && !still) {
          const k = smooth((now - release.at) / 190);
          c = mix(release.pose, c, k);
          if (k === 1) release = null;
        }
        lastPose = c;
      } else {
        c = { ...c };
        if (active) {
          if (beat.sides) {
            // Hold the contented slow blink from his happy catch.
            c.blink = blink.blink;
            c.whiskers = blink.whiskers;
            // Tuck the foreground curl clear of his screen-right toes.
            tail.setAttribute('transform', 'translate(365 0) scale(.63 1) translate(-365 0)');
          } else if (flat) {
            const { lift, lag } = whip(beat.fraction);
            c.tip = -10 + 31 * lift - 15 * lag;
            c.middle = -0.55 + 1.45 * lift;
            c.base = -3 + 8 * lift;
          }
          c.lean += 2.1 * accent;
          c.shoulder -= 3.6 * accent;
          c.lift -= 14 * accent;
          c.tilt -= 5 * accent;
          c.pitch += 5 * accent;
        }
        if (!still) {
          const pat = Math.sin(Math.PI * clamp((now - tap) / 300)) ** 2;
          c.blink = Math.max(c.blink, 0.66 * pat);
          c.lift -= 4 * pat;
          c.nearEar += 4 * pat;
          c.gazeY = clamp(c.gazeY + look, -1, 1);
          c.pitch += look * 3;
          c.forward += accent * 0.24;
        }
      }
      // His neck and chest bend with this tilt, so his head stays on his shoulders.
      if (lean) c = { ...c, tilt: c.tilt + lean };
      const mouth = paint(c, beat);
      land?.(mouth);
    }
    function tick(now) {
      frame = 0;
      if (!visible || document.hidden || reduced.matches) return;
      if (!beat && stage.dataset.pose !== 'sleep' && now - last >= 32) {
        elapsed += Math.min(70, now - last) / 1000;
        last = now;
        if (elapsed >= 60) {
          elapsed = 0;
          score = schedule('Generated Idle', ++seed);
        }
        draw(now);
      }
      if (!beat && stage.dataset.pose !== 'sleep')
        frame = requestAnimationFrame(tick);
    }
    function wake() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (
        !disposed &&
        visible &&
        !document.hidden &&
        !reduced.matches &&
        !beat &&
        stage.dataset.pose !== 'sleep'
      )
        frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    observer.observe(stage);
    const resize = new ResizeObserver(([entry]) =>
      stage.style.setProperty(
        '--spark',
        String(glintWidth(entry.contentRect.height)),
      ),
    );
    resize.observe(stage);
    const reset = () => {
      if (reduced.matches) beat = null;
      draw(performance.now());
      wake();
    };
    document.addEventListener('visibilitychange', wake);
    reduced.addEventListener('change', reset);
    return {
      draw(lift, pitch, jaw, joy, attention, phase) {
        const now = performance.now();
        if (phase < 0 && flight >= 0) release = { pose: lastPose, at: now };
        if (phase >= 0) release = null;
        if (joy > 0 && !smile) joyStart = now;
        t = lift;
        angle = pitch;
        opening = jaw;
        smile = joy;
        gaze = attention;
        flight = phase;
        draw(performance.now());
        if (!frame) wake();
      },
      pulse(playing, mode, index, fraction) {
        const was = !!beat;
        beat =
          playing && mode !== 'edges' && !reduced.matches
            ? { fraction, index, sides: mode === 'sides' }
            : null;
        if ((beat || was) && !document.hidden && visible)
          draw(performance.now());
        if (was !== !!beat) wake();
      },
      tap() {
        tap = performance.now();
        wake();
      },
      look(v) {
        look = v;
        draw(performance.now());
      },
      accent(v) {
        accent = v;
      },
      /** Tips his head by this many degrees over whatever he is doing. */
      lean(v) {
        if (v === lean) return;
        lean = v;
        if (!frame) draw(performance.now());
      },
      stop() {
        disposed = true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        resize.disconnect();
        stage.style.removeProperty('--spark');
        document.removeEventListener('visibilitychange', wake);
        reduced.removeEventListener('change', reset);
      },
    };
  }
  return { root, parts, part: (key) => parts.get(key), id, animate };
}
