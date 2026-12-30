import { actionButton, el } from '../../shared/ui/components.ts';
import { buddyForm, buddyName, subscribeBuddy } from '../../shared/theme/buddy.ts';
import { correctionGuide, type CountingFeedbackContext } from './counting-feedback.ts';
import type { PlayStyle } from './play-policy.ts';
import { successfulTake } from './results.ts';
import type { TreatBagState } from './rewards.ts';

/** The next way to play the rhythm the student just got right. */
export type Invitation = 'tap' | 'hold';

/** What the current feedback has earned. Reads existing results; grades nothing. */
export function earnedInvitation(state: TreatBagState, interrupted: boolean, counting: CountingFeedbackContext): Invitation | null {
  const take = state.completed;
  const good = take !== null && successfulTake(take.record, take.assessment);
  if (counting.mode !== 'tap') {
    const { score, pending } = correctionGuide(counting);
    // Nothing new to invite once this rhythm has been played well.
    return score?.percent === 100 && !pending && !good ? 'tap' : null;
  }
  return good && !state.previous && !interrupted && !take.record.microphone && take.record.playStyle === 'tap' ? 'hold' : null;
}

/** Declining lasts for the visit, so the answer lives in memory only. */
export class InvitationPolicy {
  private declined = false;
  private readonly offers: readonly Invitation[];
  constructor(offers: readonly Invitation[]) { this.offers = offers; }
  decline() { this.declined = true; }
  offer(earned: Invitation | null, playStyle: PlayStyle): Invitation | null {
    return !earned || !this.offers.includes(earned) || this.declined || (earned === 'hold' && playStyle === 'hold') ? null : earned;
  }
}

const copy = {
  tap: { title: (name: string) => `${name} ${buddyForm('wants', 'want')} to hear it!`, detail: 'Tap the same rhythm you just counted.', action: 'Now tap it!' },
  hold: { title: (name: string) => `${name} ${buddyForm('wants', 'want')} to hear it again!`, detail: 'This time, hold each note for its full length.', action: 'Try Tap + Hold' },
} as const;

export function createInvitation(options: { offers: readonly Invitation[]; playStyle: () => PlayStyle; accept: (kind: Invitation) => void; declined: () => void }) {
  const policy = new InvitationPolicy(options.offers);
  let kind: Invitation | null = null;
  let score: object | null = null;
  let spoken: Invitation[] = [];
  const node = el('div', 'play-invitation ui-controls');
  node.setAttribute('role', 'group');
  const title = el('strong', 'feedback-headline'); title.id = 'play-invitation-title';
  node.setAttribute('aria-labelledby', title.id);
  const detail = el('span', 'feedback-location');
  const message = el('div', 'feedback-guide'); message.append(title, detail);
  const accept = actionButton('alternative', '', () => { if (kind) options.accept(kind); });
  const decline = actionButton('alternative', 'Not now', () => { policy.decline(); node.remove(); live.textContent = ''; options.declined(); });
  const actions = el('div', 'play-invitation-actions'); actions.append(accept, decline);
  node.append(message, actions);
  // Outside the feedback, which is rebuilt often. Each offer is spoken
  // once per exercise, however often the student returns to Feedback.
  const live = el('p', 'sr-only'); live.setAttribute('role', 'status');
  function label() {
    if (!kind) return;
    title.textContent = copy[kind].title(buddyName());
    detail.textContent = copy[kind].detail;
    accept.textContent = copy[kind].action;
  }
  subscribeBuddy(label);
  return {
    live,
    /** The current offer, or null when there is nothing to ask. */
    sync(earned: Invitation | null, exercise: object) {
      if (exercise !== score) { score = exercise; spoken = []; }
      const next = policy.offer(earned, options.playStyle());
      if (next !== kind) live.textContent = '';
      kind = next;
      label();
      return kind ? node : null;
    },
    announce() {
      if (!kind || spoken.includes(kind)) return;
      spoken.push(kind);
      live.textContent = `${title.textContent} ${detail.textContent}`;
    },
  };
}
