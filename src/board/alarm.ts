import type { Buddy } from '../shared/theme/buddy.ts';
import type { AlarmSound } from './model.ts';
import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
import { mixedOutput } from '../shared/audio/mix.ts';
import { isMuted, isPlaying, muteButton, watchMute } from './mute.ts';
import { holdMessage } from './message.ts';
import { actionButton, el } from './ui.ts';

let chime: AudioContext | undefined;
export function arm(preview?: AlarmSound) {
  try {
    chime ??= new AudioContext();
    void chime
      .resume()
      .then(() => {
        if (preview && !document.hidden) play(preview, 0.22);
      })
      .catch(() => {});
  } catch {
    /* Visual cues always work. */
  }
}

const patterns = {
  Chime: { pitches: [659, 880, 1109], gap: 0.15, length: 0.55 },
  Bells: { pitches: [988, 784, 988, 784], gap: 0.32, length: 0.6 },
  Beep: { pitches: [880, 880, 880], gap: 0.24, length: 0.18 },
};

function play(sound: AlarmSound, peak: number, alert = false) {
  const ac = chime;
  if (!ac || ac.state !== 'running') return;
  const { pitches, gap, length } = patterns[sound];
  const notes = pitches.map((hz, i) => {
    const note = ac.createOscillator(),
      gain = ac.createGain(),
      at = ac.currentTime + i * gap;
    note.type = sound === 'Bells' || (alert && sound === 'Beep') ? 'triangle' : 'sine';
    note.frequency.value = hz;
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    // Hold the attack for an audible pulse, then decay before the next note.
    if (alert) gain.gain.setValueAtTime(peak, at + Math.min(gap * 0.7, length * 0.75));
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    note.connect(gain).connect(mixedOutput(ac));
    note.start(at);
    note.stop(at + length + 0.01);
    return note;
  });
  return () => {
    for (const note of notes) {
      note.disconnect();
      note.stop();
    }
  };
}

export function ring() {
  play('Chime', 0.11);
}

// Live finishes share one stop. A missed finish needs its own acknowledgment,
// even when two timers show exactly the same time.
type Live = { message: string; buddy: Buddy; sound?: AlarmSound };
type Missed = { message: string; buddy: Buddy; due: number; acknowledge: () => void };
type Notice = Live | Missed;
const briefly = 8000;
let active: ReturnType<typeof createAlert> | undefined;
export function alarm(notice: Notice) {
  const group = (active ??= createAlert(notice.buddy));
  return group.add(notice);
}

function createAlert(who: Buddy) {
  // An alarm takes the whole screen's attention. Ending a celebration first also returns focus
  // to the teacher's control, so stopping the alarm lands there again.
  document.querySelector<HTMLDialogElement>('.celebration')?.close();
  const words = keepTyping();
  const panel = el('dialog', 'ui-controls alarm-alert');
  const titles = el('div', 'alarm-titles');
  // The buddy of the timer named first looks up and greets. No treat: this is news, not praise.
  let buddy = animatedUno('time-up-', false, who);
  const button = actionButton('primary', 'Dismiss', answer);
  // This screen covers the dock, so it brings its own way to quiet the room and leave the news up.
  const mute = muteButton();
  const live = new Set<Live>();
  const missed: Missed[] = [];
  let silence: (() => void) | undefined;
  let leaving = 0;

  function render() {
    if (!live.size) {
      clearTimeout(leaving);
      silence?.();
      silence = undefined;
      if (!missed.length) return close();
    }
    const messages = new Set([...live].map((n) => n.message));
    if (missed[0]) messages.add(missed[0].message);
    titles.replaceChildren(...[...messages].map((text) => el('h2', '', text)));
    titles.style.setProperty('--lines', String(messages.size));
    titles.style.setProperty('--length', String(Math.max(...[...messages].map((m) => m.length))));
    panel.ariaLabel = [...messages].join(', ');
    label();
    const next = ([...live][0] ?? missed[0]!).buddy;
    if (panel.open && next === who) return;
    if (next !== who) {
      who = next;
      buddy.dispose();
      const last = buddy.node;
      buddy = animatedUno('time-up-', false, who);
      last.replaceWith(buddy.node);
    }
    if (!panel.open) {
      panel.showModal();
      button.focus();
    }
    buddy.pose('rest', true);
    buddy.pose('wag');
  }
  function label() {
    button.textContent = silence && !isMuted() ? 'Stop alarm' : 'Dismiss';
    // A silent alarm can still cover a metronome. With no sound at all there is nothing to mute.
    if (!silence && !isPlaying()) {
      if (document.activeElement === mute.node) button.focus();
      mute.node.remove();
    } else if (!mute.node.isConnected) panel.append(mute.node);
  }
  const unwatch = watchMute(label);
  function endLive() {
    live.clear();
    render();
  }
  function answer() {
    if (live.size) return endLive();
    missed.shift()?.acknowledge();
    render();
  }
  function add(notice: Notice) {
    if ('due' in notice) {
      missed.push(notice);
      missed.sort((a, b) => a.due - b.due);
    } else {
      live.add(notice);
      clearTimeout(leaving);
      if (notice.sound) silence ??= startRinging(notice.sound, endLive);
      if (!silence) leaving = window.setTimeout(endLive, briefly);
    }
    render();
    return {
      leave() {
        if (silence) endLive();
      },
      stop() {
        if ('due' in notice) {
          const index = missed.indexOf(notice);
          if (index < 0) return;
          missed.splice(index, 1);
        } else if (!live.delete(notice)) return;
        render();
      },
    };
  }
  panel.append(titles, buddy.node, button);
  document.body.append(panel);
  panel.oncancel = (event) => {
    event.preventDefault();
    answer();
  };
  panel.onclick = (event) => {
    const target = event.target as Node;
    if (!button.contains(target) && !mute.node.contains(target)) answer();
  };
  // Browsers spend Escape on leaving full screen. End a ringing or passing screen with that same press.
  // Switching tabs also leaves full screen, and that event can arrive after the teacher returns.
  const full = !!document.fullscreenElement;
  const exited = () => {
    if (full && !document.fullscreenElement && live.size) endLive();
  };
  document.addEventListener('fullscreenchange', exited);
  panel.onkeydown = (e) => {
    if (e.target === mute.node && (e.key === 'Enter' || e.key === ' ')) return;
    if (words.take(e)) return e.preventDefault();
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    // A key already held down when the time ran out is not an answer to it.
    if (e.repeat) return;
    answer();
    // Focus is back on the teacher's control. The rest of a long press must not work it.
    const held = (next: KeyboardEvent) => {
      if (next.repeat) next.preventDefault();
      else release();
    };
    const release = () => {
      document.removeEventListener('keydown', held, true);
      document.removeEventListener('keyup', up, true);
    };
    const up = (next: KeyboardEvent) => {
      next.preventDefault();
      release();
    };
    document.addEventListener('keydown', held, true);
    document.addEventListener('keyup', up, true);
  };
  panel.onkeyup = (e) => {
    if (e.key === ' ' && e.target !== mute.node) e.preventDefault();
  };
  function close() {
    active = undefined;
    unwatch();
    mute.dispose();
    document.removeEventListener('fullscreenchange', exited);
    buddy.dispose();
    panel.close();
    words.settle();
    panel.remove();
  }
  return { add };
}

