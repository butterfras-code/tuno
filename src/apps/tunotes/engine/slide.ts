import { FINGERING_SETTLE_MS, type PromptToken } from '../../../shared/input/fingering-policy.ts';

/** A continuous selector. Only a new selection can arm the current prompt. */
export class Slide {
  private token?: PromptToken;
  private timer?: ReturnType<typeof setTimeout>;
  private keys = new Map<string, number>();
  position?: number;
  private readonly submit: (position: number, token: PromptToken) => void;
  private readonly paint: (position?: number) => void;
  constructor(submit: Slide['submit'], paint: Slide['paint']) { this.submit = submit; this.paint = paint; }

  private cancel() { clearTimeout(this.timer); this.timer = undefined; }
  update(token: PromptToken, locked: boolean) {
    if (locked || token.session !== this.token?.session || token.prompt !== this.token.prompt) this.cancel();
    this.token = locked ? undefined : token;
  }
  select(position: number, moving = false) {
    if (position === this.position && (!moving || this.timer === undefined)) return;
    this.cancel();
    this.position = position;
    this.paint(position);
    const token = this.token;
    if (!token) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.submit(position, token);
    }, FINGERING_SETTLE_MS);
  }
  press(key: string, position: number) {
    if (this.keys.has(key)) return;
    this.keys.set(key, position);
    this.select(position);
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
