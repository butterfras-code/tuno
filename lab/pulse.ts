import { scheduleClick, type ClickSettings } from '../src/shared/audio/click.ts';

// One pulse grid per opening. Original uses the four Worker beats.
// Resample the mapping at each lookahead rather than accumulating tick deltas.
export class Pulse {
  private token = -1;
  private scheduled = new Map<number, { stop(): void; at: number }>();
  private heard = new Set<number>();
  cancel(now: number) {
    for (const [beat, voice] of this.scheduled) {
      voice.stop();
      if (voice.at <= now) this.heard.add(beat);
    }
    this.scheduled.clear();
  }
  update(
    now: number,
    grid: { turn: number; opens: number; bpm: number; beats?: number },
    emit: (beat: number, delay: number) => { stop(): void },
  ) {
    if (this.token !== grid.turn) {
      this.cancel(now);
      this.heard.clear();
      this.token = grid.turn;
    }
    if (!grid.opens) return;
    for (let beat = 0; beat < (grid.beats ?? 4); beat++) {
      const at = grid.opens + (beat * 60000) / grid.bpm,
        delay = at - now;
      if (delay > 90 || delay < -30 || this.scheduled.has(beat) || this.heard.has(beat)) continue;
      const voice = emit(beat, Math.max(0, delay));
      this.scheduled.set(beat, { at, stop: () => voice.stop() });
    }
  }
}

export class Projector {
  private audio?: AudioContext;
  private pulse = new Pulse();
  settings: ClickSettings;
  constructor(settings: ClickSettings) {
    this.settings = settings;
  }
  enable(status: (state: string) => void) {
    try {
      const ctx = (this.audio ??= new AudioContext());
      ctx.onstatechange = () => status(ctx.state);
      void ctx.resume().catch(() => status('blocked'));
    } catch {
      status('unavailable');
    }
  }
  tick(now: number, grid: { turn: number; opens: number; bpm: number; beats?: number }) {
    const ctx = this.audio;
    if (ctx?.state === 'running')
      this.pulse.update(now, grid, (beat, delay) =>
        scheduleClick(
          ctx,
          { beat, part: 0, time: ctx.currentTime + delay / 1000, downbeat: beat === 0 },
          this.settings,
        ),
      );
  }
  cancel(now: number) {
    this.pulse.cancel(now);
  }
  close(now: number) {
    this.cancel(now);
    if (this.audio) {
      this.audio.onstatechange = null;
      void this.audio.close().catch(() => {});
      this.audio = undefined;
    }
  }
}