// A teacher can be in the middle of a sentence when the time runs out. Until they pause, what they type
// still reaches their message, and a space or a new line is a word break and not an answer to the screen.
let typed = -Infinity;
const pauseLength = 900;
document.addEventListener(
  'keydown',
  (e) => {
    if ((e.target as Element).matches?.('textarea,input,.message')) typed = performance.now();
  },
  true,
);
function keepTyping() {
  const field = document.activeElement;
  const text =
    field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && /^(text|url)$/.test(field.type))
      ? field
      : undefined;
  // An announcement keeps its own caret and styles.
  const message = holdMessage(field);
  let caret = text?.selectionStart ?? 0,
    end = text?.selectionEnd ?? caret;
  // Closing the screen brings the field's focus back, but not always the cursor's place in it.
  const settle = () => {
    message?.settle();
    if (text && document.activeElement === text) text.setSelectionRange(caret, end);
  };
  const take = (e: KeyboardEvent) => {
    const now = performance.now();
    if (!(message ? field : text)?.isConnected || now - typed > pauseLength || e.ctrlKey || e.metaKey || e.altKey) return false;
    const line = e.key === 'Enter' && (!!message || text instanceof HTMLTextAreaElement);
    if (e.key !== 'Backspace' && e.key.length > 1 && !line) return false;
    typed = now;
    if (message) {
      if (e.key === 'Backspace') message.erase();
      else message.type(line ? '\n' : e.key);
      return true;
    }
    if (!text) return false;
    const words = e.key === 'Backspace' ? '' : line ? '\n' : e.key;
    const start = !words && caret === end ? Math.max(0, caret - 1) : caret;
    if (text.maxLength >= 0 && text.value.length - (end - start) + words.length > text.maxLength) return true;
    text.setRangeText(words, start, end, 'end');
    caret = end = start + words.length;
    text.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };
  return { take, settle };
}

function startRinging(sound: AlarmSound, stop: () => void) {
  let peak = 0.34;
  let ringing = true;
  let cancel: (() => void) | undefined;
  function pulse() {
    cancel?.();
    cancel = play(sound, peak, true);
    peak = Math.min(0.5, peak + 0.04);
  }
  pulse();
  // Browsers can suspend audio in a hidden tab. Sound as soon as it resumes.
  if (chime && chime.state !== 'running')
    void chime
      .resume()
      .then(() => {
        if (ringing) pulse();
      })
      .catch(() => {});
  const repeat = window.setInterval(pulse, sound === 'Bells' ? 1900 : 1350);
  const timeout = window.setTimeout(stop, 60000);
  return () => {
    ringing = false;
    clearInterval(repeat);
    clearTimeout(timeout);
    cancel?.();
  };
}
