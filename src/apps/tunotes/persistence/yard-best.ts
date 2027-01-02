import type { YardGuard, YardTimerMode } from '../engine/yard-guard.ts';

type Result = Pick<YardGuard, 'phase' | 'treatsEarned' | 'wave' | 'elapsedMs'>;
const empty = { wins: 0, bestTreats: 0, bestWave: 1, bestElapsedMs: 0 };
type Best = typeof empty;

function decode(raw: string | null): Best {
  if (!raw) return empty;
  let value;
  try { value = JSON.parse(raw); } catch { return empty; }
  const count = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0;
  return {
    wins: count(value?.wins),
    bestTreats: count(value?.bestTreats),
    bestWave: Math.max(1, count(value?.bestWave)),
    bestElapsedMs: count(value?.bestElapsedMs),
  };
}

function merge(a: Best, b: Best): Best {
  return {
    wins: a.wins + b.wins,
    bestTreats: Math.max(a.bestTreats, b.bestTreats),
    bestWave: Math.max(a.bestWave, b.bestWave),
    bestElapsedMs: Math.max(a.bestElapsedMs, b.bestElapsedMs),
  };
}

export function yardBestRecords(storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
  // Keep unsaved wins separate so retrying a write can include wins from another tab.
  const sessions = new Map<YardTimerMode, { saved: Best; pending: Best }>();
  return (mode: YardTimerMode, game: Result) => {
    const key = 'tunotes:yard-guard-best:' + mode;
    const session = sessions.get(mode);
    let saved = session?.saved ?? empty;
    let readable = false;
    try {
      saved = decode(storage().getItem(key));
      readable = true;
    } catch { /* Never overwrite a record we couldn't read. */ }
    const pending = merge(session?.pending ?? empty, {
      wins: Number(game.phase === 'victory'),
      bestTreats: game.treatsEarned,
      bestWave: game.wave,
      bestElapsedMs: Math.floor(game.elapsedMs),
    });
    const next = merge(saved, pending);
    let persisted = false;
    if (readable) {
      try {
        storage().setItem(key, JSON.stringify(next));
        persisted = true;
      } catch { /* Keep this round in the tab for the next save. */ }
    }
    sessions.set(mode, persisted ? { saved: next, pending: empty } : { saved, pending });
    return { ...next, persisted };
  };
}

export const saveBest = yardBestRecords(() => localStorage);
