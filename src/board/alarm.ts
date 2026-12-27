import type { Buddy } from '../shared/theme/buddy.ts';
import type { AlarmSound } from './model.ts';
import { animatedUno } from '../official/shared/ui/expectant-uno.ts';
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
    note.connect(gain).connect(ac.destination);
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

// Simultaneous finishes share one screen, sound and acknowledgment, even over an enlarged tool.
// Without a sound the screen is quiet, and a later finish with sound can still ring it.
type Alert = {
  owners: Set<symbol>;
  ringing: boolean;
  ring: (sound: AlarmSound) => void;
  stop: () => void;
  add: (message: string) => void;
  show: (brief: boolean) => void;
};
const briefly = 8000;
let active: Alert | undefined;
/** A silent timer is `brief`: its screen leaves by itself. The others wait for the teacher. */
export function alarm(sound: AlarmSound | undefined, message: string, brief = false, buddy?: Buddy) {
  const owner = Symbol();
  const group = (active ??= createAlert(buddy));
  group.add(message);
  group.owners.add(owner);
  if (sound) group.ring(sound);
  group.show(brief);
  return {
    // Leaving the page acknowledges a ringing alarm. A quiet one stays until it is dismissed.
    leave: () => {
      if (group.ringing) release();
    },
    stop: release,
  };
  function release() {
    group.owners.delete(owner);
    if (!group.owners.size) group.stop();
  }
}

function createAlert(friend?: Buddy): Alert {
  // An alarm takes the whole screen's attention. Ending a celebration first also returns focus
  // to the teacher's control, so stopping the alarm lands there again.
  document.querySelector<HTMLDialogElement>('.celebration')?.close();
  const words = keepTyping();
  const panel = el('dialog', 'ui-controls alarm-alert');
  const titles = el('div', 'alarm-titles');
  // The first timer's buddy looks up and greets. No treat: this is news, not praise.
  const buddy = animatedUno('time-up-', false, friend);
  const button = actionButton('primary', 'Dismiss', stop);
  const messages = new Set<string>();
  let silence: (() => void) | undefined;
  let waits = false,
    leaving = 0;
  const alert: Alert = {
    owners: new Set(),
    ringing: false,
    ring(sound) {
      if (alert.ringing) return;
      alert.ringing = true;
      button.textContent = 'Stop alarm';
      silence = startRinging(sound, stop);
    },
    stop,
    // Finishes that waited for the teacher can carry different times. Name each one once.
    add(text) {
      if (messages.has(text)) return;
      messages.add(text);
      titles.append(el('h2', '', text));
      titles.style.setProperty('--lines', String(messages.size));
      titles.style.setProperty('--length', String(Math.max(...[...messages].map((m) => m.length))));
      panel.ariaLabel = [...messages].join(', ');
    },
    show(brief) {
      waits ||= !brief;
      clearTimeout(leaving);
      if (!waits) leaving = window.setTimeout(stop, briefly);
      if (panel.open) return;
      panel.showModal();
      button.focus();
      buddy.pose('rest', true);
      buddy.pose('wag');
    },
  };
  panel.append(titles, buddy.node, button);
  document.body.append(panel);
  panel.oncancel = stop;
  panel.onclose = stop;
  panel.onclick = stop;
  // Browsers spend Escape on leaving full screen. End a ringing or passing screen with that same press.
  // Switching tabs also leaves full screen, and that event can arrive after the teacher returns.
  const full = !!document.fullscreenElement;
  const exited = () => {
    if (full && !document.fullscreenElement && (alert.ringing || !waits)) stop();
  };
  document.addEventListener('fullscreenchange', exited);
  panel.onkeydown = (e) => {
    if (words.take(e)) return e.preventDefault();
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    // A key already held down when the time ran out is not an answer to it.
    if (e.repeat) return;
    stop();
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
    if (e.key === ' ') e.preventDefault();
  };
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    active = undefined;
    clearTimeout(leaving);
    document.removeEventListener('fullscreenchange', exited);
    silence?.();
    buddy.dispose();
    panel.close();
    words.settle();
    panel.remove();
  }
  return alert;
}

// A teacher can be in the middle of a sentence when the time runs out. Until they pause, what they type
// still reaches their message, and a space or a new line is a word break and not an answer to the screen.
let typed = -Infinity;
const pauseLength = 900;
document.addEventListener(
  'keydown',
  (e) => {
    if ((e.target as Element).matches?.('textarea,input')) typed = performance.now();
  },
  true,
);
function keepTyping() {
  const field = document.activeElement;
  const text =
    field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && /^(text|url)$/.test(field.type))
      ? field
      : undefined;
  let caret = text?.selectionStart ?? 0,
    end = text?.selectionEnd ?? caret;
  // Closing the screen brings the field's focus back, but not always the cursor's place in it.
  const settle = () => {
    if (text && document.activeElement === text) text.setSelectionRange(caret, end);
  };
  const take = (e: KeyboardEvent) => {
    const now = performance.now();
    if (!text?.isConnected || now - typed > pauseLength || e.ctrlKey || e.metaKey || e.altKey) return false;
    const line = e.key === 'Enter' && text instanceof HTMLTextAreaElement;
    if (e.key !== 'Backspace' && e.key.length > 1 && !line) return false;
    typed = now;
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
