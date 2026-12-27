import { parseFingering, fingerPositions, canonicalFingering, isOpenFingering, OPEN_FINGERING, type FingeringCode } from './fingering-code.ts';
export interface PromptToken { readonly session: number; readonly prompt: number }

export const FINGERING_SETTLE_MS = 350;
export interface FingeringTiming {
  matches: (code: FingeringCode) => boolean;
  isPartial?: (code: FingeringCode) => boolean;
  settleMs: number;
  boundFromFirstPress?: boolean;
}
/** How the hand came to be open while an open note is showing: it let go of the previous answer,
 * it pressed something else and let go, or it had already let go when the note appeared. */
export type OpenHand = 'released' | 'touched' | 'resting';
/** Milliseconds the hand must stay open from now to answer Open. Undefined leaves only the immediate release of a held answer. */
export type OpenWait = (hand: OpenHand) => number | undefined;
/** A caller may score matching chords on contact while partial chords settle. */
export class FingeringPolicy {
  private token?: PromptToken;
  private locked = true;
  private timer?: ReturnType<typeof setTimeout>;
  private code = OPEN_FINGERING;
  private submitted?: PromptToken;
  private primaryOpen = false;
  /** The last note answered with fingers down. Leaving, pausing or switching input forgets it. */
  private answered?: PromptToken;
  private releaseOpen = false;
  private submit: (code: FingeringCode, token: PromptToken) => void;
  private timing?: FingeringTiming;
  private openWait?: OpenWait;
  attackStart?: number;
  private formingChord?: { incompatible?: FingeringCode };
  constructor(submit: (code: FingeringCode, token: PromptToken) => void, timing?: FingeringTiming, openWait?: OpenWait) {
    this.submit = submit; this.timing = timing; this.openWait = openWait;
  }
  private clearTimer() { clearTimeout(this.timer); this.timer = undefined; }
  cancel() { this.attackStart = undefined; this.formingChord = undefined; this.clearTimer(); this.submitted = this.answered = undefined; this.releaseOpen = false; }
  /** Let an open hand answer an open note. Any press, lock or interruption clears the timer. */
  private awaitOpen(hand: OpenHand) {
    const wait = this.openWait?.(hand), token = this.token!;
    if (wait === undefined) return false;
    this.timer = setTimeout(() => {
      this.timer = this.answered = undefined;
      this.submit(OPEN_FINGERING, token);
    }, Math.max(FINGERING_SETTLE_MS, wait));
    return true;
  }
  update(token: PromptToken, locked: boolean, primaryOpen = false, overlap = false) {
    const changed = token.session !== this.token?.session || token.prompt !== this.token?.prompt;
    if (locked || changed && (!overlap || this.timing?.isPartial)) { this.attackStart = undefined; this.clearTimer(); this.formingChord = undefined; }
    if (changed) {
      // Only a still-held answer to the immediately preceding card can release
      // into open. Updating a card never submits by itself.
      this.releaseOpen = !locked && primaryOpen && !isOpenFingering(this.code)
        && this.submitted?.session === token.session && this.submitted.prompt + 1 === token.prompt;
      this.submitted = undefined;
    }
    if (locked || !primaryOpen) this.releaseOpen = false;
    this.token = token; this.locked = locked; this.primaryOpen = primaryOpen;
    if (!locked && primaryOpen && !this.timer && isOpenFingering(this.code)
      && this.answered?.session === token.session && this.answered.prompt + 1 === token.prompt) this.awaitOpen('resting');
  }
  change(code: FingeringCode, intentional = true) {
    code = canonicalFingering(code);
    if (code === this.code && intentional) return;
    const next = parseFingering(code), previous = parseFingering(this.code);
    const addedFinger = fingerPositions.some(name => next.fingers[name].some(id => !previous.fingers[name].includes(id)));
    const previousCode = this.code;
    this.code = code; this.clearTimer();
    if (!intentional) this.answered = undefined;
    if (!intentional || addedFinger) { this.submitted = undefined; this.releaseOpen = false; }
    const releasedOpen = this.releaseOpen && isOpenFingering(code);
    if (isOpenFingering(code)) { this.releaseOpen = false; this.submitted = undefined; }
    if (!intentional || this.locked || !this.token) { this.attackStart = undefined; this.formingChord = undefined; return; }
    if (isOpenFingering(code) && this.primaryOpen && this.awaitOpen(releasedOpen ? 'released' : 'touched')) return;
    if (this.timing?.boundFromFirstPress && addedFinger) this.attackStart ??= performance.now();
    if (isOpenFingering(code) && !releasedOpen) {
      const unfinished = this.formingChord;
      this.formingChord = undefined;
      const answer = this.timing?.isPartial ? unfinished?.incompatible : previousCode;
      if (unfinished && answer) this.submit(answer, this.token);
      this.attackStart = undefined;
      return;
    }
    const matches = this.timing?.matches(code);
    if (this.timing && addedFinger && !matches) {
      this.formingChord ??= {};
      // Lifting fingers can expose a partial shape. Keep the last incompatible
      // attack for feedback if the player abandons the entire shape.
      if (this.timing.isPartial && !this.timing.isPartial(code)) this.formingChord.incompatible = code;
    }
    const token = this.token;
    const commit = () => {
      this.formingChord = undefined;
      this.timer = undefined;
      this.submitted = this.answered = isOpenFingering(code) ? undefined : token;
      this.submit(code, token);
      this.attackStart = undefined;
    };
    // An incompatible chord can pass through a valid alternate as it comes
    // apart. Only that ambiguous lift needs to settle before it scores.
    if (matches && (addedFinger || !this.formingChord?.incompatible)) commit();
    else {
      const elapsed = this.attackStart === undefined ? 0 : performance.now() - this.attackStart;
      this.timer = setTimeout(commit, Math.max(0, (this.timing?.settleMs ?? FINGERING_SETTLE_MS) - elapsed));
    }
  }
  open() {
    this.cancel();
    if (!this.locked && this.token) this.submit(OPEN_FINGERING, this.token);
  }
}
