/** Chromatic Tug, for one part of an Entry Ticket. Tug and its rules belong to tuNotes: this file gives it a window over the
 * board, the part to start from, and somewhere to keep the result. Its store lives in memory, so nothing here reads or
 * changes the range a teacher uses in tuNotes. The board loads this file when a teacher first opens a range. */
import { NotesStore } from '../apps/tunotes/persistence/store.ts';
import { chromaticTug } from '../apps/tunotes/ui/chromatic-tug.ts';
import { presetSetup } from '../apps/tunotes/ui/setup.ts';
import { pitchLabel } from '../apps/tunotes/domain/notation.ts';
import { outside, partFrom, printed, ticketPreset, type TicketPart } from './ticket-parts.ts';
import { actionButton, btn, el } from './ui.ts';

/** Opens over the whole board, so a small ticket gets the same window. `done` always runs once: with the new range after
 * Apply, and with nothing after Cancel, Escape or `close`. */
export function editNotes(part: TicketPart, name: string, done: (part?: TicketPart) => void) {
  // tuNotes writes its button styles for a page called app, which the board does not have.
  const host = el('div', 'ticket-notes range-picker-host');
  host.id = 'app';
  const window = el('dialog', 'ticket-notes-window'),
    title = el('h2', '', name + ' notes'),
    body = el('div', 'ticket-notes-body tug-layout'),
    actions = el('div', 'ticket-notes-actions ui-controls');
  title.id = 'ticket-notes-title';
  title.tabIndex = -1;
  window.setAttribute('aria-labelledby', title.id);
  let result: TicketPart | undefined;
  const saved = ticketPreset(part),
    range = [saved.pool[0]!, saved.pool.at(-1)!].map(pitchLabel).join('–'),
    preset = { ...saved, name: range + ' · ' + printed(part.key) + ' major' },
    { pool, version, ...start } = preset;
  const setup = presetSetup(new NotesStore(), 'ticket-', undefined, false, false, { get: () => true, set() {} });
  setup.loadRange(preset);
  body.append(setup.node);
  const apply = actionButton('primary', 'Apply', () => {
    if (!tug.commit()) return;
    result = partFrom(part.id, setup.selected()!);
    window.close();
  });
  actions.append(btn('Cancel', () => window.close()), apply);
  window.append(title, body, actions);
  host.append(window);
  document.body.append(host);
  const tug = chromaticTug(setup, {
    adapt: () => false,
    preview: (_, valid) => {
      apply.disabled = !valid;
    },
    only: { start, refuse: (next) => outside(part.id, next) },
  });
  window.onclose = () => {
    host.remove();
    done(result);
  };
  window.showModal();
  title.focus({ preventScroll: true });
  return { close: () => window.close() };
}
