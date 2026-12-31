import { slideRestriction, tromboneFingering } from '../domain/fingering.ts';
import { targetChoices } from '../domain/playability.ts';
import type { SpelledPitch } from '../domain/notation.ts';
import { FINGERING_SETTLE_MS, type PromptToken } from '../../../shared/input/fingering-policy.ts';

/** Games settle sooner than Practice, but still leave time to slide past a position. */
export const SLIDE_GAME_SETTLE_MS = 200;
export interface SlideTiming { settleMs: number; matches(position: number): boolean }

/** A continuous selector. Only a new selection can arm the current prompt. */
export class Slide {
  private token?: PromptToken;
  private timer?: ReturnType<typeof setTimeout>;
  private keys = new Map<string, number>();
  position?: number;
  /** When the selection now settling began. A relay turn can finish an answer started in time. */
  attackStart?: number;
  private readonly submit: (position: number, token: PromptToken) => void;
  private readonly paint: (position?: number) => void;
  private readonly timing?: SlideTiming;
  constructor(submit: Slide['submit'], paint: Slide['paint'], timing?: SlideTiming) {
    this.submit = submit; this.paint = paint; this.timing = timing;
  }

  private cancel() { clearTimeout(this.timer); this.timer = this.attackStart = undefined; }
  update(token: PromptToken, locked: boolean) {
    if (locked || token.session !== this.token?.session || token.prompt !== this.token.prompt) this.cancel();
    this.token = locked ? undefined : token;
  }
  /** `fresh` is a new tap or key. Only that can score on contact, so sweeping along the rail never finds an answer. */
  select(position: number, moving = false, fresh = false) {
    if (position === this.position && (!moving || this.timer === undefined)) return;
    this.cancel();
    this.position = position;
    this.paint(position);
    const token = this.token;
    if (!token) return;
    this.attackStart = performance.now();
    const commit = () => {
      this.timer = undefined;
      this.submit(position, token);
      this.attackStart = undefined;
    };
    if (fresh && this.timing?.matches(position)) commit();
    else this.timer = setTimeout(commit, this.timing?.settleMs ?? FINGERING_SETTLE_MS);
  }
  press(key: string, position: number) {
    if (this.keys.has(key)) return;
    this.keys.set(key, position);
    this.select(position, false, true);
  }
  /** Unscored play: a finger is one more thing holding the slide. The newest decides, and lifting it returns to one still held. */
  hold(source: string, position: number) {
    if (this.keys.get(source) === position) return;
    this.keys.delete(source);
    this.keys.set(source, position);
    if (position === this.position) return;
    this.position = position;
    this.paint(position);
  }
  release(key: string) {
    const last = [...this.keys.keys()].at(-1);
    if (!this.keys.delete(key) || key !== last) return;
    // Releasing a newer key exposes the old one visually, without a fresh attack.
    this.cancel();
    this.position = [...this.keys.values()].at(-1);
    this.paint(this.position);
  }
  reset() {
    this.keys.clear(); this.cancel(); this.position = undefined; this.paint();
  }
}

/** Walk up the chosen range, wrapping to the first playable note when needed. */
export function slideWarmUpNotes(pool: readonly SpelledPitch[]) {
  const reason = slideRestriction(pool);
  if (reason) throw Error(reason);
  const notes: SpelledPitch[] = [];
  for (let i = 0; i < 4; i++) {
    const previous = notes.at(-1);
    const choices = targetChoices(pool, { chart: tromboneFingering }, previous);
    const start = previous ? pool.indexOf(previous) + 1 : 0;
    notes.push(choices.find(note => pool.indexOf(note) >= start) ?? choices[0]!);
  }
  return notes;
}
