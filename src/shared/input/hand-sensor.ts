import { dist, readHand, withoutStray, type HandReading, type Side, type XY } from './hand-reading.ts';

/** A palm reports a much wider touch than a fingertip, on phones that report width at all. */
export const PALM_PX = 90;
/** A hand this settled keeps its valves. Later touches are a palm or a bounce. */
export const STEADY_MS = 350;
const EXTRA_LIFTED_MS = 250, SLOW_MS = 1300, SAME_SPOT_PX = 30;

export interface Touch { p: XY; at: number; palm?: boolean; ignored?: boolean; label?: number }
export interface Tapped { p: XY; label?: number }
export type Trouble = '' | 'extra' | 'cancelled' | 'palm' | 'turned';
export interface Captured { items: readonly (Touch | Tapped)[]; points: XY[]; hand: HandReading; since: number; inOrder: boolean }
export interface RestedHand { /** In chart order. */ points: XY[]; hand: HandReading; how: 'rested' | 'tapped'; interrupted: boolean }

/**
 * Collects a resting hand. Fingers may land together, in twos, or as single taps. Nothing is final until every
 * finger lifts, and nothing here is a mistake: extra fingers, palms and a phone that takes over all leave a next step.
 */
export class HandSensor {
  readonly touches = new Map<number, Touch>();
  tapped: Tapped[] = [];
  captured?: Captured;
  trouble: Trouble = '';
  /** The same few fingers have been down a while without the rest. */
  slow = false;
  private most = 0; private liftedAt = -Infinity;
  private extraTimer?: ReturnType<typeof setTimeout>; private slowTimer?: ReturnType<typeof setTimeout>;
  private readonly options: {
    need: number; usual: Side; thumb?: number; /** Fingers on a fingerboard. */ strings?: boolean;
    size: () => { width: number; height: number };
    changed: () => void; rested: (hand: RestedHand) => void;
  };
  constructor(options: HandSensor['options']) { this.options = options; }

  get live() { return [...this.touches.values()].filter(touch => !touch.palm && !touch.ignored); }
  /** Which finger a single tap places next, by chart index. */
  get next() { return this.free()[0]; }

  reset(trouble: Trouble = '') {
    clearTimeout(this.extraTimer); clearTimeout(this.slowTimer);
    this.touches.clear(); this.tapped = []; this.captured = undefined; this.trouble = trouble; this.slow = false; this.most = 0;
  }
  down(id: number, p: XY, palm = false) {
    const { need, changed } = this.options, touch: Touch = { p, at: performance.now(), palm };
    if (palm) { this.touches.set(id, touch); if (!this.captured) this.trouble = 'palm'; return changed(); }
    if (this.captured) {
      const now = performance.now();
      if (this.whole() ? now - this.captured.since > STEADY_MS : now - this.liftedAt < EXTRA_LIFTED_MS || this.live.length + 1 < need) touch.ignored = true;
    }
    if (!this.live.length) this.most = 0;
    this.touches.set(id, touch);
    if (!touch.ignored) {
      const same = this.tapped.find(spot => dist(spot.p, p) < SAME_SPOT_PX);
      if (same) { this.tapped = this.tapped.filter(spot => spot !== same); touch.label = same.label; }
    }
    this.most = Math.max(this.most, this.live.length);
    if (this.trouble !== 'palm') this.trouble = '';
    this.weigh(true);
  }
  move(id: number, p: XY, palm = false) {
    const touch = this.touches.get(id);
    if (!touch) return;
    touch.p = p;
    if (palm && !touch.palm && !this.captured) { touch.palm = true; this.trouble = 'palm'; return this.weigh(); }
    // Follow the hand until its first finger lifts.
    if (this.captured && this.whole()) this.capture(this.captured.since);
    this.options.changed();
  }
  up(id: number, cancelled = false) {
    const touch = this.touches.get(id);
    if (!touch) return;
    const { need, changed } = this.options;
    this.touches.delete(id);
    if (touch.palm || touch.ignored) return !this.live.length && this.captured ? this.rest(cancelled) : changed();
    const left = this.live.length;
    this.liftedAt = performance.now();
    if (this.captured) {
      if (!left) return this.rest(cancelled);
      if (cancelled) this.trouble = 'cancelled';
      return changed();
    }
    if (this.trouble === 'extra') {
      clearTimeout(this.extraTimer);
      if (left === need) this.extraTimer = setTimeout(() => { if (this.live.length === need) { this.capture(); changed(); } }, EXTRA_LIFTED_MS);
      return changed();
    }
    if (cancelled) { this.trouble = 'cancelled'; if (performance.now() - touch.at < 80) return changed(); }
    // Single taps follow the numbers on screen. A partly rested hand has no known order yet.
    const inOrder = this.most === 1 && !cancelled && this.tapped.every(spot => spot.label !== undefined);
    this.tapped.push({ p: touch.p, label: touch.label ?? (inOrder ? this.free()[0] : undefined) });
    if (!inOrder) for (const spot of this.tapped) spot.label = undefined;
    this.weigh();
  }

  private free() { return Array.from({ length: this.options.need }, (_, i) => i).filter(i => !this.tapped.some(spot => spot.label === i)); }
  /** Every captured finger is still down. */
  private whole() { const down = [...this.touches.values()]; return !!this.captured?.items.every(item => !('at' in item) || down.includes(item)); }
  private weigh(landed = false): void {
    const live = this.live, { need, changed } = this.options;
    if (live.length > need) {
      this.tapped = []; clearTimeout(this.extraTimer);
      const keep = withoutStray(live.map(touch => touch.p), need);
      if (keep) { live.forEach((touch, i) => { if (!keep.includes(i)) touch.ignored = true; }); return this.weigh(true); }
      this.captured = undefined; this.trouble = 'extra';
    } else if (live.length && landed) {
      // The newest fingers win over earlier taps.
      while (this.tapped.length + live.length > need) this.tapped.shift();
      if (this.tapped.length + live.length === need) this.capture(); else if (!this.touchIgnored()) this.captured = undefined;
    }
    clearTimeout(this.slowTimer); this.slow = false;
    if (live.length && !this.captured) this.slowTimer = setTimeout(() => { this.slow = true; changed(); }, SLOW_MS);
    changed();
  }
  private touchIgnored() { return [...this.touches.values()].at(-1)?.ignored; }
  private capture(since = performance.now()) {
    const { need, size, usual, thumb, strings } = this.options, live = this.live;
    const items = [...this.tapped, ...live], points = items.map(item => ({ ...item.p }));
    const hand = readHand(points, size(), usual, thumb, strings), labels = items.map(item => item.label);
    const inOrder = this.most === 1 && live.length === 1 && this.tapped.every(spot => spot.label !== undefined);
    if (inOrder) {
      const open = labels.indexOf(undefined);
      if (open >= 0) labels[open] = this.free()[0];
      hand.order = Array.from({ length: need }, (_, i) => labels.indexOf(i)); hand.flat = false;
      const a = points[hand.order[0]!]!, b = points[hand.order[need - (thumb === undefined ? 1 : 2)]!]!;
      if (!strings) hand.hand = (b.x - a.x) * -hand.f.y + (b.y - a.y) * hand.f.x >= 0 ? 'right' : 'left';
    }
    this.captured = { items, points, hand, since, inOrder };
    this.trouble = '';
  }
  private rest(interrupted: boolean) {
    const { points, hand, inOrder } = this.captured!;
    this.reset();
    this.options.rested({ points: hand.order.map(i => points[i]!), hand, how: inOrder ? 'tapped' : 'rested', interrupted });
  }
}
