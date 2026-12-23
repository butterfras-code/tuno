import { el } from '../../../shared/ui/components.ts';
import { supportedAnswer } from '../domain/answer-layout.ts';
import { letters, chromatic, keyAccidental, spelling, pitchLabel, diatonic } from '../domain/notation.ts';
import { normalizePreset, type Preset, type PresetSource, type Modifier } from '../domain/presets.ts';
import { control } from './preset-picker.ts';

// Only offer edits whose complete written pool can be recreated by the shared
// range decoder. This also handles individual additions in short ranges.
export function spellingGrid(apply: (source: PresetSource) => void) {
  const node = el('div', 'tug-grid');
  const message = el('small', '', 'One tap changes every octave. Dimmed edits can’t be saved in this range.');
  const buttons: HTMLButtonElement[] = [];
  for (let i = 0; i < 24; i++) {
    const button = control('', () => {});
    node.append(button);
    buttons.push(button);
  }
  node.append(message);
  function update(p: Preset) {
    const first = p.pool[0]!,
      last = p.pool.at(-1)!;
    const candidates = new Map<string, PresetSource>();
    const identity = (labels: string[]) => labels.sort().join(' ');
    const bound = (pitch: typeof first) => pitchLabel(pitch).replace('♯', '#').replace('♭', 'b');
    for (let mask = 0; mask < 8; mask++) {
      const modifiers: Modifier[] = ['key'];
      if (mask & 1) modifiers.push('sharp');
      if (mask & 2) modifiers.push('natural');
      if (mask & 4) modifiers.push('flat');
      const source: PresetSource = {
        id: 'custom-current',
        name: 'Custom',
        editorVersion: 2,
        clef: p.clef,
        ...(p.instrument ? { instrument: p.instrument } : {}),
        availableClefs: [p.clef],
        endpointClefs: [p.clef, p.clef],
        key: p.key,
        modifiers,
        content: 'lines-and-spaces',
        range: [bound(first), bound(last)],
      };
      const id = identity(normalizePreset(source).pool.map(pitchLabel));
      if (!candidates.has(id)) candidates.set(id, source);
    }
    const values = new Set(p.pool.map(pitchLabel));
    let i = 0;
    for (const accidental of [1, 0, -1] as const) {
      const row = buttons[i++]!,
        all: string[] = [];
      function bind(button: HTMLButtonElement, labels: string[]) {
        const selected = labels.length > 0 && labels.every((v) => values.has(v));
        const next = new Set(values);
        for (const v of labels)
          if (selected) next.delete(v);
          else next.add(v);
        const source = candidates.get(identity([...next]));
        button.setAttribute('aria-pressed', String(selected));
        button.disabled = !labels.length || !source;
        button.onclick = () => {
          if (source) apply(source);
        };
      }
      row.textContent = accidental === 1 ? '♯' : accidental === 0 ? '♮' : '♭';
      row.setAttribute('aria-label', accidental === 1 ? 'All sharps' : accidental === 0 ? 'All naturals' : 'All flats');
      for (const letter of letters) {
        const button = buttons[i++]!,
          note = { letter, accidental };
        button.textContent = spelling(note) + (accidental === 0 && keyAccidental(letter, p.key) !== 0 ? '♮' : '');
        const labels: string[] = [];
        if (supportedAnswer(note))
          for (let octave = first.octave; octave <= last.octave; octave++) {
            const pitch = { ...note, octave };
            if (
              diatonic(pitch) >= diatonic(first) &&
              diatonic(pitch) <= diatonic(last) &&
              chromatic(pitch) >= chromatic(first) &&
              chromatic(pitch) <= chromatic(last)
            )
              labels.push(pitchLabel(pitch));
          }
        bind(button, labels);
        if (accidental !== keyAccidental(letter, p.key)) all.push(...labels);
      }
      bind(row, all);
    }
  }
  return { node, update };
}
