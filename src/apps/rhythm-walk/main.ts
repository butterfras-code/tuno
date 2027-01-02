import { exerciseDialog } from './shared/exercise-dialog.ts';
import { countingSummary } from './shared/counting-example.ts';
import { practiceDialogs } from './practice-dialogs.ts';
import { names as brandNames } from '../../shared/brand/names.ts';
import { initTheme } from '../../shared/theme/state.ts';
import { activeRoom, namespace } from '../../shared/classroom/connection.ts';
import { refreshClassLaunch, setClassActivity, needsRefresh } from '../../shared/classroom/suite.ts';
import { startWithClass } from '../../shared/classroom/suite-start.ts';
import { captureCountingPreferences } from '../../music/counting/preferences.ts';
import type { CountingPreferences } from '../../music/counting/preferences.ts';
import { countingPreferencesUrl } from '../../music/counting/link.ts';
import { readActivityLink } from '../../shared/sharing/activity-link.ts';
import { shareControl, sharedActivityNotice } from '../../shared/sharing/share-control.ts';
import { rhythmCraftAdapter } from '../rhythm-craft/sharing.ts';
import { preparingLesson } from '../../shared/classroom/lesson-editor.ts';
import { captureRhythm, hasPendingGeneration, hasTapInvitation, rhythmAdapter, withTapInvitation } from './sharing.ts';
import { createAppFooter } from '../../shared/ui/app-footer.ts';
import { prepareOffline } from '../../distribution/offline.ts';
import { addActivityShare } from '../../shared/ui/shell.ts';
import { createAppHeader } from '../../shared/ui/app-header.ts';
import type { CountId } from '../../music/counting/plan.ts';
import type { RhythmScore } from '../../music/score.ts';
// Copyright (C) 2026 tUno contributors. SPDX-License-Identifier: GPL-3.0-only
import '../../tokens.css';
import '../count-writing/styles.css';
import '../../shared/ui/controls.css';
import './styles.css';
import './workspace.css';
import { mountLandscape } from '../../official/site/landscape.ts';
import { createDrummer } from '../../official/shared/ui/drummer.ts';
import '../rhythm-craft/blueprint.css';
import '../rhythm-craft/styles.css';
import '../tunotes/ui/range-picker.css';
import '../tunotes/ui/chromatic-tug.css';
import '../rhythm-craft/melody.css';
import '../rhythm-craft/listen.css';
import '../rhythm-craft/perform.css';
import './appearance.css';
import { recommendAction, actionButton, button, el, field, select } from '../../shared/ui/components.ts';
import { Activity, presets as practiceFixtures, preferenceKey, fixtureAccess } from './activity.ts';
import { correctionGuide, countingProblems, type CountingDimension, type CountingFeedbackContext } from './counting-feedback.ts';
import { createInvitation, earnedInvitation } from './invitation.ts';
import { createPerformance } from './performance.ts';
import { createHelpPage } from './help.ts';
import type { AttemptRecord } from './capture.ts';
import { timingTimelines, renderTimingTimeline } from './timeline.ts';
import { evaluateAttempt } from './evaluation.ts';
import { bindCountingAction, initialCountPosition, createPlanEditor } from '../count-writing/plan-editor.ts';
import { evaluateAnswer as evaluateCountingAnswer, initializeAnswer } from '../../music/counting/answer.ts';
import { createPreferenceSession } from './counting-session.ts';
import { createSettingsPage } from './shared/settings.ts';
import { defaultGeneration, generateExercise, generationIssue } from './shared/generation.ts';
import type { RhythmMeasure } from '../../music/measure.ts';
import { renderPassageTies } from './shared/notation.ts';
import { chosenMeter, levelLabel, shortLevelLabel } from './shared/teaching-presets.ts';
import { createWritingWorkspace } from './writing-workspace.ts';
import { openTheDig } from './dig/entry.ts';
import { createEnding } from './dig/ending.ts';
import { isBlank } from './clues.ts';
import { keepBeside } from './beside.ts';
import './beside.css';
import { keepCountingDockClear } from './counting-dock.ts';

import { classroomEntry, openClassroom, preparing, pendingKey } from './classroom.ts';

