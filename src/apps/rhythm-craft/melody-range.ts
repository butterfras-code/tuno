/** Rhythm Craft's door to the suite's own note range. The range, its editor (Chromatic Tug), presets, instrument, key,
 * signature and saved choices all belong to tuNotes: this file only gives them a window and reads the result.
 * Nothing here copies a range into Rhythm Craft's storage, and nothing sends one to a class or a link. */
import type { NotesStore } from '../tunotes/persistence/store.ts';
import { connectNotesStore } from '../tunotes/persistence/session.ts';
import { presetSetup } from '../tunotes/ui/setup.ts';
import { button, el } from '../../shared/ui/components.ts';
import { rangeFromPreset, type MelodyRange } from './melody.ts';

export interface MelodyNotes {
  readonly node: HTMLElement;
  /** Resolves once the student's saved range is known. */
  readonly ready: Promise<void>;
  range(): MelodyRange | undefined;
  /** Read the shared choice again. Another tool in the suite may have changed it. */
  refresh(): void;
  /** Open the notes window. Focus returns to `from`. */
  open(from: () => HTMLElement | null): void;
  dispose(): void;
}

export function createMelodyNotes(onChange: () => void): MelodyNotes {
  const node = el('div', 'rc-melody-range range-picker-host');
  // Tug lives on the tuNotes setup screen, where Start keeps its draft. Here a window holds it, and Apply does that.
  const dialog = el('dialog', 'rc-notes-window');
  dialog.setAttribute('aria-label', 'Change notes');
  const body = el('div', 'rc-notes-window-body tug-layout');
  const cancel = button('Cancel', () => dialog.close());
  const apply = button('Apply', () => {
    if (keep()) dialog.close();
  }, true);
  const actions = el('div', 'rc-notes-window-actions');
  actions.append(cancel, apply);
  dialog.append(body, actions);
  node.append(dialog);

  let disposed = false;
  let store: NotesStore | undefined, close: (() => void) | undefined;
  let setup: ReturnType<typeof presetSetup> | undefined;
  /** Save the draft. False leaves the window open, where Tug says what is wrong. */
  let keep = () => true;
  /** Load the saved range again and drop any draft. */
  let resync = () => {};
  let returnTo: (() => HTMLElement | null) | undefined;
  const flush = () => { void store?.flush(); };

  const ready = (async () => {
    let storage: Storage | undefined;
    try { storage = window.localStorage; } catch { /* The range stays in memory. */ }
    const session = await connectNotesStore(storage, navigator.locks);
    if (disposed) { session.close(); return; }
    store = session.store;
    close = session.close;
    window.addEventListener('pagehide', flush);
    // The same arguments as tuNotes Practice: the student's personal range, including ranges only Tug can write.
    setup = presetSetup(store, 'rc-melody-', undefined, false, false, undefined, true, true);
    body.append(setup.node);
    if (typeof CHROMATIC_TUG_OPEN !== 'undefined' && CHROMATIC_TUG_OPEN) {
      const { chromaticTug } = await import('../tunotes/ui/chromatic-tug.ts');
      if (disposed) return;
      const tug = chromaticTug(setup, {
        adapt: () => false,
        preview: (_, valid) => { apply.disabled = !valid; },
      });
      keep = () => tug.commit();
      resync = () => tug.sync(true);
    } else {
      // Without Tug, the picker saves each choice itself.
      cancel.hidden = true;
      apply.textContent = 'Done';
    }
    setup.onRangeChoice(onChange);
    dialog.addEventListener('close', () => {
      resync();
      returnTo?.()?.focus({ preventScroll: true });
    });
  })();

  return {
    node,
    ready,
    range() {
      const preset = setup?.selected();
      return preset && rangeFromPreset(preset, setup!.showKeySignature());
    },
    refresh() {
      setup?.refresh();
      resync();
    },
    open(from) {
      returnTo = from;
      if (setup && !dialog.open) dialog.showModal();
    },
    dispose() {
      disposed = true;
      window.removeEventListener('pagehide', flush);
      returnTo = undefined;
      node.querySelectorAll<HTMLDialogElement>('dialog:modal').forEach(open => open.close());
      node.remove();
      flush();
      close?.();
    },
  };
}
