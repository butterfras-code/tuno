import { bed } from './bed.js';
import { smooth } from './motion.js';
import { actor } from './story/actor.js';
import * as acting from './story/acting.js';
import { picker } from './story/stills.js';

const encode = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const upholstery = bed(false).replaceAll('id="', 'id="uno-');
const cushion = (opacity) =>
  `<g id="uno-stage" opacity="${opacity}" transform="translate(-150 285) scale(1.85 1.7)">${upholstery}</g>`;

/** Uno in Storybook. Classic portraits come from ../classic-pack. */
export function portraitUno(crop = false, sleep = false) {
  if (crop) return encode(picker());
  return encode(
    sleep
      ? acting.picture(acting.asleep, acting.FRAME.bed, cushion(1))
      : acting.picture(acting.state('rest'), acting.FRAME.practice),
  );
}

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
    show: (m, flight, source, lean) =>
      art.draw(markup(story.aim(lean && story.listen ? story.listen(m, lean) : m, flight, source))),
  };
}

// `cast` holds the same buddy in each look, as the Companion in ../storybook/contract.ts. The two share one host clock and
// each answers for its own pose at any moment, so a change of theme mid-gesture continues instead of starting over.
// `redrawn` is told when a drawing has been replaced in place, so whoever holds a part can take it again.
export function performer(stage, flat, reduced, onBed, tuner = false, cast = {}, redrawn = () => {}) {
  const buddies = {};
  for (const [look, buddy] of Object.entries(cast)) if (buddy) buddies[look] = (!onBed && !tuner && buddy.seated) || buddy;
  const looks = Object.keys(buddies);
  const each = (of) => Object.fromEntries(looks.map((look) => [look, of(buddies[look], look)]));
  const family = () => (flat ? 'classic' : 'story');
  const story = () => buddies[family()];
  // Keep the same camera throughout a session.
  const mount = (m) => mountStory(onBed, tuner, m, story(), redrawn);
  // A buddy who lies down only on his bed stays seated where the page has none.
  const seated = (buddy) => Boolean(buddy.bedOnly) && !onBed && !tuner;
  const resting = each((buddy) => (seated(buddy) ? buddy.state('rest') : buddy.asleep));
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
    leanShown;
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
    art.show(pose, flight, source, lean);
  }
  const bitePoint = (m) => new DOMPoint().matrixTransform(story().biteMatrix(m));
  function theme(classicNow) {
    cancel();
    const matrix = flight >= 0 && flight < 1 ? art.treat.getScreenCTM() : null;
    flat = classicNow;
    pose = tracks ? tracks[family()].at(time).pose : resting[family()];
    const next = mount(pose);
    art.root.replaceWith(next.root);
    art = next;
    if (matrix) rebase(new DOMPoint().matrixTransform(matrix), flight);
    if (!tracks) return;
    render(time);
    if (!document.hidden) raf = requestAnimationFrame(action);
  }
  function rebase(screen, f) {
    const inverse = art.root.getScreenCTM()?.inverse();
    if (!inverse || f < 0 || f >= 1) return;
    source = story().origin(pose, f, screen.matrixTransform(inverse));
  }
  // Between gestures he still blinks. Everything else holds, so a quiet page stays quiet.
  function doze(value) {
    if (reduced.matches || value === 'sleep') return;
    blinking = setTimeout(
      () => {
        if (document.hidden || !stage.checkVisibility()) return doze(value);
        const began = performance.now(),
          open = pose;
        let drawn = -Infinity;
        const lid = (now) => {
          const t = (now - began) / 190;
          raf = t < 1 ? requestAnimationFrame(lid) : 0;
          if (t < 1 && now - drawn < (story().frameGap ?? 0)) return;
          drawn = now;
          const blink = t < 1 ? Math.max(open.blink, Math.sin(Math.PI * Math.max(0, t))) : open.blink;
          art.show({ ...open, blink }, flight, source, lean);
          if (t >= 1) doze(value);
        };
        lid(began);
      },
      3600 + Math.random() * 2400,
    );
  }
  function play(asked, instant = false, reward, elapsed = 0, handoff) {
    cancel();
    const value = seated(story()) && (asked === 'sleep' || asked === 'idle') ? 'rest' : asked;
    const still = instant || reduced.matches,
      begun = performance.now() - elapsed,
      catching = value === 'catch';
    const from = each((_, look) => (tracks ? tracks[look].at(time).pose : resting[look]));
    from[family()] = pose;
    // While new notes are introduced the notes do the moving. He is already up when the first arrives.
    const introducing = Boolean(stage.closest('.preview-introducing'));
    // A buddy chosen while a treat is in the air is already up, or he could not catch it.
    if (introducing || handoff)
      for (const look of looks) if (from[look].down > 0) from[look] = buddies[look].state('rest');
    // Finish a sit-pretty that was cued by the streak, even when the
    // learner supplies the next answer before the paws reach their apex.
    const raised = Number(!reward || pose.beg > 0);
    const lead = reward ? 0 : pose.beg >= 0.98 ? 0 : Math.max(150, 460 * (1 - pose.beg));
    const contact = reward ? reward.duration * (reward.marker ? 0.74 : 1) : 450;
    const waking = from[family()].down > 0.001;
    const duration = catching
      ? (reward?.duration ?? lead + 740)
      : value === 'sleep' || value === 'idle'
        ? 860
        : waking
          ? 650
          : ({ beg: 460, wag: 690 }[value] ?? 390);
    const quiet = ['sleep', 'idle', 'rest'].includes(value) || introducing;
    const call = { value, duration, reward, contact, lead, raised, quiet, tuner, lean };
    // A practice biscuit he has already caught is his to finish. Any later cue interrupts him.
    const since = performance.now() - start,
      before = tracks;
    const carried = (last) =>
      value === 'happy' && !still && last?.contact <= since && since < last.end
        ? { at: last.at, end: last.end, offset: since }
        : undefined;
    const carry = carried(before?.[family()]);
    tracks = each((buddy, look) => {
      const settled = { pose: buddy.shown(value), flight: catching ? 1 : -1 };
      return still && !(value === 'idle' && !reduced.matches)
        ? { end: 0, at: () => settled }
        : buddy.perform({ ...call, from: from[look], long: onBed && !tuner && !reward, carry: carried(before?.[look]) });
    });
    // The note preview brings its own toy, so there is nothing left for him to chew.
    if (reward && !reward.marker) for (const look of looks) tracks[look].contact = Infinity;
    start = begun;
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
    if (reward && !reward.marker) preview = bitePoint(tracks[family()].at(lead + contact).pose);
    const end = () => tracks[family()].end;
    let drawn = -Infinity;
    // A paired drawing can take longer to render. The clock and the last frame stay exact.
    const gap = story().frameGap ? story().frameGap * (value === 'idle' ? 2 : 1) : catching || carry ? 15 : 30;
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
      art.show(pose, flight, source, lean);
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
      const track = tracks?.[family()],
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
      const able = Boolean(story().listen);
      lean = able ? next : undefined;
      const wanted = JSON.stringify(lean);
      // A gesture under way draws him anyway. Between gestures this is the only thing moving.
      const now = performance.now();
      if (able && wanted !== leanShown && !raf && now - leaned >= (story().frameGap ?? 30)) {
        leaned = now;
        leanShown = wanted;
        art.show(pose, flight, source, lean);
      }
      return able;
    },
    play,
    theme,
    mouth(space = 'head') {
      const point = preview ?? bitePoint(pose);
      // A shared catch between partners belongs to the stage, independent of either head.
      return space === 'stage' ? point : point.matrixTransform(story().headMatrix(pose, art.root).inverse());
    },
    dispose() {
      cancel();
      action = undefined;
      document.removeEventListener('visibilitychange', resume);
      art.root.remove();
    },
  };
}
