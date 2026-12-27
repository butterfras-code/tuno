import { scheduleClick } from '../../../shared/audio/click.ts';
import { activityClickSettings } from '../../../shared/audio/click-preferences.ts';
import { minAutoBpm } from '../engine/auto-every.ts';

const openingLeadMs = 100;
const lateLimitMs = 100;
// A blocked resume() can stay pending forever. Allow up to one slowest pulse.
const activationLimitMs = 60_000 / minAutoBpm;

/** The injected Practice clock stays still between stop and the next count-in. */
export class AutoEveryClock {
  private context?: AudioContext;
  private activatingUntil = 0;
  private visualOnly = false;
  private base = 0;
  private origin?: number;
  private audible = false;
  private next = 0;
  private readonly clicks = new Set<ReturnType<typeof scheduleClick>>();

  // Request activation in the user gesture, before storage, intro or layout.
  enable() {
    this.visualOnly = false;
    if (!window.AudioContext) return;
    try {
      if (!this.context || this.context.state === 'closed') this.context = new AudioContext();
      const deadline = performance.now() + activationLimitMs;
      this.activatingUntil = deadline;
      void this.context.resume().catch(() => {
        if (this.activatingUntil === deadline) this.activatingUntil = 0;
      });
    } catch {
      this.activatingUntil = 0;
    }
  }

  private source() { return this.audible ? this.context!.currentTime * 1000 : performance.now(); }
  private held?: number;
  /** Freeze between pulses while a singer takes a reference pitch. */
  listen(pulseMs: number) {
    if (this.held !== undefined) return;
    this.held = this.elapsed();
    this.cancel();
    this.next = Math.max(0, Math.ceil(this.held / pulseMs));
  }
  resumeListeningClock() {
    if (this.held !== undefined && this.origin !== undefined) this.origin = this.source() - this.held;
    this.held = undefined;
  }
  private elapsed() { return this.held ?? (this.origin === undefined ? 0 : this.source() - this.origin); }
  readonly now = () => this.base + Math.max(0, this.elapsed());
  get ready() { return this.origin !== undefined && this.elapsed() >= 0; }
  get interrupted() { return this.audible && this.context?.state !== 'running'; }

  private cancel() {
    for (const click of this.clicks) click.stop();
    this.clicks.clear();
  }
  stop() {
    this.base = this.now();
    this.held = undefined;
    this.visualOnly = false;
    this.origin = undefined;
    this.audible = false;
    this.next = 0;
    this.cancel();
  }
  dispose() {
    this.stop();
    if (this.context) void this.context.close();
  }

  /** Called after the start/resume render, before refreshing notation on each tick. */
  tick(beats: number, pulseMs: number, sound: boolean) {
    if (this.held !== undefined) return;
    const context = this.context;
    const running = sound && !this.visualOnly && context?.state === 'running';
    if (this.origin === undefined) {
      if (sound && !running && performance.now() < this.activatingUntil) return;
      // Late activation cannot start a partial count-in after visual fallback.
      this.visualOnly = sound && !running;
      this.audible = running;
      this.origin = this.source() + (running ? openingLeadMs : 0);
    } else if (this.audible !== running) {
      // A live sound toggle keeps the current phase and joins on the next pulse.
      const elapsed = this.elapsed();
      this.cancel();
      this.audible = running;
      this.origin = this.source() - elapsed;
      this.next = Math.max(0, Math.ceil(elapsed / pulseMs));
    }
    if (!running) return;

    const elapsed = this.elapsed();
    // Queue the complete count-in and entry together. After that, skip stale
    // pulses and keep one beat ahead on the same grid, even on a busy page.
    if (this.next > beats) this.next = Math.max(this.next, Math.ceil((elapsed - lateLimitMs) / pulseMs));
    while (this.next <= beats || this.next * pulseMs <= elapsed + pulseMs) {
      const time = Math.max(context.currentTime, (this.origin + this.next * pulseMs) / 1000);
      const beat = this.next++ % beats;
      const click = scheduleClick(context,{time,beat,part:0,downbeat:beat === 0},activityClickSettings());
      this.clicks.add(click);
      click.oscillator.addEventListener('ended', () => this.clicks.delete(click));
    }
  }
}
