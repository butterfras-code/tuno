/** The rules of the noise meter, apart from the microphone and the buddies. Times are in milliseconds. */

export const dynamics = ['pp', 'p', 'mp', 'mf', 'f', 'ff'] as const;
export type Dynamic = (typeof dynamics)[number];

// A browser reports loudness against the most its microphone can take, never true decibels. These ends put a still
// room near the bottom and a shouting one at the top on an ordinary laptop. The teacher's quiet line does the rest.
const SOFTEST = -62;
const LOUDEST = -12;
/** Microphone strength as a level from 0 to 100. */
export function levelOf(rms: number) {
  if (!(rms > 0)) return 0;
  const db = 20 * Math.log10(rms);
  return Math.min(100, Math.max(0, ((db - SOFTEST) / (LOUDEST - SOFTEST)) * 100));
}
export const dynamicOf = (level: number): Dynamic =>
  dynamics[Math.min(dynamics.length - 1, Math.floor((level / 100) * dynamics.length))]!;

/** A moving level that jumps up with a sound and sinks back slowly, so a word does not flicker. */
export function smoothed(was: number, now: number, dt: number) {
  return was + (now - was) * (1 - Math.exp(-dt / (now > was ? 120 : 450)));
}

/** Quiet this long brings the first buddy. */
export const SETTLED = 2000;
/** Above the line this long and everyone looks up. A dropped binder is over sooner. */
export const HEARD = 500;
/** Above the line this long and the newest buddy leaves. */
export const PATIENCE = 3000;
/** This far above the line counts double. */
export const VERY_LOUD = 25;
/** An unbroken quiet of this many waits earns a super toast, half a wait later so nobody is sneaking in behind it. */
export const TOAST = 3;

export type NoiseEvent = 'arrive' | 'leave' | 'alert' | 'calm' | 'toast';
export type NoiseRules = ReturnType<typeof noiseRules>;

/**
 * Quiet brings buddies one at a time and noise sends the newest away. The first one never leaves: students earn
 * company and celebrations, not affection (P08).
 */
export function noiseRules(most: number) {
  let buddies = 0,
    // Quiet collected toward the next buddy, and since anyone last left.
    toward = 0,
    streak = 0,
    toasts = 0,
    noise = 0,
    alert = false;
  return {
    get buddies() {
      return buddies;
    },
    get streak() {
      return streak;
    },
    get alert() {
      return alert;
    },
    /** How near the newest buddy is to leaving, from 0 to 1. */
    get strain() {
      return noise / PATIENCE;
    },
    /** Time left until the next buddy, or nothing when all are here. */
    next: (wait: number) => (buddies >= most ? undefined : Math.max(0, (buddies ? wait : SETTLED) - toward)),
    /** From 0 to 1: how much the buddies get up to. It grows with the streak. */
    lively: (wait: number) => Math.min(1, streak / (wait * 5)),
    /** `dt` more of the room at this level. */
    hear(level: number, line: number, wait: number, dt: number): NoiseEvent[] {
      const events: NoiseEvent[] = [];
      if (level > line) {
        noise += dt * (level > line + VERY_LOUD ? 2 : 1);
        if (!alert && noise >= HEARD) {
          alert = true;
          events.push('alert');
        }
        if (noise >= PATIENCE) {
          noise = 0;
          toward = streak = toasts = 0;
          if (buddies > 1) {
            buddies--;
            events.push('leave');
          }
        }
        return events;
      }
      // Talk has gaps in it. Noise drains away instead of being forgotten at the first one.
      noise = Math.max(0, noise - dt);
      if (alert) {
        if (noise) return events;
        alert = false;
        events.push('calm');
      }
      toward += dt;
      streak += dt;
      if (buddies < most && toward >= (buddies ? wait : SETTLED)) {
        toward = 0;
        buddies++;
        events.push('arrive');
      }
      if (buddies && streak >= wait * (TOAST * (toasts + 1) + 0.5)) {
        toasts++;
        events.push('toast');
      }
      return events;
    },
    reset() {
      buddies = toward = streak = toasts = noise = 0;
      alert = false;
    },
  };
}
