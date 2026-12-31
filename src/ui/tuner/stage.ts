import './tuner.css';
import type { AudioController } from '../../audio/controller.ts';
import { noteName } from '../../music/pitch.ts';
import { TUNER_ACCURACIES } from '../../music/tool-options.ts';
import { animatedUno } from '../../official/shared/ui/expectant-uno.ts';
import { treat } from '../../official/ui/tuner-art.ts';
import { fromTarget, LIMITS, pitchReading, type PracticeState, type PracticeStore } from '../../practice/state.ts';
import { tunerAnimation } from '../../practice/tuner-animation.ts';
import { buddyName, getBuddy, subscribeBuddy, type Buddy } from '../../shared/theme/buddy.ts';
import { subscribeTheme } from '../../shared/theme/state.ts';
import { button, el } from '../../shared/ui/components.ts';
import micAsset from '../../assets/mic.svg';
import { createDial } from './dial.ts';
import { writeNote } from './note-text.ts';
import { clamp, roomFor, signed, textWidth, type Room } from './room.ts';
import { createStance, createTrail, createWalk, STEP } from './trail.ts';

/** One easy step with each foot takes this long. */
const STRIDE = 760;
const FAR = LIMITS.tunerTarget.max;
/** A drag this short is a tap, and this close to the center settles on it. */
const TAP_PX = 5, SETTLE_CENTS = 2.5;
/** With a moved target, a note this close is told to hold steady. Farther off, it is told which way to go. */
const CLOSE_CENTS = 5;

function layer(name: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `tuner-art ${name}`);
  svg.setAttribute('aria-hidden', 'true');
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  svg.append(group);
  return { svg, group };
}

