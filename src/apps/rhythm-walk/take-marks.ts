import type { AttemptRecord } from './capture.ts';
import { evaluateAttempt } from './evaluation.ts';
import { renderTimingTimeline, timingTimelines } from './timeline.ts';

/** Show a finished take on its own music: timing lines under each measure, and how each note and rest went.
 * The cards must be freshly drawn or already cleared. */
export function markTake(record: AttemptRecord, cards: readonly HTMLElement[]) {
  if (record.status !== 'completed') return;
  timingTimelines(record).forEach((data, index) => cards[index]?.querySelector('.measure')!.append(renderTimingTimeline(data, Boolean(record.timingOffset), index === 0)));
  const evaluation = evaluateAttempt(record);
  function annotate(measure: number, event: number, feedback: string, text: string, description: string) {
    const glyph = cards[measure]?.querySelector<SVGElement>(`g[data-event="${event}"]`);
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
