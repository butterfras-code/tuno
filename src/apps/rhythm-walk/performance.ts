import type { CountingFeedbackContext } from './counting-feedback.ts';
import { assessAttempt } from './assessment.ts';
import { TreatBagState } from './rewards.ts';
import { successfulTake, createResults, renderTreatBag, unalignedTake } from './results.ts';
import { createTimingPanel } from './calibration.ts';
import { el, button, field, numberInput } from '../../shared/ui/components.ts';
import { playOptions } from './play-policy.ts';
import type { PlayStyle } from './play-policy.ts';
import type { Exercise } from './fixtures.ts';
import type { Preferences } from './activity.ts';
import { sourcePolicy } from './shared/meter.ts';
import { Capture } from './capture.ts';
import type { AttemptRecord } from './capture.ts';
import { evaluateAttempt } from './evaluation.ts';
import { planPassage } from './timing.ts';
import type { Plan } from './timing.ts';
import { createMicSession, microphoneAttempt } from './microphone.ts';
import { Transport } from './transport.ts';

export function createPerformance(options: { microphone?: boolean; strike?: () => void; completed?: () => void; follow: (clock: (() => number) | null, duration: number) => void; treatBag: HTMLElement; countingFeedback?: () => CountingFeedbackContext; exercise: () => Exercise; preferences: Preferences; changed: () => void; busy: (active: boolean) => void; decorate: (record: AttemptRecord | null) => void; next: () => void; nextIssue: () => string | null }) {
  const main = el('section', 'tap-response'); main.setAttribute('aria-label', 'Tap Rhythms');
  const treatBag = new TreatBagState();
  // Count finished takes once per visit, independent of exercise changes and redraws.
  let unalignedTakes = 0;
  const renderFeedback = (interrupted = false) => renderTreatBag(options.treatBag, treatBag, interrupted, options.countingFeedback?.(), unalignedTakes >= 2);
  renderFeedback();
  let audio: AudioContext | undefined;
  let transport: Transport | null = null;
  let starting = false;
  let startCancelled = false;
  let generation = 0;
  let pending: Capture | null = null;
  let result: AttemptRecord | null = null;
  let results: ReturnType<typeof createResults> | null = null;

  const tempo = numberInput(40, 180, options.preferences.bpm);
  const metronome = el('input'); metronome.type = 'checkbox'; metronome.checked = options.preferences.metronome;
  metronome.setAttribute('aria-label', 'Metronome during exercise');
  const metronomeLabel = el('label', 'rhythm-toggle');
  metronomeLabel.append(metronome, el('span', '', 'Metronome'));
  const playField = el('div', 'play-style-segmented');
  playField.setAttribute('role', 'group');
  playField.setAttribute('aria-label', 'How to play');
  playField.setAttribute('aria-describedby', 'instructions');
  playField.dataset.setting = 'how-to-play';
  let micMode = false;
  let mic: ReturnType<typeof createMicSession> | undefined;
  const micChoice = button('Mic', () => selectMic(true));
  micChoice.className = 'play-style-option mic-choice';
  micChoice.append(el('span', 'mic-beta', 'Beta'));
  micChoice.setAttribute('aria-label', 'Microphone Beta');
  const playButtons = playOptions.map(option => {
    const choice = button(option.label, () => {
      if (micMode) selectMic(false);
      setPlayStyle(option.value);
    });
    choice.className = 'play-style-option';
    choice.dataset.value = option.value;
    playField.append(choice);
    return { value: option.value, button: choice };
  });
  if (options.microphone) playField.append(micChoice);
  const syncPlayStyle = () => {
    micChoice.setAttribute('aria-pressed', String(micMode));
    for (const item of playButtons) {
      item.button.setAttribute('aria-pressed', String(!micMode && options.preferences.playStyle === item.value));
    }
  };
  syncPlayStyle();
  function setPlayStyle(style: PlayStyle) {
    if (options.preferences.playStyle === style) return;
    options.preferences.playStyle = style;
    syncPlayStyle();
    options.changed();
    refreshExercise();
  }
  const tempoField = field('Tempo (quarter-note BPM)', tempo); tempoField.className = 'score-tempo';
  tempoField.querySelector('.field-label')!.className = 'field-label sr-only';
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<path d="M9 3h6l5 18H4L9 3Z M8 17h8 M12 17l5-11 M14 9l4 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';
  const tempoUnit = el('span', 'tempo-unit', '♩ ='); tempoUnit.setAttribute('aria-hidden', 'true');
  const bpm = el('span', 'tempo-bpm', 'BPM'); bpm.setAttribute('aria-hidden', 'true');
  tempoField.prepend(icon, tempoUnit); tempoField.append(bpm);
  function persist() { if (tempo.checkValidity()) options.preferences.bpm = tempo.valueAsNumber; options.preferences.metronome = metronome.checked; options.changed(); }
  tempo.addEventListener('change', persist); metronome.addEventListener('change', persist);
  const status = el('span', 'status sr-only', 'Ready'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const countInDisplay = el('span', 'count-in-display'); countInDisplay.hidden = true; countInDisplay.setAttribute('role', 'group');
  let countInDots: HTMLElement[] = [];
  function renderCountIn(plan: Plan) {
    const clicks = plan.pulses.filter(p => p.countIn);
    countInDisplay.setAttribute('aria-label', `Count-in: ${clicks.length} ${pulseLabel()} beats; Ready, Go on the final two`);
    countInDots = clicks.map((click, index) => {
      const item = el('span', 'count-in-beat');
      item.append(el('span', 'count-in-dot', String(click.beat)));
      const cue = index === clicks.length - 2 ? 'Ready' : index === clicks.length - 1 ? 'Go' : '';
      item.append(el('span', 'count-in-cue', cue));
      item.setAttribute('aria-label', `Beat ${click.beat}${cue ? `, ${cue}` : ''}`);
      return item;
    });
    countInDisplay.replaceChildren(...countInDots);
  }
  function clearCountIn() { countInDisplay.hidden = true; countInDots.forEach(dot => { dot.classList.remove('lit'); dot.removeAttribute('aria-current'); }); }
  const pulse = el('span', 'pulse'); pulse.hidden = true; pulse.setAttribute('aria-hidden', 'true');
  const instructions = el('p', '', 'Tap the pad or press Space to start. Listen to the count-in, then play the rhythm.'); instructions.id = 'instructions';
  const pad = button(''); pad.className = 'pad'; pad.setAttribute('aria-label', 'Performance pad');
  const padAction = el('span', 'pad-action', 'Tap to start');
  const padHint = el('span', 'pad-space-hint'); padHint.setAttribute('aria-hidden', 'true');
  padHint.append(document.createTextNode('or press '), el('kbd', '', 'Space'));
  pad.append(padAction, padHint, countInDisplay, status, pulse); pad.setAttribute('aria-describedby', 'instructions'); pad.setAttribute('aria-pressed', 'false'); pad.disabled = false;
  const stop = button('Stop', () => cancel('Stopped by learner')); stop.classList.add('pad-stop'); stop.disabled = true;
  const download = button('Download timing evidence', () => {
    if (!result) return;
    const { microphone, ...attempt } = result;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...attempt, ...microphone, assessment: assessAttempt(result) }, null, 2)], { type: 'application/json' }));
    const link = el('a'); link.href = url; link.download = microphone ? 'rhythm-mic-beta.json' : `rhythm-walk-${result.exercise.id}.json`; link.click(); URL.revokeObjectURL(url);
  }); download.hidden = true;
  const actions = el('div', 'pad-tools'); actions.append(stop);
  // Keep the long event list collapsed under Perform, separate from the summary.
  const review = el('section'); review.setAttribute('aria-label', 'Attempt review');
  const timing = createTimingPanel({
    audio: async () => { audio ??= new AudioContext(); await audio.resume(); return audio; },
    busy: active => { main.classList.toggle('calibrating', active); lock(active); if (active) pad.disabled = true; },
  });
  const dialog = el('dialog', 'timing-dialog'); dialog.setAttribute('aria-label', 'Timing setup');
  const close = button('Close timing setup', () => { timing.cancel(); dialog.close(); });
  dialog.append(timing.panel, close);
  dialog.addEventListener('cancel', () => timing.cancel());
  dialog.addEventListener('close', () => timing.cancel());
  dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) { timing.cancel(); dialog.close(); } } });
  const calibrate = button('Calibrate', () => dialog.showModal());
  const sensitivity = el('input');
  sensitivity.type = 'range'; sensitivity.min = '0'; sensitivity.max = '100'; sensitivity.value = '65';
  const sensitivityLabel = el('label', 'mic-sensitivity', 'Sensitivity');
  sensitivityLabel.append(sensitivity); sensitivityLabel.hidden = true;
  actions.append(calibrate, sensitivityLabel);
  const level = el('meter', 'mic-level');
  level.max = 1; level.hidden = true; level.setAttribute('aria-label', 'Microphone level');
  pad.append(level);
  const micMessage = el('p', 'mic-message');
  micMessage.setAttribute('role', 'status');
  micMessage.hidden = true;
  const help = el('div', 'performance-help');
  help.append(instructions);
  const surface = el('div', 'performance-surface ui-controls'); surface.append(pad, actions);
  main.append(surface, micMessage, review, dialog);

  function selectMic(enabled: boolean) {
    if (enabled === micMode) return;
    micMode = enabled;
    syncPlayStyle();
    main.classList.toggle('mic-mode', enabled);
    calibrate.hidden = enabled;
    sensitivityLabel.hidden = !enabled;
    micMessage.hidden = !enabled;
    pad.setAttribute('aria-label', enabled ? 'Start microphone' : 'Performance pad');
    reset();
  }
  function endMic(message: string) {
    if (!mic) return;
    options.follow(null, 0);
    mic.stop(); mic = undefined;
    clearCountIn(); pulse.hidden = level.hidden = true;
    level.value = 0;
    status.textContent = 'Mic off';
    lock(false);
    micMessage.textContent = message;
  }
  function beginMic(capture: Capture) {
    const { plan } = capture;
    result = null; review.replaceChildren(); download.hidden = true;
    options.decorate(null);
    lock(true);
    pad.disabled = true;
    micMessage.textContent = 'Requesting microphone access…';
    stop.focus({ preventScroll: true });
    mic = createMicSession(plan, capture.metronome, sensitivity.valueAsNumber, {
      follow: (clock, duration) => {
        micMessage.textContent = 'Mic on · Clap each attack after the count-in. Stay quiet on rests.';
        options.follow(clock, duration);
      },
      tick: (time, heard, peak) => {
        tickPlan(plan, time);
        padAction.textContent = time < -plan.countIn ? 'Get ready' : time < 0 ? 'Count In' : `Clap · ${heard} heard`;
        level.hidden = time < 0;
        level.value = Math.min(1, Math.sqrt(peak * 3));
      },
      strike: () => options.strike?.(),
      finish(message, evidence) {
        endMic(message);
        if (evidence) finish(microphoneAttempt(capture, evidence));
      },
    });
    void mic.begin();
  }

  function lock(active: boolean) {
    timing.setLocked(active);
    main.classList.toggle('active', active); options.busy(active);
    tempo.disabled = metronome.disabled = active;
    playField.classList.toggle('is-locked', active);
    for (const item of playButtons) item.button.disabled = active;
    micChoice.disabled = sensitivity.disabled = active;
    stop.disabled = !active; pad.disabled = false; padAction.textContent = active ? 'Starting…' : result ? 'Try again' : 'Tap to start'; padHint.hidden = active || micMode;
    if (micMode && !active) padAction.textContent = 'Start mic';
    download.disabled = calibrate.disabled = active;
  }
  function tick(time: number) {
    if (!transport) return;
    const phase = transport.capture.phase(time);
    tickPlan(transport.capture.plan, time);
    padAction.textContent = phase === 'count-in' ? 'Count In' : transport.capture.playStyle === 'hold' ? 'Tap + Hold' : 'Tap';
    const next = phase === 'count-in' ? 'Count-in — release before the start' : time >= transport.capture.plan.duration ? 'Performing — capturing final input' : 'Performing';
    if (status.textContent !== next) status.textContent = next;
  }
  function tickPlan(plan: Plan, time: number) {
    countInDisplay.hidden = time >= 0 || (micMode && time < -plan.countIn);
    pulse.hidden = time < 0;
    const pulses = plan.pulses;
    const latest = [...pulses].reverse().find(p => p.time <= time);
    const countClicks = pulses.filter(p => p.countIn);
    countInDots.forEach((dot, index) => {
      const click = countClicks[index]!;
      const active = time >= click.time && time < click.time + plan.pulseSeconds && time < 0;
      dot.classList.toggle('lit', active);
      if (active) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current');
    });
    pulse.classList.toggle('lit', !!latest && time - latest.time < Math.min(.12, plan.pulseSeconds / 3));
  }
  async function begin() {
    if (transport || starting || mic) return;
    if (!tempo.reportValidity()) return;
    // Snapshot before awaiting audio activation, even though controls are locked.
    const capture = new Capture(options.exercise(), tempo.valueAsNumber, metronome.checked, undefined,
      micMode ? undefined : timing.current(), micMode ? 'tap' : options.preferences.playStyle);
    if (!micMode) timing.allowLateSound(capture);
    treatBag.begin(); renderFeedback();
    results?.panel.remove(); results = null; surface.hidden = false;
    renderCountIn(capture.plan);
    actions.append(sensitivityLabel);
    if (micMode) return beginMic(capture);
    const token = ++generation; pending = capture;
    starting = true; startCancelled = false; lock(true); status.textContent = 'Ready — activating audio';
    try {
      audio ??= new AudioContext(); await audio.resume();
      if (token !== generation) return;
      if (startCancelled || document.hidden || !document.hasFocus()) {
        finish(capture.interrupt('Start cancelled or focus lost', -capture.plan.countIn)); return;
      }
      if (audio.state !== 'running') throw new Error('Audio could not start');
      result = null; review.replaceChildren(); download.hidden = true;
      options.decorate(null);
      transport = new Transport(audio, capture, tick, finish);
      const playing = transport;
      options.follow(() => playing.time(), capture.plan.duration);
      pad.focus({ preventScroll: true }); tick(transport.time());
    } catch {
      if (token !== generation) return;
      finish(capture.interrupt('Audio could not start. Check browser audio permissions and retry.', -capture.plan.countIn));
    } finally { if (token === generation) { starting = false; pending = null; } }
  }
  function offset(value: number | null) { return value === null ? 'no release observed' : Math.abs(value) < .0005 ? 'on time (0 ms)' : `${Math.round(Math.abs(value) * 1000)} ms ${value < 0 ? 'early' : 'late'}`; }
  function finish(record: AttemptRecord) {
    options.follow(null, 0);
    const judged = timing.judge(record);
    record = judged.record;
    clearCountIn(); pulse.hidden = true;
    result = record; transport = null; pointer = null; lock(false); pulse.classList.remove('lit'); pad.setAttribute('aria-pressed', 'false');
    download.hidden = false;
    download.textContent = record.microphone ? 'Download mic evidence' : 'Download timing evidence';
    const { assessment } = judged;
    if (unalignedTake(record, assessment)) unalignedTakes++;
    treatBag.finish(record, assessment); renderFeedback(record.status === 'interrupted');
    results?.panel.remove();
    results = createResults(record, assessment, () => { void begin(); }, options.next, options.nextIssue());
    surface.hidden = true; surface.after(results.panel);
    if (record.microphone) results.panel.after(sensitivityLabel);
    // Focus a noninteractive heading. A finishing Space/pointer release cannot
    // trigger a result action, and hidden pad click synthesis cannot restart.
    if (!main.closest('[hidden]')) results.heading.focus({ preventScroll: true });
    const evaluation = evaluateAttempt(record);
    const evidence = el('details', 'timing-evidence'); evidence.append(el('summary', '', 'Timing evidence'), download);
    review.replaceChildren(evidence);
    if (evaluation.status === 'interrupted') {
      status.textContent = 'Interrupted'; evidence.append(el('p', '', `${record.reason}. Timing evidence retained; this attempt is not graded.`)); return;
    }
    status.textContent = 'Reviewing';
    if (record.timingOffset) evidence.append(el('p', '', `${Math.round(record.timingOffset.seconds * 1000)} ms timing offset subtracted for ${record.timingOffset.input === 'keyboard' ? 'keyboard' : 'touch / mouse'}. This one correction changes neither spacing nor hold lengths. Other input methods remain uncorrected.${{ saved: '', unmatched: ' The take did not line up with it.', first: ' Measured from this take and saved for this visit.', updated: ' The saved offset did not fit, so this take was measured and the new offset saved.', take: ' The known offset did not fit, so this take uses its own measurement.', recent: ' The saved offset did not fit, so this take uses an earlier measurement from this visit.' }[judged.source]}`));
    if (record.clock?.slips) evidence.append(el('p', '', 'The sound clock slipped during this take, so the clocks were matched again.'));
    const holdStyle = (record.playStyle ?? 'hold') === 'hold';
    evidence.append(el('p', '', `${record.microphone ? 'Mic Beta' : holdStyle ? 'Tap + Hold' : 'Tap'} · ${evaluation.evidenceAvailable ? `${evaluation.matches.length} matched attacks · ${evaluation.missing.length} missing · ${evaluation.extra.length} extra.` : 'Musical assessment unavailable; target-relative evidence below is ungraded.'} ${holdStyle ? 'Review attacks, duration and releases below.' : 'Review attacks below. Releases are not graded.'}`));
    if (holdStyle) evidence.append(el('p', 'note', record.assessmentPolicy?.version !== 2 ? 'Legacy attempt: expected dashed end sections retain the saved target-time lift allowance. Hold feedback retains the original release policy.' : 'Expected bars show written duration at target tempo. Sustain is assessed from your own attack at the labeled assessment tempo. Lift between separate notes; hold through ties.'));
    if (holdStyle && record.holdPolicy?.version === 4) evidence.append(el('p', 'note', 'Sounds shorter than 400 ms at the assessment tempo are excluded from hold accuracy. In longer tied sounds, only the final written member is optional when shorter than 400 ms. Rest releases are still reviewed.'));
    const list = el('ol');
    record.plan.notes.forEach((note, i) => {
      const match = evaluation.matches.find(m => m.expected === i);
      const refs = note.sources.map(s => `measure ${s.measure + 1}, note ${s.event + 1}`).join(' → ');
      const text = `${refs}${note.sources.length > 1 ? ' (tied chain)' : ''}: ${match ? `attack ${offset(match.onsetOffset)} (${!evaluation.evidenceAvailable ? 'musical assessment unavailable' : match.attackAccepted ? 'accepted musical timing' : 'rhythm needs attention'})${holdStyle ? `; release ${offset(match.releaseOffset)}; duration ${match.durationFeedback}` : ''}` : evaluation.evidenceAvailable ? 'missing attack' : 'musical assessment unavailable; raw evidence retained'}.`;
      const item = el('li', '', text); item.id = `feedback-note-${i}`; list.append(item);

    });
    record.plan.rests.forEach((rest, i) => {
      const overlaps = evaluation.restOverlaps.filter(o => o.rest === i);
      const attacks = evaluation.restAttacks.filter(o => o.rest === i);
      const violations = evaluation.restViolations.filter(o => o.rest === i);
      const text = `Measure ${rest.source.measure + 1}, rest ${rest.source.event + 1}: ${!evaluation.evidenceAvailable ? 'musical assessment unavailable; raw intersections retained' : holdStyle ? overlaps.length ? `${overlaps.map(o => `${Math.round((o.end - o.start) * 1000)} ms of input overlap`).join('; ')} (${violations.length ? 'input needs attention' : 'accepted musical timing; target intersections retained'})` : 'silent' : violations.length ? `${violations.length} attack(s) during rest outside tolerance` : attacks.length ? `${attacks.length} target-relative attack intersection(s); musical timing accepted` : 'no attacks during rest'}.`;
      const item = el('li', '', text); item.id = `feedback-rest-${i}`; list.append(item);

    });
    evaluation.extra.forEach(i => list.append(el('li', '', `Extra attack at ${evaluation.holds[i]!.down.toFixed(3)} s after exercise start.`)));
    evidence.append(list); options.decorate(record);
    if (record.timingOffset) {
      const raw = evaluateAttempt(record, null);
      const details = el('details'); details.append(el('summary', '', 'Raw timing before correction'));
      details.append(el('p', '', `${raw.matches.length} matched attacks · ${raw.missing.length} missing · ${raw.extra.length} extra (uncorrected).`));
      const rawList = el('ul');
      raw.matches.forEach(match => rawList.append(el('li', '', `Attack ${match.expected + 1}: ${offset(match.onsetOffset)}; release ${offset(match.releaseOffset)}.`)));
      raw.extra.forEach(i => rawList.append(el('li', '', `Unmatched raw attack at ${raw.holds[i]!.down.toFixed(3)} s.`)));
      details.append(rawList); evidence.append(details);
    }
    options.completed?.();
    if (!record.microphone && record.events.some(e => e.region === 'count-in' && e.action === 'down' && e.accepted)) evidence.append(el('p', '', 'Count-in presses were retained separately. A hold across the start creates no exercise attack; release it before pressing again.'));
  }
  // Starting is a separate gesture: its release must never enter the capture.
  let startingKey = false;
  let startingPointer: number | null = null;
  // Long presses are performance input, including on the pad's child labels.
  pad.addEventListener('contextmenu', event => event.preventDefault());
  // Cancel native touch gestures before long-press recognition. Pointer events
  // still own capture; this listener must not create a second musical input.
  pad.addEventListener('touchstart', event => { if (!micMode) event.preventDefault(); }, { passive: false });
  pad.addEventListener('click', event => { if (!pad.closest('[hidden]') && (micMode || event.detail === 0) && !transport && !starting) void begin(); });
  // A held Enter that opened Perform must not also start a take.
  pad.addEventListener('keydown', event => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); });
  // Keyboard capture works across the Perform panel (even when another button/toggle has focus),
  // while leaving number/text/select fields and open dialogs untouched.
  const handledSpace = new WeakSet<KeyboardEvent>();
  const canCaptureSpace = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey) return false;
    if (main.hidden || surface.hidden || main.closest('[hidden]') || document.querySelector('dialog[open]')) return false;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if ((transport && target === stop) || target === micChoice) return false;
    if (target?.closest('input:not([type="checkbox"]), select, textarea, [contenteditable="true"]')) return false;
    return true;
  };
  const onSpaceDown = (event: KeyboardEvent) => {
    if (micMode || handledSpace.has(event) || !canCaptureSpace(event)) return;
    handledSpace.add(event);
    event.preventDefault();
    if (!transport) {
      if (!event.repeat && !starting) {
        startingKey = true;
        pad.focus({ preventScroll: true });
        void begin();
      }
      return;
    }
    if (startingKey) return;
    if (transport.input('down', 'keyboard', event.timeStamp, event.repeat)) options.strike?.();
    pad.setAttribute('aria-pressed', String(transport.capture.heldBy !== null));
  };
  const onSpaceUp = (event: KeyboardEvent) => {
    if (handledSpace.has(event) || event.code !== 'Space') return;
    if (!startingKey && !transport) return;
    handledSpace.add(event);
    event.preventDefault();
    if (startingKey) { startingKey = false; return; }
    if (!transport) return;
    transport.input('up', 'keyboard', event.timeStamp);
    pad.setAttribute('aria-pressed', String(transport.capture.heldBy !== null));
  };
  pad.addEventListener('keydown', onSpaceDown);
  pad.addEventListener('keyup', onSpaceUp);
  document.addEventListener('keydown', onSpaceDown);
  document.addEventListener('keyup', onSpaceUp);
  let pointer: number | null = null;
  pad.addEventListener('pointerdown', e => {
    if (micMode || e.button !== 0) return;
    e.preventDefault(); pad.focus({ preventScroll: true });
    if (!transport) {
      if (!starting) { startingPointer = e.pointerId; pad.setPointerCapture(e.pointerId); void begin(); }
      return;
    }
    const attack = transport.input('down', `pointer:${e.pointerId}`, e.timeStamp);
    if (transport.capture.heldBy === `pointer:${e.pointerId}` && pointer === null) {
      pointer = e.pointerId; pad.setPointerCapture(e.pointerId); pad.setAttribute('aria-pressed', 'true');
      if (attack) options.strike?.();
    }
  });
  pad.addEventListener('pointerup', e => {
    if (startingPointer === e.pointerId) { startingPointer = null; return; }
    transport?.input('up', `pointer:${e.pointerId}`, e.timeStamp);
    if (pointer === e.pointerId) { pointer = null; pad.setAttribute('aria-pressed', 'false'); }
  });
  pad.addEventListener('pointercancel', e => { if (pointer === e.pointerId) { pointer = null; transport?.interrupt('Pointer cancelled'); } });
  pad.addEventListener('lostpointercapture', e => { if (pointer === e.pointerId) { pointer = null; transport?.interrupt('Pointer capture lost'); } });
  pad.addEventListener('blur', e => { if (e.relatedTarget === stop) return; if (starting) startCancelled = true; transport?.interrupt('Performance pad lost focus'); });
  window.addEventListener('blur', () => {
    // A permission prompt can blur the window before capture starts.
    if (mic?.listening) endMic('Mic off · Window lost focus.');
    if (starting) startCancelled = true;
    transport?.interrupt('Window lost focus');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { endMic('Mic off · Page hidden.'); startCancelled = true; transport?.interrupt('Page backgrounded'); } });
  window.addEventListener('pagehide', () => { endMic('Mic off'); transport?.interrupt('Page left'); });

  function pulseLabel() { return sourcePolicy(options.exercise().score.measures[0]!).compound ? 'dotted-quarter' : 'quarter-note'; }
  function refreshExercise() {
    tempoField.querySelector('.field-label')!.textContent = `Tempo (${pulseLabel()} BPM)`;
    tempo.setAttribute('aria-label', `Tempo (${pulseLabel()} BPM)`);
    tempoUnit.textContent = pulseLabel() === 'dotted-quarter' ? '♩. =' : '♩ =';
    const plan = planPassage(options.exercise().score.measures, options.preferences.bpm, undefined, sourcePolicy(options.exercise().score.measures[0]!).pulse);
    renderCountIn(plan);
    const count = plan.pulses.filter(p => p.countIn).length;
    instructions.textContent = micMode
      ? `Choose Start mic. After ${count} clicks, clap once per attack. Tied notes need one clap. Keep rests quiet. Audio stays on this device. Mic Beta uses Tap feedback.`
      : `Tap the pad or press Space to start. You will hear ${count} clicks to help you get ready. Lift your finger (or release Space) before the rhythm begins, then play on the pad or with Space.`;
  }
  function cancel(reason: string) {
    endMic('Mic off · ' + reason);
    timing.cancel();
    if (dialog.open) dialog.close();
    if (starting && pending) {
      const capture = pending; generation++; starting = false; pending = null; startCancelled = true;
      finish(capture.interrupt(reason, -capture.plan.countIn));
    }
    transport?.interrupt(reason);
  }
  /** A clear pad with Timing setup open over it. */
  function checkTiming() {
    ready();
    pad.focus({ preventScroll: true });
    dialog.showModal();
  }
  function reset() {
    cancel('Exercise changed');
    treatBag.clear(); delete options.treatBag.dataset.exerciseId; renderFeedback();
    showPad();
  }
  /** Offer a fresh pad for the same exercise. Any earlier rating stays in Feedback. */
  function ready(style?: PlayStyle) {
    if (micMode) selectMic(false);
    if (style) setPlayStyle(style);
    treatBag.begin();
    showPad();
    renderFeedback();
  }
  function showPad() {
    result = null; results?.panel.remove(); results = null;
    actions.append(sensitivityLabel);
    surface.hidden = false; review.replaceChildren(); download.hidden = true;
    padAction.textContent = micMode ? 'Start mic' : 'Tap to start';
    padHint.hidden = micMode;
    micMessage.textContent = 'Clap after the count-in. Audio stays on this device. Mic Beta uses Tap feedback.';
    status.textContent = 'Ready'; options.decorate(null); refreshExercise();
  }
  refreshExercise();
  return {
    section: main, pad,
    tempoField,
    metronomeField: metronomeLabel,
    playField,
    help,
    cancel,
    start: begin,
    ready,
    checkTiming,
    record: () => result,
    syncResults: () => results?.sync(options.nextIssue()),
    successful: () => !!treatBag.completed && result === treatBag.completed.record && successfulTake(result, treatBag.completed.assessment),
    refreshFeedback: () => renderFeedback(result?.status === 'interrupted'),
    reset,
  };

}
