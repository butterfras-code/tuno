import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { el } from '../../../shared/ui/components.ts';
import type { RelayView } from '../../../shared/classroom/connection.ts';
import { Doghouse } from '../engine/doghouse.ts';
import { clefForPitch, type Preset } from '../domain/presets.ts';
import { spelling } from '../domain/notation.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { noteEntry } from './note-entry.ts';
import { arcadeKeys } from './arcade-keys.ts';
import { renderDoghouseStaff } from './staff.ts';

export function doghousePractice(preset: Preset, input: string, signature: boolean, storageKey: string, request: () => void) {
  const node = el('section', 'doghouse');
  const heading = el('h2', '', 'You’re in the Doghouse!');
  const headingRow = el('header','doghouse-heading'); headingRow.append(createArcadeArtwork('hot-dog'),heading);
  const message = el('p'), progress = el('strong','doghouse-progress');
  progress.setAttribute('role','status');
  const meter = el('progress'); meter.max = 10; meter.setAttribute('aria-label','Notes completed toward reentry');
  const staff = el('div'), feedback = el('p'); feedback.setAttribute('role','status');
  const game = new Doghouse(preset);
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    if (saved && Number.isSafeInteger(saved.correct) && saved.correct >= 0) game.correct = saved.correct;
  } catch { /* Practice remains available without storage. */ }
  let eligible = false, waiting = false, live = true;
  const events = new AbortController();
  const entry = noteEntry((answer,token) => { if (token.prompt === game.prompt) submit(answer); }, {fingering:true, shared:true, submitOnPress:true,
    guidance:() => false, disableGuidance() {}, showKeySignature:() => signature, currentPitch:() => game.pitch});
  const keys = arcadeKeys(entry, () => live, () => Infinity, answer => submit(answer), events.signal);
  function submit(answer: NoteAnswer) {
    if (!live) return;
    const expected = spelling(game.pitch);
    if (!game.answer(answer)) {
      feedback.textContent = 'You’re learning! Look for ' + expected + ' on the chart and try again.';
      return;
    }
    feedback.textContent = game.correct === 10 ? 'Pawsome! Ten notes completed!' : 'Nice reading! Keep going.';
    try { sessionStorage.setItem(storageKey, JSON.stringify({correct:game.correct})); } catch { /* Local only. */ }
    draw();
    if (game.correct >= 10 && eligible && !waiting) request();
  }
  function draw() {
    keys.clear(); entry.resetGestures();
    entry.update(preset,{session:1,prompt:game.prompt},true);
    entry.applyInput(input);
    entry.update(preset,{session:1,prompt:game.prompt},!live);
    staff.replaceChildren(renderDoghouseStaff(game.pitch,clefForPitch(preset,game.pitch),preset,signature));
    progress.textContent = Math.min(game.correct,10) + '/10 notes correct' + (game.correct > 10 ? ' · ' + game.correct + ' practiced' : '');
    meter.value = Math.min(game.correct,10);
  }
  node.append(headingRow,message,progress,meter,staff,feedback,entry.node);
  draw();
  return {node, update(r: RelayView, name: string, enabled: boolean) {
    const wasLive = live;
    eligible = !r.championship && r.phase !== 'over'; waiting = r.pending.includes(name); live = enabled;
    meter.setAttribute('aria-label', eligible ? 'Notes completed toward reentry' : 'Notes completed in practice');
    message.textContent = r.championship ? 'Final three! Reentry is closed. Keep building your note-reading skills.' :
      waiting ? 'Pawsome! You’re queued for the next round. Keep practicing while you wait.' :
      'Get 10 notes right to earn your way back into the relay. Take your time!';
    entry.node.inert = !live;
    if (wasLive !== live) entry.update(preset,{session:1,prompt:game.prompt},!live);
    // Retry only after a room update/reconnection. The elimination token makes retries idempotent.
    if (game.correct >= 10 && eligible && !waiting && live) request();
  }, dispose() { events.abort(); keys.reset(); entry.dispose(); }};
}
