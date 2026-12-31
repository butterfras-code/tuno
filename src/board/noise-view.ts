import type { AudioController } from '../audio/controller.ts';
import type { PracticeStore } from '../practice/state.ts';
import { companionNames } from '../shared/brand/names.ts';
import { numberInput, select } from '../shared/ui/components.ts';
import { noiseWaits, type Of } from './model.ts';
import { dynamicOf, dynamics, levelOf, noiseRules, smoothed } from './noise.ts';
import { friends } from './faces.ts';
import { noiseStage } from './noise-stage.ts';
import { actionButton, btn, el, quick, row, sym, type View } from './ui.ts';

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};
const waitName = (s: number) => (s < 60 ? s + ' sec' : s / 60 + ' min');
/** News such as an arrival stays up this long. */
const NEWS = 3500;

/** Quiet brings the buddies in and noise sends them off, over a meter marked in dynamics. */
export function noisePanel(store: PracticeStore, audio: AudioController, d: Of<'noise'>, view: View) {
  const { body, controls, changed, dispose } = view;
  const rules = noiseRules(friends.length),
    stage = noiseStage();
  const words = el('strong', 'noise-words'),
    detail = el('span', 'noise-detail');
  words.role = 'status';
  const telling = el('div', 'noise-telling');
  telling.append(words, detail);

  const meter = el('div', 'noise-meter'),
    track = el('div', 'noise-track'),
    fill = el('div', 'noise-fill'),
    marks = el('div', 'noise-marks'),
    reading = el('output', 'noise-level');
  reading.ariaLive = 'off';
  reading.dataset.hint = 'Relative level from 0 to 100, not decibels';
  const names = dynamics.map((name) => el('i', '', name));
  marks.append(...names);
  marks.ariaHidden = 'true';
  const line = numberInput(5, 95, d.line);
  line.type = 'range';
  line.className = 'noise-line';
  line.ariaLabel = 'Quiet line';
  const paintLine = () => {
    meter.style.setProperty('--line', String(d.line));
    line.ariaValueText = d.line + ', ' + dynamicOf(d.line);
  };
  line.oninput = () => {
    d.line = line.valueAsNumber;
    paintLine();
    changed();
  };
  track.append(fill, line);
  meter.append(track, reading, marks);

  // One button to begin. While it listens the room below belongs to the buddies, and these wait in the frame.
  const listen = actionButton('transport', 'Start listening', audio.toggleMic);
  const stop = btn('Stop', audio.stopMic);
  stop.className = 'quick noise-stop';
  stop.ariaLabel = 'Stop listening';
  const again = sym('Start over', 'repeat', () => {
    rules.reset();
    stage.clear();
    news = undefined;
    paint();
  });
  const actions = row(listen);
  body.append(stage.node, telling, meter, actions);

  const wait = quick(
    'Quiet for each buddy',
    select(noiseWaits.map((value) => ({ value, label: waitName(value) }))),
    'How long the room stays quiet for each buddy',
  );
  wait.value = String(d.wait);
  wait.onchange = () => {
    d.wait = Number(wait.value);
    paint();
    changed();
  };
  // Without the panel behind them, the buddies sit in the yard itself.
  const bare = sym('Hide background', 'backdrop', () => {
    if (d.bare) delete d.bare;
    else d.bare = true;
    paintBare();
    changed();
  });
  function paintBare() {
    body.classList.toggle('bare', !!d.bare);
    bare.ariaPressed = String(!!d.bare);
  }
  paintBare();
  controls.append(wait, bare, again, stop);

  let level = 0,
    heardAt = -1,
    // A microphone that has given nothing but zeros is muted, and must not pass for a quiet room.
    sounded = false,
    nextAntic = 0,
    news: { text: string; until: number } | undefined;
  const announce = (text: string, ms = NEWS) => (news = { text, until: performance.now() + ms });
  /** The board's own sounds are not the room's. */
  const ownSound = () =>
    store.get().metronomePlaying
      ? 'the metronome plays'
      : store.get().tonePlaying
        ? 'the tone plays'
      : document.querySelector('.alarm-alert[open]')
        ? 'the alarm is up'
        : document.querySelector('.celebration[open]')
          ? 'you celebrate'
          : '';

  function hear(dt: number) {
    const ms = d.wait * 1000;
    for (const event of rules.hear(level, d.line, ms, dt)) {
      if (event === 'arrive') {
        const who = stage.arrive();
        if (!stage.toasting) announce(who === 'Squirrels' ? 'The squirrels sneak in' : companionNames[who] + ' sneaks in');
      }
      else if (event === 'leave') {
        const gone = stage.leave();
        if (gone) announce(gone === 'Squirrels' ? 'The squirrels slip away' : companionNames[gone] + ' slips away');
      } else if (event === 'toast') {
        const toast = stage.toast();
        if (toast) announce('What a quiet room!', toast.duration);
      } else {
        // The warning matters more than who just arrived.
        if (event === 'alert') news = undefined;
        stage.alert(event === 'alert');
      }
    }
    // The longer the quiet, the more they get up to.
    nextAntic -= dt;
    if (nextAntic > 0) return;
    const lively = rules.lively(ms);
    if (!rules.alert) stage.antic(lively);
    nextAntic = (22000 - 15000 * lively) * (0.7 + 0.6 * Math.random());
  }

  function paint() {
    const { micStatus, audioError } = store.get();
    const on = !['idle', 'requesting', 'error', 'interrupted'].includes(micStatus);
    const muffled = on ? ownSound() : '';
    // Keep the keyboard on whichever button is there.
    const focused = [listen, stop].includes(document.activeElement as HTMLButtonElement);
    if (actions.hidden !== on) {
      actions.hidden = on;
      stop.hidden = !on;
      if (focused) (on ? stop : listen).focus({ preventScroll: true });
    }
    listen.disabled = micStatus === 'requesting';
    if (news && performance.now() > news.until) news = undefined;
    let text: string,
      more = '';
    if (micStatus === 'requesting') text = 'Waiting for the microphone…';
    else if (micStatus === 'error' || micStatus === 'interrupted') {
      text = 'Not listening';
      more = audioError;
    } else if (!on) {
      text = rules.buddies ? 'Paused' : 'Quiet brings the buddies in';
      more = rules.buddies ? '' : 'Slide the line to the loudest sound that still counts as quiet.';
    } else if (muffled) {
      text = 'Not counting';
      more = 'Waiting while ' + muffled;
    } else if (!sounded) {
      text = 'No sound yet';
      more = 'Check that the microphone isn’t muted.';
    } else {
      const next = rules.next(d.wait * 1000);
      // Losing a buddy is news. So is being about to.
      text = news?.text ?? (rules.alert ? 'Softer, please' : rules.buddies ? 'Nice and quiet' : 'Listening…');
      more = !rules.buddies
        ? 'Two quiet seconds bring a buddy in.'
        : rules.alert
          ? 'They heard that'
          : (rules.streak >= 1000 ? 'Quiet for ' + clock(rules.streak) : '') +
            (next !== undefined ? ' · next buddy in ' + clock(Math.ceil(next / 1000) * 1000) : '');
    }
    if (words.textContent !== text) words.textContent = text;
    if (detail.textContent !== more) detail.textContent = more;
    const shown = on ? level : 0;
    meter.style.setProperty('--level', shown.toFixed(1));
    meter.style.setProperty('--strain', Math.min(1, rules.strain).toFixed(2));
    meter.classList.toggle('loud', on && !muffled && shown > d.line);
    meter.classList.toggle('muffled', !!muffled);
    const number = on ? String(Math.round(shown)) : '–';
    if (reading.textContent !== number) reading.textContent = number;
    const now = on ? dynamics.indexOf(dynamicOf(shown)) : -1;
    names.forEach((name, i) => name.classList.toggle('now', i === now));
    again.hidden = !rules.buddies;
  }

  paintLine();
  stop.hidden = true;
  const unsubscribe = store.subscribe((s) => {
    if (['idle', 'requesting', 'error', 'interrupted'].includes(s.micStatus)) {
      heardAt = -1;
      sounded = false;
      level = 0;
    } else if (s.pitchUpdatedAt !== heardAt && s.pitchUpdatedAt >= 0) {
      // A stalled page must not hand out a minute of quiet at once.
      const dt = heardAt < 0 ? 0 : Math.min(250, s.pitchUpdatedAt - heardAt);
      heardAt = s.pitchUpdatedAt;
      sounded ||= s.rms > 0.00001;
      level = smoothed(level, levelOf(s.rms), dt);
      if (sounded && !ownSound()) hear(dt);
    }
    paint();
  });
  paint();
  // Putting the meter away stops the microphone. The buddies keep their places.
  view.onHide = audio.stopMic;
  dispose(() => {
    unsubscribe();
    audio.stopMic();
    stage.dispose();
  });
}
