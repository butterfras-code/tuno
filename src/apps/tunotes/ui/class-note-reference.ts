import { el } from '../../../shared/ui/components.ts';
import { clefForPitch } from '../domain/presets.ts';
import { resolveSharedPreset, type RangeSelection } from '../sharing.ts';
import { renderPreviewStaff } from './staff.ts';

export function classNoteReference(selection: () => RangeSelection) {
  const aid = el('details', 'class-note-reference');
  const grid = el('div', 'class-notes-grid');
  aid.append(el('summary', '', 'Meet your notes'), grid);
  aid.addEventListener('toggle', () => {
    if (!aid.open) return;
    const range = selection();
    const preset = resolveSharedPreset(range.source);
    grid.replaceChildren(...preset.pool.map(pitch => {
      return renderPreviewStaff(pitch, clefForPitch(preset, pitch), preset.key, preset.keyless, range.showKeySignature);
    }));
  });
  return aid;
}
