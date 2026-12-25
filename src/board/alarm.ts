import type { AlarmSound } from './model.ts';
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

// Simultaneous finishes share one sound and acknowledgment, even over an enlarged tool. Without a
// sound the pop-up waits quietly for the teacher, and a later finish with sound can still ring it.
type Alert = {
  owners: Set<symbol>;
  ringing: boolean;
  ring: (sound: AlarmSound) => void;
  stop: () => void;
  add: (message: string) => void;
  show: () => void;
};
let active: Alert | undefined;
export function alarm(sound: AlarmSound | undefined, message: string) {
  const owner = Symbol();
  const group = (active ??= createAlert());
  group.add(message);
  group.owners.add(owner);
  if (sound) group.ring(sound);
  group.show();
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

function createAlert(): Alert {
  // An alarm takes the whole screen's attention. Ending a celebration first also returns focus
  // to the teacher's control, so stopping the alarm lands there again.
  document.querySelector<HTMLDialogElement>('.celebration')?.close();
  const panel = el('dialog', 'board-dialog ui-controls alarm-alert');
  const button = actionButton('primary', 'Dismiss', stop);
  const messages = new Set<string>();
  let silence: (() => void) | undefined;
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
      button.before(el('h2', '', text));
      panel.ariaLabel = [...messages].join(', ');
    },
    show() {
      if (panel.open) return;
      panel.showModal();
      button.focus();
    },
  };
  panel.append(button);
  document.body.append(panel);
  panel.oncancel = stop;
  panel.onclose = stop;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    active = undefined;
    silence?.();
    panel.close();
    panel.remove();
  }
  return alert;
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
  // Browsers spend Escape on leaving full screen. Silence the alarm with that same press.
  // Switching tabs also leaves full screen, and that event can arrive after the teacher returns.
  const full = !!document.fullscreenElement;
  const exited = () => {
    if (full && !document.fullscreenElement) stop();
  };
  document.addEventListener('fullscreenchange', exited);
  return () => {
    ringing = false;
    clearInterval(repeat);
    clearTimeout(timeout);
    document.removeEventListener('fullscreenchange', exited);
    cancel?.();
  };
}
