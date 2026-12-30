import { muteMix } from '../shared/audio/mix.ts';
import { el, icon, sym } from './ui.ts';

// One switch for every sound the board makes. It sits after all of them, in the shared output, so clicks, alarms and
// celebrations keep running and come back as they were. It lasts for the visit: a reload starts with sound.
let muted = false,
  playing = false;
const watchers = new Set<() => void>();
export const isMuted = () => muted;
/** Whether something on the board plays on by itself, muted or not. */
export const isPlaying = () => playing;
/** Hear about both. */
export function watchMute(run: () => void) {
  watchers.add(run);
  return () => void watchers.delete(run);
}
export function setMuted(on: boolean) {
  muted = on;
  muteMix(on);
  for (const run of watchers) run();
}
export function setPlaying(on: boolean) {
  playing = on;
  for (const run of watchers) run();
}
/** The dock has one, and so does each full screen moment while there is sound, because it covers the dock. */
export function muteButton() {
  const node = sym('Mute all', 'sound', () => setMuted(!muted), 'Mute all');
  node.classList.add('mute-all');
  function sync() {
    node.classList.toggle('on', muted);
    node.ariaLabel = muted ? 'Muted. Turn sound back on' : 'Mute all';
    node.dataset.hint = node.ariaDescription = muted
      ? 'The board is quiet until you press this again'
      : 'Silence the metronome, alarms and celebrations. A web page or video in Resources has its own sound.';
    node.replaceChildren(icon(muted ? 'quiet' : 'sound'), el('span', '', muted ? 'Muted' : 'Mute all'));
  }
  sync();
  return { node, dispose: watchMute(sync) };
}
