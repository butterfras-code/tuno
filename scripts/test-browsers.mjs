// Chromium's headless launch already mutes speaker output. Apply the Firefox
// playback preference before launch so it also covers the first audio frame.
import { firefox as playwrightFirefox } from 'playwright';
export { chromium, webkit } from 'playwright';

export const firefox = {
  name: () => playwrightFirefox.name(),
  launch(options = {}) {
    const percent = process.env.TUNO_TEST_VOLUME ?? '0';
    if (!/^(?:\d{1,2}|100)$/.test(percent)) {
      throw new Error('TUNO_TEST_VOLUME must be a whole percentage from 0 to 100');
    }
    return playwrightFirefox.launch({
      ...options,
      firefoxUserPrefs: { ...options.firefoxUserPrefs, 'media.volume_scale': String(Number(percent) / 100) },
    });
  },
};
