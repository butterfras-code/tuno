/** The app's own Practice engine, staff, answer board and feedback with notes that no student, link or saved range can hold yet.
 * Used by notes-contextual-answers-browser-check.mjs and the review preview. See docs/architecture/musical-model.md. */
import { renderStaff } from '../src/apps/tunotes/ui/staff.ts';
import { noteEntry } from '../src/apps/tunotes/ui/note-entry.ts';
import { Practice, PressGate, type ContinueAfter } from '../src/apps/tunotes/engine/practice.ts';
import { typedAccidental } from '../src/apps/tunotes/domain/keyboard-guidance.ts';
import { keySignature, majorKey, spokenPitch, type AnswerSpelling, type Letter } from '../src/apps/tunotes/domain/notation.ts';
import { normalizePreset, type Preset } from '../src/apps/tunotes/domain/presets.ts';
import { parsePitch, parseSpelling, pitchLabel } from '../src/music/spelling.ts';

export interface Exercise { notes: string; key?: string; keyless?: boolean; signature?: boolean; pace?: ContinueAfter; ordered?: boolean }
const card = normalizePreset({ id: 'fixture', name: 'Fixture', clef: 'treble', range: ['C4', 'C5'], content: 'lines-and-spaces', key: keySignature('C') });

/** Puts one exercise into `host`. Notes come in the order written when `ordered`. */
export function mount(host: HTMLElement, exercise: Exercise) {
  const pool = [...new Set(exercise.notes.split(' '))].map(parsePitch);
  const preset: Preset = { ...card, key: majorKey(parseSpelling(exercise.key ?? 'C') as AnswerSpelling), keyless: !!exercise.keyless, pool };
  const session = new Practice(preset, false, undefined, undefined, { continueAfter: exercise.pace ?? 'instant' });
  let next = 0; const order = exercise.notes.split(' ').map(parsePitch);
  const place = () => { if (exercise.ordered) session.pitch = order[next % order.length]!; };
  place();
  const play = document.createElement('section'), panel = document.createElement('div'), counts = document.createElement('p');
  play.className = 'practice-play'; panel.className = 'staff-panel'; counts.className = 'counts';
  const events = new AbortController(), options = { signal: events.signal }, gate = new PressGate(), arrows = new Set<string>();
  let shift = false, shown = 0;
  const entry = noteEntry((answer, token) => {
    if (!session.answer(token, answer)) return;
    log.push({ asked: pitchLabel(session.last!.pitch), correct: session.last!.correct });
    entry.respond(session, { treat: false, text: '' });
    render();
  }, { fingering: true, shared: true, allowMic: false, currentPitch: () => session.pitch, guidance: () => true, disableGuidance() {}, showKeySignature: () => exercise.signature ?? true });
  const log: { asked: string; correct: boolean }[] = [];
  function render() {
    if (session.prompt !== shown) {
      if (shown && session.last?.correct !== false || shown && exercise.pace !== 'correct') next += shown ? 1 : 0;
      place(); shown = session.prompt;
      const staff = renderStaff(session.pitch, preset.clef, preset.key, preset.keyless, exercise.signature ?? true);
      staff.dataset.asked = pitchLabel(session.pitch); panel.replaceChildren(staff); entry.feedback.mount(staff);
    }
    entry.update(preset, session.token, session.state !== 'running');
    counts.textContent = `${session.correct} correct / ${session.attempts} attempts`;
  }
  const modifier = () => entry.modifier(arrows.size === 1 ? typedAccidental(arrows, shift, entry.doubles()) : undefined);
  document.addEventListener('keydown', event => {
    const fresh = gate.down(event.code || event.key, event.repeat); shift = event.shiftKey;
    if (!host.isConnected || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Shift') { modifier(); return; }
    if (/^Arrow(Up|Down|Right)$/.test(event.key)) { event.preventDefault(); if (fresh) arrows.add(event.key); modifier(); return; }
    const letter = event.key.toUpperCase();
    if (/^[A-G]$/.test(letter)) { event.preventDefault(); if (fresh && arrows.size < 2) entry.keyboard(letter as Letter, typedAccidental(arrows, shift, entry.doubles()), arrows.size > 0, session); }
    else entry.focusedKey(event, fresh);
  }, options);
  document.addEventListener('keyup', event => { shift = event.shiftKey; gate.up(event.code || event.key); arrows.delete(event.key); modifier(); }, options);
  addEventListener('blur', () => { gate.reset(); arrows.clear(); shift = false; entry.resetGestures(); entry.modifier(); }, options);
  const timer = setInterval(() => { if (session.advance(session.token)) render(); }, 25);
  play.append(counts, panel, entry.status, entry.node); host.replaceChildren(play); render();
  return { session, entry, log, spoken: () => spokenPitch(session.pitch), dispose() { events.abort(); clearInterval(timer); entry.dispose(); host.replaceChildren(); } };
}
