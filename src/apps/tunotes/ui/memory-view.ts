import { sequenceProblem } from '../domain/playability.ts';
import { reinforcement, type Reinforcement } from '../domain/enharmonic.ts';
import { reinforcementLine } from './answer-feedback.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { activeRoom, reportStudentStatus } from '../../../shared/classroom/connection.ts';
import { encodeInput } from '../domain/input.ts';
import { gameNotes, type MemorySettings } from '../arcade-sharing.ts';
import { resolveSharedPreset } from '../sharing.ts';
import { endRun } from './end-run.ts';
import { createReferenceTone } from '../../../shared/audio/tone.ts';
import { noteFrequency, writtenToConcert } from '../../../music/pitch.ts';
import { actionButton, el } from '../../../shared/ui/components.ts';
import { createArcadeArtwork } from '../../../shared/ui/arcade-artwork.ts';
import { animatedUno } from './notes-uno.ts';
import { parseFingering } from '../../../shared/input/fingering-code.ts';
import { chromatic, pitchLabel, soundLabel, spelling, type SpelledPitch } from '../domain/notation.ts';
import { selectedPitches, playablePreset, clefForPitch, instruments } from '../domain/presets.ts';
import { acceptsFingering, isPartialFingering, slideCodes, type NoteAnswer } from '../domain/fingering.ts';
import { arcadeKeys } from './arcade-keys.ts';
import { NoteMemory, memoryTiming } from '../engine/memory.ts';
import {
  MIC_SEQUENCE_GLITCH_GRACE_MS,
  MIC_SEQUENCE_HOLD_MS,
  MIC_SEQUENCE_SUSTAIN_TOLERANCE_CENTS,
  MIC_SEQUENCE_TRANSITION_BLANK_MS,
  MIC_SEQUENCE_UNEXPECTED_HOLD_MS,
} from '../engine/microphone.ts';
import type { NotesStore } from '../persistence/store.ts';
import { noteEntry } from './note-entry.ts';
import { gameStand } from './game-stand.ts';
import { startInputControl } from './start-input-control.ts';
import { button, soloSetup } from './setup.ts';
import { renderStaff, renderStaffQueue } from './staff.ts';
import { memoryPool } from './memory-pool.ts';

