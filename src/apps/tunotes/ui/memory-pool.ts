import { el } from '../../../shared/ui/components.ts';
import { pitchLabel } from '../domain/notation.ts';
import type { Preset } from '../domain/presets.ts';

/** Narrow a tuNotes range to any subset without editing the shared preset. */
export function memoryPool(changed: () => void, storagePrefix = 'tunotes:memory-pool:') {
  const node = el('details', 'memory-pool');
  const summary = el('summary');
  const choices = el('div', 'control-row');
  node.append(summary, choices);
  let key = '';
  let preset: Preset | undefined;
  let selected = new Set<string>();
  const selections = new Map<string, string[]>();
  const updateLabel = () => { summary.textContent = 'Notes in play · ' + selected.size + ' of ' + (preset?.pool.length ?? 0); };
  function saveSelection() {
    const values = [...selected];
    selections.set(key, values);
    try { localStorage.setItem(key, JSON.stringify(values)); } catch { /* Retain the in-memory choice. */ }
    updateLabel();
  }
  return {
    node,
    load(next: Preset) {
      preset = next;
      const labels = next.pool.map(pitchLabel);
      const nextKey = storagePrefix + JSON.stringify([next.instrument, labels]);
      if (nextKey === key) return;
      key = nextKey;
      let saved: unknown = selections.get(key);
      if (!saved) try { saved = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { /* Use the whole pool. */ }
      selected = new Set(Array.isArray(saved) ? labels.filter(p => saved.includes(p)) : labels);
      choices.replaceChildren();
      for (const name of labels) {
        const choice = el('button', 'control', name); choice.type = 'button';
        choice.setAttribute('aria-pressed', String(selected.has(name)));
        choice.addEventListener('click', () => {
          if (selected.has(name)) selected.delete(name); else selected.add(name);
          choice.setAttribute('aria-pressed', String(selected.has(name)));
          saveSelection(); changed();
        });
        choices.append(choice);
      }
      updateLabel();
    },
    selectNotes(pitches: Preset['pool']) {
      selected = new Set(pitches.map(pitchLabel));
      for (const child of choices.children) child.setAttribute('aria-pressed',String(selected.has(child.textContent ?? '')));
      saveSelection();
    },
    selected() {
      if (!preset || !selected.size) return undefined;
      return {...preset, pool: preset.pool.filter(p => selected.has(pitchLabel(p)))};
    },
  };
}
