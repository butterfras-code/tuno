import { inputInstruments, instrumentAvailability } from '../domain/input.ts';
import type { Preset } from '../domain/presets.ts';
// The personal relay seat carries note names for competition. Keep the
// student's preferred practice controls local and never start a mic on handoff.
export function personalPracticeInput(preset: Preset) {
  try {
    const method = localStorage.getItem('tunotes:input-method');
    if (method === 'solfege')
      return localStorage.getItem('tunotes:do-system') === 'fixed' ? 'fixed-do' : 'movable-do';
    if (method === 'instrument') {
      const saved = localStorage.getItem('tunotes:input-instrument');
      const choice = inputInstruments.find((item) => item.value === saved);
      if (choice && !instrumentAvailability(choice, preset).disabled) return choice.value;
    }
  } catch {
    /* A shared browser may have storage disabled. */
  }
  return 'names';
}
