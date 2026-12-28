/** Rhythm Craft's door to the suite's own note range. The range, its editor (Chromatic Tug), presets, instrument, key,
 * signature and saved choices all belong to tuNotes: this file only opens them and reads the result.
 * Nothing here copies a range into Rhythm Craft's storage, and nothing sends one to a class or a link. */
import type { NotesStore } from '../tunotes/persistence/store.ts';
import { connectNotesStore } from '../tunotes/persistence/session.ts';
import { presetSetup } from '../tunotes/ui/setup.ts';
import { el } from '../../shared/ui/components.ts';
import { rangeFromPreset, type MelodyRange } from './melody.ts';

export interface MelodyNotes {
  readonly node: HTMLElement;
  /** Resolves once the student's saved range is known. */
  readonly ready: Promise<void>;
  range(): MelodyRange | undefined;
  /** Read the shared choice again. Another tool in the suite may have changed it. */
  refresh(): void;
  /** Open Chromatic Tug. Focus returns to `from`. */
  open(from: () => HTMLElement | null): void;
  dispose(): void;
}

export function createMelodyNotes(onChange: () => void): MelodyNotes {
  // The dialogs need a rendered parent, and their inline versions must stay out of sight and out of the tab order.
  const node = el('div', 'rc-melody-range range-picker-host');
  let disposed = false;
  let store: NotesStore | undefined, close: (() => void) | undefined;
  let setup: ReturnType<typeof presetSetup> | undefined;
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
    node.append(setup.node);
    if (typeof CHROMATIC_TUG_OPEN !== 'undefined' && CHROMATIC_TUG_OPEN) {
      const { chromaticTug } = await import('../tunotes/ui/chromatic-tug.ts');
      if (disposed) return;
      const tug = chromaticTug(setup, { adapt: () => false, preview() {} });
      resync = () => tug.sync(true);
      resync();
    }
    setup.onRangeChoice(onChange);
    for (const dialog of node.querySelectorAll('dialog')) {
      dialog.addEventListener('close', () => {
        // Tug and its Presets window each hand focus back to a control that is out of sight here.
        queueMicrotask(() => { if (!node.querySelector('dialog:modal')) returnTo?.()?.focus({ preventScroll: true }); });
      });
    }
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
      setup?.rangeTrigger.click();
    },
    dispose() {
      disposed = true;
      window.removeEventListener('pagehide', flush);
      node.querySelectorAll<HTMLDialogElement>('dialog:modal').forEach(dialog => dialog.close());
      node.remove();
      flush();
      close?.();
    },
  };
}
