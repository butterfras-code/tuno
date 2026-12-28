/** The one check before anything goes to a class: from the teacher's page, a lesson, a projector demo or the class server. */
import { sending, requireSendable } from '../sharing/sending.ts';
import { classActivities, type ClassActivity } from './activities.ts';
import type { ClassFormat } from './formats.ts';
import { requiredFormats } from './format-needs.ts';

const wholeRanges: readonly ClassFormat[] = ['uncommon-names-1', 'range-collection-1', 'range-collection-2'];
/** Formats of whole ranges that this release sends. The class server tells the teacher's page. */
export const sentFormats = (): ClassFormat[] => wholeRanges.filter((_, i) => [sending.completeKeys, sending.noteChoices, sending.doubles][i]);

/** A class gets a range whole, or the teacher gets a reason and nothing is sent.
 * `server` is what the class server says it passes on. Class servers from before this list took E♯, B♯, C♭ and F♭ out of
 * tuNotes ranges without a word, so nothing goes to them that they would shorten. */
export function requireClassSendable(activity: ClassActivity, settings: unknown, server: readonly string[] = sentFormats()): void {
  requireSendable(settings);
  // Games have always sent these four notes.
  const asked = requiredFormats(settings).filter(name => (wholeRanges as readonly string[]).includes(name) && (name !== 'uncommon-names-1' || classActivities[activity].kind === 'notes'));
  if (!sending.completeKeys && asked.includes('uncommon-names-1')) throw new Error('Ranges with E♯, B♯, C♭ or F♭ can’t be sent to a class right now. Choose another range.');
  if (asked.some(name => !server.includes(name))) throw new Error('Class Mode is updating, so this range can’t be sent right now. Try again in a few minutes, or choose another range.');
}
