import { createReferenceTone } from '../../../audio/tone.ts';
import { noteFrequency, noteName, writtenToConcert } from '../../../music/pitch.ts';
import { el } from '../../../shared/ui/components.ts';
import { animatedUno } from '../../../shared/ui/uno.ts';
import { parseFingering } from '../../../shared/input/fingering-code.ts';
import { chromatic, pitchLabel, spelling, type Accidental, type Letter } from '../domain/notation.ts';
import { supportedAnswer } from '../domain/answer-layout.ts';
import { clefForPitch, instruments } from '../domain/presets.ts';
import { acceptsFingering, type NoteAnswer } from '../domain/fingering.ts';
import { PressGate } from '../engine/practice.ts';
import { NoteMemory, memoryTiming } from '../engine/memory.ts';
import type { NotesStore } from '../persistence/store.ts';
import { noteEntry } from './note-entry.ts';
import { startInputControl } from './start-input-control.ts';
import { button, presetSetup } from './setup.ts';
import { renderStaff } from './staff.ts';
import { memoryPool } from './memory-pool.ts';
import './memory.css';

export function memoryView(store: NotesStore) {
  const node = el('section', 'memory-view');
  const setup = el('section', 'memory-setup practice-layout');
  const picker = presetSetup(store, 'memory-', undefined, false);
  picker.setupPresentation(true);
  picker.rangeContext('Uno Says');
  picker.rangeTrigger.textContent = 'Choose notes';
  const tools = el('div', 'activity-setup-toolbar');
  const notice = el('p', 'muted'); notice.setAttribute('role', 'status');
  const play = el('section', 'memory-play');
  const heading = el('h2'); heading.tabIndex = -1; heading.setAttribute('role', 'status');
  const length = el('strong');
  const top = el('div', 'memory-heading');
  top.append(heading, length);
  const panel = el('div', 'memory-stage');
  const staff = el('div', 'memory-staff');
  const feedback = el('p', 'memory-feedback'); feedback.setAttribute('role', 'status');
  const dog = animatedUno();
  panel.append(staff, feedback, dog.node);
  const meter = el('progress'); meter.setAttribute('aria-label', 'Response time remaining');
  const time = el('span', 'memory-time');
  const clock = el('div', 'memory-clock'); clock.append(meter, time);
  const result = el('section', 'memory-result');
  const title = el('h2', '', 'Game over'); title.tabIndex = -1;
  const score = el('strong', 'memory-score');
  const best = el('p');
  const reason = el('p');
  const actions = el('div', 'control-row');
  const retry = button('Play again', start); retry.classList.add('control--primary');
  actions.append(retry, button('Back to setup', () => showSetup()));
  result.append(title, score, best, reason, actions);

  let game: NoteMemory | undefined;
  let generation = 0, prompt = 0, frame = 0;
  let audio: AudioContext | undefined;
  let voice: ReturnType<typeof createReferenceTone> | undefined;
  let scoreKey = '', offset = 0, useMic = false;
  const records = new Map<string, number>();
  const gate = new PressGate();
  const arrows = new Set<string>();
  let pendingLetter: {letter: Letter; onset: number; timer: number} | undefined;

  function clearLetter() {
    if (pendingLetter) window.clearTimeout(pendingLetter.timer);
    pendingLetter = undefined;
  }
  function finishLetter(modifier: Accidental = 0) {
    if (!pendingLetter) return;
    const {letter, onset} = pendingLetter;
    clearLetter();
    const inWindow = performance.now() - onset <= memoryTiming.keyboardAccidental;
    const answer = {letter, accidental: inWindow ? modifier : 0} as const;
    if (supportedAnswer(answer)) scoreAnswer(answer, onset);
  }
  function scoreAnswer(answer: NoteAnswer, onset?: number) {
    if (game?.phase !== 'response') return;
    game.answer(answer, performance.now(), onset);
    if (game.phase === 'response') {
      dog.nod();
      if (game.input === 'direct') {
        // Keep one input window for the whole burst, including presses already in the browser queue.
        feedback.textContent = 'Correct!  ' + game.index + ' / ' + game.sequence.length;
        updateClock(performance.now());
        return;
      }
    }
    render();
  }
  const entry = noteEntry((answer, captured) => {
    if (captured.session !== generation || captured.prompt !== prompt) return;
    finishLetter(); // A tap or focused-button activation follows any earlier typed letter.
    scoreAnswer(answer, useMic ? entry.micAttackStart : undefined);
  }, { fingering: true, submitOnPress: true,
    currentPitch: () => game?.phase === 'response' ? game.pitch : undefined,
    fingeringTiming: {
      settleMs: memoryTiming.fingeringSettle,
      matches(code): boolean {
        const chart = entry.inputFingering;
        return !!chart && game?.phase === 'response' && acceptsFingering(chart, game.pitch, code);
      },
    },
    guidance: () => false, disableGuidance() {}, showKeySignature: () => store.data.configuration.showKeySignature });
  entry.hint('Press ↓ for ♭ or ↑ for ♯, just before or after the letter.');
  const startButton = button('Start game', start); startButton.classList.add('control--primary');
  const split = startInputControl(startButton, entry);
  tools.append(picker.rangeTrigger, split.node);
  const pool = memoryPool(syncSetup);
  setup.append(tools, picker.node, pool.node);
  function syncSetup() {
    const range = picker.selected();
    if (range) pool.load(range);
    const preset = range && pool.selected();
    startButton.disabled = !preset;
    if (preset) entry.update(preset, {session: generation, prompt: 0}, true);
  }
  picker.onChange(syncSetup);
  entry.onInputChange(() => {
    if (!setup.hidden && !setup.inert) startButton.disabled = !pool.selected() || entry.micState().requesting;
  });
  play.append(top, panel, clock, entry.node, button('Back to setup', () => showSetup()));
  node.append(setup, play, result, notice);

  function stopTone() {
    if (voice) { voice.oscillator.stop(); voice = undefined; }
  }
  function reset() {
    generation++;
    clearLetter();
    game = undefined;
    cancelAnimationFrame(frame);
    stopTone();
    if (audio) { audio.onstatechange = null; void audio.close().catch(() => {}); audio = undefined; }
    gate.reset(); arrows.clear(); entry.modifier(); entry.reset();
  }
  function showSetup(message = '') {
    reset(); node.dataset.phase = 'setup';
    setup.hidden = false; play.hidden = result.hidden = true;
    setup.inert = false; retry.disabled = false;
    picker.companion.append(dog.node); dog.pose('rest');
    syncSetup(); notice.textContent = message;
  }
  function describe(answer: NoteAnswer) {
    if (!('kind' in answer)) return spelling(answer);
    if (answer.kind === 'keyboard') return answer.matchOctave ? noteName(answer.note) : noteName(answer.note).replace(/-?\d+$/, '');
    const held = parseFingering(answer.code);
    const labels = entry.inputFingering?.fingers.filter(f => held.fingers[f.position].length).map(f => f.label) ?? [];
    return labels.length ? 'fingering ' + labels.join(' + ') : 'open fingering';
  }
  function record() {
    let previous = records.get(scoreKey) ?? 0;
    try { previous = Math.max(previous, Number(localStorage.getItem(scoreKey)) || 0); } catch { /* Memory-only storage. */ }
    const high = Math.max(previous, game!.score);
    records.set(scoreKey, high);
    if (high > previous) try { localStorage.setItem(scoreKey, String(high)); } catch { /* Keep the session best. */ }
    return high;
  }
  function render() {
    if (!game || !audio) return;
    const { phase, index, sequence, preset } = game;
    const responding = phase === 'response';
    const token = {session: generation, prompt: ++prompt};
    entry.node.inert = !responding;
    entry.update(preset, token, !responding);
    node.dataset.phase = phase;
    clock.hidden = !responding;
    staff.replaceChildren();
    stopTone();
    if (phase === 'over') {
      const failure = game.submitted ? 'Incorrect note. You entered ' + describe(game.submitted) + '.' : 'Time ran out.';
      reason.textContent = failure + ' Expected ' + pitchLabel(game.pitch) + '.';
      score.textContent = 'Score ' + game.score;
      best.textContent = 'Personal best · ' + record();
      reset(); play.hidden = true; result.hidden = false; retry.disabled = false;
      title.focus(); return;
    }
    heading.textContent = {setup: '', watch: 'Watch', gap: 'Watch', prepare: 'Get ready', response: 'Your turn', complete: 'Round complete!'}[phase];
    length.textContent = 'Sequence · ' + sequence.length;
    feedback.textContent = responding ? (index ? 'Correct!  ' : '') + index + ' / ' + sequence.length : phase === 'complete' ? '✓  ' + game.score + ' / ' + sequence.length : '';
    dog.pose(phase === 'complete' ? 'wag' : responding ? 'beg' : 'happy');
    if (phase === 'complete') record();
    if (phase === 'watch') {
      staff.append(renderStaff(game.pitch, clefForPitch(preset, game.pitch), preset.key, preset.keyless, store.data.configuration.showKeySignature));
      const tone = createReferenceTone(audio, noteFrequency(writtenToConcert(chromatic(game.pitch), offset)), 'sweet');
      voice = tone;
      const now = audio.currentTime, end = now + game.timing.note / 1000;
      tone.gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      tone.gain.gain.setValueAtTime(0.16, end - 0.03);
      tone.gain.gain.linearRampToValueAtTime(0, end);
      tone.oscillator.onended = () => { tone.oscillator.disconnect(); tone.gain.disconnect(); };
      tone.oscillator.stop(end);
      dog.nod();
    }
    if (responding) updateClock(performance.now());
  }
  function updateClock(now: number) {
    const left = Math.max(0, game!.deadline - now);
    meter.max = game!.timing.response; meter.value = left;
    time.textContent = (Math.ceil(left / 100) / 10).toFixed(1) + ' s';
  }
  function tick() {
    if (!game) return;
    const now = performance.now();
    const phase = game.phase;
    if (useMic && !entry.micState().live) { showSetup(entry.micState().error || 'Microphone disconnected. Start again when ready.'); return; }
    // A letter pressed in time gets its full spelling window at the deadline.
    if (!pendingLetter) game.advance(now, useMic ? entry.micAttackStart : undefined);
    if (game.phase !== phase) render();
    else if (phase === 'response') updateClock(now);
    if (game) frame = requestAnimationFrame(tick);
  }
  async function start() {
    const preset = pool.selected();
    if (!preset || setup.inert || !picker.saveConfiguration(store.data.configuration.selfPaced)) return;
    setup.inert = true; retry.disabled = true; split.close();
    const own = ++generation;
    try {
      audio = new AudioContext();
      const resume = audio.resume();
      const input = entry.getInputState();
      notice.textContent = input.mode === 'mic' ? 'Preparing microphone…' : 'Preparing audio…';
      await Promise.all([resume, input.mode === 'mic' ? entry.startMic() : undefined]);
      if (own !== generation) return;
      const mic = entry.getInputState().mic;
      if (audio.state !== 'running') throw Error('Enable audio in your browser and start again.');
      if (input.mode === 'mic' && (!mic.live || mic.requesting)) throw Error(mic.error || 'Allow microphone access, then start again.');
      audio.onstatechange = () => { if (audio && audio.state !== 'running') showSetup('Audio interrupted. Start again when ready.'); };
      useMic = input.mode === 'mic';
      const instrument = preset.instrument ?? entry.inputFingering?.instrument;
      offset = useMic ? Number(mic.transpositionOffset) : instruments.find(i => i.id === instrument)?.transpose ?? 0;
      scoreKey = 'tunotes:memory-best:' + JSON.stringify([preset.instrument ?? '', input.mode, input.mode === 'instrument' ? input.selectedInstrument.value : offset, preset.pool.map(pitchLabel).sort()]);
      notice.textContent = ''; setup.hidden = result.hidden = true; play.hidden = false; setup.inert = false;
      panel.append(dog.node); game = new NoteMemory(preset, Math.random, useMic ? 'mic' : entry.isFingering ? 'fingering' : 'direct'); game.start(performance.now());
      render(); heading.focus(); frame = requestAnimationFrame(tick);
    } catch (error) { if (own === generation) showSetup(error instanceof Error ? error.message : 'Audio unavailable. Start again when ready.'); }
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  document.addEventListener('keydown', event => {
    const fresh = gate.down(event.code || event.key, event.repeat);
    if (game?.phase !== 'response' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (entry.isFingering) { if (fresh) entry.heldKeydown(event); return; }
    if (entry.getInputState().mode !== 'names') return;
    if (['ArrowUp','ArrowRight','ArrowDown'].includes(event.key)) {
      event.preventDefault();
      if (fresh) {
        arrows.add(event.key);
        showModifier();
        if (arrows.size === 1) finishLetter(accidental());
      }
      return;
    }
    if (/^[a-g]$/i.test(event.key)) {
      event.preventDefault();
      if (!fresh) return;
      finishLetter();
      if (game?.phase !== 'response' || arrows.size > 1) return;
      const letter = event.key.toUpperCase() as Letter;
      const onset = performance.now();
      if (arrows.size || onset >= game.deadline) entry.letter(letter, accidental());
      else pendingLetter = {letter, onset, timer: window.setTimeout(finishLetter, memoryTiming.keyboardAccidental)};
    } else entry.focusedKey(event, fresh);
  }, options);
  const accidental = () => arrows.has('ArrowUp') ? 1 : arrows.has('ArrowDown') ? -1 : 0;
  const showModifier = () => entry.modifier(arrows.size === 1 ? accidental() : undefined);
  document.addEventListener('keyup', event => {
    entry.heldKeyup(event); gate.up(event.code || event.key); arrows.delete(event.key); showModifier();
  }, options);
  window.addEventListener('blur', () => { clearLetter(); gate.reset(); arrows.clear(); showModifier(); entry.resetGestures(); }, options);
  const leave = () => { if (game || setup.inert) showSetup(); else entry.reset(); };
  window.addEventListener('pagehide', leave, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); }, options);
  showSetup();
  return { node, dispose() { events.abort(); reset(); split.dispose(); entry.dispose(); dog.dispose(); } };
}
