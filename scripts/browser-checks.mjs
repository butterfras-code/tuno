import { readdirSync } from 'node:fs';

export const browserEngines = ['chromium', 'firefox'];

// Explicit classification: discovering a file never silently enables or omits it.
export const browserChecks = [
  { file: 'viewport-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-day-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-spatial-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-resources-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-timer-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-tuner-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-buddy-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'board-ticket-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'tug-start-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'activity-sharing-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'counting-plan-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'layout-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'tuner-control-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'tuner-gauge-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'tone-strip-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'action-control-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'tempo-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'animation-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'shared-fonts-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'reduced-motion-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'offline-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'offline-status-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'updates-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'watch-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'journeys-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'site-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'resources-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'suite-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'shared-shell-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'worksheets-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'audio-render-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'mic-lab-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'performance-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'release-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'pwa-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'brand-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'dual-app-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-stage2-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-storage-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-explorer-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-fingering-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-slide-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-slide-games-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-warm-up-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-hand-first-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-move-hand-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-games-hand-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'trumpet-release-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-open-lift-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-microphone-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-ear-training-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-input-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-key-layout-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-guidance-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-feedback-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-motion-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-semantics-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-range-picker-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'note-preferences-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-solfege-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-saved-presets-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-unread-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-collections-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-written-ranges-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-accidentals-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-double-accidentals-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-contextual-answers-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-theoretical-keys-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-uncommon-accidentals-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-configurator-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-preset-preview-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-custom-editor-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-adaptive-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-ui-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-practice-layout-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-mode-layout-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-misses-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-challenge-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-multiplayer-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-viewport-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'counting-corrections-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-invitation-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-delay-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-dig-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'performance-follow-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'responsive-workspace-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'practice-visibility-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'music-paper-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'drummer-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-patterns-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-preset-picker-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-source-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-time-signature-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-uil-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-mobile-layout-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'arcade-fit-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'workspace-fit-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'hot-dog-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'double-whole-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'yard-guard-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'calibration-sweeper-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'yard-sweeper-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-craft-audio-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-craft-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-craft-listen-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-craft-perform-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'rhythm-craft-melody-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-memory-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'piano-keys-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-entry-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-results-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-invitation-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'notes-playability-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'buddy-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'buddy-contract-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'uno-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'ollie-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'ollie-daydream-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'classic-toasts-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'theme-browser-check.mjs', status: 'active', engines: ['chromium', 'firefox'] },
  { file: 'count-writing-browser-check.mjs', status: 'retired', engines: [], reason: 'Historical endpoint editor; replaced by counting-plan-browser-check and counting-corrections-browser-check.' },
  { file: 'count-writing-meters-browser-check.mjs', status: 'retired', engines: [], reason: 'Historical endpoint editor; replaced by counting-plan-browser-check and counting-corrections-browser-check.' },
  { file: 'count-writing-practice-browser-check.mjs', status: 'retired', engines: [], reason: 'Historical endpoint editor; replaced by counting-plan-browser-check and counting-corrections-browser-check.' },
  { file: 'count-writing-ties-browser-check.mjs', status: 'retired', engines: [], reason: 'Historical endpoint editor; replaced by counting-plan-browser-check and counting-corrections-browser-check.' },
  { file: 'ui-refinements-browser-check.mjs', status: 'retired', engines: [], reason: 'Historical before/after UI snapshot with removed setup tabs and layout assumptions; current contracts live in notes-practice-layout-browser-check, notes-entry-browser-check, notes-mobile-layout-browser-check and responsive-workspace-browser-check.' },
];

export function validateBrowserChecks(entries = browserChecks, files = readdirSync(new URL('./', import.meta.url), { recursive: true }).map(file => file.replaceAll('\\', '/'))) {
  // Root CLI checks are not browser suites; smart-check dispatches browser checks itself.
  const nonBrowserChecks = new Set(['release-check.mjs', 'smart-check.mjs']);
  const checks = files.filter(file => file.endsWith('-check.mjs') && !nonBrowserChecks.has(file));
  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.file)) throw Error(`Duplicate browser check: ${entry.file}`);
    seen.add(entry.file);
    if (!checks.includes(entry.file)) throw Error(`Registered browser check is missing or misnamed: ${entry.file}`);
    if (!['active', 'retired'].includes(entry.status)) throw Error(`Unclassified status: ${entry.file}`);
    if (!Array.isArray(entry.engines) || new Set(entry.engines).size !== entry.engines.length || entry.engines.some(engine => !browserEngines.includes(engine))) throw Error(`Invalid engines: ${entry.file}`);
    if (entry.status === 'active' && !entry.engines.length) throw Error(`Active check needs an engine: ${entry.file}`);
    if (entry.status === 'retired' && (entry.engines.length || !entry.reason?.trim())) throw Error(`Retired check needs a reason and no engines: ${entry.file}`);
    if (entry.status === 'active' && entry.engines.length !== browserEngines.length && !entry.reason?.trim()) throw Error(`Limited engine support needs a reason: ${entry.file}`);
  }
  const missing = checks.filter(file => !seen.has(file));
  if (missing.length) throw Error(`Unclassified browser checks: ${missing.join(', ')}`);
}

export function browserPlan(engines = browserEngines, entries = browserChecks) {
  for (const engine of engines) if (!browserEngines.includes(engine)) throw Error(`Unsupported browser: ${engine}`);
  return engines.flatMap(engine => entries.filter(entry => entry.status === 'active' && entry.engines.includes(engine)).map(entry => ({ engine, file: entry.file })));
}
