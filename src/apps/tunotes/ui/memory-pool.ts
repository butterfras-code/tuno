import { el } from '../../../shared/ui/components.ts';
import { commonName } from '../domain/answer-layout.ts';
import { pitchLabel, spokenPitch } from '../domain/notation.ts';
import { hasNameButton, type Preset } from '../domain/presets.ts';

/** Narrow a tuNotes range to any subset without editing the shared preset. */
export function memoryPool(changed: () => void, storagePrefix = 'tunotes:memory-pool:', persistent = true) {
  const node = el('details', 'memory-pool');
  const summary = el('summary');
  const choices = el('div', 'control-row');
  node.append(summary, choices);
  let key = '';
  let preset: Preset | undefined;
  let selected = new Set<string>();
  const selections = new Map<string, string[]>();
  let draft: Map<string, string[]> | undefined;
  let namesOnly = false;
  let chosen = false;
  const offered = (pitch: Preset['pool'][number]) => !namesOnly || hasNameButton(preset!, pitch);
  function updateLabel() {
    const available = preset?.pool.filter(offered) ?? [];
    const count = available.filter(p => selected.has(pitchLabel(p))).length;
    summary.textContent = 'Notes in play · ' + count + ' of ' + available.length;
  }
  function showChoices() {
    preset?.pool.forEach((p, i) => {
      (choices.children[i] as HTMLButtonElement).hidden = !offered(p);
    });
    updateLabel();
  }
  function persist(selectionKey: string, values: string[]) {
    selections.set(selectionKey, values);
    if (!persistent) return;
    try { localStorage.setItem(selectionKey, JSON.stringify(values)); } catch { /* Retain the in-memory choice. */ }
  }
  function saveSelection() {
    chosen = true;
    const values = [...selected];
    if (draft) draft.set(key, values);
    else persist(key, values);
    updateLabel();
  }
  return {
    node,
    beginEdit() {
      const pending = new Map<string, string[]>();
      draft = pending;
      return (save: boolean) => {
        if (save) pending.forEach((values, selectionKey) => persist(selectionKey, values));
        draft = undefined;
        key = '';
      };
    },
    showInput(input: string) {
      if (namesOnly === (input === 'names')) return;
      namesOnly = input === 'names';
      showChoices();
    },
    load(next: Preset) {
      preset = next;
      const labels = next.pool.map(pitchLabel);
      const nextKey = storagePrefix + JSON.stringify([next.instrument, labels]);
      if (nextKey === key) return;
      key = nextKey;
      let saved: unknown = draft?.get(key) ?? selections.get(key);
      if (!saved && persistent) try { saved = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { /* Use the whole pool. */ }
      // Earlier versions keyed the same configured range by its note-name subset.
      if (!saved && persistent) {
        const olderLabels = next.pool.filter(commonName).map(pitchLabel);
        if (olderLabels.length !== labels.length) try {
          saved = JSON.parse(localStorage.getItem(storagePrefix + JSON.stringify([next.instrument, olderLabels])) ?? 'null');
        } catch { /* Keep the full selection when storage is unavailable. */ }
      }
      chosen = Array.isArray(saved) && saved.some(label => labels.includes(label));
      selected = new Set(Array.isArray(saved) ? labels.filter(p => saved.includes(p)) : labels);
      choices.replaceChildren();
      for (const pitch of next.pool) {
        const name = pitchLabel(pitch);
        const choice = el('button', 'control', name); choice.type = 'button';
        choice.setAttribute('aria-label', spokenPitch(pitch));
        choice.setAttribute('aria-pressed', String(selected.has(name)));
        choice.addEventListener('click', () => {
          if (selected.has(name)) selected.delete(name); else selected.add(name);
          choice.setAttribute('aria-pressed', String(selected.has(name)));
          saveSelection(); changed();
        });
        choices.append(choice);
      }
      showChoices();
    },
    selectNotes(pitches: Preset['pool']) {
      selected = new Set(pitches.map(pitchLabel));
      for (const child of choices.children) child.setAttribute('aria-pressed',String(selected.has(child.textContent ?? '')));
      saveSelection();
    },
    chosen: () => chosen,
    selected() {
      if (!preset || !selected.size) return undefined;
      return {...preset, pool: preset.pool.filter(p => selected.has(pitchLabel(p)))};
    },
  };
}
