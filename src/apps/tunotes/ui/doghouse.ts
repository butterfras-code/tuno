import { names as brandNames } from '../../../shared/brand/names.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { el } from '../../../shared/ui/components.ts';
import type { RelayView } from '../../../shared/classroom/connection.ts';
import { inputInstruments, instrumentAvailability } from '../domain/input.ts';
import { Doghouse } from '../engine/doghouse.ts';
import { clefForPitch, type Preset } from '../domain/presets.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { noteEntry } from './note-entry.ts';
import { arcadeKeys } from './arcade-keys.ts';
import { renderStaff } from './staff.ts';

// The personal relay seat carries note names for competition. Keep the
// student's preferred practice controls local and never start a mic on handoff.
export function personalPracticeInput(preset: Preset) {
  try {
    const method = localStorage.getItem('tunotes:input-method');
    if (method === 'solfege') return localStorage.getItem('tunotes:do-system') === 'fixed' ? 'fixed-do' : 'movable-do';
    if (method === 'instrument') {
      const saved = localStorage.getItem('tunotes:input-instrument');
      const choice = inputInstruments.find(item => item.value === saved);
      if (choice && !instrumentAvailability(choice, preset).disabled) return choice.value;
    }
  } catch { /* A shared browser may have storage disabled. */ }
  return 'names';
}

export function doghousePractice(preset: Preset, input: string, signature: boolean, storageKey: string, request: () => void) {
  return relayPractice(preset, input, signature, {storageKey, request});
}

export function relayPractice(preset: Preset, input: string, signature: boolean,
  reentry?: {storageKey: string; request: () => void}) {
  const node = el('section', reentry ? 'relay-practice doghouse' : 'relay-practice waiting-practice');
  const heading = el('h2', '', reentry ? 'You’re in the Doghouse!' : 'Private practice');
  const headingRow = el('header','doghouse-heading'); headingRow.append(createArcadeArtwork('hot-dog'),heading);
  const message = el('p'), progress = el('strong','doghouse-progress');
  progress.setAttribute('role','status');
  const meter = el('progress'); meter.max = 10; meter.setAttribute('aria-label','Notes completed toward reentry');
  const staff = el('div');
  const game = new Doghouse(preset);
  if (reentry) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(reentry.storageKey) ?? 'null');
      if (saved && Number.isSafeInteger(saved.correct) && saved.correct >= 0) game.correct = saved.correct;
    } catch { /* Practice remains available without storage. */ }
  }
  let eligible = false, waiting = false, live = true;
  const events = new AbortController();
  const entry = noteEntry((answer,token) => { if (token.prompt === game.prompt) submit(answer); }, {fingering:true, shared:true, submitOnPress:true,
    guidance:() => false, disableGuidance() {}, showKeySignature:() => signature, currentPitch:() => game.pitch});
  const keys = arcadeKeys(entry, () => live, () => Infinity, answer => submit(answer), events.signal);
  function submit(answer: NoteAnswer) {
    if (!live) return;
    const expected = entry.answerLabel(game.pitch);
    if (!game.answer(answer)) {
      entry.feedback.guide('Try ' + expected + ' again.');
      return;
    }
    if (reentry) {
      try { sessionStorage.setItem(reentry.storageKey, JSON.stringify({correct:game.correct})); } catch { /* Local only. */ }
    }
    draw();
    entry.feedback.celebrate({ treat:false, text: reentry && game.correct === 10 ? 'Ten notes correct!' : '' });
    if (game.correct >= 10 && eligible && !waiting) reentry?.request();
  }
  function draw() {
    keys.clear(); entry.resetGestures();
    entry.update(preset,{session:1,prompt:game.prompt},true);
    entry.applyInput(!reentry && input === 'mic' ? 'names' : input);
    entry.update(preset,{session:1,prompt:game.prompt},!live);
    const chart = renderStaff(game.pitch, clefForPitch(preset, game.pitch), preset.key, preset.keyless, signature, undefined, undefined, { reference: preset });
    staff.replaceChildren(chart);
    entry.feedback.mount(chart);
    if (!reentry) return;
    progress.textContent = Math.min(game.correct,10) + '/10 notes correct' + (game.correct > 10 ? ' · ' + game.correct + ' practiced' : '');
    meter.value = Math.min(game.correct,10);
  }
  message.setAttribute('role','status');
  node.append(headingRow, message);
  if (reentry) node.append(progress, meter);
  node.append(staff);
  if (!reentry) node.append(el('p', '', 'Try a note or watch the relay. Only you see your answers.'));
  node.append(entry.node);
  draw();
  return {node, update(r: RelayView, name: string, enabled: boolean) {
    const wasLive = live;
    live = enabled;
    entry.node.inert = !live;
    if (wasLive !== live) {
      keys.reset();
      entry.resetGestures();
      entry.update(preset,{session:1,prompt:game.prompt},!live);
    }
    if (!reentry) {
      // Remaining players stay in turn order. A new lap wraps to the first seat.
      const ahead = (r.remaining.indexOf(name) - r.remaining.indexOf(r.active!) + r.remaining.length) % r.remaining.length;
      const text = r.active + ` has ${brandNames.character} · ` + ahead + ' players ahead · Next: ' + r.next;
      if (message.textContent !== text) message.textContent = text;
      return;
    }
    eligible = !r.championship && r.phase !== 'over'; waiting = r.pending.includes(name);
    meter.setAttribute('aria-label', eligible ? 'Notes completed toward reentry' : 'Notes completed in practice');
    const update = r.phase === 'over' ? (r.remaining[0] ? r.remaining[0] + ' wins!' : 'Round finished') :
      r.championship ? 'Final three! Reentry is closed. You can still practice.' :
      waiting ? 'Pawsome! You’re queued for the next round. Keep practicing while you wait.' :
      'Get 10 notes right to rejoin next round.';
    const text = eligible && !waiting && r.feedback && r.feedback !== 'Unavailable' ? r.feedback + ' · ' + update : update;
    if (message.textContent !== text) message.textContent = text;

    // Retry only after a room update/reconnection. The elimination token makes retries idempotent.
    if (game.correct >= 10 && eligible && !waiting && live) reentry.request();
  }, dispose() { live = false; events.abort(); keys.reset(); entry.feedback.clear(); entry.dispose(); }};
}
