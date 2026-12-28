/** Whether new puzzles start with the blueprint rolled up. A puzzle keeps the choice it began with. */
export const listenKey = 'tuno:rhythm-craft:listen';

export function loadListenFirst(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(listenKey) ?? 'null') as { enabled?: unknown } | null)?.enabled === true;
  } catch { return false; }
}
export function saveListenFirst(enabled: boolean): void {
  try { localStorage.setItem(listenKey, JSON.stringify({ enabled })); } catch { /* This session only. */ }
}
