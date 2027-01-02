import type { Observed } from '../../shared/audio/attacks/signal.ts';
import { onUnmount } from '../../shared/ui/unmount.ts';
import { buddyName, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { countingScore, correctionGuide, type CountingFeedbackContext } from './counting-feedback.ts';
import { recommendAction, actionButton, button, el } from '../../shared/ui/components.ts';
import { attackWindows, type Assessment } from './assessment.ts';
import { capturedHolds } from './evidence.ts';
import type { AttemptRecord } from './capture.ts';
import { rewardPolicy, type TreatBagState } from './rewards.ts';

export function tempoDescription(difference: number, _a: Assessment) {
  const amount = Math.abs(difference);
  return amount <= rewardPolicy.tempo[0] ? 'On target' : `${amount <= rewardPolicy.tempo[1] ? 'Slightly ' : ''}${difference < 0 ? 'slower' : 'faster'}`.replace(/^./, c => c.toUpperCase());
}
export function steadinessDescription(variation: number, _a: Assessment) {
  return variation <= rewardPolicy.steadiness[0] ? 'Steady' : variation <= rewardPolicy.steadiness[1] ? 'Mostly steady' : 'Uneven';
}
/** Pad input arrived, but no steady alignment with the clicks was found. The cause is unknown. */
export function unalignedTake(record: AttemptRecord, a: Assessment) {
  return record.status === 'completed' && !record.microphone && a.expectedAttacks > 0 && a.capturedAttacks > 0 && a.rhythm === null
    && a.capturedAttacks <= a.policy.maximumCapturedAttacks;
}
/** After two takes that could not be lined up. */
export const lateSound = (action: string) => `Sound can arrive late on some phones and headphones. Choose “${action}” to test it.`;
/** Describe the correction actually used, without regrading or guessing why it was needed. */
export function timingAdjustment(record: AttemptRecord, a: Assessment) {
  if (record.status !== 'completed' || record.microphone || !record.timingOffset || a.rhythm === null || !a.capturedAttacks) return null;
  const shift = capturedHolds(record).find(h => !h.countIn && h.correction)?.correction;
  // Match the scorer's full-credit tolerance at the assessed tempo.
  const beat = a.performedBeat ?? record.plan.pulseSeconds;
  if (!shift || Math.abs(shift) <= attackWindows(beat, a.policy).full) return null;
  return 'Timing adjusted to match the beat.';
}
/** One evidence-backed summary and at most one concrete musical suggestion. */
export function musicalFeedback(record: AttemptRecord, a: Assessment) {
  if (record.status !== 'completed') return {summary:'This attempt was interrupted.', suggestion:'Try again when you’re ready.'};
  const holdStyle = (record.playStyle ?? 'hold') === 'hold';
  const restIssue = a.capturedAttacks>0 || (holdStyle && a.restIntrusions.length>0);
  if (!a.expectedAttacks) return {summary:restIssue ? 'There was input during this rest exercise.' : 'You left the rests silent.', suggestion:restIssue ? 'Leave silence in the rests.' : null};
  const action = record.microphone ? 'clap' : 'tap';
  const hint = record.microphone ? 'Try clapping once when each note starts.' : 'Try tapping once when each note starts.';
  if (!a.capturedAttacks) return {summary:`No ${action}s recorded.`, suggestion:hint};
  if (unalignedTake(record, a)) return {
    summary: `We couldn’t line up your ${holdStyle ? 'notes' : 'taps'} with the sound.`,
    suggestion: 'Listen to the count-in. Try again with that beat.',
  };
  if (a.rhythm === null) return {summary:'We couldn’t clearly assess this attempt.',suggestion:`Try again with one ${action} for each note.`};
  if (!a.matchedNotes) return {summary:`No ${action}s matched the written notes.`,suggestion:hint};
  const rhythmStrong = a.rhythm >= rewardPolicy.rhythm[0];
  const tempoStrong = a.tempo && Math.abs(a.tempo.differencePercent) <= rewardPolicy.tempo[0];
  const steady = a.tempo && a.steadiness !== null && a.steadiness <= rewardPolicy.steadiness[0];
  const uneven = a.tempo && a.steadiness !== null && a.steadiness > rewardPolicy.steadiness[1];
  const success = tempoStrong && uneven ? 'You matched the tempo!'
    : rhythmStrong ? a.basis === 'target' ? 'You matched the written notes!' : 'You kept the rhythm!'
    : steady ? 'Your beat was steady!'
    : tempoStrong ? 'You matched the tempo!'
    : holdStyle && a.hold !== null && a.hold >= rewardPolicy.hold[0] ? 'You got the note lengths!'
    : null;
  const lastMatched = Math.max(-1, ...a.matches.map(m => m.expected));
  if (a.tempo && a.tempo.differencePercent < -rewardPolicy.tempo[0] && lastMatched < a.expectedAttacks - 1 && (a.missing ?? 0) > 0)
    return { summary: success ?? 'You fell behind the beat.', suggestion: 'Try a slower tempo.' };
  const poorHolds = holdStyle && a.hold !== null ? a.matches.filter(m=>m.holdCredit !== null && m.holdCredit < .8) : [];
  let suggestion: string | null = null;
  const restAttack = a.restIntrusions.some(r=>r.attack);
  const sustainedRestIssue = holdStyle && (a.restIntrusions.some(r=>r.credit<.5) || a.restIntrusions.length>=2);
  if (restAttack || sustainedRestIssue) suggestion='Leave a little more silence in the rests.';
  else if (poorHolds.length>=2 || poorHolds.some(m=>m.holdCredit!<.4)) suggestion=poorHolds.some(m=>m.duration?.elapsed === null) ? 'Release when the note ends.' : poorHolds.some(m=>m.duration && m.duration.elapsed!>m.duration.maximum) ? 'Release when the note ends.' : 'Try holding the longer notes a little more.';
  else if (uneven) suggestion='Now keep the beat steady.';
  else if ((a.missing ?? 0)+(a.extra ?? 0)>0 || a.rhythm<85) suggestion=hint;
  else if (a.tempo && Math.abs(a.tempo.differencePercent)>rewardPolicy.tempo[0])
    suggestion = a.tempo.differencePercent < 0 ? 'Now try it a little faster.' : 'Now try it a little slower.';
  const summary = success ?? (a.basis === 'target' ? 'We checked a few notes.' : 'Let’s try that rhythm again.');
  return {summary,suggestion};
}
// Follow the existing musical advice. An ungraded take cannot recommend advancing.
export function successfulTake(record: AttemptRecord, assessment: Assessment) {
  return record.status === 'completed' && assessment.basis !== 'unavailable'
    && assessment.rhythm !== null && !musicalFeedback(record, assessment).suggestion;
}
/** The same assessment snapshot as the review, in words. */
export function assessmentLines(record: AttemptRecord, assessment: Assessment, rewards: NonNullable<TreatBagState['completed']>['rewards']) {
  const mode = record.microphone ? 'Mic Beta' : (record.playStyle ?? 'hold') === 'hold' ? 'Tap + Hold' : 'Tap';
  const metrics = el('ul', 'treat-assessment');
  const lengthReason = rewards.categories.find(c => c.metric === 'hold')?.reason;
  metrics.append(el('li', '', `Rhythm accuracy: ${assessment.rhythm === null || !assessment.capturedAttacks ? 'Unavailable' : `${Math.round(assessment.rhythm)}%`} · ${assessment.basis === 'performed' ? 'performed tempo' : assessment.basis === 'target' ? 'target tempo' : 'not enough evidence'}`));
  metrics.append(el('li', '', (record.playStyle ?? 'hold') === 'tap' ? `Note lengths: Not assessed in ${mode}` : assessment.hold === null ? `Note lengths: ${lengthReason ?? 'Not enough evidence'}` : `Note lengths: ${Math.round(assessment.hold)}%`));
  metrics.append(el('li', '', assessment.tempo ? `Tempo: ${Math.round(assessment.tempo.bpm)} BPM · target ${assessment.targetBpm} · ${tempoDescription(assessment.tempo.differencePercent, assessment)}` : 'Tempo: Not enough evidence'));
  metrics.append(el('li', '', assessment.steadiness === null || !assessment.tempo ? 'Steady beat: Not enough evidence' : `Steady beat: ${steadinessDescription(assessment.steadiness, assessment)} · ${Math.round(assessment.steadiness)}% typical variation`));
  const adjustment = timingAdjustment(record, assessment);
  if (adjustment) metrics.append(el('li', 'timing-adjustment', adjustment));
  if (record.microphone) for (const line of micLines(record, record.microphone)) metrics.append(el('li', 'mic-heard', line));
  return metrics;
}
/** What the microphone made of the take, short enough to read or send as a picture. */
function micLines(record: AttemptRecord, mic: NonNullable<AttemptRecord['microphone']>) {
  const delay = mic.clicks?.delay ?? 0;
  const percent = (part = 0) => `${Math.round(part * 100)}%`;
  const say = (sounds: readonly Observed[], late = 0) => sounds.map(x =>
    `${((x.time - late) / record.plan.pulseSeconds + 1).toFixed(2)} (${percent(x.level)}, ${percent(Math.max(x.clickMatch ?? 0, x.correlation ?? 0))})`).join(' · ');
  const skipped = mic.candidates.filter(x => x.suppressed && x.time - delay >= 0);
  return [
    ...(mic.clicks ? [delay ? `Mic: ${mic.clicks.heard ? `heard ${mic.clicks.heard} of ${mic.clicks.played} clicks` : 'the clicks are very quiet'}, ${Math.round(delay * 1000)} ms late. That delay is taken off your timing.`
      : `Mic: did not hear the ${mic.clicks.played} clicks clearly.`] : []),
    `Claps by beat (loudness, like a click): ${say(mic.detected) || 'none'}`,
    ...(skipped.length ? [`Left out, too close to a clap: ${say(skipped, delay)}`] : []),
  ];
}
export function createResults(record: AttemptRecord, assessment: Assessment, retry: () => void, next: () => void, nextIssue: string | null) {
  const panel = el('section', 'performance-results'); panel.setAttribute('aria-labelledby', 'performance-results-heading');
  const heading = el('h2', 'sr-only', record.status === 'completed' ? 'Performance results' : 'Interrupted attempt'); heading.id = 'performance-results-heading'; heading.tabIndex = -1;
  panel.append(heading);
  if (record.status === 'interrupted') panel.append(el('p', '', `${record.reason}. This attempt is not graded. Try again when ready.`));
  const actions = el('div', 'result-actions ui-controls');
  const success = successfulTake(record, assessment);
  const nextButton = success ? actionButton('cta', 'Next exercise', next) : button('Next exercise', next);
  const again = actionButton('cta', 'Try again', retry);
  actions.append(again, nextButton); panel.append(actions);
  const issue = el('p', 'note', nextIssue ?? ''); issue.hidden = !nextIssue; panel.append(issue);
  function sync(message: string | null) {
    nextButton.disabled = Boolean(message);
    if (success) recommendAction(nextButton, !message);
    recommendAction(again, !success || !!message);
    issue.textContent = message ?? '';
    issue.hidden = !message;
  }
  sync(nextIssue);
  return { panel, heading, sync };
}

/** A single accessible text rating; the five reusable SVG slots are decorative. */
export function boneIcon(earned: boolean) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 20'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `bone-slot${earned ? ' earned' : ''}`);
  svg.innerHTML = '<path d="M8 6C7 1 1 1 1 5c0 2 1 3 3 5-2 2-3 3-3 5 0 4 6 4 7-1h16c1 5 7 5 7 1 0-2-1-3-3-5 2-2 3-3 3-5 0-4-6-4-7 1Z"/>';
  return svg;
}
export const rewardLabels = {
  rhythm: 'Rhythm accuracy', hold: 'Note lengths', tempo: 'Tempo', steadiness: 'Steady beat',
} as const;

