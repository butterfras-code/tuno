import type { CountingSystem } from '../../music/counting/vocabulary.ts';
export { countAt } from '../../music/counting/vocabulary.ts';
export type { CountingSystem } from '../../music/counting/vocabulary.ts';
import { alphabet } from '../../music/counting/vocabulary.ts';
import type { CountToken as CountSymbol } from '../../music/counting/vocabulary.ts';

// Input aliases and displayed syllables belong to the counting system, not musical time.
export type OffbeatSymbol = '&' | '+';
export function countKey(key: string): CountSymbol | null {
  if (key === '+' || key === '=') return '&';
  if (key === 'l') return 'la';
  if (key === 'i') return 'li';
  return (alphabet as readonly string[]).includes(key) ? key as CountSymbol : null;
}
export function displayCount(symbol: CountSymbol, offbeat: OffbeatSymbol): string {
  return symbol === '&' ? offbeat : symbol;
}

const syllables: Partial<Record<CountSymbol, CountSymbol>> = { e: 'ti', '&': 'te', a: 'ta' };
const numbers: Partial<Record<CountSymbol, CountSymbol>> = { ti: 'e', te: '&', ta: 'a' };
/** Translate meaning, never substitute the expected answer for an incorrect token. */
export function translateCount(token: CountSymbol, from: CountingSystem, to: CountingSystem): CountSymbol {
  if (from === to || !token || token === 'la' || token === 'li' || /^\d$/.test(token)) return token;
  return (to === 'syllables' ? syllables : numbers)[token] ?? '';
}
/** Incomplete syllables are transient editor state, never saved answer tokens. */
export function syllableBuffer() {
  let pending: 't' | null = null;
  return {
    clear: () => { pending = null; },
    active: () => pending !== null,
    key: (key: string): CountSymbol | null => {
      if (key === 't') { pending = key; return null; }
      if (pending === 't' && (key === 'i' || key === 'e' || key === 'a')) { pending = null; return `t${key}`; }
      pending = null; return countKey(key);
    },
  };
}
