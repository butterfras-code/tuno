import { CLICK_SOUNDS, DEFAULT_CLICK_SOUND } from '../../music/click-sounds.ts';
import type { ClickSettings } from './click.ts';

export const PREFERENCES_KEY = 'tuno.preferences.v1';
export const DEFAULT_CLICK_VOLUME = 100;

// Read once when scheduling a passage. Each activity retains its own mix.
export function activityClickSettings(fullLevel: number): ClickSettings {
  let saved: { clickVolume?: unknown; clickSound?: unknown } | null = null;
  try {
    saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? 'null');
  } catch { /* Storage may be blocked or malformed. */ }
  const volume = saved?.clickVolume;
  const percent = typeof volume === 'number' && Number.isInteger(volume) && volume >= 0 && volume <= 100
    ? volume : DEFAULT_CLICK_VOLUME;
  return {
    accent: true,
    clickVolume: fullLevel * percent / 100,
    clickSound: CLICK_SOUNDS.find(sound => sound.value === saved?.clickSound)?.value ?? DEFAULT_CLICK_SOUND,
  };
}