async function startRhythm() {
initTheme();
if (openClassroom()) return;
if (new URLSearchParams(location.search).get('game') === 'rhythm-craft') {
  const room = activeRoom();
  document.title = `${brandNames.craft} · ${brandNames.arcade}`;
  const app = document.querySelector<HTMLElement>('#app')!;
  const main = el('main', 'rhythm-app rhythm-craft-shell');
  main.id = 'rhythm-craft';
  if (room) main.dataset.classRole = room.role;
  const header = createAppHeader(brandNames.craft, `${brandNames.character}’s rhythm construction site`);
  const offlineStatus = el('p', 'small');
  offlineStatus.id = 'offline-status';
  prepareOffline(offlineStatus, { id: 'rhythm', name: brandNames.rhythm }, { worker: '/rhythm/sw.js', scope: '/rhythm/' });
  const draft = !room && preparingLesson ? await readActivityLink(location.href, rhythmCraftAdapter) : undefined;
  if (draft?.kind === 'error') { app.append(sharedActivityNotice(draft, rhythmCraftAdapter)); return; }
  let unloading = false;
  const markUnloading = () => { unloading = true; };
  window.addEventListener('pagehide', markUnloading, { once: true });
  let createRhythmCraftView: typeof import('../rhythm-craft/view.ts').createRhythmCraftView;
  try {
    ({ createRhythmCraftView } = await import('../rhythm-craft/view.ts'));
  } catch (error) {
    window.removeEventListener('pagehide', markUnloading);
    if (!unloading) {
      console.error(error);
      needsRefresh(app, 'This activity didn’t open. Refresh to try again.');
    }
    return;
  }
  window.removeEventListener('pagehide', markUnloading);
  const game = createRhythmCraftView(
    room
      ? {
          room,
          mode: room.state?.classMode,
          onRoomEnded: () => {
            delete main.dataset.classRole;
          },
        }
      : undefined,
    draft?.kind === 'loaded' ? draft.value : undefined,
  );
  setClassActivity('rhythm-craft', game.capture, { host: main });
  const footer = createAppFooter({ app: { id: 'rhythm', name: brandNames.rhythm }, status: offlineStatus });
  main.append(header, game.node, footer);
  app.append(main);
  if (!room) mountLandscape(header);
  return;
}
const room = activeRoom();
const sent = room?.role === 'teacher' && preparing === room.code
  ? room.state?.exercise
  : room && room.role !== 'teacher' ? room.state?.classMode?.independentRhythm : undefined;
const linked = sent ? {kind:'loaded' as const,value:sent} : await readActivityLink(location.href,rhythmAdapter);
if (linked.kind === 'error') { document.querySelector('#app')!.append(sharedActivityNotice(linked,rhythmAdapter)); return; }
let saved: string | null = null;
try { saved = localStorage.getItem(preferenceKey); } catch { /* Memory fallback. */ }
const preferenceSession = createPreferenceSession(saved, location.search, linked.kind === 'loaded' ? linked.value.preferences : undefined);
const preferences = preferenceSession.preferences;
if (preparing) Object.assign(preferences, JSON.parse(sessionStorage.getItem(pendingKey(preparing)) ?? '{}'));
if (linked.kind === 'loaded') preferences.preset = 'generated';
let migratedCounting = false;
try { migratedCounting = Boolean(saved && !JSON.parse(saved)?.counting); } catch { /* malformed preferences use defaults */ }
const testing = fixtureAccess(linked.kind === 'loaded' ? '' : location.search);
if (testing.fixture) preferences.preset = testing.fixture.id;
let generation = preferences.generation;
let fixtureId = preferences.preset;
const activity = new Activity(preferences, linked.kind === 'loaded' ? linked.value.score : fixtureId === 'generated' ? generateExercise(generationIssue(generation) ? defaultGeneration() : generation) : practiceFixtures.find(f => f.id === fixtureId)!.score);
function persist() {
  Object.assign(preferences, { generation, preset: fixtureId });
  try { if (!preparing && linked.kind !== 'loaded') localStorage.setItem(preferenceKey, preferenceSession.serialize()); } catch { /* Memory fallback. */ }
}
let editors: ReturnType<typeof createPlanEditor>[] = [];
let tieNotation: ReturnType<typeof renderPassageTies> | null = null;
let currentMeasures: readonly RhythmMeasure[] = [];
const app = document.querySelector<HTMLElement>('#app')!;
const main = el('main', 'rhythm-app'); main.id = 'editor';
const roomEntry = classroomEntry(() => {
  const exercise = capture();
  if (preparing) {
    const issue = generationIssue(generation);
    if (issue) throw Error(issue);
    exercise.preferences.generation = generation;
    exercise.preferences.counting = settings.countingSelection();
  }
  return exercise;
});
const header = createAppHeader(brandNames.rhythm, 'Practice rhythm with a friend.', preparing ? undefined : roomEntry);
const brand = header.querySelector<HTMLElement>('.brand')!;
// A static replacement can provide just the element. Motion stays with the illustration.
const drummer: (HTMLElement & { strike?: () => void; cancel?: () => void }) | null = room ? null : createDrummer();
const offlineStatus = el('p', 'small'); offlineStatus.id = 'offline-status';
prepareOffline(offlineStatus, { id: 'rhythm', name: brandNames.rhythm }, { worker: '/rhythm/sw.js', scope: '/rhythm/' });
const pageTitle = el('h2', 'sr-only', 'Practice'); pageTitle.id = 'page-title'; pageTitle.tabIndex = -1;
const practiceView = el('section'); practiceView.id = 'practice-view';
practiceView.dataset.phase = 'setup';
const exerciseSummary = el('p', 'exercise-summary sr-only'); exerciseSummary.id = 'exercise-summary';
const notices = el('p', 'exercise-notices'); notices.setAttribute('role', 'status');
const rhythmDetail = el('span', 'config-detail');
const styleDetail = el('span', 'config-detail'); styleDetail.id = 'style-detail';
const picker = select([{ value: '', label: 'Choose a testing fixture…' }, ...practiceFixtures.map(f => ({ value: f.id, label: f.label }))], chooseFixture);
picker.value = fixtureId; picker.dataset.preset = '';
const feedbackSnapshot = el('section', 'feedback-snapshot'); feedbackSnapshot.setAttribute('aria-labelledby', 'feedback-snapshot-title');

const activitySurface = el('section', 'card activity-surface'); activitySurface.setAttribute('aria-label', `${brandNames.rhythm} activity`);
const passage = el('section', 'passage'); passage.setAttribute('aria-label', 'Exercise passage');
const passageScroll = el('div', 'score-scroll passage-scroll');
const passageStrip = el('div', 'passage-strip');
passageScroll.append(passageStrip);
passage.append(passageScroll);
const workspace = createWritingWorkspace(passage, passageScroll, passageStrip, () => currentMeasures);
const help = createHelpPage();
const summary = el('p', 'practice-status'); summary.setAttribute('role', 'status');
const actions = el('div', 'actions write-actions ui-controls');
const writeResponse = el('section', 'write-response'); writeResponse.setAttribute('aria-label', 'Write Counts');
const showCounts = el('input'); showCounts.type = 'checkbox'; showCounts.checked = preferences.showCounts;
showCounts.setAttribute('aria-label', 'Show written counts during performance');
showCounts.addEventListener('change', () => { preferences.showCounts = showCounts.checked; persist(); updateResponseView(); });
const showCountsField = el('label', 'rhythm-toggle');
showCountsField.append(showCounts, el('span', '', 'Show counts'));
let performing = false;
let responsePanel: 'counts' | 'perform' = preferences.mode === 'tap' ? 'perform' : 'counts';
let feedbackOpen = false;
// Legacy Both preferences open Counts; the selected panel now owns the response context.
activity.setMode(responsePanel === 'perform' ? 'tap' : 'write');
const interaction = el('section', 'shared-interaction input-workspace'); interaction.setAttribute('aria-label', 'Exercise interaction');
const panelSelector = el('div', 'interaction-selector'); panelSelector.setAttribute('role', 'group'); panelSelector.setAttribute('aria-label', 'Choose response');
const countsButton = button('Counts', () => { selectResponsePanel('counts'); focusCounts(); });
// Keep pad blur from moving the selector before the click can select Counts.
countsButton.addEventListener('pointerdown', event => { if (event.button === 0) event.preventDefault(); });
const performButton = button('Perform', () => selectResponsePanel('perform'));
const feedbackButton = button('Feedback', () => showFeedback());
feedbackButton.addEventListener('pointerdown', event => { if (event.button === 0) event.preventDefault(); });
feedbackSnapshot.id = 'feedback-panel'; feedbackSnapshot.tabIndex = -1;
feedbackButton.setAttribute('aria-controls', feedbackSnapshot.id);
feedbackSnapshot.addEventListener('keydown', event => {
  // Only a fresh Enter on the feedback panel can advance. Leave its controls alone.
  if (event.target !== feedbackSnapshot || event.key !== 'Enter' || event.repeat ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const advance = feedbackSnapshot.querySelector<HTMLButtonElement>('.feedback-action[aria-keyshortcuts="Enter"]');
  if (!advance) return;
  event.preventDefault();
  advance.click();
});
panelSelector.append(countsButton, performButton, feedbackButton);
const interactionBody = el('div', 'interaction-body');
const countPalette = el('section', 'count-palette-host'); countPalette.id = 'count-palette'; countPalette.setAttribute('aria-label', 'Counting input palette');
countsButton.setAttribute('aria-controls', countPalette.id);
const paletteEmpty = el('p', 'palette-empty', 'Select a count box above to enter counts or toggle Rest and Connect for its group.'); countPalette.append(paletteEmpty);
const performanceSetup = el('div', 'performance-setup');

// Class Mode, lessons and shared activities already chose how to respond.
// A teacher can let a Counts link offer the tap, and only the tap.
const solo = !room && !preparing && !preparingLesson;
const linkInvitesTap = solo && linked.kind === 'loaded' && linked.value.preferences.mode === 'write' && hasTapInvitation(location.href);
const invitation = createInvitation({
  offers: solo && linked.kind === 'none' ? ['tap', 'hold'] : linkInvitesTap ? ['tap'] : [],
  playStyle: () => preferences.playStyle,
  accept: kind => {
    performance.ready(kind === 'hold' ? 'hold' : undefined);
    selectResponsePanel('perform');
    performance.pad.focus();
  },
  // The feedback panel keeps the fresh Enter shortcut for the next exercise.
  declined: () => feedbackSnapshot.focus({ preventScroll: true }),
});
const countingFeedback = (): CountingFeedbackContext => ({
  plan: activity.countingPlan, answer: activity.countingAnswer, checked: activity.checkedCountingAnswer,
  result: activity.countingResult, mode: preferences.mode,
  navigate: focusProblem, check: evaluateAnswer, next: () => newExercise(), nextIssue: generationIssue(generation),
  showPerformance: () => selectResponsePanel('perform'),
  invitation: (state, interrupted, counting) => invitation.sync(earnedInvitation(state, interrupted, counting), activity.exercise.score),
  retryPerformance: () => {
    selectResponsePanel('perform');
    void performance.start();
  },
  checkTiming: () => {
    selectResponsePanel('perform');
    performance.checkTiming();
  },
});
const performance = createPerformance({
  microphone: !room && !preparing,
  strike: drummer?.strike,
  follow: (clock, duration) => clock ? workspace.startFollowing(clock, duration) : workspace.stopFollowing(),
  treatBag: feedbackSnapshot,
  countingFeedback, exercise: () => activity.exercise, preferences, changed: persist,
  busy: active => {
    performing = active; picker.disabled = next.disabled = active;
    settings.setLocked(active);
    settings.sync(preferences.counting);
    if (!active) next.disabled = Boolean(generationIssue(generation));
    if (active) { editors.forEach(e => e.suspend()); }
    updateResponseView();
    if (active) {
      // Settle the entire score/pad into view once, before count-in. Horizontal playback following stays inside the score.
      const bounds = playArea.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > innerHeight) {
        playArea.scrollIntoView({ block: bounds.height > innerHeight ? 'start' : 'nearest', behavior: 'instant' });
      }
    }
  },
  decorate: decoratePerformance,
  next: () => newExercise(),
  nextIssue: () => generationIssue(generation),
  completed: () => { showFeedback(); backToTheDig(); },
});
/** A rhythm that was counted and then played well returns to the dig. Any other take keeps its feedback. */
function backToTheDig() {
  const take = performance.successful() ? performance.taken() : null;
  if (!take || !ending || !solo || activity.checkedCountingAnswer !== activity.countingAnswer) return;
  const treats = take.rewards.categories.find(category => category.metric === 'rhythm')?.bones ?? 0;
  void ending.played(take.record.microphone ? 'clap' : 'tap', treats, take.assessment.rhythm!);
}
function focusCounts() {
  const first = initialCountPosition(activity.countingPlan, activity.countingAnswer);
  if (first) editors[first.measure]?.focusPosition(first.id);
}
/** After a change, stay until this count has nothing left to fix. Then go to the next one that does. */
function nextCorrection(id: CountId): CountId | 'stay' | 'check' | null {
  const problems = countingProblems(activity.countingPlan, activity.countingResult, activity.checkedCountingAnswer, activity.countingAnswer);
  const left = (at: CountId) => problems.some(p => p.state !== 'edited' && p.item.countIds.includes(at));
  if (!problems.some(p => p.item.countIds.includes(id))) return null;
  if (left(id)) return 'stay';
  const { counts } = activity.countingPlan, at = counts.findIndex(c => c.id === id);
  return [...counts.slice(at + 1), ...counts.slice(0, at)].find(c => left(c.id))?.id ?? 'check';
}
function focusProblem(id: CountId) {
  const details = feedbackSnapshot.querySelector<HTMLDetailsElement>('.treat-details');
  if (details) details.open = false;
  selectResponsePanel('counts');
  const count = activity.countingPlan.counts.find(c => c.id === id);
  if (count) editors[count.measure]?.focusPosition(id);
  const bounds = passage.getBoundingClientRect();
  if (bounds.top < 0 || bounds.bottom > innerHeight) passage.scrollIntoView({ block: 'start', behavior: 'instant' });
}
function started() { if (startHere) { startHere = false; summary.textContent = ''; summary.classList.remove('sr-only'); } }
/** Nothing was written, so there is nothing to score. Point to where the music starts. */
let startHere = false;
const startMessage = 'Write a count under each note first. Start with this one.';
function evaluateAnswer() {
  startHere = isBlank(activity.countingAnswer) && activity.countingPlan.counts.length > 0;
  if (startHere) {
    selectResponsePanel('counts');
    const first = activity.countingPlan.counts[0]!;
    editors[first.measure]!.focusPosition(first.id);
    refreshCounting();
    // Shown beside the count, and read aloud from here.
    summary.classList.add('sr-only'); summary.textContent = startMessage;
    return;
  }
  summary.textContent = '';
  summary.classList.remove('sr-only');
  practiceView.dataset.phase = 'review';
  activity.countingResult = evaluateCountingAnswer(activity.countingPlan, activity.countingAnswer);
  activity.checkedCountingAnswer = activity.countingAnswer;
  refreshCounting();
  if (ending) void ending.open({ plan: activity.countingPlan, answer: activity.countingAnswer, result: activity.countingResult });
  else showFeedback();
}
function refreshCounting() {
  editors.forEach(editor => editor.refresh());
  check.textContent = activity.countingResult ? 'Check Again' : 'Check';
  performance.refreshFeedback();
  updateRecommendations();
}
const check = actionButton('cta', 'Check', evaluateAnswer);
check.classList.add('count-check');
const activeEditor = () => editors.find(editor => editor.card.classList.contains('active-count-measure'));
bindCountingAction(check, () => activeEditor()?.refocus());
// Navigating to another generated exercise establishes intent for this visit
// only. It doesn't turn automatically saved defaults into a picker choice.
let advanced = false;
function updateRecommendations() {
  if (room?.role === 'teacher') return;
  const writing = responsePanel === 'counts' && !feedbackOpen;
  const { counts, units } = activity.countingAnswer;
  const started = activity.countingResult || Object.values(counts).some(Boolean)
    || Object.values(units).some(unit => unit.restMarked || unit.durationIndicated);
  const choose = writing && !started && !advanced && fixtureId === 'generated' && !preferenceSession.rhythmsChosen();
  const guide = writing && activity.countingResult ? correctionGuide(countingFeedback()) : null;
  const complete = guide?.score?.percent === 100 && !guide.pending;
  recommendAction(settings.presetTrigger, choose);
  recommendAction(check, writing && !choose && !complete);
  // Feedback and Perform have their own local actions. The toolbar leads
  // only when returning to completed counts or reviewing a successful take.
  recommendAction(next, !next.disabled && (complete || (feedbackOpen && responsePanel === 'perform' && performance.successful())));
}
function newExercise() {
  migratedCounting = false;
  const issue = generationIssue(generation);
  if (issue) { summary.textContent = issue; return; }
  advanced = true;
  performance.cancel('New exercise');
  fixtureId = 'generated'; picker.value = '';
  activity.preferences.generation = generation; activity.next();
  loadExercise(activity.exercise.score, true, false);
  if (chooser?.customDialog.open) chooser.customDialog.close();
  practiceView.dataset.phase = 'input';
  refreshClassLaunch();
}
const next = actionButton('cta', 'Next Exercise', () => newExercise());
next.classList.add('exercise-next');
const erase = button('Erase', () => activeEditor()?.erase());
const reset = button('Erase All', () => { activity.countingAnswer = initializeAnswer(activity.countingPlan); refreshCounting(); focusCounts(); });
const eraseActions = el('div', 'count-erase-actions'); eraseActions.append(erase, reset);
actions.append(check, eraseActions);
const sharedActions = el('div', 'setup-actions ui-controls'); sharedActions.append(next);

writeResponse.append(summary);
help.performanceInstructions.append(performance.help);
const performancePrimary = el('div', 'performance-setup-primary');
performancePrimary.append(performance.tempoField, performance.playField);
const performanceToggles = el('div', 'performance-setup-toggles');
performanceToggles.append(performance.metronomeField, showCountsField);
performanceSetup.append(performancePrimary, performanceToggles);
performance.section.prepend(performanceSetup);
performance.section.id = 'performance-panel'; performButton.setAttribute('aria-controls', performance.section.id);
interactionBody.append(countPalette, actions, performance.section, feedbackSnapshot, invitation.live); interaction.append(panelSelector, interactionBody);
const playArea = el('div', 'practice-workspace');
playArea.append(passage, interaction);
keepCountingDockClear(playArea, passage, interaction);
const correcting = () => Boolean(activity.countingResult) && countingProblems(activity.countingPlan, activity.countingResult, activity.checkedCountingAnswer, activity.countingAnswer).length > 0;
const beside = room || preparing || preparingLesson ? null : keepBeside(playArea, interactionBody, {
  allowed: () => responsePanel === 'counts' && !feedbackOpen && !performing && correcting(),
  closed: () => editors.forEach(editor => editor.suspend()),
});
practiceView.append(playArea, writeResponse);
const settings = createSettingsPage({
  initialGeneration: generation, levelMeters: true,
  back: () => chooser?.setCountingStep(false),
  dismiss: () => dialogs.style.dismiss(),
  start: value => {
    preferenceSession.confirmRhythms();
    settings.finishPresetSelection(true);
    preferences.counting = value;
    chooser?.customDialog.close();
    chooser?.setCountingStep(false);
    newExercise();
  },
  initialCounting: preferences.counting,
  isLinked: preferenceSession.isLinked,
  saveCountingDefaults: () => preferenceSession.saveAsDefaults(raw => localStorage.setItem(preferenceKey,raw)),
  counting: value => {
    const scroll = passageScroll.scrollLeft;
    const selected = passage.querySelector<HTMLElement>('.count-slot[aria-pressed=true]')?.dataset.countId;
    activity.saveCounting(value);
    loadExercise(activity.exercise.score, false, false, true);
    const target = activity.countingPlan.counts.find(count => count.id === selected) ??
      initialCountPosition(activity.countingPlan, activity.countingAnswer);
    if (target && responsePanel === 'counts' && !feedbackOpen) editors[target.measure]?.focusPosition(target.id);
    passageScroll.scrollLeft = scroll;
    practiceView.dataset.phase = activity.countingResult ? 'review' : 'input';
  },
  generation: value => {
    generation = value; persist();
    const issue = generationIssue(generation); next.disabled = Boolean(issue); performance.syncResults();
    updateExerciseSummary();
  },
});
// Class Mode, lessons and testing keep the dialog. Solo and shared practice go through the dig.
const dug = solo && !testing.enabled;
const chooser = dug ? null : exerciseDialog(settings, () => dialogs.style.dialog);
if (room?.role !== 'teacher') settings.levelField.classList.add('ui-controls');
if (!dug) settings.presetTrigger.append(rhythmDetail);
settings.presetTrigger.setAttribute('aria-describedby', exerciseSummary.id);
const exerciseRow = el('div', 'exercise-overview-row');
exerciseRow.append(settings.levelField);
practiceView.prepend(exerciseRow);
if (testing.enabled) {
  const fixtures = el('details', 'testing-fixtures');
  fixtures.append(el('summary', '', 'Developer / testing fixtures'), el('p', 'setting-hint', 'Testing access enabled. Selecting a fixed fixture replaces the exercise and clears both responses. Next Exercise returns to generated practice.'), field('Testing fixture', picker));
  chooser!.customDialog.append(fixtures);
}
practiceView.append(exerciseSummary, notices);
const sharing = shareControl(rhythmAdapter,() => capture(),() => dig?.isOpen() ? 'This link opens a new rhythm made from these choices, with blank responses.' : 'This link opens the displayed exercise with blank responses. Next Exercise continues with the shared preset or custom rhythms.' + (JSON.stringify(preferences.counting) !== JSON.stringify(activity.countingPlan.preferences) ? ' Pending counting changes are not included.' : ''),
solo ? { choice: {
  label: `Let ${brandNames.character} invite them to tap it`,
  detail: 'After they get every count right.',
  checked: linkInvitesTap,
  offered: value => value.preferences.mode === 'write',
  apply: withTapInvitation,
} } : {});

const settingsSharing = shareControl({
  app: 'rhythm', version: 1, path: () => '/rhythm/',
  validate: value => captureCountingPreferences(value as CountingPreferences),
  describe: () => `${brandNames.rhythm} counting settings`,
}, settings.countingSelection, () => 'Includes the choices shown in Counting style, including unsaved changes. The current exercise is unchanged.',
{ kind: 'settings', url: value => countingPreferencesUrl(location.href, value) });
const dialogs = practiceDialogs(settings.page, help.page, settingsSharing, () => performance.cancel('Opened dialog'), settings.showExample, settings.discardCounting);
const styleButton = dialogs.style.trigger;
styleButton.classList.add('counting-style-trigger');
styleButton.append(styleDetail);
styleButton.setAttribute('aria-describedby', styleDetail.id);
settings.levelField.append(styleButton, sharedActions);
const utilities = el('div', 'practice-utilities');
const helpButton = dialogs.guide.trigger;
helpButton.title = 'Help';
helpButton.replaceChildren(el('span', 'help-symbol', '?'));
utilities.append(helpButton);
(header.querySelector('.shell-right') ?? header).prepend(utilities);
addActivityShare(header, sharing);
activitySurface.append(sharedActivityNotice(sent && room?.role === 'teacher' ? {kind:'none'} : linked,rhythmAdapter), pageTitle, practiceView);
const footer = createAppFooter({ app: { id: 'rhythm', name: brandNames.rhythm }, status: offlineStatus });
if (preparing && room?.role !== 'teacher') activitySurface.prepend(roomEntry);
main.append(header, activitySurface, footer, ...(chooser ? [chooser.customDialog] : []), dialogs.style.dialog, dialogs.guide.dialog); app.append(main);
const dig = dug ? openTheDig({
  activity, surface: activitySurface, practice: practiceView, trigger: settings.presetTrigger,
  current: () => ({ generation, counting: preferences.counting, mode: responsePanel === 'perform' ? 'tap' : 'write' }),
  land: linked.kind === 'none' && !preferenceSession.dug(), chosen: preferenceSession.rhythmsChosen(),
  leaving: () => { performance.cancel('Changing rhythms'); editors.forEach(editor => editor.suspend()); },
  shown: open => { main.dataset.view = open ? 'dig' : 'practice'; tieNotation?.refresh(); refreshClassLaunch(); },
  start: ({ settings: chosen, choice }) => {
    preferenceSession.finishDig();
    generation = chosen; settings.adoptGeneration(chosen);
    preferences.counting = choice.counting;
    selectResponsePanel(choice.mode === 'tap' ? 'perform' : 'counts');
    newExercise();
    if (choice.mode === 'tap') performance.pad.focus({ preventScroll: true });
  },
}) : null;
// A teacher's own preview keeps the plain feedback. In Class Mode the teacher chooses what comes next.
const ending = preparing || preparingLesson || room?.role === 'teacher' ? null : createEnding({
  ways: solo ? ['tap', 'clap'] : [], deeper: solo,
  current: () => ({ generation: activity.exerciseGeneration, counting: activity.countingPlan.preferences, generated: fixtureId === 'generated' }),
  edit: focusProblem,
  next: () => newExercise(),
  start: chosen => { generation = chosen; settings.adoptGeneration(chosen); newExercise(); },
  perform: way => {
    if (way === 'clap') performance.readyToClap(); else performance.ready();
    selectResponsePanel('perform');
    performance.pad.focus();
  },
  issue: () => generationIssue(generation),
});
if (ending) main.append(ending.dialog);
function capture() { return dig?.isOpen() ? dig.capture() : captureRhythm(activity); }
if (!room) {
  main.classList.add('standalone-practice');
  mountLandscape(header);
}
function chooseFixture(id: string) {
  if (!testing.enabled || !practiceFixtures.some(f => f.id === id)) return;
  fixtureId = id; picker.value = id;
  loadExercise(practiceFixtures.find(f => f.id === id)!.score, true);
}
function loadExercise(score: RhythmScore, focus: boolean, replace = true, keepPerformance = false) {
  if (!keepPerformance) performance.cancel('Exercise changed');
  if (replace) { activity.preferences.preset = fixtureId; activity.replace(score); }
  feedbackOpen = false;
  ending?.forget(); started();
  if (!keepPerformance) performance.reset();
  persist(); next.disabled = Boolean(generationIssue(generation));
  passage.dataset.exerciseId = activity.exercise.id;
  tieNotation?.destroy(); tieNotation = null;
  currentMeasures = activity.exercise.score.measures;
  const measures = currentMeasures;
  passageStrip.dataset.measures = String(measures.length);
  passageStrip.style.setProperty('--measure-count', String(measures.length));
  passageStrip.classList.toggle('wrapped', Boolean(practiceFixtures.find(f => f.id === fixtureId)?.wrap));
  editors.forEach(editor => editor.destroy()); editors = []; passageStrip.replaceChildren();
  countPalette.onkeydown = null;
  countPalette.replaceChildren(el('p', 'palette-empty', activity.countingPlan.counts.length ? 'Select a count box to enter counts or toggle its unit.' : 'This exercise has no count inputs with the current settings.'));
  measures.forEach((measure, index) => {
    const editor = createPlanEditor(measure, index, {
      plan: activity.countingPlan, answer: () => activity.countingAnswer, result: () => responsePanel === 'counts' ? activity.countingResult : null, checked: () => activity.checkedCountingAnswer,
      palette: countPalette, activated: () => {
        editors.forEach((other, otherIndex) => { other.card.classList.toggle('active-count-measure', otherIndex === index); if (otherIndex !== index) other.suspend(); });
        selectResponsePanel('counts');
      },
      hidden: () => responsePanel === 'perform' || performing || feedbackOpen,
      reveal: target => { workspace.reveal(target); beside?.to(target); },
      change: answer => { if (practiceView.dataset.phase === 'review') practiceView.dataset.phase = 'input'; activity.countingAnswer = answer; started(); refreshCounting(); },
      check: evaluateAnswer, action: check, invite: id => startHere && id === activity.countingPlan.counts[0]!.id ? startMessage : null, ...ending ? { clue: (id: CountId, left: readonly CountingDimension[]) => ending!.clue(id, left), correct: nextCorrection } : {},
      navigate: (id, delta) => {
        const counts = activity.countingPlan.counts, target = counts[counts.findIndex(c => c.id === id) + delta];
        if (target) editors[target.measure]!.focusPosition(target.id);
      },
    });
    editors.push(editor); passageStrip.append(editor.card);
  });
  // Use the densest bar's required width throughout the passage. Independent
  // minima scale the notation differently and misalign adjacent staffs/inputs.
  const measureWidth = Math.max(280, ...editors.map(editor =>
    Number.parseFloat(editor.card.style.getPropertyValue('--count-measure-width'))));
  passageStrip.style.setProperty('--passage-measure-width', `${measureWidth}px`);
  tieNotation = renderPassageTies(measures, passageStrip);
  workspace.reset();
  updateExerciseSummary();
  summary.textContent = ''; refreshCounting();
  updateEditors(); updateResponseView();
  if (focus && responsePanel === 'counts') focusCounts();
}
function updateExerciseSummary() {
  const source = activity.exerciseGeneration, chosen = fixtureId === 'generated' && chosenMeter(source);
  const label = levelLabel(source);
  const bars = currentMeasures.length;
  const meter = [...new Set(currentMeasures.map(m => m.meter.join('/')))].join(' / ');
  const shortName = fixtureId !== 'generated' ? 'Fixture' : shortLevelLabel(source);
  const length = `${bars} ${bars === 1 ? 'bar' : 'bars'}`;
  // A chosen time signature is part of the level's name. Otherwise it describes only this exercise.
  rhythmDetail.textContent = chosen ? `${shortName} · ${length}` : `${shortName} · ${length} · ${meter}`;
  settings.presetTrigger.dataset.compact = chosen ? shortName : `${length} · ${meter}`;
  dig?.rename(source);
  const counting = activity.countingPlan.preferences;
  styleDetail.textContent = countingSummary(activity.countingPlan);
  exerciseSummary.textContent = `Current exercise: ${fixtureId === 'generated' ? label : `Testing fixture · ${activity.exercise.label}`} · ${currentMeasures.length} ${currentMeasures.length === 1 ? 'measure' : 'measures'} · ${meter}.`;
  const pending = hasPendingGeneration(activity) || JSON.stringify(preferences.counting) !== JSON.stringify(counting);
  if (fixtureId !== 'generated' || pending) exerciseSummary.textContent += ' Pending settings apply on Next Exercise. Your current answers are kept.';
  const issue = generationIssue(generation);
  settings.presetTrigger.title = exerciseSummary.textContent;
  notices.textContent = pending ? 'Pending settings apply to the next exercise.' : '';
  if (preferenceSession.notice) notices.textContent += ` ${preferenceSession.notice}`;
  if (migratedCounting) notices.textContent += ' Counting updated: groups are inferred; long-note subdivision is on and dotted subdivision is off. Review Counting style.';
  if (issue) notices.textContent += ` Next Exercise unavailable: ${issue}`;
}
function updateEditors() {
  persist();
  settings.sync(preferences.counting);
}
function startPractice() {
  next.textContent = room?.role === 'teacher' ? 'Generate preview' : 'Next Exercise';
  main.dataset.view = dig?.isOpen() ? 'dig' : 'practice';
  setClassActivity('rhythm', capture, { host: activitySurface, prepare: () => {
    if (!room || preparing !== room.code || room.state?.classMode?.mode !== 'rhythm') return;
    const exercise = captureRhythm(activity);
    exercise.preferences.generation = generation;
    exercise.preferences.counting = settings.countingSelection();
    if (JSON.stringify(exercise.preferences) === JSON.stringify(room.state.exercise?.preferences)) return;
    const issue = generationIssue(generation);
    if (issue) throw new Error(issue);
    sessionStorage.setItem(pendingKey(room.code), JSON.stringify(exercise.preferences));
    sessionStorage.setItem(namespace(room.code) + 'preview', JSON.stringify({ round: room.state.round, exercise: {
      score: generateExercise(generation), preferences: exercise.preferences,
    } }));
  } });
  if (responsePanel === 'counts' && !dig?.isOpen()) focusCounts();
  dialogs.sync();
}
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || event.repeat || main.querySelector('dialog[open]') || responsePanel === 'perform' || performing || feedbackOpen || dig?.isOpen()) return;
  if ((event.target as Element).closest('button, a, input, select, textarea, [role="button"], [contenteditable], .count-popover')) return;
  event.preventDefault(); evaluateAnswer();
});

