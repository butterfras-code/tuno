// Long enough that nothing leaves while a teacher is working at the board.
const PAUSE = 45000;
// A view meant to be left up clears as soon as the teacher lets go.
const YARD_PAUSE = 4000;

/**
 * Let the controls fade while nobody is using them. Any movement, touch or key brings them back. A touch that
 * wakes them does nothing else, because the button under it could not be seen.
 */
export function fadeWhenIdle(board: HTMLElement, busy: () => boolean) {
  let timer = 0,
    waking = 0,
    last = 0;
  const at = { x: NaN, y: NaN };
  function rest() {
    if (busy()) wait();
    else board.classList.add('idle');
  }
  function wait() {
    clearTimeout(timer);
    timer = window.setTimeout(rest, board.classList.contains('in-yard') ? YARD_PAUSE : PAUSE);
  }
  function wake(e?: Event) {
    const asleep = board.classList.contains('idle');
    // Movement arrives many times a second. Restarting the wait a few times a second is enough.
    if (!asleep && e?.type === 'pointermove' && e.timeStamp - last < 250) return;
    last = e?.timeStamp ?? 0;
    if (asleep) {
      board.classList.remove('idle');
      if (e?.type === 'pointerdown') {
        board.classList.add('waking');
        clearTimeout(waking);
        waking = window.setTimeout(() => board.classList.remove('waking'), 600);
      }
    }
    wait();
  }
  window.addEventListener(
    'pointermove',
    (e) => {
      // Browsers repeat the last position when the page changes under a still pointer.
      if (e.screenX === at.x && e.screenY === at.y) return;
      Object.assign(at, { x: e.screenX, y: e.screenY });
      wake(e);
    },
    { capture: true, passive: true },
  );
  for (const event of ['pointerdown', 'keydown', 'focusin', 'wheel'])
    window.addEventListener(event, wake, { capture: true, passive: true });
  wait();
  return wake;
}

/** Ask the screen to stay on while `wanted`. Browsers drop the request when the tab is hidden, so ask again on return. */
export function keepAwake(wanted: () => boolean) {
  let lock: WakeLockSentinel | undefined,
    asking = false;
  async function sync() {
    const want = () => wanted() && !document.hidden;
    if (asking) return;
    if (!want()) {
      void lock?.release().catch(() => {});
      lock = undefined;
      return;
    }
    if (!navigator.wakeLock || (lock && !lock.released)) return;
    asking = true;
    // A low battery or a device policy can refuse. The view works without it.
    lock = await navigator.wakeLock.request('screen').catch(() => undefined);
    asking = false;
    if (lock && !want()) void sync();
  }
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('fullscreenchange', sync);
  return sync;
}
