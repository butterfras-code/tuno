import { automaticTheme, getThemeDefinition, isThemeId, type ThemeId } from './registry.ts';
export type { ThemeId } from './registry.ts';

export const THEME_STORAGE_KEY = 'tuno.theme.v1';
type Listener = (theme: ThemeId) => void;
const listeners = new Set<Listener>();
const scheme = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)') : undefined;
const auto = () => automaticTheme(new Date(), scheme?.matches ?? false);
let current: ThemeId = 'sunny';
let initialized = false;
let manual = true;

function preference(value: string | null): ThemeId | null {
  if (isThemeId(value)) return value;
  // Preserve the old explicit holiday opt-out. Unselected seasonal defaults were never stored.
  if (value === 'default') return 'sunny';
  if (value === 'fireside') return 'wonderland';
  return null;
}

// No saved choice opens Sunny Yard. Following the device is an explicit preference.
function stored(value: string | null): ThemeId | null {
  return value === 'auto' ? null : preference(value) ?? 'sunny';
}

function chosen(storage?: Pick<Storage,'getItem'> | null, search = '') {
  const preview = preference(new URLSearchParams(search).get('theme'));
  if (preview) return preview;
  try { return stored(storage?.getItem(THEME_STORAGE_KEY) ?? null); }
  catch { return 'sunny'; }
}

export function resolveStoredTheme(storage?: Pick<Storage,'getItem'> | null, search = ''): ThemeId {
  return chosen(storage, search) ?? auto();
}

export function applyThemeToDocument(id: ThemeId, doc = typeof document === 'undefined' ? undefined : document) {
  if (!doc) return;
  doc.documentElement.dataset.theme = id;
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = getThemeDefinition(id).themeColor;
}

export function getTheme() { return current; }
export function followsDevice() { return !manual; }

function apply(choice: ThemeId | null) {
  manual = choice !== null;
  current = choice ?? auto();
  applyThemeToDocument(current);
  listeners.forEach(listener => listener(current));
}

export function setTheme(choice: ThemeId | null, persist = true) {
  if (choice !== null && !isThemeId(choice)) return;
  apply(choice);
  if (persist && typeof window !== 'undefined') {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, choice ?? 'auto');
    } catch { /* The selection still works for this page. */ }
  }
}

export function subscribeTheme(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function initTheme(): ThemeId {
  if (typeof window === 'undefined') return current;
  if (!initialized) {
    initialized = true;
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch { /* private browsing */ }
    apply(chosen(storage, window.location.search));
    const refresh = () => { if (!manual && current !== auto()) apply(null); };
    scheme?.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', event => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) apply(stored(event.newValue));
    });
  }
  return current;
}
