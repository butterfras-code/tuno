export const PREFERENCES_KEY = 'tuno.preferences.v1';
export const DEFAULT_CLICK_VOLUME = 100;

// Activities share UnoMet's local slider, but retain their own mix relative
// to the beat. Read once when scheduling a passage, never on the audio thread.
export function activityClickVolume(fullLevel: number): number {
  try {
    const volume = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null')?.clickVolume;
    if (Number.isInteger(volume) && volume >= 0 && volume <= 100) return fullLevel * volume / 100;
  } catch { /* Storage may be blocked or malformed. */ }
  return fullLevel * DEFAULT_CLICK_VOLUME / 100;
}
