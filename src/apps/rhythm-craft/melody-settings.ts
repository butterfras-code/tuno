/** Rhythm Craft's own melodic choices. The note range is not here: it belongs to the suite (see melody-range.ts). */
export const melodyKey = 'tuno:rhythm-craft:melody';
export interface MelodySettings {
  readonly enabled: boolean;
  /** Pitch names on the blueprint. */
  readonly labels: boolean;
  /** Hear a note when it is placed or its pitch changes. */
  readonly sounds: boolean;
}
export const defaultMelodySettings: MelodySettings = { enabled: false, labels: false, sounds: true };

export function loadMelodySettings(): MelodySettings {
  try {
    const raw = JSON.parse(localStorage.getItem(melodyKey) ?? 'null') as Partial<MelodySettings> | null;
    return {
      enabled: raw?.enabled === true,
      labels: raw?.labels === true,
      sounds: raw?.sounds !== false,
    };
  } catch { return defaultMelodySettings; }
}
export function saveMelodySettings(settings: MelodySettings): void {
  try { localStorage.setItem(melodyKey, JSON.stringify(settings)); } catch { /* This session only. */ }
}
