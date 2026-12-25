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

// Simultaneous finishes share one sound and acknowledgment, even over an enlarged tool.
let active: { stop: () => void; add: (message: string) => void; owners: Set<symbol> } | undefined;
export function alarm(sound: AlarmSound, message: string) {
  const owner = Symbol();
  if (!active) {
    // An alarm takes the whole screen's attention. Ending a celebration first also returns focus
    // to the teacher's control, so stopping the alarm lands there again.
    document.querySelector<HTMLDialogElement>('.celebration')?.close();
    const panel = el('dialog', 'board-dialog ui-controls alarm-alert');
    const stop = actionButton('primary', 'Stop alarm', dismiss);
    const messages = new Set<string>();
    // Finishes that waited for the teacher can carry different times. Name each one once.
    const add = (text: string) => {
      if (messages.has(text)) return;
      messages.add(text);
      stop.before(el('h2', '', text));
      panel.ariaLabel = [...messages].join(', ');
    };
    panel.append(stop);
    add(message);
    document.body.append(panel);
    panel.showModal();
    stop.focus();
    const owners = new Set<symbol>();
    active = { stop: dismiss, add, owners };
    let peak = 0.34;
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
          if (active?.owners === owners) pulse();
        })
        .catch(() => {});
    const repeat = window.setInterval(pulse, sound === 'Bells' ? 1900 : 1350);
    const timeout = window.setTimeout(dismiss, 60000);
    panel.oncancel = dismiss;
    panel.onclose = dismiss;
    // Browsers spend Escape on leaving full screen. Silence the alarm with that same press.
    // Switching tabs also leaves full screen, and that event can arrive after the teacher returns.
    const full = !!document.fullscreenElement;
    const exited = () => {
      if (full && !document.fullscreenElement) dismiss();
    };
    document.addEventListener('fullscreenchange', exited);
    function dismiss() {
      if (active?.owners !== owners) return;
      active = undefined;
      clearInterval(repeat);
      clearTimeout(timeout);
      document.removeEventListener('fullscreenchange', exited);
      cancel?.();
      panel.close();
      panel.remove();
    }
  }
  const group = active;
  group.add(message);
  group.owners.add(owner);
  return () => {
    group.owners.delete(owner);
    if (!group.owners.size) group.stop();
  };
}
