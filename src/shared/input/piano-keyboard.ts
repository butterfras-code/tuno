import { el } from '../ui/components.ts';

/** Shared tUno keyboard geometry and physical key interactions. Owners supply pitch and effects. */
export function pianoKeyboard(options: {
  note: (semitone: number) => number;
  press: (note: number) => void;
  release: (note: number) => void;
  sustain?: () => boolean;
  enabled?: () => boolean;
  label: string;
  /** How many octaves to mount, up to three. A second shows while the piano has the class `piano--two`, and a third with `piano--three`. */
  octaves?: 1 | 2 | 3;
}) {
  const keyboard = el('div', 'keyboard-layout');
  const scroll = el('div', 'piano-scroll');
  const piano = el('div', 'piano');
  piano.setAttribute('role', 'group');
  piano.setAttribute('aria-label', options.label);
  scroll.append(piano);
  keyboard.append(scroll);
  // Kept mounted, so that selection changes preserve keyboard focus.
  const length = options.octaves && options.octaves > 1 ? options.octaves * 12 + 1 : 15;
  const whiteSemitones = Array.from({ length }, (_, semitone) => semitone).filter(semitone => ![1, 3, 6, 8, 10].includes(semitone % 12));
  const releases: (() => void)[] = [];
  const keys = Array.from({ length }, (_, semitone) => {
    let activeNote: number | undefined;
    let suppressClick = false;
    const note = () => options.note(semitone);
    const press = () => {
      activeNote = note();
      options.press(activeNote);
    };
    const release = () => {
      if (activeNote !== undefined) options.release(activeNote);
      activeNote = undefined;
    };
    const key = el('button'); key.type = 'button';
    key.addEventListener('click', event => {
      if (options.enabled?.() === false) return;
      // Momentary keys already sound on pointerdown, even when several touches overlap.
      if (event.detail !== 0 && (!options.sustain || suppressClick)) { suppressClick = false; return; }
      options.press(note());
    });
    // Preserve swipe-to-scroll while suppressing a second activation after a played key.
    key.addEventListener('touchend', event => {
      if (!options.sustain?.()) event.preventDefault();
    }, { passive: false });
    key.addEventListener('pointerdown', event => {
      // A touch on a momentary key sends no click, so its suppression could outlast it and swallow the first sustained tap.
      suppressClick = false;
      if (options.enabled?.() === false || event.button !== 0 || options.sustain?.()) return;
      suppressClick = true;
      key.setPointerCapture(event.pointerId);
      press();
    });
    key.addEventListener('pointerup', release);
    key.addEventListener('pointercancel', release);
    key.addEventListener('lostpointercapture', release);
    key.addEventListener('blur', release);
    releases.push(release);
    key.addEventListener('contextmenu', event => event.preventDefault());
    key.addEventListener('keydown', event => {
      if (options.sustain?.() || (event.key !== ' ' && event.key !== 'Enter')) return;
      event.preventDefault();
      if (options.enabled?.() === false || event.repeat || activeNote !== undefined) return;
      suppressClick = true;
      press();
    });
    key.addEventListener('keyup', event => {
      if (event.key === ' ' || event.key === 'Enter') release();
    });
    const whiteIndex = whiteSemitones.indexOf(semitone);
    key.className = `piano-key ${whiteIndex < 0 ? 'piano-key--black' : 'piano-key--white'}`;
    if (semitone > 24) key.classList.add('piano-key--third');
    else if (semitone > 14) key.classList.add('piano-key--second');
    else if (semitone > 12) key.classList.add('piano-key--extension');
    if (whiteIndex >= 0) key.style.gridColumn = String(whiteIndex + 1);
    else key.style.left = `calc(${whiteSemitones.filter((value) => value < semitone).length} * 100% / var(--white-key-count, 8))`;
    piano.append(key);
    return key;
  });
  return { node: keyboard, scroll, piano, keys, whiteSemitones, reset: () => releases.forEach(release => release()) };
}