function showFeedback() {
  performance.cancel('Feedback opened');
  editors.forEach(editor => editor.suspend());
  feedbackOpen = true;
  updateResponseView();
  feedbackSnapshot.focus({ preventScroll: true });
  invitation.announce();
}
function selectResponsePanel(panel: 'counts' | 'perform') {
  feedbackOpen = false;
  if (panel !== responsePanel) {
    performance.cancel('Response panel changed');
    editors.forEach(editor => editor.suspend());
    responsePanel = panel;
    if (panel === 'counts') practiceView.dataset.phase = activity.countingResult ? 'review' : 'input';
    activity.setMode(panel === 'perform' ? 'tap' : 'write');
    persist();
  }
  updateResponseView();
}
function updateResponseView() {
  performance.refreshFeedback();
  updateRecommendations();
  const writing = responsePanel === 'counts' && !feedbackOpen;
  writeResponse.hidden = !writing || performing;
  const showPerformance = responsePanel === 'perform' && !feedbackOpen;
  performance.section.hidden = !showPerformance;
  if (drummer) {
    const stage = showPerformance ? performance.pad : brand;
    if (drummer.parentElement !== stage) { drummer.cancel?.(); stage.prepend(drummer); }
  }
  countPalette.hidden = !writing;
  feedbackSnapshot.hidden = !feedbackOpen;
  erase.disabled = !editors.some(editor => editor.card.classList.contains('active-count-measure')) || !activity.countingPlan.counts.length;
  playArea.classList.toggle('editing-counts', writing && !performing);
  actions.hidden = !writing || performing;
  workspace.setEnabled(true, writing && !performing ? 'writing' : 'performance');
  countsButton.setAttribute('aria-pressed', String(writing)); performButton.setAttribute('aria-pressed', String(showPerformance));
  feedbackButton.setAttribute('aria-pressed', String(feedbackOpen));
  const hideCounts = responsePanel === 'perform' && !preferences.showCounts;
  passage.classList.toggle('counts-hidden', hideCounts);
  passage.classList.toggle('counts-readonly', !writing || performing);
  passageStrip.querySelectorAll<SVGGElement>('g[data-event]').forEach(glyph => {
    glyph.setAttribute('role', writing && !performing && glyph.dataset.entryLabel ? 'button' : 'group'); glyph.setAttribute('tabindex', writing && !performing && glyph.dataset.entryLabel ? '0' : '-1');
    if (writing && !performing && glyph.dataset.entryLabel) { glyph.setAttribute('aria-label', glyph.dataset.entryLabel!); glyph.removeAttribute('aria-haspopup'); glyph.setAttribute('aria-controls', countPalette.id); }
    else { glyph.setAttribute('aria-label', glyph.dataset.musicLabel ?? `${glyph.dataset.kind} ${Number(glyph.dataset.event) + 1}`); glyph.removeAttribute('aria-haspopup'); }
  });
  passageStrip.querySelectorAll<HTMLElement>('.answer-area').forEach(area => { area.hidden = hideCounts; area.inert = performing || !writing; });
  editors.forEach(editor => editor.refresh());
  decoratePerformance(responsePanel === 'perform' && !performing ? performance.record() : null);
  tieNotation?.refresh(); beside?.sync();
}
function decoratePerformance(record: AttemptRecord | null) {
  if (responsePanel === 'perform') practiceView.dataset.phase = performing ? 'input' : record?.status === 'completed' ? 'review' : 'setup';
  if (responsePanel !== 'perform') record = null;
  passage.querySelectorAll('.timing-timeline').forEach(node => node.remove());
  if (record && record.status === 'completed') {
    timingTimelines(record).forEach((data, index) => editors[index]?.card.querySelector('.measure')!.append(renderTimingTimeline(data, Boolean(record.timingOffset), index === 0)));
  }
  passageStrip.querySelectorAll<SVGElement>('g[data-event]').forEach(glyph => { glyph.removeAttribute('data-feedback'); glyph.removeAttribute('aria-describedby'); glyph.querySelector('title')!.textContent = `${glyph.dataset.kind} ${Number(glyph.dataset.event) + 1}`; });
  if (!record || record.status !== 'completed') return;
  const evaluation = evaluateAttempt(record);
  function annotate(measure: number, event: number, feedback: string, text: string, description: string) {
    const glyph = editors[measure]?.card.querySelector<SVGElement>(`g[data-event="${event}"]`);
    if (glyph) { glyph.dataset.feedback = feedback; glyph.setAttribute('aria-describedby', description); glyph.querySelector('title')!.textContent = text; }
  }
  record.plan.notes.forEach((note, index) => {
    const match = evaluation.matches.find(m => m.expected === index);
    const accepted = match?.attackAccepted && ['accepted', 'not-graded', 'unavailable'].includes(match.durationFeedback);
    note.sources.forEach(source => annotate(source.measure, source.event, match?.durationFeedback === 'unavailable' ? 'unavailable' : match ? accepted ? 'matched' : 'overlap' : evaluation.missing.includes(index) ? 'missing' : 'unavailable', match ? `Target-relative attack ${Math.round(match.onsetOffset * 1000)} ms${match.durationFeedback === 'not-graded' ? '; release not graded' : `; duration ${match.durationFeedback}; release ${match.releaseOffset === null ? 'not observed' : Math.round(match.releaseOffset * 1000) + ' ms'}`}` : evaluation.evidenceAvailable ? 'Missing attack' : 'Insufficient evidence for musical assessment', `feedback-note-${index}`));
  });
  record.plan.rests.forEach((rest, index) => {
    const violations = evaluation.restViolations.filter(o => o.rest === index);
    const early = evaluation.restAttacks.some(o => o.rest === index);
    annotate(rest.source.measure, rest.source.event, !evaluation.evidenceAvailable ? 'unavailable' : violations.length ? 'overlap' : 'silent', !evaluation.evidenceAvailable ? 'Insufficient evidence for musical rest assessment; raw intersections retained' : violations.length ? 'Leave more silence in this rest' : record.playStyle === 'tap' ? early ? 'Raw target-relative rest intersection retained; musical timing accepted' : 'No attacks during rest' : 'Silent or within attack/release tolerance', `feedback-rest-${index}`);
  });
}
loadExercise(activity.exercise.score, false, false);
dig?.land();
startPractice();
}
startWithClass(startRhythm);