export function micIcon() {
  const icon = el('span', 'control-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.style.maskImage = `url(${JSON.stringify(micAsset)})`;
  return icon;
}

/** A Show & Tail panel chooses its own buddy, and has no toolbar for the microphone or its messages. */
export type Panel = { prefix: string; buddy: () => Buddy };

/** The gauge, the words beside it, and the buddy. The Tuner and Show & Tail both use this one. */
export function tunerStage(store: PracticeStore, audio: AudioController, panel?: Panel) {
  const node = el('div', panel ? 'tuner-stage tuner-stage--panel' : 'tuner-stage');
  const who = panel?.buddy ?? getBuddy, called = () => buddyName(who());
  const invite = () => panel ? 'Start mic' : `Wake ${called()}!`;
  const ground = layer('tuner-ground'), back = layer('tuner-back'), front = layer('tuner-front');

  const words = el('div', 'pitch-readout');
  const line = el('div', 'pitch-line');
  const note = el('p', 'pitch-note', '—');
  const cents = el('p', 'pitch-detail');
  const amount = el('span', 'pitch-cents'), unit = el('span', 'pitch-unit');
  cents.append(amount, ' ', unit);
  const hint = el('p', 'pitch-feedback', 'Ready when you are.');
  line.append(note, cents);
  words.append(line, hint);

  const friend = el('div', 'tuner-friend tuner-friend--sleeping');
  const listening = () => ['requesting', 'listening', 'no-signal', 'unreliable'].includes(store.get().micStatus);
  const cast = () => {
    const next = panel ? animatedUno(panel.prefix, false, who(), 'tuner') : animatedUno('', true, undefined, 'tuner');
    next.pose('sleep');
    next.node.addEventListener('click', () => { if (!listening()) audio.toggleMic(); });
    friend.append(next.node);
    return next;
  };
  let dog = cast();
  const wake = button(invite(), audio.toggleMic);
  wake.classList.add('wake-uno-button');
  const wakeLabel = el('span', '', invite());
  wake.replaceChildren(micIcon(), wakeLabel);
  const stop = button('Stop', audio.toggleMic);
  stop.classList.add('tuner-stop');

  const caption = el('div', 'hold-caption');
  const holdStatus = el('p', 'hold-status');
  holdStatus.setAttribute('role', 'status');
  const hold = el('progress', 'hold-progress');
  hold.max = 1; hold.value = 0;
  hold.setAttribute('aria-label', 'Steady pitch hold');
  const prize = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  prize.setAttribute('viewBox', '-66 -48 132 96');
  prize.setAttribute('class', 'hold-treat');
  prize.setAttribute('aria-hidden', 'true');
  caption.append(holdStatus, hold, prize);

  // Aim somewhere other than the center of a note: a clarinet barrel wants a sharp F♯, and a third sits low in a chord.
  const grip = el('div', 'tuner-target');
  for (const [name, value] of Object.entries({ role: 'slider', tabindex: 0, 'aria-label': 'Tuning target', 'aria-orientation': 'vertical', 'aria-valuemin': -FAR, 'aria-valuemax': FAR }))
    grip.setAttribute(name, String(value));
  grip.title = 'Drag to move the target';
  const aim = (value: number) => store.dispatch({ type: 'tuner-target', value: clamp(Math.round(value), -FAR, FAR) || 0 });
  const reset = button('Reset', () => { aim(0); grip.focus({ preventScroll: true }); });
  reset.classList.add('tuner-reset');
  node.append(ground.svg, back.svg, friend, front.svg, words, caption, wake, grip, reset);
  if (panel) {
    node.append(stop);
    // Show & Tail answers a tap on these even right after a panel was resized by touch.
    wake.classList.add('control--transport'); stop.classList.add('control--transport');
  }

  const walk = createWalk(), stance = createStance(), dial = createDial(back.group, front.group), trail = createTrail(back.group, front.group, walk);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let room: Room | null = null, drawn = '', from: { x: number; y: number; by: number } | null = null, moving = false;
  let then = 0, head = 0, glad = 0, facing = 0, slope = 0, seated = '';
  const gauge = () => store.get().tunerView === 'trail' ? trail : dial;
  const limits = () => TUNER_ACCURACIES.find(option => option.value === store.get().tunerAccuracy)!;

  function fitWords({ wide, roomy, short, layout, h, left, column }: Room) {
    const side = layout === 'small', unitSize = (size: number) => Math.max(12, size * .17);
    const hintSize = wide ? Math.min(44, h * .125, column * .145) : roomy ? Math.min(30, h * .07) : 18;
    // Fit the widest note name once, so the size never changes between notes.
    let size = Math.round(wide ? Math.min(132, h * .36) : roomy ? h * .175 : h * .17);
    const needs = (s: number) => textWidth('G♯4', s, 1000, -.045) + s * .12 + textWidth('cents below target', unitSize(s), 800);
    while (needs(size) > (side ? column - 78 : column) && size > 30) size--;
    const baseline = h * (wide ? short ? .37 : .42 : .165);
    node.dataset.layout = layout;
    node.toggleAttribute('data-short', short);
    node.toggleAttribute('data-snug', wide && column < 320);
    const set = (name: string, value: number) => words.style.setProperty(name, `${value.toFixed(1)}px`);
    set('--note', size); set('--unit', unitSize(size)); set('--hint', hintSize);
    set('--left', left); set('--column', column); set('--baseline', baseline);
  }
  /** Everything that stays put between one change of size or setting and the next. */
  function draw() {
    const state = store.get();
    if (!room) return;
    const { enterCents, leaveCents } = limits();
    const key = [room.w, room.h, state.tunerView, state.tunerTarget, enterCents, leaveCents, state.showUno, who(), moving].join();
    if (key === drawn) return;
    drawn = key;
    prize.innerHTML = treat(who());
    const setting = { enter: enterCents, leave: leaveCents, target: state.tunerTarget, moving };
    if (state.tunerView === 'trail') trail.draw(room, setting, state.showUno ? who() : null);
    else dial.draw(room, setting, state.showUno ? dog.seat : null);
    node.dataset.view = state.tunerView;
    const { x, y } = gauge().grip;
    grip.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    seated = '';
  }
  function resize() {
    const w = node.clientWidth, h = node.clientHeight;
    // Without its stylesheet the layers stack up, and every redraw would make the stage taller.
    if (!w || !h || getComputedStyle(ground.svg).position !== 'absolute') return;
    room = roomFor(w, h);
    for (const { svg } of [ground, back, front]) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const hill = (name: string, a: number, b: number, c: number, d: number) =>
      `<path class="${name}" d="M0 ${h * a}Q${w * .27} ${h * b} ${w * .55} ${h * c}T${w} ${h * d}V${h}H0Z"/>`;
    ground.group.innerHTML = hill('tuner-hill', .78, .64, .76, .72) + hill('tuner-hill--near', .88, .77, .87, .84);
    fitWords(room);
    drawn = '';
  }
  /** Put the buddy in front of the dial, or asleep beside the house on the street. */
  function seat(asleep: boolean, up: boolean) {
    if (!room) return;
    const shape = dog.seat, inDial = store.get().tunerView === 'dial';
    const key = `${asleep}:${up && inDial}|${inDial}:${shape.awake}:${shape.asleep}:${drawn}`;
    if (key === seated) return;
    // Only the buddy's own moves glide. A new size or view is simply drawn there.
    const glide = seated.split('|')[1] === key.split('|')[1] && !reduced.matches;
    seated = key;
    let size, x, y, floor = room.h;
    if (inDial) {
      const at = dial.seat;
      floor = at.floor;
      size = at.r * (asleep ? shape.asleep * (room.wide ? 1 : 1.07) : shape.awake);
      if (shape.labelReach) size = Math.min(size, Math.max(1, at.clearance - 4) / shape.labelReach);
      // A tall, narrow panel has room for the head but not always for a tail beside it.
      if (panel && !asleep && shape.reach) size = Math.min(size, (Math.min(at.x, room.w - at.x) - 3) / shape.reach);
      x = at.x - size * (asleep ? shape.ground : shape.head)[0]!;
      y = asleep ? floor - (room.wide ? 14 : Math.max(19, at.r * .17)) - size * shape.ground[1]! : at.y - size * (shape.head[1]! - (up ? shape.rise : 0));
    } else {
      const at = trail.seat;
      size = at.width * shape.asleep * .87;
      x = at.x - size * shape.ground[0]!; y = at.y - size * shape.ground[1]!;
    }
    friend.style.height = `${floor}px`;
    dog.node.classList.toggle('tuner-dog--glide', glide);
    dog.node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(size / 400).toFixed(4)})`;
  }

  function write(state: PracticeState, reading: ReturnType<typeof pitchReading>, tuned: boolean, live: boolean) {
    const say = (target: HTMLElement, text: string) => { if (target.textContent !== text) target.textContent = text; };
    const shown = reading ? Math.round(reading.cents) || 0 : 0;
    const off = reading ? reading.cents - state.tunerTarget : 0;
    const aimed = fromTarget(state), steady = tuned && (!aimed || aimed.cents <= CLOSE_CENTS);
    writeNote(note, reading ? reading.writtenNote : null);
    say(amount, aimed ? aimed.off ? String(aimed.cents) : '' : reading ? tuned ? signed(shown) : String(Math.abs(shown)) : '');
    say(unit, aimed ? aimed.unit : !reading ? '' : tuned ? 'cents · in tune' : `cents${shown > 0 ? ' sharp' : shown < 0 ? ' flat' : ''}`);
    const trouble = panel && !live && ['error', 'interrupted'].includes(state.micStatus) ? state.audioError : '';
    words.classList.toggle('pitch-readout--trouble', !!trouble);
    say(hint, trouble ? `Mic off · ${trouble}` : moving ? `Target ${signed(state.tunerTarget)}`
      : reading ? steady ? live ? 'Hold steady.' : 'Right there.' : off > 0 ? 'A little lower.' : 'A little higher.'
      : live ? 'Play a note.' : state.micStatus === 'requesting' ? 'Waiting for the mic.' : 'Ready when you are.');
    // A resting tuner has room for a greeting where the note goes.
    words.classList.toggle('pitch-readout--idle', !reading && !live && !moving);
    node.dataset.tuned = String(tuned);
    // The pitch needs the space on a short phone while the target is moved.
    const full = `Hold a note to give ${called()} a treat`;
    const brief = panel ? state.tunerTarget !== 0 || !!room && textWidth(full, 14, 800) > (room.wide ? Math.min(258, room.w * .32 - 72) * 2 : room.w - 132)
      : state.tunerTarget !== 0 && (room?.short || room?.layout === 'small' || room!.w < 340 || room!.column < 250);
    say(holdStatus, !live ? '' : !state.showUno ? 'Hold a note steady' : brief ? 'Hold it for a treat' : full);
    caption.hidden = !live;
    node.toggleAttribute('data-live', live);
    wake.hidden = live || reading !== null || (!state.showUno && !panel) || state.micStatus === 'requesting';
    say(wakeLabel, invite());
    stop.hidden = !listening();
    stop.setAttribute('aria-label', state.micStatus === 'requesting' ? 'Cancel microphone request' : 'Stop mic');
    say(stop, state.micStatus === 'requesting' ? 'Cancel' : 'Stop');
    friend.classList.toggle('tuner-friend--sleeping', !live);
  }

  function paint(result: { inTune: boolean; pose: Parameters<typeof dog.pose>[0]; progress: number }, live: boolean) {
    const state = store.get(), reading = pitchReading(state), now = performance.now(), passed = now - then, dt = Math.min(100, passed);
    then = now;
    const tuned = result.inTune && reading !== null, name = reading ? noteName(reading.writtenNote) : '';
    const value = reading?.cents ?? null, off = value === null ? 0 : clamp(value - state.tunerTarget);
    write(state, reading, tuned, live);
    hold.value = live ? result.progress : 0;
    dog.pose(live ? result.pose : 'sleep');
    if (!live) walk.clear();
    const sampled = live && walk.hear(dt, value, name, tuned, reduced.matches);
    const stands = stance.hear(passed, value, state.tunerTarget, live, tuned, reduced.matches);
    if (!room || node.closest('[hidden]')) return;
    draw();
    const inDial = state.tunerView === 'dial';
    // On the street an awake buddy is the one on the leash.
    friend.hidden = !state.showUno || (!inDial && (live || value !== null));
    // Sitting pretty happens lower down, so it never covers the scale.
    seat(!live, result.pose === 'beg' || result.pose === 'catch');
    // The marker is exact. The buddy follows gently, so a wobbling beginner does not make them twitch.
    const ease = (time: number) => reduced.matches || !live ? 1 : 1 - Math.exp(-dt / time);
    const goal = reduced.matches ? tuned || value === null ? 0 : Math.sign(off) * 24 : tuned ? off * .3 : off;
    head += ((live ? goal : 0) - head) * ease(190);
    glad += (Number(tuned) - glad) * ease(90);
    facing += (Number(live && inDial && result.pose !== 'beg' && result.pose !== 'catch') - facing) * ease(120);
    const lean = { hearing: value !== null, cents: +head.toFixed(1), glad: +glad.toFixed(2), amount: facing > .99 ? 1 : +facing.toFixed(2) };
    dog.lean(friend.hidden || !inDial ? null : lean);
    const sound = { cents: value, tuned, mode: value !== null ? 'live' as const : live ? 'quiet' as const : 'asleep' as const };
    if (inDial) dial.move(sound);
    else {
      if (sampled || !live) trail.steps();
      slope = reduced.matches ? 0 : slope + (walk.slope(value, name) * 2.2 - slope) * ease(160);
      // The feet come to rest under the buddy as the street stops.
      const swing = reduced.matches ? 0 : Math.sin(walk.feet / STRIDE * 2 * Math.PI) * Math.min(1, live ? walk.pace : 1);
      const still = (distance: number) => reduced.matches ? Math.floor(distance / STEP) * STEP : distance;
      trail.move(sound, stands, slope, still(walk.t), still(walk.ground), swing);
    }
  }
  const animation = tunerAnimation(store, paint);

  const where = (event: PointerEvent) => {
    const box = node.getBoundingClientRect();
    // A panel shows the stage enlarged or reduced.
    const scale = box.width / node.offsetWidth || 1;
    return gauge().grip.at((event.clientX - box.left) / scale, (event.clientY - box.top) / scale);
  };
  grip.addEventListener('pointerdown', event => {
    if (event.button) return;
    grip.setPointerCapture(event.pointerId);
    from = { x: event.clientX, y: event.clientY, by: store.get().tunerTarget - where(event) };
  });
  grip.addEventListener('pointermove', event => {
    if (!from || !moving && Math.hypot(event.clientX - from.x, event.clientY - from.y) < TAP_PX) return;
    moving = true;
    grip.classList.add('tuner-target--moving');
    const value = where(event) + from.by;
    aim(Math.abs(value) < SETTLE_CENTS ? 0 : value);
    animation.wake();
  });
  const drop = () => {
    from = null; moving = false;
    grip.classList.remove('tuner-target--moving');
    animation.wake();
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) grip.addEventListener(type, drop);
  grip.addEventListener('dblclick', () => aim(0));
  grip.addEventListener('keydown', event => {
    const steps: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 };
    const by = steps[event.key];
    if (by) aim(store.get().tunerTarget + by);
    else if (event.key === 'Home') aim(-FAR);
    else if (event.key === 'End') aim(FAR);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  const redraw = () => { drawn = ''; seated = ''; animation.wake(); };
  const observer = new ResizeObserver(() => { resize(); animation.wake(); });
  observer.observe(node);
  void document.fonts?.ready.then(() => { if (room) { fitWords(room); redraw(); } });
  const stops = [...panel ? [] : [subscribeBuddy(redraw)], subscribeTheme(redraw)];
  reduced.addEventListener('change', redraw);
  return {
    node,
    update(state: PracticeState) {
      const target = state.tunerTarget, says = target ? `${Math.abs(target)} cents ${target > 0 ? 'above' : 'below'} the center` : 'Center of the note';
      grip.setAttribute('aria-valuenow', String(target));
      grip.setAttribute('aria-valuetext', says);
      reset.hidden = !target;
      reset.setAttribute('aria-label', `Reset the target. It is ${says}.`);
      if (!state.showUno) friend.hidden = true;
      // Missing evidence clears immediately, without waiting for the next paint.
      const live = ['listening', 'unreliable', 'no-signal'].includes(state.micStatus);
      if (!pitchReading(state)) write(state, null, false, live);
      if (!live) stance.fresh();
      animation.wake();
    },
    /** A panel's buddy was changed. */
    recast() { dog.dispose(); dog.node.remove(); dog = cast(); redraw(); },
    dispose() {
      observer.disconnect(); stops.forEach(stop => stop()); reduced.removeEventListener('change', redraw);
      animation.dispose(); dog.dispose();
    },
  };
}
