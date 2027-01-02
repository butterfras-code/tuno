import { sequenceProblem } from '../domain/playability.ts';
import { tugParts } from './tug-parts.ts';
import './trombone.css';
import { notePlayer } from './note-player.ts';
import { autoControls } from './auto-controls.ts';
import { createThemeControl } from '../../../shared/theme/control.ts';
import { activeRoom, reportStudentStatus } from '../../../shared/classroom/connection.ts';
import { lessonHost } from '../../../shared/lesson.ts';
import { defaultAuto, quarterBeats } from '../engine/auto-every.ts';
import { AutoEveryClock } from './auto-every-clock.ts';
import { slideWarmUp } from './slide-warm-up.ts';
import { slideLayouts } from './trombone.ts';
import { slideRestriction } from '../domain/fingering.ts';
import type { NoteAnswer } from '../domain/fingering.ts';
import { captureRange, rangePreset } from '../sharing.ts';
import type { NotesActivity } from '../sharing.ts';
import { pauseSurface } from './pause.ts';
import { resultReward } from './result-reward.ts';
import { resultOverview, resultMetric, scoreHint as resultScoreHint } from './results.ts';
import { activitySetup } from './activity-setup.ts';
import { raceSetup } from './zoomies.ts';
import { Zoomies } from '../engine/zoomies.ts';
import { names as brandNames } from '../../../shared/brand/names.ts';
import { challengeScene } from './challenge-scene.ts';
import { defaultTimed, Challenge } from '../engine/challenge.ts';
import { challengeSetup } from './challenge-setup.ts';
import { movableReady, referenceDo } from '../domain/solfege.ts';
import { activePool, expansionPlan, recommendation, strongRound } from '../engine/adaptive.ts';
import { broaderPreset, invitations, type Invitation } from '../engine/invitation.ts';
import type { NextRound } from '../engine/next-round.ts';
import { RoundTally } from '../engine/round-outro.ts';
import type { roundOutro } from './round-outro.ts';
import { resultInvitation } from './result-invitation.ts';
import { encodeInput, inputInstruments, instrumentAvailability } from '../domain/input.ts';
import { warmUpLesson } from '../engine/fingering-warm-up.ts';
import { askInstrument, fingeringWarmUp } from './fingering-warm-up.ts';
import { markWarmUpSeen, warmUpUnneeded } from '../persistence/fingering-warm-up.ts';
import { notePreview } from './note-preview.ts';
import { beginnerPreview } from '../engine/preview.ts';
import type { PreviewExposure } from './note-preview.ts';
import { fingerprint } from '../domain/presets.ts';
import { storedForm } from '../domain/saved-range.ts';
import { savedContext } from '../persistence/operations.ts';
import type { Context } from '../persistence/store.ts';
import { actionButton, el } from '../../../shared/ui/components.ts';
import { animatedUno } from './notes-uno.ts';
import { onUnmount } from '../../../shared/ui/unmount.ts';
import type { NotesStore } from '../persistence/store.ts';
import { soloSetup, localData } from './setup.ts';
import { receivedRange, clefForPitch, instruments, type Preset } from '../domain/presets.ts';
import { pitchLabel } from '../domain/notation.ts';
import type { Letter } from '../domain/notation.ts';
import { typedAccidental } from '../domain/keyboard-guidance.ts';
import { Practice, PressGate } from '../engine/practice.ts';
import type { ContinueAfter, PromptToken } from '../engine/practice.ts';
import { NotesProgress } from '../engine/progress.ts';
import { noteEntry, keyboardGuidanceKey } from './note-entry.ts';
import { startInputControl } from './start-input-control.ts';
import { renderStaff } from './staff.ts';
function button(text: string, action: () => void) {
  const node = el('button', 'control', text); node.type = 'button'; node.addEventListener('click', action); return node;
}
export function practiceView(store: NotesStore, shared = false, namesOnly = false, openPractice?: () => void, sentence = false, zoomies = false) {
  const classroom = shared ? activeRoom() : undefined;
  const classRound = classroom?.state?.round;
  const mode = classroom?.state?.classMode;
  const studentPractice = classroom?.role === 'student' && (mode?.mode === 'lobby' || mode?.mode === 'practice') && !mode.collective;
  let labeled = true;
  let activity: 'practice' | 'challenge' = 'practice';
  const race = zoomies ? raceSetup() : undefined;
  let field: ReturnType<NonNullable<typeof race>['begin']> | undefined;
  const rulesUI = challengeSetup('Challenge Mode',true);
  const node = el('section', 'practice-view');
  node.dataset.activity = 'practice';
  node.dataset.screen = 'setup';
  node.setAttribute('aria-label', 'Note reading Practice');
  const dog = animatedUno(); dog.pose('rest');
  const stage = el('div', 'practice-stage');
  let storage: Storage | undefined; try { storage = window.localStorage; } catch { /* usable without storage */ }
  if (shared) store.beginSharedSession();
  const personal = !shared && !activeRoom();
  const presetsUI = soloSetup(store, personal);
  const picker = presetsUI.rangeTrigger;
  presetsUI.setupPresentation(true);
  presetsUI.rangeContext('Practice');
  /** A few tricky notes from the student's own range, until the student leaves them. Never a saved or remembered range. */
  let shortRun: { readonly preset: Preset; readonly home: Preset; readonly whole: Preset } | undefined;
  let tug: ReturnType<typeof import('./chromatic-tug.ts').chromaticTug> | undefined;
  const editing = () => tug ? tug.selection() : presetsUI.selected();
  const selected = () => shortRun?.preset ?? presetsUI.selected();
  // Only the original, explicitly chosen range gets a shortcut past the beginner preview.
  const { continuing } = presetsUI;
  const options = el('section', 'notes-options'); options.hidden = true;
  options.append(el('h2', '', 'Options'));
  const savedPace = () => store.data.configuration.continueAfter === 'auto' ? 'auto' : store.data.configuration.continueAfter === 'correct' ? 'correct' : 'instant';
  let auto = store.data.configuration.auto ?? defaultAuto;
  let listeningSince: number | undefined, listeningMs = 0;
  const player = notePlayer();
  const soloPractice = () => !namesOnly && !demo && activity === 'practice' && !activeRoom();
  let noteSounds = false, challengeSounds = false;
  const soloChallenge = () => !namesOnly && !demo && activity === 'challenge' && !activeRoom();
  const soundEnabled = () => soloChallenge() ? challengeSounds : soloPractice() && noteSounds;
  try { noteSounds = storage?.getItem('tunotes:note-sounds') === 'true'; } catch { /* Session only. */ }
  const autoClock = new AutoEveryClock();
  const saveAuto = () => {
    if (!shared) store.update(data => { data.configuration.auto = auto; data.configuration.continueAfter = pace; data.configuration.selfPaced = false; });
  };
  let pace: ContinueAfter = savedPace();
  const practiceMode = el('section','visual-content-section practice-mode-section mode-pill-selector');
  practiceMode.setAttribute('aria-label','Practice Mode');
  const modeChoices = el('div','practice-mode-choices'); modeChoices.setAttribute('role','group'); modeChoices.setAttribute('aria-label','Practice Mode');
  const modeButtons = (['instant','correct'] as const).map(value => {
    const label = value === 'instant' ? 'Normal' : 'Correct Only';
    const choice = button('',() => {
      pace = value; refreshPacing();
      store.update(data => { data.configuration.continueAfter = pace; data.configuration.selfPaced = false; });
    });
    choice.classList.add('range-content-button'); choice.setAttribute('aria-label',label);
    choice.append(el('span','',label));
    return {value,choice};
  });
  const automatic = autoControls(() => {
    pace = 'auto'; refreshPacing(); saveAuto();
  }, changes => {
    auto = {...auto,...changes}; refreshPacing(); saveAuto();
  });
  modeChoices.append(modeButtons[0]!.choice,automatic.node,modeButtons[1]!.choice);
  practiceMode.append(el('h3','','Practice Mode'),modeChoices,automatic.prefs);
  const refreshPacing = () => {
    automatic.update(pace === 'auto',auto);
    modeButtons.forEach(({value,choice}) => choice.setAttribute('aria-pressed',String(pace===value)));
  };
  refreshPacing();
  const guidanceKey = keyboardGuidanceKey;
  let keyboardGuidance = true;
  try { keyboardGuidance = storage?.getItem(guidanceKey) !== 'false'; } catch { /* Session-only preference. */ }
  const guidanceLabel = el('label', 'setting');
  const guidanceSetting = el('input'); guidanceSetting.type = 'checkbox'; guidanceSetting.checked = keyboardGuidance;
  guidanceLabel.append(guidanceSetting, document.createTextNode(' Keyboard accidental guidance'));
  const guidanceDescription = el('p', 'muted', 'Show a shortcut hint instead of scoring a matching letter entered without its required accidental. Saved on this device.');
  const guidanceGroup = el('section', 'keyboard-guidance-settings'); guidanceGroup.append(guidanceLabel, guidanceDescription); options.append(guidanceGroup);
  const setGuidance = (enabled: boolean) => {
    answerNotice.clear();
    keyboardGuidance = enabled; guidanceSetting.checked = enabled;
    try { if (!shared) storage?.setItem(guidanceKey, String(enabled)); } catch { /* Still works without storage. */ }
  };
  guidanceSetting.addEventListener('change', () => setGuidance(guidanceSetting.checked));
  let guestAdaptive = false;
  const guestContexts = new Map<string, Context>();
  let useAdaptation = false, showIntro = false;
  let linkedIntro: boolean | undefined;
  const setAdaptation = (enabled: boolean) => {
    useAdaptation = enabled;
    const p = store.profile();
    if (p && !shared) store.update(data => { data.profiles.find(v => v.id === p.id)!.adaptive = useAdaptation; }); else guestAdaptive = useAdaptation;
    refreshPreferences(); refreshSettingsSummary();
  };
  presetsUI.onAdaptiveChoice(setAdaptation);
  const refreshPreferences = () => {
    const p = store.profile(); useAdaptation = p && !shared ? p.adaptive ?? false : guestAdaptive;
    showIntro = linkedIntro ?? (!continuing() && selected() ? beginnerPreview(selected()!) : false);
  };
  const settings = el('section','practice-settings');
  const setupUI = activitySetup(presetsUI.node,settings,'activity',presetsUI.rangeTrigger);
  const setup = setupUI.node; setupUI.practiceLayout(true); setup.append(practiceMode,rulesUI.node);
  if (race) setup.prepend(race.node);
  function refreshSettingsSummary() {
    const pacingLabel = { instant: 'Instant', delay: 'Delay', click: 'Click/Tap', correct: 'Until correct', auto: `Every ${quarterBeats(auto.value)} beats at ${auto.bpm} BPM` }[pace];
    const preset = selected();
    setupUI.summary([...(preset ? [`${pitchLabel(preset.pool[0]!)}–${pitchLabel(preset.pool.at(-1)!)}`] : []), ...(activity === 'challenge' ? [race ? '60 seconds' : rulesUI.summary()] : [pacingLabel, showIntro ? 'Intro on' : 'Intro off']), ...(useAdaptation ? ['Adaptive'] : [])].join(' · '));
  }
  refreshPreferences(); refreshSettingsSummary();
  let shownProfile = store.profile()?.id;
  let shownPresetId = store.profile()?.defaultPresetId ?? store.data.configuration.presetId;
  /** A teacher showing Practice to the class. Nothing opens by itself. */
  let demo = false;
  /** Fingering help belongs to one person's own Practice. Classes, shared links, Challenge and games only ask for a hand. */
  const ownPractice = () => personal && soloPractice();
  const personalInputs = () => ownPractice() || !!race && soloChallenge();
  const answers = noteEntry((answer, token) => submit(answer, token), {
    movableDoAllowed: preset => {
      const active = setup.hidden ? session : undefined;
      return movableReady(preset,(active?.adaptive ?? useAdaptation) ? expansionPlan(active?.preset ?? preset) : []);
    },
    beforeFit() {
      const current = session;
      const resume = current?.state === 'running' || current?.state === 'feedback';
      if (resume) pause.click();
      return () => {
        if (resume && current === session && !disposed && !document.hidden && !classHold && session?.state === 'paused') { pause.click(); if (!(session instanceof Challenge)) answers.focus(); }
      };
    },
    fingering: !namesOnly, allowMic: !namesOnly && !lessonHost(), shared,
    onMethodChange: () => {
      player.stop();
      resetGestures();
      queueMicrotask(() => {
        if (session && !play.hidden) {
          if (session instanceof Challenge) checkComparison(session);
          if (incompatible(session.preset)) return;
          session.keepAnswerable();
          render(answers.chosenFingering?.instrument === 'trombone');
        }
        showHandStep();
      });
    },
    onStringAttack: evidence => tally.stringAttack(evidence),
    retainedQuestion: () => session?.continueAfter === 'correct' ? session.correct : undefined,
    priorityQuestion: () => session?.earlyNext && session.state === 'running' ? { pitch: session.pitch, token: session.token } : undefined,
    currentPitch: () => session?.inputPitch, chosenRange: () => setup.hidden ? session?.preset : undefined,
    question: () => session ? [session.pitch, ...(session.earlyNext ? [session.inputPitch] : [])] : [],
    timedPrompts: () => Boolean(session?.auto),
    liftForOpen: () => Boolean(session?.liftForOpen),
    openWait: hand => session?.openWait(hand),
    guidance: () => { try { return storage ? storage.getItem(guidanceKey) !== 'false' : keyboardGuidance; } catch { return keyboardGuidance; } }, showKeySignature: () => store.data.configuration.showKeySignature,
    disableGuidance: () => setGuidance(false),
  });
  // Tug edits a draft. The round's input changes when it starts.
  const setupHear = actionButton('primary', 'Hear Do', () => {
    const draft = tug?.selection();
    playReference(draft ? referenceDo(draft) : answers.solfege.reference, 0);
  });
  setupHear.setAttribute('aria-label', 'Hear Do');
  setupHear.classList.add('reference-do', 'ui-controls');
  presetsUI.companion.after(setupHear);
  function showSetupReference(preset?: Preset) {
    setupHear.hidden = !personalInputs() || !preset?.instrument?.startsWith('vocal-') || !answers.solfege.movableAvailable;
  }
  const syncSetupInput = () => {
    if (tug && !setup.hidden) { tug.sync(); return; }
    const preset = selected();
    if (preset) answers.syncPreset(preset);
    if (!tug) showSetupReference(preset);
  };
  const dataUI = localData(store, () => {
    showSetup(); guestContexts.clear(); guestAdaptive = false; presetsUI.refresh();
    pace = savedPace(); auto = store.data.configuration.auto ?? defaultAuto; refreshPacing(); refreshPreferences(); syncSetupInput();
  },() => {
    const profile = store.profile();
    const presetId = profile?.defaultPresetId ?? store.data.configuration.presetId;
    if (personal && (profile?.id !== shownProfile || presetId !== shownPresetId)) {
      shownProfile = profile?.id;
      shownPresetId = presetId;
      presetsUI.refresh();
    }
    refreshPreferences(); syncSetupInput();
  });
  options.append(dataUI.node);
  rulesUI.onChange(refreshSettingsSummary);
  const play = el('section','practice-play'); play.hidden = true;
  const playHeader = el('div','practice-play-header');
  const heading = el('h2'); heading.tabIndex = -1;
  const beats = el('span','practice-beats');
  playHeader.append(heading,beats);
  const counts = el('p', 'counts'); counts.id = 'practice-counts';
  const stats = el('span');
  counts.append(stats);
  const staff = el('div', 'staff-panel');
  const answerNotice = answers.feedback;
  const feedback = answers.status; feedback.id = 'feedback';
  const gate = new PressGate();
  const arrows = new Set<string>();
  let session: Practice | undefined;
  let introduction: ReturnType<typeof notePreview> | undefined;
  const closePreview = () => { introduction?.dispose(); introduction?.node.remove(); introduction = undefined; dog.node.hidden = false; node.classList.remove('previewing'); };
  let warmUp: { node: HTMLElement; start: () => void; dispose: () => void; leave: () => void } | undefined;
  const closeWarmUp = () => { warmUp?.dispose(); warmUp = undefined; dogHome.hidden = false; };
  const fingeringLesson = () => {
    const input = answers.getInputState();
    return input.mode === 'instrument' ? warmUpLesson(input.selectedInstrument.value) : undefined;
  };
  /** The first time fingerings are used in this browser. A short run of tricky notes keeps its own few notes in view, so the warm-up waits for another round. */
  const firstFingering = () => ownPractice() && !shortRun && !warmUpUnneeded(store.data) ? fingeringLesson() : undefined;
  function openWarmUp(lesson: NonNullable<ReturnType<typeof warmUpLesson>>, options: Parameters<typeof fingeringWarmUp>[1], leave = showSetup) {
    // The rope's result screen covers the page, so it goes first.
    outro?.close(); closePreview(); closeWarmUp(); autoClock.stop(); resetGestures(); markWarmUpSeen();
    warmUp = { ...fingeringWarmUp(lesson, options), leave };
    node.dataset.screen = 'warm-up';
    setup.hidden = true; play.hidden = true; result.hidden = true; dogHome.hidden = true;
    stage.append(warmUp.node); window.scrollTo(0,0); warmUp.start();
  }
  /** Chosen from setup. The student's input and notes change only if they go on to practice. */
  function tryFingerings(value: string) {
    if (value === 'trombone') {
      const notes = editing();
      if (!notes || slideRestriction(notes.pool)) return;
      warmUp = { ...slideWarmUp(notes, slideLayouts, showSetup, () => {
        if (tug && !tug.commit()) return;
        closeWarmUp(); answers.selectInstrument(value); void launch(false);
      }), leave:showSetup };
      stage.append(warmUp.node); warmUp.start();
      return;
    }
    const lesson = warmUpLesson(value), item = inputInstruments.find(entry => entry.value === value), preset = editing();
    if (!lesson || !item || !preset) return;
    const practice = (notes?: Preset) => {
      if (notes) presetsUI.applyRange(notes,presetsUI.showKeySignature(),false);
      else if (tug && !tug.commit()) return;
      answers.selectInstrument(value);
      void launch(showIntro);
    };
    const fits = !instrumentAvailability(item,preset).disabled;
    openWarmUp(lesson, {
      skip: showSetup,
      next: fits ? { label: 'Start Practice', go: () => practice() } : { label: `Practice ${lesson.starter.name.split(' — ').at(-1)!}`, go: () => practice(lesson.starter) },
      ...(fits ? {} : { other: { message: `Your notes (${preset.name}) don’t all fit ${lesson.label} fingerings.`, label: 'Keep my notes', go: showSetup } }),
    });
  }
  let profileId: string | undefined;
  let progress = new NotesProgress();
  let renderedPrompt = '';
  let inputSince = 0;
  let disposed = false, resumeAfterClass = false, classHold = false;
  // Read Shift from each event. A release outside the page then cannot leave it on.
  let shift = false;
  const showModifier = () => answers.modifier(session && !play.hidden && session.state !== 'paused' && session.state !== 'finished' && arrows.size === 1
    ? typedAccidental(arrows, shift, answers.doubles()) : undefined);
  const result = el('section','practice-results session-results'); result.hidden = true;
  const resultHeading = el('h2', '', 'Practice results'); resultHeading.tabIndex = -1;
  const resultSummary = el('div','practice-result-metrics'); resultSummary.id = 'result-summary';
  const resultScore = el('strong'); resultScore.id = 'practice-result-score';
  const scoreValue = el('p','scoreboard-value'); scoreValue.append(resultScore,el('span','','points'));
  const scoreHint = el('p','practice-result-score-hint',resultScoreHint());
  scoreHint.id = 'practice-score-hint'; resultScore.setAttribute('aria-describedby',scoreHint.id);
  const resultStats = el('div','practice-result-stats'); resultStats.append(scoreValue,scoreHint);
  const resultTiming = el('p');
  const rewardSummary = resultReward();
  const overview = resultOverview(resultStats,rewardSummary.node,resultSummary);
  let resultRecorded = false;
  const scene = challengeScene({
    ready: () => { if (session instanceof Challenge) { session.ready(); resetGestures(); render(); scene.focus(); } },
    resume: () => pause.click(),
    retry: () => start(), edit: () => showSetup(),
  });
  let presentedState = '';
  const treatProgress = el('p','treat-progress'); treatProgress.hidden = true;
  const pickerShortcut = dog.node.querySelector<HTMLButtonElement>('.change-buddy');
  const dogHome = el('div','practice-companion'); dogHome.append(dog.node,treatProgress);
  const coaching = el('p'); coaching.id = 'recommendation';
  let broader: Preset | undefined, invitationDeclined = false, choosing = false;
  const invitation = resultInvitation(coaching,kind => void accept(kind),() => {
    // Quiet for the rest of this visit. Nothing is saved.
    invitationDeclined = true; invitation.show([]);
    coaching.textContent = 'No problem. Play again any time.';
    resultHeading.focus();
  });
  // The Chromatic Tug result screen. Only the same switch as Chromatic Tug loads it.
  let outro: ReturnType<typeof roundOutro> | undefined;
  // Shared links and class rounds use the classic results, without the Tug overlay.
  let tally = new RoundTally();
  /** A personal Practice round only. Classes, shared links, Challenge and games keep their own way to answer. */
  function invite(finished: Practice) {
    const offered = personal && !activeRoom() && !(finished instanceof Challenge) && strongRound(finished.attempts,finished.correct);
    choosing = false;
    if (!offered || invitationDeclined) {
      invitation.show([]); resultHeading.removeAttribute('aria-describedby');
      if (offered) coaching.textContent = 'Great round! Play again any time.';
      return;
    }
    invitation.show(nextSteps(finished));
    // Results move focus to this heading, so the message is read once, with it.
    resultHeading.setAttribute('aria-describedby',coaching.id);
  }
  function nextSteps(finished: Practice) {
    const input = answers.getInputState(), preset = finished.activePreset;
    // A general set does not know the instrument. The fingerings do.
    if (!preset.instrument && input.mode === 'instrument' && input.mic.transpositionOffset === '0') {
      const played = inputInstruments.find(item => item.value === input.selectedInstrument.value)?.instrument;
      const offset = instruments.find(item => item.id === played)?.transpose;
      if (offset) answers.setMicTransposition(String(offset));
    }
    broader = broaderPreset(finished.preset,preset.pool);
    if (input.mode === 'instrument' && input.selectedInstrument.value === 'trombone' && broader && slideRestriction(broader.pool)) broader = undefined;
    return invitations({ preset, mode: input.mode, piano: input.selectedInstrument.value === 'piano', next: broader,
      microphone: answers.allowMic && 'mediaDevices' in navigator ? Number(answers.getInputState().mic.transpositionOffset) : undefined });
  }
  /** Set while the browser asks for the microphone. Leaving then goes back to the way of answering before Practice. */
  let backToInput: (() => void) | undefined;
  async function playNext({ notes, way }: NextRound) {
    if (choosing) return;
    const source = session;
    if (source instanceof Challenge) openPractice?.();
    choosing = true;
    const finished = session, { mode } = answers.getInputState();
    if (way ? way.kind === 'instrument' : mode === 'mic') {
      answers.setMethod('mic');
      backToInput = () => answers.setMethod(mode);
      outro?.wait('Allow microphone access to begin.');
      await answers.startMic();
      // Done may have been chosen while the browser was asking. The notes change only after its answer.
      if (disposed || session !== finished || !backToInput || activity !== 'practice') return;
      backToInput = undefined;
    }
    if (notes?.kind === 'tricky') shortRun = { preset: notes.preset, home: shortRun?.home ?? source!.preset, whole: shortRun?.whole ?? source!.activePreset };
    else if (notes?.kind === 'home') shortRun = undefined;
    else if (notes && notes.kind !== 'same') {
      const { pool, version, ...source } = notes.preset;
      shortRun = undefined;
      presetsUI.applyRange(storedForm(source),presetsUI.showKeySignature(),false);
    }
    if (way?.kind === 'fingering') answers.setMethod('instrument');
    // New notes keep their usual introduction. The rest were just played.
    await launch(notes?.kind === 'more' && showIntro);
    // A round that could not start leaves its reason on the setup screen.
    if (!disposed && session === finished && !introduction && !warmUp) showSetup();
  }
  async function accept(kind: Invitation['kind']) {
    if (choosing) return;
    choosing = true;
    if (kind === 'notes') {
      const next = broader;
      showSetup();
      if (next) { presetsUI.applyRange(next,presetsUI.showKeySignature(),false); startButton.focus(); }
      else if (tug) tug.focus();
      else picker.click();
      return;
    }
    const finished = session;
    answers.setMethod(kind === 'fingering' ? 'instrument' : 'mic');
    if (kind === 'instrument') {
      coaching.textContent = 'Allow microphone access to begin.';
      await answers.startMic();
      // Retry or Edit setup may have been chosen while the browser was asking.
      if (disposed || session !== finished) return;
    }
    // The student just played these notes, so go straight to them.
    await launch(false);
  }
  const accuracy = (s: Practice) => s.accuracy === null ? '—' : `${Math.round(s.accuracy * 100)}%`;
  const setupFocus = () => {
    if (!tug) picker.focus();
    else if (startButton.disabled) tug.focus();
    else startButton.focus({ preventScroll: true });
  };
  const showSetup = () => {
    field?.node.remove(); field = undefined;
    answers.closeHandScreen(); demo = false;
    const trial = !!warmUp;
    const hadActive = Boolean(session || introduction || warmUp);
    closeWarmUp();
    autoClock.stop(); setupUI.select('notes');
    outro?.close(); choosing = false; shortRun = undefined;
    closePreview(); answerNotice.clear(); if (session) { session.finish(); store.endRound(session); } session = undefined;
    if (hadActive) resetInput(); else resetGestures();
    answers.paused(false); answers.lockForSetup(); answers.setSelectorDisabled(false); backToInput?.(); backToInput = undefined;
    // A trial may be using an uncommitted draft. Replaying the old saved range
    // here would switch its fingering chart to piano before the editor returns.
    if (!tug || !hadActive) syncSetupInput();
    if (pickerShortcut) dog.node.append(pickerShortcut);
    presetsUI.companion.prepend(dog.node); play.insertBefore(staff,feedback); scene.node.hidden = true; node.classList.remove('challenge-active'); treatProgress.hidden = true;
    roundBar.hidden = true;
    node.dataset.screen = 'setup';
    setup.hidden = false;
    if (hadActive) tug?.sync(!trial);
    play.hidden = true; result.hidden = true; dog.pose('rest'); dog.look(false); if (!node.hidden) setupFocus();
  };
  const finish = () => {
    if (!session) return;
    if (resultRecorded) return;
    roundBar.hidden = true;
    node.dataset.screen = 'results';
    answerNotice.clear();
    syncAuto(); autoClock.stop(); resultRecorded = true; session.finish(); store.record(profileId, session); store.flush(); dataUI.refresh(); resetInput(); play.hidden = true; result.hidden = false;
    overview.update(session.attempts);
    resultScore.textContent = (session.correct * (session.accuracy ?? 0)).toFixed(2);
    resultSummary.replaceChildren(
      resultMetric(String(session.correct),` correct / ${session.attempts} attempts`),
      resultMetric(accuracy(session),'Accuracy ',true),
      resultMetric(String(session.bestStreak),'Best streak ',true),
    );
    const average = session.attempts ? `${(session.responseTotalMs / session.attempts / 1000).toFixed(1)} s` : '—';
    const timing = session.auto ? `${session.beats} ${session.beats === 1 ? 'beat' : 'beats'} per note at ${session.auto.bpm} BPM` : `Average response ${average}`;
    resultTiming.textContent = `${(session.activeMs / 1000).toFixed(1)} s active practice. ${session.attempts ? timing + '.' : 'No answers recorded.'}${session.interrupted ? ' Pauses excluded.' : ''}`;
    const reminders = tally.placementDetails();
    for (const [placement,summary] of reminders) resultTiming.append(el('br'),el('strong','',placement + ' · '),summary);
    resultHeading.textContent = 'Practice results';
    rewardSummary.update(progress.treats,session.attempts ? 'treat' : 'rest');
    const celebrate = outro?.ready && personal && !activeRoom() &&
      (!(session instanceof Challenge) || soloChallenge() && openPractice && session.attempts > 0);
    if (session instanceof Challenge) {
      answers.paused(false);
      play.hidden = !!celebrate; result.hidden = true;
      if (!celebrate) scene.finish(session,progress.treats,profileId ? store.data.profiles.find(p => p.id === profileId)?.name : undefined, reminders);
      answers.node.hidden = true; keyboardHelp.hidden = true; feedback.hidden = true; controls.hidden = true;
    }
    coaching.textContent = session.attempts ? recommendation(session.attempts,session.correct,session.learning.notes,session.misses) : 'Ready to try again?';
    if (celebrate) { play.hidden = result.hidden = true; choosing = false; } else invite(session);
    dog.pose(progress.treats ? 'happy' : 'rest'); dog.look(false);
    const finished = session;
    const results = () => {
      if (celebrate) outro!.show({ session: finished, steps: nextSteps(finished), whole: shortRun?.whole, micHere: answers.allowMic && 'mediaDevices' in navigator, input: answers.getInputState(), signature: store.data.configuration.showKeySignature ?? false,
        player: store.data.profiles.find(p => p.id === profileId)?.name, points: resultScore.textContent, accuracy: accuracy(finished), treats: progress.treats });
      else if (!(finished instanceof Challenge)) resultHeading.focus();
    };
    if (field && finished instanceof Zoomies && finished.end === 'completed') field.finish(node,results);
    else results();
  };
  const pausedTask = pauseSurface(() => pause.click());
  const pause = button('Pause', () => {
    if (!session || classHold) return;
    resetInput();
    if (session.state === 'paused') { if (session.auto && auto.sound) autoClock.enable(); session.resume(); inputSince = performance.now(); } else { syncAuto(); autoClock.stop(); session.pause(); }
    if (session.state === 'finished') finish();
    else {
      render();
      if (session.state === 'paused') {
        if (session instanceof Challenge) scene.focus();
        else pausedTask.resume.focus({preventScroll:true});
      } else if (!(session instanceof Challenge)) pause.focus({preventScroll:true});
    }
  });
  const continueButton = button('Continue', () => { if (session?.advance(session.token, true)) { render(); answers.focus(); } });
  let displayedBeat = '', inputWindow = '';
  const updateBeat = (s: Practice) => {
    beats.hidden = !s.auto;
    if (s.auto) {
      beats.dataset.countingIn = String(s.countingIn);
      beats.replaceChildren(el('span','practice-beats-label',s.countingIn ? 'Count in' : 'Beat'));
      for (let i = 0; i < s.beats; i++) {
        const mark = el('b','',String(i+1)); mark.setAttribute('aria-current',String(autoClock.ready && i === s.beat));
        beats.append(mark);
      }
    }
  };
  const promptIdentity = (s: Practice) => [s.session,s.prompt,store.data.configuration.showKeySignature ?? false,s.countingIn].join(':');
  const render = (redraw = false) => {
    if (!session || session.state === 'finished') return;
    const paused = session.state === 'paused';
    const waiting = session instanceof Challenge && session.phase !== 'playing';
    const isChallenge = session instanceof Challenge;
    scene.node.hidden = !isChallenge;
    playHeader.hidden = isChallenge;
    counts.hidden = isChallenge; heading.hidden = isChallenge;
    answers.node.hidden = false; keyboardHelp.hidden = waiting || isChallenge && paused;
    answers.setSelectorDisabled(session instanceof Challenge && !paused && session.phase === 'countdown');
    feedback.hidden = paused || waiting;
    const focused = session instanceof Challenge && session.phase !== 'ready' && !paused && roundBar.isConnected;
    roundBar.hidden = !focused;
    if (focused && pause.parentNode !== roundBar) roundBar.append(ear,pause);
    if (!focused && pause.parentNode !== controls) { controls.prepend(pause); playHeader.append(ear); }
    controls.hidden = focused; pause.hidden = paused;
    pausedTask.node.hidden = isChallenge || !paused || classHold;
    if (session instanceof Challenge) {
      if (session.phase === 'playing' && !paused) field?.update();
      scene.update(session,progress.remaining,store.data.configuration.showKeySignature, classHold);
      const state = `${session.session}:${paused ? 'paused' : session.phase}`;
      if (presentedState !== state) {
        presentedState = state;
        if (!paused && !waiting) { inputSince = performance.now(); resetGestures(); }
        dog.pose(paused ? 'rest' : waiting ? 'wag' : progress.pose);
        dog.look(false);
      }
    }
    sounds.hidden = !(soloPractice() || focused && soloChallenge()) || answers.isMic || paused;
    sounds.setAttribute('aria-pressed', String(soundEnabled()));
    soundButton.hidden = !session.auto;
    soundButton.setAttribute('aria-label',auto.sound ? 'Metronome on' : 'Metronome off');
    soundButton.setAttribute('aria-pressed',String(auto.sound));
    updateBeat(session);
    if (paused) displayedBeat = '';
    stats.textContent = `${session.correct} correct / ${session.attempts} attempts · Accuracy ${accuracy(session)} · Streak ${session.streak} (best ${session.bestStreak})`;
    const identity = promptIdentity(session);
    if (redraw || renderedPrompt !== identity) {
      if (renderedPrompt !== identity) inputSince = performance.now() - (session.auto ? session.activeMs - session.inputStartMs : 0);
      renderedPrompt = identity;
      const clef = clefForPitch(session.preset, session.pitch);
      const upcoming = session.upcomingEvent && !session.countingIn ? session.upcomingEvent : undefined;
      const upcomingClef = upcoming ? clefForPitch(session.preset, upcoming.pitch) : undefined;
      const sameClefUpcoming = upcoming && upcomingClef === clef ? { pitch: upcoming.pitch, clef: upcomingClef, value: upcoming.written } : undefined;
      staff.querySelectorAll(':scope > svg').forEach(svg => svg.remove());
      staff.prepend(renderStaff(session.pitch, clef, session.preset.key, session.preset.keyless, store.data.configuration.showKeySignature, session.currentEvent?.written, sameClefUpcoming,
        studentPractice && !isChallenge ? { reference: session.activePreset, hideLabels: !labeled } : 'normal'));
      if (upcoming && upcomingClef && upcomingClef !== clef) {
        const preview = renderStaff(upcoming.pitch, upcomingClef, session.preset.key, session.preset.keyless, store.data.configuration.showKeySignature, upcoming.written);
        preview.classList.add('upcoming-note'); preview.setAttribute('aria-label','Next note, ' + preview.getAttribute('aria-label'));
        staff.querySelector('svg')!.after(preview);
      }
    }
    const countingInLocked = Boolean(session.auto && session.countingIn && !session.inputOpen);
    staff.classList.toggle('staff-counting-in', countingInLocked);
    const solfege = answers.isSolfege;
    answerNotice.mount(staff.querySelector('svg')!);
    if (waiting || (paused && (!studentPractice || isChallenge))) answerNotice.clear();
    staff.hidden = !isChallenge && paused;
    const locked = !session.inputOpen || waiting;
    answers.update(session.activePreset, session.inputToken, locked, session.earlyNext);
    const movable = (soloPractice() || !!race && soloChallenge()) && answers.solfege.movableAvailable;
    hear.hidden = paused || !movable || !(answers.isMic || answers.isSolfege);
    ear.hidden = sounds.hidden && hear.hidden;
    if (focused && inputLabel.textContent !== answers.inputLabel) inputLabel.textContent = answers.inputLabel;
    answers.setVoiceFeedback(soloPractice() && !!session.preset.instrument?.startsWith('vocal-'));
    answers.hint(solfege && !countingInLocked ? answers.solfege.context + ' · ' + answers.solfege.shortcut : countingInLocked ? 'Count in — get ready…' : undefined);
    const slide = answers.inputFingering?.instrument === 'trombone';
    const help = solfege ? answers.solfege.help : slide ? slideHelp : otherHelp;
    doubleHelp.hidden = solfege || !session.preset.pool.some(p => Math.abs(p.accidental) === 2);
    if (helpCopy.textContent !== help) helpCopy.textContent = help;
    showModifier();
    continueButton.hidden = !session.selfPaced;
    continueButton.toggleAttribute('data-idle', session.state !== 'feedback');
    answers.paused(paused);
    if (!isChallenge && presentedState !== session.state) {
      if (paused || presentedState === 'paused') {
        dog.look(false);
        dog.pose(paused ? 'rest' : progress.pose);
      }
      presentedState = session.state;
    }
  };
  function comparisonInput() {
    const input = answers.getInputState();
    return encodeInput(input.mode,input.selectedInstrument.value,answers.solfege.system);
  }
  function checkComparison(round: Challenge) {
    const saved = round.comparison;
    if (saved && (saved.input !== comparisonInput() || saved.offset !== (answers.micOffset ?? null) ||
        saved.signature !== !!store.data.configuration.showKeySignature)) delete round.comparison;
  }
  const persistOutcome = () => {
    if (!session) return;
    if (session instanceof Challenge) checkComparison(session);
    const { answer, correct, pitch } = session.last!;
    const mic = 'kind' in answer && answer.kind === 'keyboard' && answer.matchOctave;
    const skipped = 'kind' in answer && answer.kind === 'unanswered';
    if (soundEnabled() && !mic && !skipped && (correct || session.continueAfter !== 'correct')) {
      const instrument = 'kind' in answer && answer.kind === 'fingering' ? answer.instrument : undefined;
      const played = instrument ?? session.preset.instrument;
      const offset = instruments.find(item => item.id === played)?.transpose ?? 0;
      player.play(pitch, offset, .24);
    }
    outro?.record(session.last!,answers.getInputState().mode);
    // A short run has its own results, and its notes keep building the history of the range they came from.
    const learned = shortRun?.home ?? session.preset;
    store.observe(profileId, learned, session.last!, session.adaptive, session.savedLearning, session);
    if (!profileId) {
      const fp = fingerprint(learned,session.adaptive,session.activity), learning = shortRun ? guestContexts.get(fp)?.learning : session.savedLearning;
      guestContexts.delete(fp);
      guestContexts.set(fp,{ fingerprint: fp, version: 1, updated: Date.now(), notes: structuredClone(session.learning.notes) as Context['notes'], ...(session.adaptive && learning ? { learning } : {}) });
      if (guestContexts.size > 128) guestContexts.delete(guestContexts.keys().next().value!);
    }
  };
  const syncAuto = () => session?.advanceAuto(() => {
    persistOutcome();
    if (session) {
      progress.update(session.correct,session.streak,session.attempts);
      const missed = session.last!.answer;
      const answered = !('kind' in missed && missed.kind === 'unanswered');
      if (studentPractice) answerNotice.guide(`That was ${answers.answerLabel(session.pitch)}.`);
      else if (soloPractice() && answered && (answers.isMic ? session.preset.instrument?.startsWith('vocal-') : noteSounds)) {
        answers.showMiss(session.pitch);
      }
    }
  }, previousAnnouncement => { render(); showAnswer(previousAnnouncement); });
  const showAnswer = (previousAnnouncement?: string) => {
    if (!session) return;
    persistOutcome();
    const reward = progress.update(session.correct, session.streak, session.attempts);
    dog.look(reward.look, -8);
    if (reward.treat) dog.catch(session instanceof Challenge ? scene.treat : counts);
    else {
      dog.pose(reward.pose);
      if (reward.nod) dog.nod();
    }
    treatProgress.textContent = `${progress.remaining} to a treat`;
    answers.respond(session, reward, previousAnnouncement, studentPractice && !(session instanceof Challenge));
    if (session.state === 'finished') finish(); else render();
  };
  const submit = (answer: NoteAnswer, token: PromptToken) => {
    const previousAnnouncement = session?.announcement;
    syncAuto();
    if (session?.queueAutoAnswer(token,answer)) return;
    if (!session?.answer(token, answer)) { if (session?.state === 'finished') finish(); return; }
    if (session.auto && session.state === 'running') {
      if (studentPractice) answerNotice.guide(`Try ${answers.answerLabel(session.pitch)} again.`);
      else answerNotice.show('Try again',false);
      return;
    }
    showAnswer(previousAnnouncement);
  };
  let handSession: Practice | undefined;
  /** Before a round with fingerings: the warm-up in a student's own Practice, otherwise a hand that has not been placed yet. */
  function showHandStep() {
    if (!session || session === handSession || play.hidden || node.hidden || session.state === 'finished' || !answers.isFingering) return;
    const started = session;
    const wasPaused = started.state === 'paused';
    // Reached by changing input in the middle of a round. The round waits.
    const lesson = firstFingering();
    if (lesson) {
      const back = (resume: boolean) => {
        closeWarmUp();
        if (session !== started) return;
        node.dataset.screen = 'playing'; play.hidden = false;
        if (resume && !wasPaused) started.resume();
        resetGestures(); inputSince = performance.now(); render();
        if (resume) answers.focus();
      };
      started.pause(); autoClock.stop();
      openWarmUp(lesson, { skip: () => back(true), next: { label: 'Back to Practice', go: () => back(true) } }, () => back(false));
      return;
    }
    if (answers.placeFirstHand(() => {
      if (session !== started) return;
      if (!wasPaused) started.resume();
      resetGestures(); inputSince = performance.now(); render();
      if (started instanceof Challenge) scene.focus(); else answers.focus();
    })) {
      started.pause(); autoClock.stop(); render();
    }
    handSession = started;
  }
  const start = async () => {
    if (startButton.disabled || (!setup.hidden && tug && !tug.commit())) return;
    // Tug already shows and names every note.
    await launch(tug && ownPractice() ? false : showIntro);
  };
  const inputFingering = () => answers.chosenFingering;
  const microphone = () => answers.micOffset;
  function incompatible(preset: Preset) {
    const chart = inputFingering();
    const problem = sequenceProblem(preset.pool, { chart, micOffset: microphone() });
    if (!problem) return false;
    showSetup();
    inputProblem.hidden = false; inputProblem.textContent = problem;
    inputProblem.scrollIntoView({ block: 'nearest' });
    return true;
  }
  async function launch(intro: boolean): Promise<void> {
    if (startButton.disabled) return;
    if (noteSounds && soloPractice() && !answers.isMic) player.enable();
    startControl.close();
    if (activity === 'practice' && pace === 'auto') {
      if (!automatic.bpm.reportValidity()) { automatic.bpm.focus(); return; }
      if (auto.sound) autoClock.enable();
    }
    startControl.setDisabled(true);
    await store.refresh();
    startControl.setDisabled(false);
    if (disposed) return;
    const preset = selected(); if (!preset) return;
    // Validate again after refreshing the profile or accepting a new round.
    if (incompatible(preset)) return;
    inputProblem.hidden = true;
    const rules = activity === 'challenge' ? race ? defaultTimed : rulesUI.read() : undefined;
    if (activity === 'challenge' && !rules) return;
    const lesson = firstFingering();
    if (lesson) {
      const go = () => void launch(intro);
      openWarmUp(lesson, { skip: go, next: { label: 'Start Practice', go } });
      return;
    }
    if (!presetsUI.saveConfiguration(pace === 'click')) return;
    // Results name the range they belong to. A short run counts for the range it came from.
    profileId = shortRun && !store.records(shortRun.home) ? undefined : store.profile()?.id;
    closePreview(); closeWarmUp(); answerNotice.clear(); autoClock.stop(); if (session) { session.finish(); store.endRound(session); } session = undefined;
    const useAdaptive = useAdaptation;
    const learned = shortRun?.home ?? preset;
    const known = savedContext(store.profile(),learned,useAdaptive,activity) ?? (!profileId ? guestContexts.get(fingerprint(learned,useAdaptive,activity)) : undefined);
    // A short run asks only its own notes, whatever Adaptive has added to the whole range.
    const context = known?.learning && shortRun ? { ...known, learning: { ...known.learning, expansionCount: 0 } } : known;
    const begin = (exposure: PreviewExposure) => {
      if (disposed) return;
      outro?.close(); closePreview();
      resultRecorded = false;
      const clock = pace === 'auto' ? autoClock.now : () => (listeningSince ?? performance.now()) - listeningMs;
      const solo = !activeRoom();
      const options = { inputFingering, microphone, canAnswer: answers.canAnswer, adaptive: useAdaptive, notes: context?.notes, learning: context?.learning };
      session = rules && race ? new Zoomies(preset,comparisonInput(),options)
        : rules ? new Challenge(preset, rules, () => performance.now(), Math.random, options)
        : new Practice(preset, pace === 'click', clock, Math.random, { ...options, liftForOpen: solo, continueAfter: pace, auto });
      if (session instanceof Challenge && personal && soloChallenge() && rules?.goal === 'timed' &&
          rules.seconds === 60 && rules.scoring === 'adjusted' && !session.rules.correctOnly) {
        session.comparison = { input: comparisonInput(), instrument: preset.instrument ?? null,
          signature: !!store.data.configuration.showKeySignature, offset: answers.micOffset ?? null,
          expansion: session.savedLearning.expansionCount };
      }
      field?.node.remove();
      field = race && session instanceof Zoomies ? race.begin(session,store.profile()?.results) : undefined;
      if (field) {
        scene.notation.prepend(field.node);
        scene.dogSlot.querySelector('.race-buddy')?.remove();
        scene.dogSlot.append(field.buddy);
      }
      if (session.auto && reference) autoClock.listen(session.pulseMs);
      store.beginRound(session, profileId);
      tally = new RoundTally();
      outro?.begin(tally);
      session.preview = exposure;
      progress = new NotesProgress(rules ? store.challengeBenchmark(preset,useAdaptive,rules) : store.benchmark(preset,useAdaptive)); resetGestures();
      node.classList.toggle('challenge-active', Boolean(rules));
      if (pickerShortcut) (rules ? scene.hud : dog.node).append(pickerShortcut);
      if (rules) { scene.notation.append(staff); scene.dogSlot.prepend(dog.node); }
      else { play.insertBefore(staff,feedback); dogHome.prepend(dog.node); }
      treatProgress.hidden = Boolean(rules); treatProgress.textContent = `${progress.remaining} to a treat`;
      heading.textContent = `${rules ? `${store.profile()?.name ?? 'Player 1'} · ` : ''}${session.preset.name}`; dog.pose('rest'); dog.look(false);
      node.dataset.screen = 'playing';
      if (shared) reportStudentStatus('working', classRound);
      setup.hidden = true; result.hidden = true; play.hidden = false; render(); if (rules) scene.focus(); else heading.focus();
      showHandStep();
    };
    if (intro && activity === 'practice') {
      node.dataset.screen = 'intro'; outro?.close();
      setup.hidden = true; result.hidden = true; play.hidden = true; dog.node.hidden = true; node.classList.add('previewing'); resetGestures();
      introduction = notePreview({ ...preset, pool: useAdaptive ? activePool(preset,context?.learning,answers.canAnswer) : preset.pool },begin,store.data.configuration.showKeySignature,showSetup);
      stage.append(introduction.node); introduction.start();
      if (tug) window.scrollTo(0,0);
    } else begin({ shown: false, skipped: false, completed: false });
    if (classHold) pauseClass();
  }
  const practiceLabel = () => continuing() && !tug?.changed() ? 'Continue' : 'Start Practice';
  // Where Tug is open is decided in scripts/chromatic-tug-switch.mjs.
  if (CHROMATIC_TUG_OPEN && (personal || sentence && !activeRoom()) && !namesOnly) {
    void tugParts().then(({ chromaticTug }) => {
      if (disposed) return;
      tug = chromaticTug(presetsUI, {
        answers, canPractice: personalInputs, adapt: () => useAdaptation, reference: setupHear,
        preview: (_, valid) => {
          startButton.disabled = !valid;
          if (activity === 'practice') startControl.setLabel(practiceLabel());
          presetsUI.present();
          syncTry();
        },
      });
      setup.classList.add('tug-layout');
      syncTry();
    }, () => {});
    if (personal) void tugParts().then(({roundOutro}) => {
      if (disposed) return;
      outro = roundOutro({ retry: () => void start(), practice: next => void playNext(next), done: showSetup, change: () => { showSetup(); tug?.focus(); } });
      node.append(outro.node);
    }, () => {});
  }
  const startButton = actionButton('cta', practiceLabel(), start);
  const startControl = startInputControl(startButton, answers);
  startControl.setDisabled(!selected());
  presetsUI.bindStart(startButton, shared);
  syncSetupInput();
  presetsUI.onChange(() => {
    if (personal) {
      if (activity === 'practice') startControl.setLabel(practiceLabel());
    }
    startControl.setDisabled(!selected());
    if (tug) startButton.disabled = !tug.valid();
    presetsUI.present();
    refreshPreferences(); refreshSettingsSummary(); syncSetupInput(); syncTry();
  });
  const inputProblem = el('span', 'muted');
  inputProblem.setAttribute('role', 'alert');
  setup.prepend(inputProblem);
  inputProblem.hidden = true;
  setupUI.action(startControl.node);
  const tryRow = el('div','try-fingerings'); tryRow.hidden = true;
  /** Instruments that these notes allow. A preset for one instrument already answers the question. */
  const tryChoices = () => {
    const preset = editing();
    return preset ? inputInstruments.filter(item => item.instrument && (item.value !== 'trombone' || preset.instrument === 'trombone' || !slideRestriction(preset.pool)) && (!preset.instrument || item.instrument === preset.instrument)) : [];
  };
  const tryButton = button('Try fingerings', () => {
    startControl.close();
    const items = tryChoices(), input = answers.getInputState();
    const current = input.instrumentChosen && items.some(item => item.value === input.selectedInstrument.value) ? input.selectedInstrument.value : undefined;
    if (items.length === 1 || current) { tryFingerings(current ?? items[0]!.value); return; }
    const ask = askInstrument(items,current,tryFingerings);
    node.append(ask); ask.showModal();
  });
  const tryHint = el('span','muted');
  tryRow.append(tryButton,tryHint);
  startControl.fingeringHelp(tryRow);
  const syncTry = () => {
    const preset = editing(), slide = preset?.instrument === 'trombone';
    tryRow.hidden = !ownPractice() || !tryChoices().length;
    const reason = slide ? slideRestriction(preset.pool) : '';
    tryButton.disabled = !!reason;
    tryButton.textContent = slide ? 'Try slide positions' : 'Try fingerings';
    tryHint.textContent = reason || (slide ? 'Hold 1–7 or slide and stay. Four notes, no score.' : 'Hold, change, lift. Four notes, no score.');
  };
  syncTry();
  const soundButton = button('', () => {
    auto = {...auto,sound:!auto.sound}; saveAuto(); refreshPacing();
    if (auto.sound) autoClock.enable();
    if (session?.auto && session.state !== 'paused') autoClock.tick(session.beats, session.pulseMs, auto.sound);
    render();
  });
  soundButton.classList.add('practice-sound-toggle');
  const soundDot = el('span','practice-sound-dot'); soundDot.setAttribute('aria-hidden','true');
  soundButton.append(soundDot,el('span','','Metronome'));
  let reference: OscillatorNode | undefined;
  function endReference() {
    if (listeningSince === undefined) return;
    listeningMs += performance.now() - listeningSince;
    listeningSince = reference = undefined;
    autoClock.resumeListeningClock();
    answers.referencePlaying(false);
    hear.textContent = setupHear.textContent = 'Hear Do';
  }
  function playReference(pitch: typeof answers.solfege.reference, offset: number) {
    if (!personalInputs() || !pitch) return;
    const tone = player.play(pitch, offset);
    if (!tone) return;
    reference = tone;
    listeningSince ??= performance.now();
    if (session?.auto) autoClock.listen(session.pulseMs);
    answers.referencePlaying(true);
    hear.textContent = setupHear.textContent = 'Listen…';
    // Start the room and analyser tail at actual playback completion, even on a slow device.
    const release = () => {
      if (tone === reference) endReference();
    };
    // A blocked AudioContext may never advance to the scheduled stop.
    const stalled = setTimeout(() => {
      if (tone !== reference) return;
      player.dispose();
      setTimeout(release, 350);
    }, 2500);
    tone.addEventListener('ended', () => {
      clearTimeout(stalled);
      setTimeout(release, 350);
    });
  }
  const hear = actionButton('primary', 'Hear Do', () => {
    const offset = answers.isMic ? Number(answers.micState().transpositionOffset)
      : instruments.find(item => item.id === session?.preset.instrument)?.transpose ?? 0;
    playReference(answers.solfege.reference, offset);
  });
  hear.setAttribute('aria-label', 'Hear Do');
  const sounds = actionButton('transport', 'Sound', () => {
    if (soloChallenge()) challengeSounds = !challengeSounds;
    else {
      noteSounds = !noteSounds;
      try { storage?.setItem('tunotes:note-sounds', String(noteSounds)); } catch { /* Session only. */ }
    }
    if (soundEnabled()) player.enable(); else player.stop();
    sounds.setAttribute('aria-pressed', String(soundEnabled()));
  });
  sounds.setAttribute('aria-label', 'Sound after answers');
  sounds.title = 'Play the note after answering';
  const speaker = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  speaker.setAttribute('viewBox', '0 0 24 24');
  speaker.setAttribute('aria-hidden', 'true');
  speaker.innerHTML = '<path fill="currentColor" d="M2 9h4l6-5v16l-6-5H2z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M15 8q4 4 0 8m3-11q7 7 0 14"/>';
  sounds.prepend(speaker);
  sounds.classList.add('control--compact');
  const ear = el('div','staff-audio ui-controls');
  ear.append(sounds, hear);
  playHeader.append(ear);
  const roundBar = el('div','round-bar'), inputLabel = el('span');
  roundBar.hidden = true;
  const identity = el('div','round-identity');
  identity.append(el('strong','',race ? brandNames.zoomies : 'Challenge'),inputLabel);
  roundBar.append(identity);
  const controls = el('div', 'control-row'); controls.append(pause, soundButton, button('Finish', finish), continueButton);
  continueButton.classList.add('practice-continue');
  const keyboardHelp = el('details', 'practice-help');
  const slideHelp = 'Hold a key from 1 to 7 or slide to a number and stay there. First is in. One position can play several notes. The spacing is only a guide to the order.';
  const otherHelp = 'Strings: hold F/D/S/A for 1–4, use the key below for low or above for high, then tap J/K/L/; from lowest to highest string. Tap a string alone for open. Fingering: hold J/K/L (horn: E/W/Q) for valves 1/2/3, Space = Open, V = horn trigger. Note names: A–G = natural · hold ↑ + letter = ♯ · hold ↓ + letter = ♭ · hold → + letter = ♮.';
  const helpCopy = el('p','muted keyboard-help',otherHelp);
  keyboardHelp.append(el('summary','','How to answer'),helpCopy);
  const doubleHelp = el('p','muted keyboard-help','Double sharps and flats: hold Shift + ↑ + letter = 𝄪 · hold Shift + ↓ + letter = 𝄫. If your keyboard misses one of the three keys, answer with the note that sounds the same.');
  keyboardHelp.append(doubleHelp);
  if (studentPractice) {
    node.classList.add('class-practice');
    const labels = button('Note labels', () => {
      labeled = !labeled;
      labels.setAttribute('aria-pressed', String(labeled));
      render(true);
    });
    labels.setAttribute('aria-pressed', 'true');
    controls.append(labels, createThemeControl());
  }
  controls.append(keyboardHelp);
  play.append(playHeader, counts, scene.node, pausedTask.node, staff, feedback, answers.node, controls);
  if (namesOnly) playHeader.after(controls);
  const resultControls = el('div', 'control-row result-controls');
  const retry = button('Retry',start); retry.classList.add('control--primary');
  resultControls.append(retry, button('Edit setup', showSetup));
  const resultDetails = el('details','practice-result-details');
  resultDetails.append(el('summary','','Session details'),resultTiming);
  result.append(resultHeading, overview.node, resultSummary, invitation.node, resultControls, resultDetails);
  stage.append(setup, play, result); node.append(stage, dogHome);
  presetsUI.companion.append(dog.node);
  const keydown = (event: KeyboardEvent) => {
    const fresh = gate.down(event.code || event.key, event.repeat);
    shift = event.shiftKey;
    if (node.hidden || !session || session.state === 'finished' || play.hidden || event.timeStamp < inputSince || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement && event.target.closest('input, select, textarea, [contenteditable="true"]'))) return;
    if (!roundBar.hidden && event.key === 'Escape' && !event.repeat && !document.querySelector('dialog[open]:modal,:popover-open')) {
      event.preventDefault(); pause.click(); return;
    }
    if (session.state === 'paused') {
      if (event.key === 'Escape') answers.heldKeydown(event);
      return;
    }
    if (answers.syllableKey(event,fresh,arrows) || answers.isMusicalKeyboard) return;
    if (answers.isFingering) { answers.heldKeydown(event); return; }
    if (event.key === 'Shift') { showModifier(); return; }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowRight') { event.preventDefault(); if (fresh) arrows.add(event.key); showModifier(); return; }
    const letter = event.key.toUpperCase();
    if (/^[A-G]$/.test(letter)) {
      event.preventDefault();
      if (!fresh || arrows.size >= 2) return;
      if (session.inputOpen && (!(session instanceof Challenge) || session.phase === 'playing')) {
        answers.keyboard(letter as Letter, typedAccidental(arrows, shift, answers.doubles()), arrows.size > 0, session);
      }
    } else answers.focusedKey(event, fresh);
  };
  const keyup = (event: KeyboardEvent) => { shift = event.shiftKey; answers.heldKeyup(event); gate.up(event.code || event.key); arrows.delete(event.key); showModifier(); };
  // Key releases outside the page may never reach document; repeats remain gated.
  const resetGestures = () => { gate.reset(); arrows.clear(); shift = false; answers.resetGestures(); answers.modifier(); };
  const resetInput = () => { endReference(); player.stop(); gate.reset(); arrows.clear(); shift = false; answers.reset(); answers.modifier(); };
  const visibility = () => { if (document.hidden) { resetInput(); store.flush(); syncAuto(); autoClock.stop(); session?.pause(); if (session?.state === 'finished') finish(); else render(); } };
  window.addEventListener('blur', resetGestures);
  document.addEventListener('keydown', keydown); document.addEventListener('keyup', keyup); document.addEventListener('visibilitychange', visibility);
  const tickAuto = (s: Practice) => {
    if (autoClock.interrupted) { pause.click(); return; }
    autoClock.tick(s.beats, s.pulseMs, auto.sound);
    syncAuto();
    const index = s.beatIndex;
    const window = [s.inputToken.session,s.inputToken.prompt,s.inputOpen].join('/');
    const key = [s.session,s.prompt,index,autoClock.ready].join('/');
    if (window !== inputWindow || renderedPrompt !== promptIdentity(s)) render();
    else if (key !== displayedBeat) updateBeat(s);
    inputWindow = window;
    displayedBeat = key;
  };
  const timer = setInterval(() => {
    if (session?.state === 'finished') finish();
    if (!session || session.state === 'finished' || session.state === 'paused') return;
    if (session.auto) { tickAuto(session); return; }
    if (session.advance(session.token) || session instanceof Challenge) { if ((session as Practice).state === 'finished') finish(); else render(); }
  }, 25);
  const dispose = () => {
    if (disposed) return; disposed = true; endReference(); player.dispose(); autoClock.dispose(); answerNotice.clear(); closePreview(); startControl.dispose(); answers.dispose(); store.flush(); dataUI.dispose(); clearInterval(timer); warmUp?.dispose(); stopWatching(); dog.dispose();
    document.removeEventListener('keydown', keydown); document.removeEventListener('keyup', keyup); document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('blur', resetGestures);
  };
  const stopWatching = onUnmount(node, dispose);

  function pauseClass() {
    warmUp?.leave();
    classHold = true;
    resumeAfterClass ||= session?.state === 'running';
    introduction?.pause();
    resetInput(); syncAuto(); autoClock.stop(); session?.pause(); render();
  }
  function resumeClass() {
    classHold = false;
    introduction?.resume();
    if (resumeAfterClass) {
      session?.resume(); inputSince = performance.now();
      resumeAfterClass = false;
    }
    render();
  }
  function currentRange() {
    if (!setup.hidden && tug && !tug.valid()) throw new Error('Fix your notes before sharing.');
    const preset = setup.hidden && session ? session.preset : editing();
    if (preset) return captureRange(preset, session && setup.hidden ? session.adaptive : tug?.adaptive() ?? useAdaptation,
      (!setup.hidden && tug ? tug.signature() : store.data.configuration.showKeySignature) ?? false);
  }
  return { node, options, roundBar, dock: answers.dock, store, dispose, pauseClass, resumeClass, currentRange,
    multiplayerSeed: () => ({
      preset: editing(), signature: tug?.signature() ?? presetsUI.showKeySignature(),
      adaptive: tug?.adaptive() ?? useAdaptation,
      solfege: answers.isSolfege ? answers.solfege.system : undefined,
    }),
    rememberClassSetup: async () => {
      if ((!setup.hidden && tug && !tug.commit()) || !presetsUI.saveConfiguration(pace === 'click')) throw new Error('Apply a valid note range before starting.');
      await store.flush();
    },
    classAssignment: (assigned: boolean) => {
      node.classList.toggle('class-assigned-setup', assigned);
      startControl.setLabel('Begin');
      node.prepend(el('p', 'class-student-instruction', 'Your activity is ready. Choose Begin when you are ready to practice.'));
    },
    activityControls: controls,
    startDemo: () => { demo = true; return start(); },
    endDemo: showSetup,
    startWarmup: () => { answers.setMethod('names'); return start(); },
    captureActivity: (): NotesActivity => {
      const range = currentRange();
      if (!range) throw new Error('Apply a valid note range before sharing.');
      const rules = activity === 'practice' ? defaultTimed : setup.hidden && session instanceof Challenge ? session.rules : rulesUI.read();
      if (!rules) throw new Error('Fix the challenge rules before sharing.');
      const selectedPace = setup.hidden && session ? session.continueAfter : pace;
      const automatic = activity === 'practice' && selectedPace === 'auto';
      return {mode:activity,...(answers.isSolfege ? {solfege:answers.solfege.system} : {}),ranges:[range],...(automatic ? {auto} : {}),pace:automatic ? 'auto' : selectedPace === 'correct' ? 'correct' : 'instant',intro:showIntro,rules,format:'turns'};
    },
    applyInput: answers.applyInput,
    answerMethod: () => {
      const input = answers.getInputState();
      return encodeInput(input.mode, input.selectedInstrument.value, answers.solfege.system);
    },
    loadActivity: (value: NotesActivity) => {
      if (value.solfege && !namesOnly) {
        answers.setMethod('solfege');
        answers.solfege.setSystem(value.solfege);
      }
      const range = value.ranges[0]!;
      const id = range.source.id === 'custom-shared' ? receivedRange : range.source.id;
      if (id.startsWith('custom-shared')) store.transientPreset(id);
      store.data.configuration.showKeySignature = range.showKeySignature;
      guestAdaptive = range.adaptive; linkedIntro = value.intro; pace = value.pace; auto = value.auto ?? auto;
      rulesUI.load(value.rules);
      presetsUI.loadRange(rangePreset(range,id));
      refreshPreferences(); refreshPacing(); refreshSettingsSummary(); syncSetupInput();
    }, enter: () => { presetsUI.refreshNotation(); dataUI.refresh(); refreshPreferences(); refreshSettingsSummary(); syncSetupInput(); }, setActivity: (next: 'practice' | 'challenge') => {
    if (next === activity) return;
    startControl.close();
    if (session && !resultRecorded) finish();
    activity = next; node.dataset.activity = next; presetsUI.rangeContext(next === 'challenge' ? 'Challenge' : 'Practice'); showSetup();
    node.setAttribute('aria-label', next === 'challenge' ? race ? brandNames.zoomies : 'Note reading Challenge' : 'Note reading Practice');
    if (race) race.node.hidden = next !== 'challenge';
    rulesUI.node.hidden = !!race || next !== 'challenge'; practiceMode.hidden = next === 'challenge';
    startControl.setLabel(next === 'challenge' ? race ? 'Start race' : 'Start Challenge' : practiceLabel()); syncTry();
    refreshSettingsSummary();
  }, leave: () => {
    startControl.close(); resetInput(); store.flush();
    if (warmUp) warmUp.leave(); else if (introduction) showSetup();
    syncAuto(); autoClock.stop(); session?.pause(); if (session?.state === 'finished') finish(); else render();
  } };
}
