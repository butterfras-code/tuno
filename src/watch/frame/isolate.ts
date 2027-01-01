/** Cut the page off before any app code loads. A direct visit, or a frame without the sandbox, never gets this far. This is what
 * protects a visitor's saved data, the network and the microphone, and demonstrations and lessons both have all of it. */
export function seal(remembered: Readonly<Record<string, string>> = {}, devices?: unknown) {
  if (self === parent || self.origin !== 'null') throw Error('Missing sandbox');
  for (const key of ['localStorage', 'sessionStorage']) {
    const values = new Map<string, string>(key === 'localStorage' ? Object.entries(remembered) : []);
    Object.defineProperty(window, key, { value: {
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, value: string) => values.set(name, String(value)),
      removeItem: (name: string) => values.delete(name),
      clear: () => values.clear(),
    } });
  }
  // The app uses its memory-only session. No database or lock can survive a closed frame.
  for (const key of ['indexedDB', 'WebSocket', 'fetch', 'webkitAudioContext']) Object.defineProperty(window, key, { value: undefined });
  Object.defineProperty(navigator, 'locks', { value: undefined });
  // Nothing here, or the simulated musician. The browser's own microphone is out of reach either way.
  Object.defineProperty(navigator, 'mediaDevices', { value: devices });
  Reflect.deleteProperty(Navigator.prototype, 'serviceWorker');
  if ('serviceWorker' in navigator) throw Error('Worker still available');
  HTMLMediaElement.prototype.play = async () => {};
}
/** A demonstration also hands its input to a script. In a lesson somebody really plays, so a lesson stops at `seal`. */
export function isolate(audio: unknown, remembered: Readonly<Record<string, string>> = {}, devices?: unknown) {
  seal(remembered, devices);
  Object.defineProperty(window, 'AudioContext', { value: audio });
  // The viewer's keyboard stays with the player.
  Object.defineProperty(HTMLElement.prototype, 'autofocus', { get: () => false, set() {} });
  HTMLElement.prototype.focus = () => {};
  document.hasFocus = () => !document.hidden;
  // An app lets go of every key and finger when its window loses focus. Here that only means the viewer used the player.
  addEventListener('blur', event => { if (event.target === window) event.stopImmediatePropagation(); }, true);
  // Only a browser's own pointer can be captured.
  Element.prototype.setPointerCapture = Element.prototype.releasePointerCapture = () => {};
}