export function memoryView(store: NotesStore, assigned?: MemorySettings) {
  const classRound = activeRoom()?.state?.round;
  const node = el('section', 'memory-view');
  const setup = el('section', 'memory-setup practice-layout');
  if (assigned) store.data.configuration.showKeySignature = assigned.showKeySignature;
  const picker = soloSetup(store, !assigned && !activeRoom(), 'memory');
  picker.setupPresentation(true);
  picker.companion.append(createArcadeArtwork('memory'));
  picker.rangeContext(brandNames.memory);
  const tools = el('div', 'activity-setup-toolbar ui-controls');
  const notice = el('p', 'muted'); notice.setAttribute('role', 'status');
  const play = el('section', 'memory-play');
  const heading = el('h2'); heading.tabIndex = -1; heading.setAttribute('role', 'status');
  const length = el('strong');
  const top = el('div', 'memory-heading');
  top.append(heading, length);
  const panel = el('div', 'memory-stage');
  const staff = el('div', 'memory-staff');
  const feedback = el('p', 'memory-feedback'); feedback.setAttribute('role', 'status');
  const dog = animatedUno(false);
  panel.append(staff, feedback, dog.node);
  const meter = el('progress'); meter.setAttribute('aria-label', 'Response time remaining');
  const time = el('span', 'memory-time');
  const clock = el('div', 'memory-clock'); clock.append(meter, time);
  const result = el('dialog', 'arcade-dialog memory-result');
  result.setAttribute('aria-label', 'Game over');
  result.addEventListener('cancel', event => { event.preventDefault(); showSetup(); });
  const title = el('h2', '', 'Game over'); title.tabIndex = -1;
  const score = el('strong', 'memory-score');
  const best = el('p');
  const reason = el('p');
  const recap = el('p');
  const actions = el('div', 'control-row');
  const retry = button('Play again', start); retry.classList.add('control--primary');
  actions.append(retry, button('Back to setup', () => showSetup()));
  result.append(title, score, best, reason, recap, actions);

  let game: NoteMemory | undefined;
  let generation = 0, prompt = 0, frame = 0;
  let audio: AudioContext | undefined;
  let voice: ReturnType<typeof createReferenceTone> | undefined;
  let scoreKey = '', offset = 0, useMic = false;
  const records = new Map<string, number>();
  function scoreAnswer(answer: NoteAnswer, onset?: number) {
    if (classPaused || exit.dialog.open || game?.phase !== 'response') return;
    const pitch = game.pitch, previousIndex = game.index;
    const praise = 'kind' in answer ? undefined : reinforcement(pitch, answer);
    game.answer(answer, performance.now(), onset);
    const accepted = game.index > previousIndex;
    if (game.phase === 'response') dog.nod();
    if (game.phase === 'response' && game.input === 'direct') {
      // Keep one input window for the whole burst, including presses already in the browser queue.
      showProgress(praise);
      renderResponseStaff();
      updateClock(performance.now());
    } else {
      render();
    }
    if (accepted && praise && game.index === game.sequence.length) showProgress(praise);
    if (accepted && !useMic) playTone(pitch, 200);
  }
  function showProgress(praise?: Reinforcement) {
    const { phase, index, sequence, score } = game!, total = sequence.length;
    const count = phase === 'complete' ? '✓  ' + score + ' / ' + total : phase === 'response' ? index + ' / ' + total : '';
    if (praise) feedback.replaceChildren(...reinforcementLine(praise), '  ' + count);
    else feedback.textContent = (phase === 'response' && index ? 'Correct!  ' : '') + count;
  }
  function pendingOnset(): number | undefined {
    return useMic ? entry.micAttackStart : entry.inputFingering?.placements ? entry.fingeringAttackStart : undefined;
  }
  const entry = noteEntry((answer, captured) => {
    if (captured.session !== generation || captured.prompt !== prompt) return;
    keys.finishLetter(); // A tap or focused-button activation follows any earlier typed letter.
    scoreAnswer(answer, pendingOnset());
  }, { shared: !!assigned, fingering: true, submitOnPress: true,
    beforeFit() {
      if (!game || game.phase === 'setup') return () => {};
      const own = generation;
      hold();
      return () => { if (own === generation) release(); };
    },
    currentPitch: () => game?.phase === 'response' ? game.pitch : undefined,
    // The whole reply, so the board never shows which of the hidden notes is the uncommon one.
    question: () => game?.phase === 'response' ? game.sequence : [],
    showMicPitch: () => !game || game.phase === 'response',
    micPolicy: {
      openingLeadMs: 500,
      holdMs: MIC_SEQUENCE_HOLD_MS,
      unexpectedHoldMs: MIC_SEQUENCE_UNEXPECTED_HOLD_MS,
      articulatedUnexpectedHoldMs: 250,
      glitchGraceMs: MIC_SEQUENCE_GLITCH_GRACE_MS,
      sustainToleranceCents: MIC_SEQUENCE_SUSTAIN_TOLERANCE_CENTS,
      transitionBlankMs: MIC_SEQUENCE_TRANSITION_BLANK_MS,
      expectedNote: () => game?.phase === 'response' ? chromatic(game.pitch) : undefined,
    },
    fingeringTiming: {
      settleMs: memoryTiming.fingeringSettle,
      isPartial(code) {
        const chart = entry.inputFingering;
        return !!chart && game?.phase === 'response' && isPartialFingering(chart, game.pitch, code);
      },
      matches(code): boolean {
        const chart = entry.inputFingering;
        return !!chart && game?.phase === 'response' && acceptsFingering(chart, game.pitch, code);
      },
    },
    guidance: () => false, disableGuidance() {}, showKeySignature: () => store.data.configuration.showKeySignature });
  entry.hint('Repeat the notes in order.', 'Press ↓ for ♭ or ↑ for ♯, just before or after the letter.');
  const startButton = actionButton('cta', 'Start game', start);
  const split = startInputControl(startButton, entry);
  tools.append(picker.rangeTrigger, split.node);
  picker.bindStart(startButton, !!assigned);
  const pool = memoryPool(syncSetup,undefined,!assigned);
  const instructions = el('p', 'arcade-instructions',
    `Watch ${brandNames.character}’s notes, then repeat them in order. Each time you get the sequence right, ${brandNames.character} adds another note.`);
  setup.append(instructions, tools, split.micGap, picker.node, pool.node);
  function syncSetup() {
    const range = picker.selected();
    if (range) pool.load(range);
    if (pool.chosen()) picker.establish();
    const preset = range && pool.selected();
    startButton.disabled = !preset;
    picker.present();
    if (preset) entry.update(preset, {session: generation, prompt: 0}, true);
  }
  picker.onChange(syncSetup);
  entry.onInputChange(() => {
    if (setup.hidden || setup.inert) return;
    const input = entry.getInputState().mode;
    pool.showInput(input);
    startButton.disabled = !playablePreset(pool.selected(), input) || entry.micState().requesting;
    picker.present();
  });
  let heldAt = 0, classPaused = false;
  function hold() {
    heldAt = performance.now();
    cancelAnimationFrame(frame);
    keys.reset(); entry.resetGestures(); stopTone();
  }
  function release() {
    if (!game || classPaused) return;
    game.deadline += performance.now() - heldAt;
    if (game.phase === 'watch') { game.deadline = performance.now() + game.timing.note; render(); }
    frame = requestAnimationFrame(tick);
  }
  const exit = endRun(() => showSetup(), hold, release);
  const fingeringLayout = el('div','arcade-fingering-layout');
  const stimulus = el('div','arcade-fingering-stimulus');
  stimulus.append(panel,clock);
  fingeringLayout.append(stimulus,entry.node);
  play.append(top, fingeringLayout, exit.button, exit.dialog);
  const stand = gameStand(play, entry);
  node.append(setup, play, result, notice);

  function stopTone() {
    if (voice) { voice.oscillator.stop(); voice = undefined; }
  }
  function reset() {
    exit.dismiss(); entry.closeHandScreen();
    generation++;
    keys.reset();
    game = undefined;
    cancelAnimationFrame(frame);
    stopTone();
    if (audio) { audio.onstatechange = null; void audio.close().catch(() => {}); audio = undefined; }
    entry.modifier(); entry.reset();
  }
  function showSetup(message = '') {
    result.close();
    reset(); node.dataset.phase = 'setup';
    setup.hidden = false; play.hidden = result.hidden = true;
    setup.inert = false; retry.disabled = false;
    dog.pose('rest');
    syncSetup(); notice.textContent = message;
  }
  function describe(answer: NoteAnswer) {
    if (!('kind' in answer)) return spelling(answer);
    if (answer.kind === 'keyboard') {
      const name = soundLabel(answer.note, game?.preset);
      return answer.matchOctave ? name : name.replace(/-?\d+$/, '');
    }
    if (answer.kind === 'solfege') return answer.syllable;
    if (entry.inputFingering?.placements) return answer.code.replace(':', ' string · ').replace('@', ' in ') + (answer.code.includes('@') ? ' position' : '');
    if (answer.instrument === 'trombone') return 'position ' + (slideCodes.indexOf(answer.code) + 1);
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
  function playTone(pitch: SpelledPitch, duration: number) {
    if (!audio) return;
    stopTone();
    const tone = createReferenceTone(audio, noteFrequency(writtenToConcert(chromatic(pitch), offset)), 'sweet');
    voice = tone;
    const now = audio.currentTime, end = now + duration / 1000;
    tone.gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
    tone.gain.gain.setValueAtTime(0.16, end - 0.03);
    tone.gain.gain.linearRampToValueAtTime(0, end);
    tone.oscillator.onended = () => { tone.dispose(); };
    tone.oscillator.stop(end);
  }
  function renderResponseStaff() {
    if (!game) return;
    const { preset, sequence, index } = game;
    const notes = sequence.slice(0, index).map(pitch => ({ pitch, clef: clefForPitch(preset, pitch) }));
    const svg = renderStaffQueue(notes, preset.key, preset.keyless, store.data.configuration.showKeySignature, { responseClef: preset.clef });
    staff.replaceChildren(svg);
    // Long answers scroll to the newest note. Beside a hand on a small phone the staff is a little smaller, so the clef shows first.
    svg.style.minWidth = svg.viewBox.baseVal.width * (staff.clientWidth < 300 ? 0.36 : 0.45) + 'px';
    staff.scrollLeft = staff.scrollWidth;
  }
  function render() {
    if (!game || !audio) return;
    const { phase, index, sequence, preset } = game;
    const responding = phase === 'response';
    const token = {session: generation, prompt: ++prompt};
    // Clear any counted pitch from the previous round so a repeating opener cannot stay latched.
    if (phase === 'watch' && index === 0) entry.clearMicSubmission();
    entry.node.inert = !responding;
    entry.update(preset, token, !responding);
    entry.hint(entry.isSolfege ? 'Repeat the notes in order. ' + entry.solfege.context : 'Repeat the notes in order.', entry.isSolfege ? entry.solfege.shortcut : 'Press ↓ for ♭ or ↑ for ♯, just before or after the letter.');
    node.dataset.phase = phase;
    clock.hidden = !responding;
    if (phase !== 'over') staff.replaceChildren();
    stopTone();
    if (phase === 'over') {
      const failure = game.submitted ? 'Incorrect note. You entered ' + describe(game.submitted) + '.' : 'Time ran out.';
      const label = entry.isSolfege ? entry.answerLabel : pitchLabel;
      reason.textContent = failure + ' Expected ' + label(game.pitch) + '.';
      recap.textContent = 'Correct sequence: ' + sequence.map(label).join(' → ');
      score.textContent = 'Score ' + game.score;
      best.textContent = 'Personal best · ' + record();
      reset(); result.hidden = false; result.showModal(); retry.disabled = false;
      title.focus(); return;
    }
    heading.textContent = {setup: '', watch: 'Watch', gap: 'Watch', prepare: 'Get ready', response: 'Your turn', complete: 'Round complete!'}[phase];
    length.textContent = 'Sequence · ' + sequence.length;
    showProgress();
    dog.pose(phase === 'complete' ? 'wag' : responding ? 'beg' : 'happy');
    if (responding || phase === 'complete') renderResponseStaff();
    if (phase === 'complete') record();
    if (phase === 'watch') {
      staff.append(renderStaff(game.pitch, clefForPitch(preset, game.pitch), preset.key, preset.keyless, store.data.configuration.showKeySignature));
      playTone(game.pitch, game.timing.note);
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
    if (keys.onset === undefined) game.advance(now, pendingOnset());
    if (game.phase !== phase) render();
    else if (phase === 'response') updateClock(now);
    if (game) frame = requestAnimationFrame(tick);
  }
  async function start() {
    result.close();
    const preset = playablePreset(pool.selected(), entry.getInputState().mode);
    if (!preset || setup.inert || !picker.saveConfiguration(store.data.configuration.selfPaced)) return;
    setup.inert = true; retry.disabled = true; split.close();
    const own = ++generation;
    try {
      const input = entry.getInputState();
      const nextGame = new NoteMemory(preset, Math.random, input.mode === 'mic' ? 'mic' : entry.chosenFingering ? 'fingering' : 'direct', entry.chosenFingering, entry.micOffset);
      audio = new AudioContext();
      const resume = audio.resume();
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
      game = nextGame;
      const begin = () => {
        if (assigned) reportStudentStatus('working', classRound);
        nextGame.start(performance.now());
        render(); heading.focus(); frame = requestAnimationFrame(tick);
      };
      entry.node.inert = false;
      stand.fit();
      if (!entry.placeFirstHand(begin)) begin();
    } catch (error) { if (own === generation) showSetup(error instanceof Error ? error.message : 'Audio unavailable. Start again when ready.'); }
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  const keys = arcadeKeys(entry, () => !exit.dialog.open && game?.phase === 'response', () => game!.deadline, scoreAnswer, events.signal);
  const leave = () => { if (game || setup.inert) showSetup(); else entry.reset(); };
  window.addEventListener('pagehide', leave, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); }, options);
  if (assigned) {
    const preset = resolveSharedPreset(assigned.range.source,true);
    picker.loadRange(preset);
    pool.load(preset);
    pool.selectNotes(selectedPitches(preset, assigned.range.notes));
    entry.syncPreset(pool.selected()!);
    entry.applyInput(assigned.range.input);
    entry.setMicTransposition(assigned.micOffset);
  }
  window.addEventListener('class-pause', () => {
    if (setup.inert) { showSetup(); return; }
    if (!game || exit.dialog.open) return;
    classPaused = true;
    hold();
  }, options);
  window.addEventListener('class-resume', () => {
    if (!classPaused) return;
    classPaused = false;
    if (!game || game.phase === 'setup') return;
    game.deadline += performance.now() - heldAt;
    if (game.phase === 'watch') playTone(game.pitch, Math.max(0,game.deadline - performance.now()));
    frame = requestAnimationFrame(tick);
  }, options);
  function capture(): MemorySettings {
    const state = entry.getInputState();
    const preset = pool.selected();
    const problem = sequenceProblem(preset?.pool ?? [], { chart: entry.chosenFingering, micOffset: entry.micOffset });
    if (problem) throw Error(problem);
    return {range:gameNotes(preset,encodeInput(state.mode,state.selectedInstrument.value,entry.solfege.system)),
      showKeySignature:!!store.data.configuration.showKeySignature, micOffset:state.mic.transpositionOffset};
  }
  showSetup();
  return { node, capture, beforeLeave(leave: () => void) { if (game) exit.ask(leave); else leave(); }, dispose() { events.abort(); reset(); split.dispose(); stand.dispose(); entry.dispose(); dog.dispose(); } };
}