export function renderTreatBag(host: HTMLElement, state: TreatBagState, interrupted = false, counting?: CountingFeedbackContext, repeatedUnaligned = false) {
  host.dataset.scored = String(counting && counting.mode !== 'tap' ? Boolean(counting.result) : Boolean(state.completed));
  const wasOpen = host.querySelector<HTMLDetailsElement>('.treat-details')?.open ?? false;
  const heading = el('h2', 'sr-only', 'Feedback'); heading.id = 'feedback-snapshot-title';
  const list = el('ul', 'treat-ratings');
  const details = el('details', 'treat-details'); details.open = wasOpen;
  details.append(el('summary', '', 'See details'));
  host.replaceChildren(heading, list, details);
  if (counting && counting.mode !== 'tap') {
    const { score, problems, first, pending, headline, hint } = correctionGuide(counting);
    const item = el('li', 'counting-rating');
    item.dataset.metric = 'counting';
    item.dataset.bones = score?.bones == null ? '' : String(score.bones);
    const message = el('div', 'feedback-guide');
    message.append(el('strong','feedback-headline',headline));
    if (hint) message.append(el('span','feedback-location',hint));
    const action = first ? actionButton('cta', 'Edit Counts', () => counting.navigate(first.id))
      : !score || pending ? actionButton('cta', score ? 'Check Again' : 'Check counts', counting.check)
      : actionButton('cta', 'Next exercise', counting.next);
    item.classList.add('ui-controls');
    action.classList.add('feedback-action');
    if (score?.percent === 100 && !pending && !counting.nextIssue) action.setAttribute('aria-keyshortcuts', 'Enter');
    if (score && !pending && !first && counting.nextIssue) {
      action.disabled = true;
      message.append(el('span','feedback-location',counting.nextIssue));
    }
    const totals = el('span', 'counting-totals');
    if (score && score.percent !== null) {
      const label = el('span','',score.correct + ' of ' + score.total + ' correct');
      totals.append(label, el('strong','', ' ' + Math.round(score.percent) + '%'));
      const progress = el('progress','score-progress');
      progress.max = score.total;
      progress.value = score.correct;
      progress.setAttribute('aria-label','Counting points');
      totals.append(progress);
    } else totals.textContent = score ? 'Not applicable' : 'Not yet checked';
    item.append(message, action, totals);
    if (score?.bones != null) {
      const reward = el('span','counting-reward');
      const bones = el('span','bone-slots counting-bones');
      bones.setAttribute('aria-hidden','true');
      for (let i = 0; i < 5; i++) bones.append(boneIcon(i < score.bones));
      reward.append(bones, el('span','', score.bones + (score.bones === 1 ? ' treat earned' : ' treats earned')));
      item.append(reward);
    }
    list.append(item);
    const status = el('p', 'counting-confirmation', pending ? 'Last score shown. Edits awaiting Check Again.' : '');
    status.hidden = !pending;
    host.insertBefore(status, details);
    details.append(el('p','','Each count, rest marking and connection is checked separately.'));
    if (state.completed) {
      const rhythm = state.completed.rewards.categories.some(c => c.metric === 'rhythm' && c.bones !== null) ? state.completed.assessment.rhythm : null;
      details.append(el('p','other-result', 'Last performance · Rhythm ' + (rhythm === null ? 'unavailable' : Math.round(rhythm) + '%')));
    }
    for (const problem of problems) {
      const id = problem.item.countIds[0];
      if (!id) continue;
      const count = counting.plan.counts.find(c => c.id === id)!;
      const link = button(`${count.label.split(', offset')[0]} · ${problem.message}`, () => counting.navigate(id));
      link.classList.add('counting-problem-link'); details.append(link);
    }
    if (!problems.length) details.append(el('p', '', score ? 'No unresolved counting problems.' : 'Count symbols, rest markings and connected counts are checked independently.'));
    if (counting.result) {
      const diagnostic = el('details', 'counting-diagnostics'); diagnostic.append(el('summary', '', 'Technical counting evidence'));
      diagnostic.append(el('pre', '', JSON.stringify(counting.result, null, 2))); details.append(diagnostic);
    }
  }
  if (counting?.mode === 'write') return;
  if (counting?.result && counting.mode === 'tap') {
    const previous = countingScore(counting.result, counting.plan);
    if (previous.total) details.append(el('p','other-result', 'Last checked counts · ' + previous.correct + ' of ' + previous.total + ' correct'));
  }
  if (!state.completed) {
    const prompt = el('p', 'treat-prompt', 'This attempt was interrupted. Try again in Perform.');
    if (!interrupted) {
      const message = el('span');
      prompt.replaceChildren(message);
      const refresh = () => { message.textContent = `Play the rhythm in Perform to earn treats for ${buddyName()}.`; };
      refresh();
      onUnmount(prompt, subscribeBuddy(refresh));
    }
    host.insertBefore(prompt, details);
    if (counting?.showPerformance) {
      const action = interrupted ? actionButton('cta', 'Try again', counting.retryPerformance)
        : actionButton('cta', 'Go to pad', counting.showPerformance);
      action.classList.add('feedback-action');
      prompt.classList.add('ui-controls');
      prompt.append(' ', action);
    }
    return;
  }
  const { record, assessment, rewards } = state.completed;
  // A measured zero earns the existing lowest tier. A null tier has no card or announcement.
  for (const {metric, bones} of rewards.categories) {
    if (bones === null) continue;
    const label = rewardLabels[metric];
    const item = el('li');
    item.dataset.metric = metric;
    item.dataset.bones = String(bones);
    item.append(el('span', 'sr-only', `${label}: ${bones} out of 5 bones`));
    // Rhythm accuracy is spelled out directly above the reward strip.
    const name = el('span', 'treat-label', metric === 'rhythm' ? 'Rhythm' : label);
    const compact = el('span', 'bone-count');
    compact.append(String(bones), boneIcon(true));
    const rating = el('span', 'bone-slots');
    for (let i = 0; i < 5; i++) rating.append(boneIcon(i < bones));
    for (const node of [name, compact, rating]) node.setAttribute('aria-hidden','true');
    item.append(name, compact, rating);
    list.append(item);
  }
  list.hidden = !list.childElementCount;
  list.setAttribute('aria-label','Treats earned by skill');
  host.dataset.exerciseId = record.exercise.id;
  const mode = record.microphone ? 'Mic Beta' : (record.playStyle ?? 'hold') === 'hold' ? 'Tap + Hold' : 'Tap';
  details.append(el('p', 'treat-attempt', `${state.previous ? 'Previous completed attempt' : 'Completed attempt'} · ${mode}`));
  const feedback = musicalFeedback(record, assessment);
  const guide = el('div','performance-guide');
  const message = el('div','feedback-guide');
  if (record.microphone) message.append(el('span', 'feedback-location', record.microphone.clickLike
    ? 'Mic Beta · Possible metronome bleed. Try headphones.'
    : record.microphone.clicks?.delay ? 'Mic Beta' : 'Mic Beta · Timing includes device delay'));
  if (state.previous) message.append(el('span','feedback-location','Previous completed attempt'));
  const summary = el('strong','feedback-headline result-summary',feedback.summary);
  const offerTimingCheck = counting?.checkTiming && !state.previous && !interrupted && unalignedTake(record, assessment);
  const suggestion = offerTimingCheck && repeatedUnaligned ? lateSound('Check timing') : feedback.suggestion;
  const step = suggestion && el('span','result-suggestion',suggestion);
  if (step && !assessment.capturedAttacks && assessment.expectedAttacks) {
    step.classList.add('feedback-headline');
    summary.className = 'feedback-location result-summary';
    message.append(step,summary);
  } else {
    message.append(summary);
    if (step) message.append(step);
  }
  guide.append(message);
  if (assessment.tempo && Math.abs(assessment.tempo.differencePercent) > rewardPolicy.tempo[0]) {
    const comparison = el('div','tempo-comparison');
    comparison.append(el('span','','Your tempo'), el('strong','', Math.round(assessment.tempo.bpm) + ' BPM'),
      el('span','','Goal'), el('strong','', assessment.targetBpm + ' BPM'));
    message.append(comparison);
  }
  if (assessment.rhythm !== null && rewards.categories.some(c => c.metric === 'rhythm' && c.bones !== null)) {
    const grade = el('span','rhythm-grade','Rhythm accuracy ' + Math.round(assessment.rhythm) + '%');
    const progress = el('progress','score-progress');
    progress.max = 100;
    progress.value = assessment.rhythm;
    progress.setAttribute('aria-label','Rhythm accuracy');
    grade.append(progress);
    guide.append(grade);
  }
  if (counting) {
    guide.classList.add('ui-controls');
    const advance = !state.previous && !interrupted && !counting.nextIssue && successfulTake(record, assessment);
    const retry = actionButton(advance ? 'alternative' : 'cta', 'Try again', counting.retryPerformance);
    retry.classList.add('feedback-action');
    guide.append(retry);
    if (offerTimingCheck && counting.checkTiming) {
      const check = actionButton('alternative', 'Check timing', counting.checkTiming);
      check.classList.add('feedback-action', 'timing-check');
      guide.append(check);
    }
  }
  host.insertBefore(guide,list);
  const metrics = assessmentLines(record, assessment, rewards);
  details.append(metrics);
}
