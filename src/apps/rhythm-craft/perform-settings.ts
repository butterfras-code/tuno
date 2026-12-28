import type { PlayStyle } from '../rhythm-walk/play-policy.ts';

/** How the student last chose to perform. Only the choices: no take is ever stored. */
export interface PerformSettings { readonly style: PlayStyle; readonly metronome: boolean }
export const performKey = 'tuno:rhythm-craft:perform';

export function loadPerformSettings(): PerformSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(performKey) ?? 'null') as Partial<PerformSettings> | null;
    return { style: saved?.style === 'hold' ? 'hold' : 'tap', metronome: saved?.metronome !== false };
  } catch { return { style: 'tap', metronome: true }; }
}
export function savePerformSettings(settings: PerformSettings): void {
  try { localStorage.setItem(performKey, JSON.stringify(settings)); } catch { /* This session only. */ }
}
