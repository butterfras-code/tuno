import { scheduleClick } from '../audio/click.ts';
import { activityClickVolume } from '../audio/click-volume.ts';
import { button } from '../ui/components.ts';
import type { activeRoom } from './connection.ts';

export function relayClick(room: NonNullable<ReturnType<typeof activeRoom>>) {
  const projector = room.role === 'projector';
  const key = 'tuno.class.' + (projector ? 'projectorMuted.' : 'teacherClick.') + room.code;
  const enableLabel = projector ? 'Enable projector click' : 'Play click on this device';
  const muteLabel = projector ? 'Mute projector click' : 'Mute click on this device';
  let audio: AudioContext | undefined, timer: number | undefined;
  let turn = '', opening = 0, lastBeat = -1;
  const control = button(enableLabel, () => {
    const enable = audio?.state !== 'running';
    if (projector ? !enable : enable) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
    if (enable) enableAudio();
    else closeAudio();
  });

  function tick() {
    clearTimeout(timer);
    const state = room.state, relay = state?.classMode?.relay;
    if (!state || !relay?.opens || relay.phase !== 'playing' || state.classMode?.paused ||
      room.ended || !room.connected || document.hidden) return;
    const token = state.round + '/' + relay.turn;
    if (token !== turn) {
      turn = token;
      opening = room.receivedAtMonotonic + relay.opens - state.now;
      lastBeat = -1;
    }
    if (audio?.state !== 'running') return;
    const duration = 60000 / relay.bpm;
    const elapsed = performance.now() - opening;
    const beat = Math.floor(elapsed / duration);
    if (beat >= 4) return;
    if (beat >= 0 && beat !== lastBeat) {
      lastBeat = beat;
      // Enabling audio or returning to the tab mid-beat waits for the next boundary.
      if (elapsed - beat * duration < Math.min(100, duration / 2))
        scheduleClick(audio, {time: audio.currentTime, beat, part: 0, downbeat: beat === 0},
          {accent: true, clickVolume: activityClickVolume(130), clickSound: 'wood'});
    }
    if (beat < 3) timer = window.setTimeout(tick, Math.max(1, Math.ceil((Math.max(-1, beat) + 1) * duration - elapsed)));
  }

  function closeAudio() {
    clearTimeout(timer);
    if (audio) {
      audio.onstatechange = null;
      if (audio.state !== 'closed') void audio.close().catch(() => {});
      audio = undefined;
    }
    control.textContent = enableLabel;
  }

  function enableAudio() {
    try {
      if (!audio || audio.state === 'closed') audio = new AudioContext();
      const context = audio;
      const update = () => {
        if (audio !== context) return;
        control.textContent = context.state === 'running' ? muteLabel : 'Tap to enable sound';
        tick();
      };
      context.onstatechange = update;
      update();
      if (context.state !== 'running') void context.resume().then(update, update);
    } catch {
      control.textContent = 'Retry click';
    }
  }

  const off = room.subscribe(tick);
  document.addEventListener('visibilitychange', tick);
  const saved = sessionStorage.getItem(key);
  if (projector ? !saved : !!saved) enableAudio();
  return {control, dispose() {
    off();
    document.removeEventListener('visibilitychange', tick);
    closeAudio();
  }};
}
