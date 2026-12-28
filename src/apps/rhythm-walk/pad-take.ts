/** One take on a pad: the press that starts it, the count-in, presses from a pointer or Space, and every way it can end.
 * It draws nothing and judges nothing. Uno234 and Rhythm Craft share it. */
import type { AttemptRecord, Capture } from './capture.ts';
import { Transport } from './transport.ts';

export interface PadTakeOptions {
  readonly pad: HTMLButtonElement;
  /** Buttons to use during a take. They may take focus from the pad, and Space presses them. */
  readonly during: readonly HTMLElement[];
  /** Buttons that keep Space for themselves even before a take. */
  readonly ownSpace?: readonly HTMLElement[];
  /** Whether the pad itself plays. Uno234 turns it off for the microphone, where a click only starts. */
  readonly plays?: () => boolean;
  readonly audio: () => Promise<AudioContext>;
  /** What to play, fixed before audio starts. Null leaves everything as it is. */
  readonly prepare: () => Capture | null;
  /** Audio is being started. */
  readonly starting: (capture: Capture) => void;
  /** Audio runs and the count-in is about to begin. */
  readonly opening: () => void;
  readonly started: (transport: Transport) => void;
  readonly tick: (transport: Transport, time: number) => void;
  /** A press that counts as an attack. */
  readonly strike?: () => void;
  readonly finish: (record: AttemptRecord) => void;
}

export function createPadTake(options: PadTakeOptions) {
  const { pad } = options;
  const plays = options.plays ?? (() => true);
  const listeners = new AbortController();
  const listen = { signal: listeners.signal };
  let transport: Transport | null = null;
  let pending: Capture | null = null;
  let starting = false;
  let startCancelled = false;
  let generation = 0;
  // Starting is a separate gesture: its release must never enter the capture.
  let startingKey = false;
  let startingPointer: number | null = null;
  let pointer: number | null = null;

  const showHeld = (held: boolean) => pad.setAttribute('aria-pressed', String(held));
  function finish(record: AttemptRecord) {
    transport = null; pointer = null; showHeld(false);
    options.finish(record);
  }

  async function start() {
    if (transport || starting) return;
    // Snapshot before awaiting audio activation, even though controls are locked.
    const capture = options.prepare();
    if (!capture) return;
    const token = ++generation; pending = capture;
    starting = true; startCancelled = false; options.starting(capture);
    try {
      const audio = await options.audio();
      if (token !== generation) return;
      if (startCancelled || document.hidden || !document.hasFocus()) {
        finish(capture.interrupt('Start cancelled or focus lost', -capture.plan.countIn)); return;
      }
      if (audio.state !== 'running') throw new Error('Audio could not start');
      options.opening();
      const playing: Transport = new Transport(audio, capture, time => { if (transport) options.tick(transport, time); }, finish);
      transport = playing;
      options.started(playing);
      pad.focus({ preventScroll: true }); options.tick(playing, playing.time());
    } catch {
      if (token !== generation) return;
      finish(capture.interrupt('Audio could not start. Check browser audio permissions and retry.', -capture.plan.countIn));
    } finally { if (token === generation) { starting = false; pending = null; } }
  }
  function cancel(reason: string) {
    if (starting && pending) {
      const capture = pending; generation++; starting = false; pending = null; startCancelled = true;
      finish(capture.interrupt(reason, -capture.plan.countIn));
    }
    transport?.interrupt(reason);
  }

  // Long presses are performance input, including on the pad's child labels.
  pad.addEventListener('contextmenu', event => event.preventDefault(), listen);
  // Cancel native touch gestures before long-press recognition. Pointer events
  // still own capture; this listener must not create a second musical input.
  pad.addEventListener('touchstart', event => { if (plays()) event.preventDefault(); }, { passive: false, ...listen });
  pad.addEventListener('click', event => { if (!pad.closest('[hidden]') && (!plays() || event.detail === 0)) void start(); }, listen);
  // A held Enter that opened the pad must not also start a take.
  pad.addEventListener('keydown', event => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); }, listen);
  // Keyboard capture works wherever focus is (even on another button or toggle),
  // while leaving number/text/select fields and open dialogs untouched.
  const handledSpace = new WeakSet<KeyboardEvent>();
  const canCaptureSpace = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey) return false;
    if (pad.closest('[hidden]') || document.querySelector('dialog[open]')) return false;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target && (transport && options.during.includes(target) || options.ownSpace?.includes(target))) return false;
    if (target?.closest('input:not([type="checkbox"]), select, textarea, [contenteditable="true"]')) return false;
    return true;
  };
  const onSpaceDown = (event: KeyboardEvent) => {
    if (!plays() || handledSpace.has(event) || !canCaptureSpace(event)) return;
    handledSpace.add(event);
    event.preventDefault();
    if (!transport) {
      if (!event.repeat && !starting) {
        startingKey = true;
        pad.focus({ preventScroll: true });
        void start();
      }
      return;
    }
    if (startingKey) return;
    if (transport.input('down', 'keyboard', event.timeStamp, event.repeat)) options.strike?.();
    showHeld(transport.capture.heldBy !== null);
  };
  const onSpaceUp = (event: KeyboardEvent) => {
    if (handledSpace.has(event) || event.code !== 'Space') return;
    if (!startingKey && !transport) return;
    handledSpace.add(event);
    event.preventDefault();
    if (startingKey) { startingKey = false; return; }
    if (!transport) return;
    transport.input('up', 'keyboard', event.timeStamp);
    showHeld(transport.capture.heldBy !== null);
  };
  for (const target of [pad, document]) {
    target.addEventListener('keydown', onSpaceDown as EventListener, listen);
    target.addEventListener('keyup', onSpaceUp as EventListener, listen);
  }
  pad.addEventListener('pointerdown', e => {
    if (!plays() || e.button !== 0) return;
    e.preventDefault(); pad.focus({ preventScroll: true });
    if (!transport) {
      if (!starting) { startingPointer = e.pointerId; pad.setPointerCapture(e.pointerId); void start(); }
      return;
    }
    const attack = transport.input('down', `pointer:${e.pointerId}`, e.timeStamp);
    if (transport.capture.heldBy === `pointer:${e.pointerId}` && pointer === null) {
      pointer = e.pointerId; pad.setPointerCapture(e.pointerId); showHeld(true);
      if (attack) options.strike?.();
    }
  }, listen);
  pad.addEventListener('pointerup', e => {
    if (startingPointer === e.pointerId) { startingPointer = null; return; }
    transport?.input('up', `pointer:${e.pointerId}`, e.timeStamp);
    if (pointer === e.pointerId) { pointer = null; showHeld(false); }
  }, listen);
  const lost = (reason: string) => (e: PointerEvent) => { if (pointer === e.pointerId) { pointer = null; transport?.interrupt(reason); } };
  pad.addEventListener('pointercancel', lost('Pointer cancelled'), listen);
  pad.addEventListener('lostpointercapture', lost('Pointer capture lost'), listen);
  const interrupt = (reason: string) => { if (starting) startCancelled = true; transport?.interrupt(reason); };
  pad.addEventListener('blur', e => { if (!options.during.includes(e.relatedTarget as HTMLElement)) interrupt('Performance pad lost focus'); }, listen);
  window.addEventListener('blur', () => interrupt('Window lost focus'), listen);
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt('Page backgrounded'); }, listen);
  window.addEventListener('pagehide', () => transport?.interrupt('Page left'), listen);

  return {
    start,
    cancel,
    /** Whether a take is starting or running. */
    active: () => starting || transport !== null,
    dispose() { cancel('Page left'); listeners.abort(); },
  };
}
